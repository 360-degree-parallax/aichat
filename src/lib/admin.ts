import { sql } from "drizzle-orm";
import { z } from "zod";
import { database } from "./history";
import type { Tx } from "./rooms";
export const environment = () =>
  process.env.ADMIN_ENV ||
  (process.env.CHAT_MODE === "claude" ? "claude" : "mock");
const line = z
  .string()
  .trim()
  .max(800)
  .refine((v) => !v.includes("\0"));
export const prompts = z.strictObject({
  chat: line,
  story: line,
  relationship: line,
  leaf: line,
  parent: line,
});
export type Prompts = z.infer<typeof prompts>;
export const defaults: Prompts = {
  chat: "",
  story: "",
  relationship: "",
  leaf: "",
  parent: "",
};
export const featured = z
  .array(
    z.strictObject({
      id: z.uuid().transform((x) => x.toLowerCase()),
      slot: z.enum(["banner", "pick"]),
      start: z.iso.datetime().nullable(),
      end: z.iso.datetime().nullable(),
    }),
  )
  .max(12)
  .refine(
    (rows) =>
      new Set(rows.map((x) => x.id)).size === rows.length &&
      rows.every(
        (x) => !x.start || !x.end || Date.parse(x.start) < Date.parse(x.end),
      ),
  );
export async function access(tx: Tx, user: string) {
  const [grant] = await tx.execute(
    sql`select analytics,prompts,featured,control from admin_access where id=${user} for share`,
  );
  const mod = await tx.execute(
    sql`select 1 from moderators where id=${user} for share`,
  );
  return {
    analytics: grant ? !!grant.analytics : !!mod.length,
    prompts: !!grant?.prompts,
    featured: !!grant?.featured,
    control: !!grant?.control,
  };
}
export async function activePrompts(db: Pick<Tx, "execute"> = database()) {
  try {
    const [v] = await db.execute(
      sql`select id,config from admin_versions where environment=${environment()} and section='prompts' and published order by id desc limit 1`,
    );
    if (v) return { version: Number(v.id), rules: prompts.parse(v.config) };
  } catch {
    /* Keep mandatory instructions in code. */
  }
  return { version: 0, rules: defaults };
}
