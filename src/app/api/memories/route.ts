import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { owner, database } from "../../../lib/history";
import { room, path } from "../../../lib/rooms";
import { indexFacts, searchFacts } from "../../../lib/recall";
import { z } from "zod";

const request = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("search"),
    chatId: z.uuid(),
    text: z.string().trim().min(1).max(2000),
  }),
  z.strictObject({ action: z.literal("index"), chatId: z.uuid() }),
]);
async function handlePOST(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return new Response(null, { status: 401 });
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const parsed = request.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const data = parsed.data;
  const snapshot = await database().transaction(async (tx) => {
    const r = await room(tx, user, data.chatId);
    if (!r) return null;
    return { head: r.head, rows: await path(tx, r) };
  });
  if (!snapshot) return new Response(null, { status: 404 });
  const { head, rows } = snapshot;
  if (data.action === "index") {
    if (!process.env.LOCAL_EMBED_MODEL?.trim())
      return Response.json({ error: "disabled" }, { status: 503 });
    try {
      return Response.json({
        head,
        indexed: await indexFacts(data.chatId, rows),
      });
    } catch {
      return Response.json({ error: "index_unavailable" }, { status: 503 });
    }
  }
  const result = await searchFacts(data.chatId, rows, data.text, req.signal);
  return Response.json(
    { head, ...result },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export const POST = protectedRoute(handlePOST);
