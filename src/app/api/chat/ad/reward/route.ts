import { sql } from "drizzle-orm";
import { signedReward } from "../../../../../lib/adSignature";
import { database } from "../../../../../lib/history";
import { protectedRoute } from "../../../../../lib/security";

export const GET = protectedRoute(async (req) => {
  const reward = signedReward(
    new URL(req.url).searchParams,
    process.env.APPLIXIR_KEY,
    process.env.APPLIXIR_GAME_ID,
    process.env.APPLIXIR_SECRET,
  );
  if (!reward) return new Response(null, { status: 403 });
  const { id, tid } = reward;
  // Serialize competing claims before the duplicate check gets its snapshot.
  const rows = await database().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(47,hashtext(${tid}))`);
    return tx.execute(
      sql`update ad_offers set tid=${tid} where id=${id} and not expired and (tid is null or tid=${tid}) and not exists(select 1 from ad_offers where tid=${tid} and id<>${id}) returning id`,
    );
  });
  return new Response(null, {
    status: rows.length ? 200 : 409,
    headers: { "Cache-Control": "no-store" },
  });
});
