import { letters } from "../../../lib/foreshadow";
import { generateText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { forbiddenRequest, unsafeResponse } from "../../../lib/chatGuard";
import { live } from "../../../lib/context";
import { engines } from "../../../lib/generation93";
import { authorize, gate, network } from "../../../lib/guard";
import { database, identity, owner, verified } from "../../../lib/history";
import { bubbles, letter, letterLimit, letterPrice } from "../../../lib/letter";
import { guard } from "../../../lib/minds";
import { catalog, writer } from "../../../lib/originals";
import { direct, type Plot } from "../../../lib/plot";
import {
  lock,
  path,
  room,
  tracked,
  type Room,
  type Step,
  type Tx,
} from "../../../lib/rooms";
import { gatePolicy } from "../../../lib/safety";
import { named } from "../../../lib/script";
import { protectedRoute } from "../../../lib/security";
import {
  meetings,
  picturesOf,
  sheet,
  unfold,
  type Said,
  type Sheet,
  type Sns,
  type State,
} from "../../../lib/sns";
import type { Slot } from "../../../lib/stats";
import { status } from "../../../lib/studio";
import { restrain } from "../../../lib/thinking";
import { acquire, complete, Overload } from "../../../lib/traffic";
import { vertexModel } from "../../../lib/vertex";
import { recordCost, settle, wallet } from "../../../lib/wallet";

const price = () => (live() ? letterPrice : 0);
type Ties = NonNullable<Plot["world"]>["ties"];
// Where a talk stands, by the plot it was started with.
async function standing(tx: Tx, r: Room, rows: Step[], ties?: Ties) {
  const [frozen] = await tx.execute<{
    prompt: { plot: Plot; world?: string };
    cast_data: { name: string; description: string }[] | null;
    settings: { stats?: Slot[] };
  }>(
    sql`select prompt::jsonb as prompt,cast_data,settings from chat_secrets where chat_id=${r.id}`,
  );
  const { plot } = frozen.prompt;
  // An older talk is judged by the names its relations carry today.
  const scene = direct(
    ties && plot.world ? { ...plot, world: { ...plot.world, ties } } : plot,
    r.opening!.start,
    rows,
    "",
    undefined,
    r.id,
    undefined,
    tracked(r, frozen.settings),
  );
  return { ...frozen, scene };
}

// One talk as LINK shows it. Null when its work has none.
async function look(tx: Tx, user: string, chat: string) {
  const [row] = await tx.execute<{ live: Sheet | null; plot: Plot | null }>(
    sql`select s.live,e.content->'plot' as plot from chats c
 join works w on w.id::text=lower(c.opening->>'workId')
 left join sns s on s.work_id=w.id
 left join editions e on e.work_id=w.id and e.version=w.published
 where c.owner_id=${user} and c.id=${chat} and c.opening->>'preview'='false'
 and ${catalog(sql`w.owner_id`)} and not w.suspended`,
  );
  if (!row?.live) return null;
  const live = row.live;
  const r = (await room(tx, user, chat))!;
  const rows = await path(tx, r);
  const delivered = letters(live, rows);
  const marks = await tx.execute<{ item: string }>(
    sql`select item from sns_marks where chat_id=${chat}`,
  );
  const said = await tx.execute<Said>(
    sql`select id,who,item,text,lines from sns_talks where chat_id=${chat} and (item::text in (select jsonb_array_elements_text(${JSON.stringify(delivered.map((n) => n.id))}::jsonb)) or not exists(select 1 from chat_turns t where t.chat_id=${chat} and t.usage->'recall'->'payoff'->>'id'=sns_talks.item::text)) order by created_at,id`,
  );
  const bonds: State["bonds"] = new Map();
  const ties = row.plot?.world?.ties ?? [];
  if (r.opening?.tier && ties.length) {
    const { scene } = await standing(tx, r, rows, ties);
    for (const t of scene.ties ?? []) {
      const { stages } = ties.find((x) => x.actor === t.who)!;
      bonds.set(t.who, {
        level: Math.max(
          0,
          stages.findIndex((s) => s.title === t.title),
        ),
        of: stages.length,
        title: t.title,
      });
    }
  }
  const player = r.persona.split("\n")[0].trim() || "당신";
  const sns = {
    title: r.title,
    price: price(),
    people: live.people.length,
    ...unfold(
      live,
      {
        turns: rows.length,
        met: meetings(
          live.people.map((p) => p.name),
          // A prologue may show the whole cast. Only what the reader plays counts.
          ["", ...rows.map((t) => t.answer)],
        ),
        bonds,
        seen: new Set(marks.map((m) => m.item)),
        said: [...said],
        delivered,
      },
      (text) => named(text, player),
    ),
  } satisfies Sns;
  return { sns, r, rows };
}
const open = async (...at: Parameters<typeof look>) => (await look(...at))?.sns;
const fields = sql`work_id as "workId",version,draft,live is not null as live,live is not null and live is distinct from draft as changed`;
const mine = (user: string, work: string) =>
  sql`exists(select 1 from works w where w.id=${work} and w.owner_id=${user})`;

async function handleGET(req: Request) {
  const q = new URL(req.url).searchParams;
  const work = q.get("workId");
  const user = work === null ? await owner(req) : await writer(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const denied = await gatePolicy(user);
  if (denied) return denied;
  const id = z.uuid().safeParse(work ?? q.get("chatId"));
  if (!id.success) return status(400);
  if (work === null) {
    const sns = await database().transaction((tx) => open(tx, user, id.data));
    return sns ? Response.json(sns) : status(404);
  }
  const db = database();
  const [own] = await db.execute<{ ok: boolean }>(
    sql`select ${mine(user, id.data)} as ok`,
  );
  if (!own.ok) return status(404);
  const [now] = await db.execute(
    sql`select ${fields} from sns where work_id=${id.data}`,
  );
  return Response.json(
    now ?? {
      workId: id.data,
      version: 0,
      draft: null,
      live: false,
      changed: false,
    },
  );
}
const target = z.strictObject({
  workId: z.uuid(),
  version: z.int().min(0),
});
const action = z.discriminatedUnion("action", [
  target.extend({ action: z.literal("save"), sheet }),
  target.extend({ action: z.literal("release"), checked: z.literal(true) }),
  target.extend({ action: z.literal("close") }),
]);
async function handlePATCH(req: Request) {
  const body = await req.json().catch(() => null);
  // Only an operator may put words in front of readers.
  const user = await writer(req, body?.action === "release");
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const denied = await gatePolicy(user);
  if (denied) return denied;
  const input = action.safeParse(body);
  if (!input.success)
    return Response.json(
      {
        problems: input.error.issues
          .map((i) => i.path.join(".") + " " + i.message)
          .slice(0, 5),
      },
      { status: 400 },
    );
  const data = input.data;
  return database().transaction(async (tx) => {
    await lock(tx, user);
    const [own] = await tx.execute<{ ok: boolean }>(
      sql`select ${mine(user, data.workId)} as ok`,
    );
    if (!own.ok) return status(404);
    const [now] = await tx.execute<{ version: number; draft: Sheet }>(
      sql`select version,draft from sns where work_id=${data.workId} for update`,
    );
    if ((now?.version ?? 0) !== data.version) return status(409);
    if (data.action === "save") {
      const draft = JSON.stringify(data.sheet);
      const [saved] = await tx.execute(
        sql`insert into sns(work_id,draft) values(${data.workId},${draft}::jsonb)
 on conflict(work_id) do update set draft=excluded.draft,version=sns.version+1,updated_at=now() returning ${fields}`,
      );
      return Response.json(saved);
    }
    if (!now) return status(404);
    if (data.action === "close") {
      const [done] = await tx.execute(
        sql`update sns set live=null,pictures='[]',version=version+1,updated_at=now() where work_id=${data.workId} returning ${fields}`,
      );
      return Response.json(done);
    }
    // A picture of someone else's would be opened to readers with it.
    const pictures = JSON.stringify(picturesOf(now.draft));
    const [stray] = await tx.execute(
      sql`select 1 from jsonb_array_elements_text(${pictures}::jsonb) p where not exists(select 1 from assets a where a.id::text=p and a.owner_id=${user} and a.kind<>'audio') limit 1`,
    );
    if (stray) return status(422);
    const [done] = await tx.execute(
      sql`update sns set live=draft,pictures=${pictures}::jsonb,version=version+1,updated_at=now() where work_id=${data.workId} returning ${fields}`,
    );
    return Response.json(done);
  });
}
const mark = z.strictObject({
  chatId: z.uuid(),
  seen: z.array(z.uuid().toLowerCase()).min(1).max(100),
});
// Reading. Only what is open in this talk counts.
async function handlePUT(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const denied = await gatePolicy(user);
  if (denied) return denied;
  const input = mark.safeParse(await req.json().catch(() => null));
  if (!input.success) return status(400);
  const { chatId, seen } = input.data;
  return database().transaction(async (tx) => {
    await lock(tx, user);
    const now = await open(tx, user, chatId);
    if (!now) return status(404);
    const ids = new Set(now.link.flatMap((t) => t.notes.map((n) => n.id)));
    const keep = seen.filter((id) => ids.has(id));
    if (keep.length)
      await tx.execute(
        sql`insert into sns_marks(chat_id,item) select ${chatId},x::uuid from jsonb_array_elements_text(${JSON.stringify(keep)}::jsonb) x on conflict do nothing`,
      );
    return Response.json(await open(tx, user, chatId));
  });
}

const write = z.strictObject({
  chatId: z.uuid(),
  requestId: z.uuid().toLowerCase(),
  who: z.string().min(1).max(40),
  text: z
    .string()
    .trim()
    .min(1)
    .max(letterLimit)
    .refine((t) => !/[\0\r\n]/.test(t)),
  expectedPrice: z.int().min(0),
});
// An answer in the reader's own words. The price is held first and taken only
// once what came back is kept.
async function handlePOST(req: Request) {
  const profile = await identity(req);
  if (profile instanceof Response) return profile;
  if (!profile) return status(401);
  const user = profile.id;
  const denied = await gatePolicy(user);
  if (denied) return denied;
  const input = write.safeParse(await req.json().catch(() => null));
  if (!input.success) return status(400);
  const { chatId, requestId, who, text, expectedPrice } = input.data;
  if (forbiddenRequest(text))
    return Response.json({ error: "unsupported_request" }, { status: 422 });
  const model = live() ? engines.veil : "mock";
  const db = database();
  const job = await db.transaction(async (tx) => {
    await lock(tx, user);
    const now = await look(tx, user, chatId);
    const talk = now?.sns.link.find((t) => t.name === who);
    if (!now || !talk) return status(404);
    const cost = price();
    if (expectedPrice !== cost) return status(409);
    const account = await wallet(tx, user, verified(profile));
    if (account.available < cost) return status(402);
    if (live()) {
      // A development wallet must never fund paid model calls.
      const [odd] = await tx.execute(
        sql`select 1 from payment_orders where owner_id=${user} and (review_at is not null or (mode='test' and (remaining>0 or state='confirming'))) limit 1`,
      );
      if (odd) return status(409);
      const refused = await gate(tx, user, network(req));
      if (refused) return refused;
    }
    const accepted = await tx.execute(
      sql`insert into generation_logs(owner_id,request_id,model,status,credits) values(${user},${requestId},${model},'pending',${cost}) on conflict do nothing returning request_id`,
    );
    if (!accepted.length) return status(409);
    if (cost)
      await tx.execute(
        sql`update wallets set held=held+${cost} where owner_id=${user}`,
      );
    const known = now.r.opening?.tier
      ? await standing(tx, now.r, now.rows)
      : undefined;
    return {
      talk,
      item: talk.notes.at(-1)!.id,
      hidden: known
        ? guard([...known.prompt.plot.avoid, ...known.scene.hidden])
        : () => false,
      ...letter({
        talk,
        card: known?.cast_data?.find((c) => c.name === who)?.description,
        world: known?.prompt.world && String(known.prompt.world),
        reader: now.r.persona,
        // Only scenes they spoke in. They do not know of the others.
        scenes: now.rows.filter((row) => meetings([who], [row.answer]).size),
        text,
      }),
    };
  });
  if (job instanceof Response) return job;
  const size = job.system.length + job.prompt.length;
  const most = 1200;
  // It goes on when the reader leaves, so what was paid for is there later.
  const signal = AbortSignal.timeout(45000);
  let slot: string | undefined;
  let usage: object | undefined;
  let called = false;
  let lines: string[] = [];
  let busy = false;
  try {
    if (live()) {
      slot = await acquire(model, size + 1024 + most, signal);
      await authorize(user, requestId, "chat", model, size, most);
      called = true;
      const gemini = model.startsWith("gemini-");
      const made = await generateText({
        model: gemini
          ? vertexModel(model)
          : createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY })(model),
        providerOptions: gemini
          ? { vertex: { thinkingConfig: { thinkingLevel: "low" } } }
          : restrain(model, true),
        system: job.system,
        prompt: job.prompt,
        maxOutputTokens: most,
        maxRetries: 0,
        abortSignal: signal,
      });
      usage = made.usage;
      await complete(slot, "ok");
      slot = undefined;
      if (
        made.finishReason !== "length" &&
        !unsafeResponse(made.text, job.secret) &&
        !job.hidden(made.text)
      )
        lines = bubbles(made.text, job.talk);
    } else lines = ["지금 읽었어요.", "“" + text.slice(0, 20) + "”"];
  } catch (e) {
    busy = e instanceof Overload;
    await complete(slot, called ? "error" : "unused");
  }
  return db.transaction(async (tx) => {
    await lock(tx, user);
    const ok = lines.length > 0;
    if (called)
      await recordCost(tx, user, requestId, "chat", model, usage, chatId, ok);
    const [still] = ok
      ? await tx.execute(
          sql`select 1 from chats c,generation_logs g where c.id=${chatId} and c.owner_id=${user} and g.owner_id=${user} and g.request_id=${requestId} and g.status='pending'`,
        )
      : [];
    await settle(
      tx,
      user,
      requestId,
      still ? "complete" : "failed",
      usage ?? {},
    );
    if (!still)
      return Response.json(
        { error: busy ? "overloaded" : "failed" },
        { status: 503 },
      );
    await tx.execute(
      sql`insert into sns_talks(id,chat_id,who,item,text,lines) values(${requestId},${chatId},${who},${job.item},${text},${JSON.stringify(lines)}::jsonb)`,
    );
    await tx.execute(
      sql`insert into sns_marks(chat_id,item) values(${chatId},${job.item}) on conflict do nothing`,
    );
    return Response.json(await open(tx, user, chatId));
  });
}

export const GET = protectedRoute(handleGET);
export const PATCH = protectedRoute(handlePATCH);
export const PUT = protectedRoute(handlePUT);
export const POST = protectedRoute(handlePOST);
