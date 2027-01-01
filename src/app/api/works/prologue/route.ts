import { z } from "zod";
import { prologue } from "../../../../lib/discover";
import { reader } from "../../../../lib/safety";
import { protectedRoute } from "../../../../lib/security";
import { status } from "../../../../lib/studio";
const input = z.strictObject({
  id: z.uuid(),
  start: z.coerce.number().int().min(0).max(9).default(0),
});
async function handleGET(req: Request) {
  const user = await reader(req);
  if (user instanceof Response) return user;
  const q = input.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  return q.success ? prologue(user, q.data.id, q.data.start) : status(400);
}

export const GET = protectedRoute(handleGET);
