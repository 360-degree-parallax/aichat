import { sql } from "drizzle-orm";
import { z } from "zod";
import { live } from "../../../../lib/context";
import { database, identity, verified } from "../../../../lib/history";
import { priceOf } from "../../../../lib/realm";
import { opened, talk } from "../../../../lib/realms";
import { lock } from "../../../../lib/rooms";
import { gatePolicy } from "../../../../lib/safety";
import { protectedRoute } from "../../../../lib/security";
import { status } from "../../../../lib/studio";
import { spend, wallet } from "../../../../lib/wallet";

const input = z.strictObject({
  chatId: z.uuid(),
  id: z.uuid(),
  // What the reader was shown. A price never changes under their finger.
  price: z.int().positive(),
});
// Opens one page early with flares. Embers cannot: they are given, not bought.
async function handlePOST(req: Request) {
  const account = await identity(req);
  if (account instanceof Response) return account;
  const user = account?.id;
  if (!account || !user) return status(401);
  const denied = await gatePolicy(user);
  if (denied) return denied;
  const body = input.safeParse(await req.json().catch(() => null));
  if (!body.success) return status(400);
  const { chatId, id, price } = body.data;
  return database().transaction(async (tx) => {
    await lock(tx, user);
    const [place] = await tx.execute<{ at: number; open: boolean }>(
      sql`select (r.live->>'opensAt')::int as at,${opened(user, chatId)} as open from realms r
 where r.id=${id} and r.live is not null and r.work_id=(select w.id ${talk(user, chatId)})`,
    );
    if (!place) return status(404);
    // Sent twice, or the turns got there first: nothing to pay.
    if (place.open) return status(204);
    if (priceOf(place.at) !== price) return status(409);
    const [blocked] = await tx.execute(
      sql`select 1 from payment_orders where owner_id=${user} and (review_at is not null or (${live()} and mode='test' and (remaining>0 or state='confirming'))) limit 1`,
    );
    if (blocked) return status(409);
    const purse = await wallet(tx, user, verified(account));
    if (purse.flare < price) return status(402);
    await spend(tx, user, price);
    const [after] = await tx.execute<{ balance: number }>(
      sql`update wallets set balance=balance-${price} where owner_id=${user} returning balance`,
    );
    await tx.execute(
      sql`insert into ledger(owner_id,external_key,kind,delta,balance_after) values(${user},${"unlock:" + id},'unlock',${-price},${after.balance})`,
    );
    await tx.execute(
      sql`insert into realm_unlocks(owner_id,realm_id,price) values(${user},${id},${price})`,
    );
    return status(204);
  });
}

export const POST = protectedRoute(handlePOST);
