import { protectedRoute } from "../../../../lib/security";
import { gatePolicy } from "../../../../lib/safety";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { owner, database } from "../../../../lib/history";
import { access, environment, prompts, featured } from "../../../../lib/admin";
import { status } from "../../../../lib/studio";
const change = z.strictObject({
  base: z.int().min(0),
  published: z.boolean(),
  reason: z.string().trim().min(1).max(200),
  config: z.unknown(),
});
async function settings(req: Request) {
  const user = await owner(req, true);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const params = new URL(req.url).searchParams,
    section = params.get("section"),
    env = environment();
  const input =
    req.method === "POST"
      ? change.safeParse(await req.json().catch(() => null))
      : null;
  return database().transaction(async (tx) => {
    const roles = await access(tx, user);
    if (!Object.values(roles).some(Boolean)) return status(403);
    const json = (value: unknown) =>
      Response.json(value, {
        headers: { "Cache-Control": "private, no-store" },
      });
    if (!section && !input) return json({ roles, env });
    if (section !== "prompts" && section !== "featured") return status(400);
    if (!roles[section]) return status(403);
    const scope = sql`environment=${env} and section=${section}`;
    if (!input) {
      const history = await tx.execute(
        sql`select id,published,config,reason,created_at from admin_versions where ${scope} order by id desc limit 50`,
      );
      const [active] = await tx.execute(
        sql`select id,config,created_at from admin_versions where ${scope} and published order by id desc limit 1`,
      );
      const q = params.get("q")?.slice(0, 100) || "";
      const works =
        section === "featured"
          ? await tx.execute(
              sql`select w.id,e.content->>'title' title,p.nickname from works w join editions e on w.id=e.work_id and w.published=e.version left join profiles p on p.id=w.owner_id where not w.suspended and strpos(lower(concat_ws(' ',w.id,p.nickname,e.content->>'title')),lower(${q}::text))>0 order by e.created_at desc limit 60`,
            )
          : [];
      return json({ history, active: active ?? null, works });
    }
    if (!input.success) return status(400);
    const { base, published, reason, config } = input.data;
    const value =
      section === "prompts"
        ? prompts.safeParse(config)
        : featured.safeParse(config);
    if (!value.success) return status(400);
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${"admin:" + env + section}))`,
    );
    const [last] = await tx.execute(
      sql`select id from admin_versions where ${scope} order by id desc limit 1`,
    );
    if ((last?.id ?? 0) !== base) return status(409);
    if (Array.isArray(value.data) && value.data.length) {
      const rows = await tx.execute(
        sql`select id from works where id in (${sql.join(
          value.data.map((x) => sql`${x.id}`),
          sql`,`,
        )}) and published is not null and not suspended for share`,
      );
      if (rows.length !== value.data.length) return status(422);
    }
    const [v] = await tx.execute(
      sql`insert into admin_versions(environment,section,published,config,reason,actor) values(${env},${section},${published},${JSON.stringify(value.data)}::jsonb,${reason},${user}) returning id`,
    );
    return json(v);
  });
}

export const GET = protectedRoute(settings);
export const POST = protectedRoute(settings);
