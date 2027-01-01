import { protectedRoute } from "../../../lib/security";
import { sql } from "drizzle-orm";
import { identity, verified, database } from "../../../lib/history";
import { z } from "zod";
import { models, quote, defaultModel } from "../../../lib/pricing";
import { lock, room, path } from "../../../lib/rooms";
import { wallet } from "../../../lib/wallet";

async function handleGET(req: Request) {
  const account = await identity(req);
  if (account instanceof Response) return account;
  const user = account?.id;
  if (!user || !account) return new Response(null, { status: 401 });
  const params = new URL(req.url).searchParams;
  const id = params.get("chatId") ?? undefined;
  const selected = models.safeParse(
    params.get("model") ??
      (process.env.CHAT_MODE === "claude" && !verified(account)
        ? "claude-haiku-5-5"
        : defaultModel()),
  );
  if (
    !selected.success ||
    (id !== undefined && !z.uuid().safeParse(id).success)
  )
    return new Response(null, { status: 400 });
  return database().transaction(async (tx) => {
    await lock(tx, user);
    const r = await room(tx, user, id);
    if (!r) return new Response(null, { status: 404 });
    const pricing = quote(
      await path(tx, r),
      selected.data,
      undefined,
      r.summary_every,
      r.opening?.tier,
      params.get("model") ? selected.data : undefined,
    );
    const balance = await wallet(tx, user, verified(account));
    const ledger = await tx.execute(
      sql`select request_id,kind,delta,balance_after,created_at from ledger where owner_id=${user} order by id desc limit 50`,
    );
    const costs =
      await tx.execute(sql`select stage,model,count(*)::int as calls,count(*) filter(where cost_nusd is null)::int as unknown,
 sum(cost_nusd)::text as known_nusd from model_attempts where owner_id=${user} and created_at>=now()-interval '24 hours' group by stage,model order by stage,model`);
    return Response.json(
      { ...balance, ...pricing, ledger, costs24h: costs },
      { headers: { "Cache-Control": "no-store" } },
    );
  });
}

export const GET = protectedRoute(handleGET);
