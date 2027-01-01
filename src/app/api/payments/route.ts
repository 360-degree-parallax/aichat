import { sql } from "drizzle-orm";
import { identity, verified, database } from "../../../lib/history";
import { action, mode, packages, pay } from "../../../lib/payments";
import { status } from "../../../lib/studio";
async function payments(req: Request) {
  const account = await identity(req);
  if (!account) return status(401);
  if (!verified(account)) return status(403);
  if (req.method === "GET") {
    const orders = await database().execute(
      sql`select id,amount,state,remaining,created_at,approved_at,refunded_at from payment_orders where owner_id=${account.id} and mode=${mode()} order by created_at desc limit 100`,
    );
    return Response.json(
      { mode: mode(), packages, orders },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const input = action.safeParse(await req.json().catch(() => null));
  if (!input.success) return status(400);
  try {
    return await pay(account.id, input.data);
  } catch {
    return status(502);
  }
}
export { payments as GET, payments as POST };
