import { sql } from "drizzle-orm";
import { database } from "./history";
import { version } from "./policy";
export async function safety(user: string) {
  const [row] = await database()
    .execute(sql`select exists(select from policy_acceptances where owner_id=${user} and version=${version}) accepted,
 (select json_build_object('until',until_at,'reason',reason) from suspensions where target=${user} and lifted_at is null and until_at>now() order by until_at desc limit 1) suspension`);
  return { accepted: row.accepted, suspension: row.suspension, version };
}
export async function gatePolicy(user: string) {
  const state = await safety(user);
  if (state.suspension)
    return Response.json({ error: "suspended" }, { status: 403 });
  if (!state.accepted)
    return Response.json({ error: "consent_required" }, { status: 428 });
}
