import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { sql } from "drizzle-orm";
import { identity, verified, database } from "../../../lib/history";
import { action, mode, packages, pay } from "../../../lib/payments";
import { status } from "../../../lib/studio";
async function payments(req: Request) {
  const account = await identity(req);
  if (account instanceof Response) return account;
  if (!account) return status(401);
  if (!verified(account)) return status(403);
  if (req.method === "GET") {
    const env = mode();
    const key = process.env.TOSS_CLIENT_KEY;
    const clientKey = env && key?.startsWith(env + "_ck_") ? key : null;
    const orders = await database().execute(
      sql`select id,amount,state,remaining,review_at,created_at,approved_at,refunded_at from payment_orders where owner_id=${account.id} and mode=${mode()} order by created_at desc limit 100`,
    );
    return Response.json(
      { mode: env, clientKey, customerKey: account.id, packages, orders },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const input = action.safeParse(await req.json().catch(() => null));
  if (!input.success) return status(400);
  if (input.data.action === "create") {
    const deniedByPolicy = await gatePolicy(account.id);
    if (deniedByPolicy) return deniedByPolicy;
  }
  try {
    return await pay(account.id, input.data);
  } catch {
    return status(502);
  }
}

export const GET = protectedRoute(payments);
export const POST = protectedRoute(payments);
