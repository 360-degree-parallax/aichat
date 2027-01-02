import type { Check, Fate } from "./fate";
import { heal } from "./options";
import { sql } from "drizzle-orm";
import { database } from "./history";
import { publicModel } from "./models";
import { z } from "zod";
import { intervals } from "./cadence";
export const summaryEvery = z.literal(intervals);

import type { Relation, Rule, Lore } from "./character";
import type { Look } from "./script";
import type { Tracked } from "./bonds";
import type { Slot, Values, Value } from "./stats";
export type Room = {
  summary_every: number;
  opening: {
    tier?: import("./plot").Tier;
    workId: string;
    tone?: string;
    version: number;
    preview: boolean;
    start: number;
    prologue: string;
    scenario: { title: string; scene: string; choices?: string[] };
    // True when the scene is a guide for the model, not for the reader.
    guided?: boolean;
    model?: string;
    view?: "vn" | "novel";
    stage?: "group" | "solo";
    announce?: boolean;
  } | null;
  initial_stats: Values | null;
  story: boolean;
  visuals: Look | null;
  character_id: string | null;
  character_version: number | null;
  lorebook: Lore;
  initial_relation: Relation;
  relation_rules: Rule[];
  id: string;
  title: string;
  character_card: string;
  persona: string;
  pinned: string;
  head: string | null;
  is_default: boolean;
};
// What a room's owner may see. In a room opened from a work the settings belong
// to the author: only the lead's name leaves. Applies to older rooms as well.
export function visible(r: Room) {
  if (!r.opening) return r;
  const { lorebook, relation_rules, visuals, initial_stats, ...rest } = r;
  return {
    ...rest,
    opening: shown(r.opening),
    character_card: r.character_card.split("\n")[0].trim(),
  };
}
export function shown(input: Room["opening"]) {
  const opening = input?.model
    ? { ...input, model: publicModel(input.model) }
    : input;
  if (!opening?.guided || opening.preview) return opening;
  const { scene, ...scenario } = opening.scenario;
  return { ...opening, scenario };
}
export type Turn = {
  request_id: string;
  parent_id: string | null;
  question: string;
  answer: string;
};
export const memory = z.object({
  summary: z.string().max(500),
  facts: z.array(z.string().max(120)).max(12),
});
export type Segment = z.infer<typeof memory>;
export type Step = Turn & {
  recall?: import("./foreshadow").Recall | null;
  sceneState?: import("./sceneState").SceneState | null;
  free_actions?: string[] | null;
  // What the choices after it ask for, and how the one before it ended.
  checks?: (Check | null)[] | null;
  fate?: Fate | null;
  npcDrafts?: import("./npcLife").Draft[];
  npcPicks?: number[];
  proposal?: import("./autonomy").Proposal | null;
  parent_count?: number | null;
  action_id?: number | null;
  summary_every: number;
  choices: string[];
  levels: Record<number, Segment>;
  relation: Relation | null;
  active_lore: string[];
  stats: Values | null;
  detail: Detail | null;
};
// What shaped one answer. Only the author's own test rooms may read it.
export type Detail = {
  mood: string;
  lore: { key: string; word: string | null }[];
  event: { key: string; word: string | null } | null;
  dice: number | null;
  changes: { id: string; from: Value; to: Value }[];
};
export const values = (r: Room, rows: Step[]): Values =>
  rows.at(-1)?.stats ?? r.initial_stats ?? {};
// The stats a story reads affection from.
export const tracked = (
  r: Room,
  settings?: { stats?: Slot[] } | null,
): Tracked => ({
  slots: settings?.stats ?? [],
  initial: r.initial_stats ?? {},
});
export function current(r: Room, rows: Step[]) {
  return rows.at(-1)?.relation ?? r.initial_relation;
}
export type Tx = Parameters<
  Parameters<ReturnType<typeof database>["transaction"]>[0]
>[0];

export async function lock(tx: Tx, user: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user}))`);
}
export async function room(tx: Tx, user: string, id?: string) {
  if (!id)
    await tx.execute(
      sql`insert into chats(owner_id,is_default) values(${user},true) on conflict do nothing`,
    );
  const [r] =
    await tx.execute<Room>(sql`select id,summary_every,title,opening,initial_stats,story,visuals,head,character_id,character_version,lorebook,initial_relation,relation_rules,character_card,persona,pinned,is_default from chats
 where owner_id=${user} and ${id ? sql`id=${id}` : sql`is_default`} for update`);
  return r as Room | undefined;
}
// Only ancestors of the selected answer may contribute context.
export async function path(tx: Tx, r: Pick<Room, "id" | "head">) {
  const rows = await tx.execute<Step>(sql`with recursive branch as (
 select request_id,summary_every,parent_id,question,answer,choices,id,relation,active_lore,stats,detail,(usage->>'actionId')::int as action_id,usage->'freeActions' as free_actions,usage->'checks' as checks,usage->'fate' as fate,(usage->>'parentCount')::int as parent_count,usage->'proposal' as proposal,usage->'npcPicks' as "npcPicks",usage->'npcDrafts' as "npcDrafts",usage->'sceneState' as "sceneState",usage->'recall' as recall from chat_turns where chat_id=${r.id} and request_id=${r.head} and status='complete'
 union all
 select t.request_id,t.summary_every,t.parent_id,t.question,t.answer,t.choices,t.id,t.relation,t.active_lore,t.stats,t.detail,(t.usage->>'actionId')::int,t.usage->'freeActions',t.usage->'checks',t.usage->'fate',(t.usage->>'parentCount')::int,t.usage->'proposal',t.usage->'npcPicks',t.usage->'npcDrafts',t.usage->'sceneState',t.usage->'recall' from chat_turns t join branch b on b.parent_id=t.request_id where t.chat_id=${r.id} and t.status='complete'
 ) select b.*,coalesce((select jsonb_object_agg(m.level,m.result)
 from memory_segments m where m.chat_id=${r.id} and m.end_id=b.request_id and m.result is not null),'{}'::jsonb) as levels from branch b order by b.id`);
  return [...rows].map(heal);
}
export function messages(rows: Turn[]) {
  return rows.flatMap((t) => [
    { role: "user" as const, content: t.question },
    { role: "assistant" as const, content: t.answer },
  ]);
}

// The block and follow endpoints must agree on one lock regardless of direction.
export async function lockPair(tx: Tx, a: string, b: string) {
  const pair = [a.toLowerCase(), b.toLowerCase()].sort().join("/");
  await tx.execute(sql`select pg_advisory_xact_lock(1,hashtext(${pair}))`);
}
