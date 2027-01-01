import { writer } from "../../../lib/originals";
import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { owner, database } from "../../../lib/history";
import {
  activate,
  advance,
  relation,
  type Character,
} from "../../../lib/character";
import { fitLore } from "../../../lib/context";
import { initial, slots } from "../../../lib/stats";
import type { Draft } from "../../../lib/studio";
const preview = z
  .strictObject({
    characterId: z.uuid().optional(),
    workId: z.uuid().optional(),
    text: z.string().trim().min(1).max(2000),
    history: z
      .array(
        z.strictObject({
          question: z.string().max(2000),
          answer: z.string().max(20000),
        }),
      )
      .max(5)
      .default([]),
    state: relation.optional(),
  })
  .refine((v) => !!v.characterId !== !!v.workId);
async function handlePOST(req: Request) {
  const user = await writer(req);
  if (user instanceof Response) return user;
  if (!user) return new Response(null, { status: 401 });
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const parsed = preview.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { characterId, workId, text, history, state } = parsed.data;
  const db = database();
  const [item] = characterId
    ? await db.execute<Character>(
        sql`select id,version,profile from characters where id=${characterId} and owner_id=${user}`,
      )
    : await db.execute<{ version: number; profile: Draft }>(
        sql`select version,draft as profile from works where id=${workId} and owner_id=${user}`,
      );
  if (!item) return new Response(null, { status: 404 });
  const p = item.profile;
  const relationship =
    "initial" in p
      ? advance(state ?? p.initial, p.rules, text)
      : (state ?? { affinity: 0, trust: 0, status: "초면", mood: "평온" });
  // Conditions are checked against the start values the author set.
  const values = "title" in p ? initial(slots(p.stats, p.cast)) : {};
  const candidates = activate(
    p.lorebook ?? [],
    relationship,
    text,
    history,
    values,
  );
  const selected = await fitLore(candidates, req.signal, undefined, true);
  return Response.json({
    version: item.version,
    relationship,
    entries: candidates.slice(0, selected.length),
    event:
      "events" in p
        ? (activate(p.events ?? [], relationship, text, history, values)[0]
            ?.key ?? null)
        : null,
  });
}

export const POST = protectedRoute(handlePOST);
