import { sql } from "drizzle-orm";
import { database, owner } from "./history";
import { version } from "./policy";
export async function safety(user: string) {
  const [row] = await database()
    .execute(sql`select exists(select from policy_acceptances where owner_id=${user} and version=${version}) accepted,
 (select json_build_object('until',until_at,'reason',reason) from suspensions where target=${user} and lifted_at is null and until_at>now() order by until_at desc limit 1) suspension`);
  return { accepted: row.accepted, suspension: row.suspension, version };
}
// Nobody's account. It owns nothing, so it sees only what is published.
const visitor = "00000000-0000-0000-0000-000000000000";
// For reading what is public. Someone without an account may look around and
// read a prologue. Whoever brings an account still passes every check.
export async function reader(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user)
    return req.headers.has("authorization")
      ? new Response(null, { status: 401 })
      : visitor;
  return (await gatePolicy(user)) ?? user;
}
export async function gatePolicy(user: string) {
  const state = await safety(user);
  if (state.suspension)
    return Response.json({ error: "suspended" }, { status: 403 });
  if (!state.accepted)
    return Response.json({ error: "consent_required" }, { status: 428 });
}
