import { sql } from "drizzle-orm";
import { z } from "zod";
import { database } from "./history";
import type { Step } from "./rooms";

const modelName = () => process.env.LOCAL_EMBED_MODEL?.trim() || "";
const normalize = (s: string) => s.normalize("NFKC").toLowerCase().trim();
export type Hit = { fact: string; endId: string; ordinal: number };
export type Similar = Hit & { similarity: number };

function candidates(rows: Step[]) {
  return rows
    .flatMap((row) =>
      (row.levels[1]?.facts ?? []).map((fact, ordinal) => ({
        fact,
        endId: row.request_id,
        ordinal,
      })),
    )
    .reverse();
}

// Reciprocal rank fusion keeps raw keyword counts and cosine scores on
// separate scales. Recency breaks ties and fills empty result slots.
export function rank(hits: Hit[], text: string, semantic: Similar[]) {
  const terms = [...new Set(normalize(text).match(/[\p{L}\p{N}]+/gu) ?? [])];
  const unique = new Map<string, Hit>();
  for (const h of hits) {
    const key = normalize(h.fact);
    if (key && !unique.has(key)) unique.set(key, h);
  }
  const words = [...unique.keys()]
    .map((key) => ({
      key,
      points: terms.reduce(
        (sum, t) =>
          sum +
          (key.includes(t)
            ? 2
            : t.length >= 3 && key.includes(t.slice(0, 3))
              ? 1
              : 0),
        0,
      ),
    }))
    .filter((x) => x.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 20);
  const lex = new Map(words.map((x, i) => [x.key, 1 / (20 + i)]));
  const vec = new Map<string, number>();
  for (const h of semantic) {
    const key = normalize(h.fact);
    if (h.similarity >= 0.45 && !vec.has(key) && unique.has(key))
      vec.set(key, 1 / (20 + vec.size));
  }
  return [...unique]
    .map(([key, h]) => ({
      ...h,
      keyword: lex.has(key),
      semantic: vec.has(key),
      score: (lex.get(key) ?? 0) + (vec.get(key) ?? 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

const vector = z
  .array(z.number().finite())
  .min(1)
  .max(4096)
  .refine((v) => v.some((x) => x !== 0));
export async function embed(
  model: string,
  input: string[],
  signal: AbortSignal,
) {
  if (!model || /cloud/i.test(model)) throw Error("Local model required");
  const res = await fetch("http://127.0.0.1:11434/api/embed", {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, input }),
    signal,
  });
  if (!res.ok) throw Error("Local embedding unavailable");
  const { embeddings } = z
    .object({ embeddings: z.array(vector).length(input.length) })
    .parse(await res.json());
  if (embeddings.some((v) => v.length !== embeddings[0].length))
    throw Error("Inconsistent vector dimensions");
  return embeddings;
}

function ids(rows: Step[]) {
  return JSON.stringify(
    rows.filter((t) => t.levels[1]?.facts.length).map((t) => t.request_id),
  );
}

// The caller already resolved ownership and ancestry. Recheck scope at
// read/write time, including the exact L1 fact ordinal and model.
export async function indexFacts(chat: string, rows: Step[]) {
  const model = modelName();
  if (!model || !rows.some((r) => r.levels[1]?.facts.length)) return 0;
  const db = database();
  const pending = await db.execute<Hit>(sql`
 select m.end_id as "endId", (f.pos-1)::int as ordinal,f.fact
 from memory_segments m
 join chat_turns t on t.chat_id=m.chat_id and t.request_id=m.end_id
 cross join lateral jsonb_array_elements_text(m.result->'facts') with ordinality f(fact,pos)
 where m.chat_id=${chat} and m.level=1
 and m.end_id in (select value::uuid from jsonb_array_elements_text(${ids(rows)}::jsonb))
 and not exists(select from memory_vectors v where v.chat_id=m.chat_id and v.end_id=m.end_id and v.ordinal=f.pos-1 and v.model=${model})
 order by t.id desc,f.pos limit 24`);
  if (!pending.length) return 0;
  const vectors = await embed(
    model,
    pending.map((h) => h.fact),
    AbortSignal.timeout(15000),
  );
  const batch = pending.map((h, i) => ({
    endpoint: h.endId,
    ordinal: h.ordinal,
    embedding: JSON.stringify(vectors[i]),
  }));
  const saved = await db.transaction(async (tx) => {
    await tx.execute(sql`set local search_path = public, extensions`);
    return tx.execute(sql`insert into memory_vectors(chat_id,end_id,ordinal,model,embedding)
 select m.chat_id,m.end_id,b.ordinal,${model},b.embedding::vector
 from jsonb_to_recordset(${JSON.stringify(batch)}::jsonb) b(endpoint uuid,ordinal smallint,embedding text)
 join memory_segments m on m.chat_id=${chat} and m.end_id=b.endpoint and m.level=1
 on conflict do nothing returning ordinal`);
  });
  return saved.length;
}

export async function searchFacts(
  chat: string,
  rows: Step[],
  text: string,
  signal: AbortSignal,
) {
  const hits = candidates(rows);
  const model = modelName();
  const fallback = (mode: string) => ({ mode, hits: rank(hits, text, []) });
  if (!model || !hits.length) return fallback("keyword");
  try {
    const [query] = await embed(
      model,
      [text],
      AbortSignal.any([signal, AbortSignal.timeout(1800)]),
    );
    const similar = await database().transaction(async (tx) => {
      await tx.execute(sql`set local search_path = public, extensions`);
      return tx.execute<Similar>(sql`
 select m.result->'facts'->>v.ordinal::int as fact,v.end_id as "endId",v.ordinal,
 1-(v.embedding <=> ${JSON.stringify(query)}::vector) as similarity
 from memory_vectors v join memory_segments m using(chat_id,end_id,level)
 where v.chat_id=${chat} and v.model=${model} and vector_dims(v.embedding)=${query.length}
 and v.end_id in (select value::uuid from jsonb_array_elements_text(${ids(rows)}::jsonb))
 order by similarity desc,v.end_id,v.ordinal limit 20`);
    });
    return {
      mode: similar.length ? "hybrid" : "unindexed",
      hits: rank(hits, text, similar),
    };
  } catch {
    signal.throwIfAborted();
    return fallback("fallback");
  }
}
