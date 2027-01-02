import {
  forbiddenRequest,
  unsafeResponse,
  maxResponseChars,
} from "../../../lib/chatGuard";
import { stylePool } from "../../../lib/stylePool";
import {
  rankLibrary,
  cooldown,
  similarity,
  fingerprint,
} from "../../../lib/curation";
import { profile as proseProfile } from "../../../lib/prose";
import { paceRelation } from "../../../lib/quality";
import { dialogue, permittedSpeech } from "../../../lib/minds";
import { copies, selectSamples } from "../../../lib/references";
import { direct, acceptable, type Plot } from "../../../lib/plot";
import { pictured, scenery } from "../../../lib/scenery";
import { acquire, complete, Overload } from "../../../lib/traffic";
import { vertexModel } from "../../../lib/vertex";
import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { splitScene, type SceneState } from "../../../lib/sceneState";
import { splitStory, readStory } from "../../../lib/story";
import { scene } from "../../../lib/character";
import { indexFacts } from "../../../lib/recall";
import { wallet, settle, recordCost } from "../../../lib/wallet";
import { deniesWithdrawal, engines, guide } from "../../../lib/generation93";
import { models, first, quote } from "../../../lib/pricing";
import { after } from "next/server";
import { authorize, gate, network } from "../../../lib/guard";
import { identity, verified, database } from "../../../lib/history";
import {
  current,
  values,
  tracked,
  type Detail,
  path,
  room,
  lock,
  messages,
  visible,
} from "../../../lib/rooms";
import { cover, runJob, enqueue } from "../../../lib/hierarchy";
import { activePrompts } from "../../../lib/admin";
import { stylePolicy, activeStyle } from "../../../lib/stylePolicy";
import { judge, judgeStats } from "../../../lib/judge";
import { bonds } from "../../../lib/bonds";
import { affect, diff, type Values } from "../../../lib/stats";
import { abilities, draw, learn, weigh, type Fate } from "../../../lib/fate";
import { play } from "../../../lib/play";
import { guard as secretGuard } from "../../../lib/minds";
import { planRecall, approve, heard } from "../../../lib/foreshadow";
import type { Sheet } from "../../../lib/sns";
import { randomInt, randomUUID } from "node:crypto";
import {
  context,
  type Settings,
  BudgetExceeded,
  outputLimit,
  live,
} from "../../../lib/context";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { streamText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { restrain } from "../../../lib/thinking";
export const runtime = "nodejs";
const status = (code: number) => new Response(null, { status: code });
const input = z
  .object({
    model: models.optional(),
    expectedPrice: z.int().nonnegative().optional(),
    free: z.literal(true).optional(),
    revision: z.int().min(0).max(500).optional(),
    requestId: z.uuid(),
    chatId: z.uuid().optional(),
    expectedHead: z.uuid().nullable().optional(),
    text: z
      .string()
      .trim()
      .min(1)
      .max(2000)
      .refine((t) => !t.includes("\0"))
      .optional(),
    choice: z.int().min(0).max(3).optional(),
    regenerate: z.literal(true).optional(),
  })
  .strict()
  .refine(
    (v) =>
      [v.text, v.regenerate, v.choice].filter((x) => x !== undefined).length ===
        1 &&
      (v.choice === undefined || !!v.expectedHead),
  );
async function handleGET(req: Request) {
  const profile = await identity(req);
  if (profile instanceof Response) return profile;
  if (!profile) return status(401);
  const user = profile.id;
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const trial = live() && !verified(profile);
  const params = new URL(req.url).searchParams;
  const selected = models
    .optional()
    .safeParse(params.get("model") ?? undefined);
  if (!selected.success) return status(400);
  const mode = z
    .enum(["vn", "novel"])
    .safeParse(new URL(req.url).searchParams.get("mode") ?? "novel");
  if (!mode.success) return status(400);
  const id = new URL(req.url).searchParams.get("chatId");
  if (id !== null && !z.uuid().safeParse(id).success) return status(400);
  return database().transaction(async (tx) => {
    const r = await room(tx, user, id ?? undefined);
    if (!r) return status(404);
    const rows = await path(tx, r);
    const model = selected.data ?? preferred(r);
    let progress;
    let spent: { stat: string; delta: number } | undefined;
    let relationRows = rows;
    if (r.opening?.tier) {
      const [frozen] = await tx.execute(
        sql`select prompt::jsonb->'plot' as plan,settings from chat_secrets where chat_id=${r.id}`,
      );
      const scene = direct(
        frozen.plan as Plot,
        r.opening.start,
        rows,
        "",
        undefined,
        r.id,
        undefined,
        tracked(r, frozen.settings as Partial<Settings>),
      );
      spent = scene.coin;
      if (scene.scope)
        relationRows = dialogue(rows, {
          ...scene.scope,
          personal: true,
        }) as typeof rows;
      progress = {
        revision: rows.at(-1)?.free_actions?.length ?? 0,
        receipt: scene.receipt,
        offer: scene.offer,
        participants: scene.participants,
        romance: scene.romance,
        ended: scene.ended,
        world: scene.world,
        endings: scene.endings,
        papers: scene.papers,
        ties: scene.ties,
        lessons: scene.lessons,
        // Where each job takes the reader.
        grounds: Object.fromEntries(
          [...new Set(scene.world?.errands?.map((e) => e.place))].flatMap(
            (place) => {
              const id = pictured(r.visuals, place);
              return place && id ? [[place, id]] : [];
            },
          ),
        ),
        story: scene.story,
        art: scenery(
          r.visuals,
          scene.world?.place,
          await foePicture(
            tx,
            r,
            frozen.plan as Plot,
            scene.world?.challenge?.foe,
          ),
          scene.arrived,
        ),
      };
    }
    const pricing = quote(
      rows,
      model,
      live(),
      r.summary_every,
      r.opening?.tier,
    );
    if (params.get("quote") === "1")
      return Response.json(
        { ...pricing, trial, head: r.head, progress },
        { headers: { "Cache-Control": "no-store" } },
      );
    const turns = await tx.execute(
      sql`select request_id,parent_id from chat_turns where chat_id=${r.id} and owner_id=${user} and status='complete' order by id`,
    );
    return Response.json(
      {
        ...pricing,
        progress,
        trial,
        regeneratePrice: rows.length
          ? quote(
              rows.slice(0, -1),
              model,
              live(),
              r.summary_every,
              r.opening?.tier,
            ).turnPrice
          : null,
        room: visible(r),
        ...(r.story ? { reader: readStory(r, rows, mode.data) } : {}),
        ...(r.opening ? { play: await play(tx, r, rows, spent) } : {}),
        scene: scene(r.visuals, current(r, relationRows).mood, rows),
        relationship: current(r, relationRows),
        activeLore: rows.at(-1)?.active_lore ?? [],
        turns,
        messages: messages(rows.slice(-12)),
        memory: cover(rows).map((b) => ({
          end: rows[b.end - 1].request_id,
          level: b.level,
          fromTurn: b.start,
          toTurn: b.end,
          ...b.value,
        })),
        mode: live() ? "FEVER" : "로컬 모의 응답",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  });
}
// An author may pick the first model of a work without a plot. Everything else
// starts on the cheapest one, and the reader may choose another for any turn.
// A room keeps the work as it was. Only a picture drawn later is taken from the
// edition readers see now.
async function foePicture(
  tx: Parameters<typeof path>[0],
  r: { opening: { workId?: string } | null },
  plan: Plot,
  foe?: string,
) {
  if (!foe) return;
  const own = plan.world?.combat?.foes?.find((f) => f.id === foe)?.assetId;
  if (own || !r.opening?.workId) return own;
  const [now] = await tx.execute<{ id: string | null }>(
    sql`select f->>'assetId' as id from works w join editions e on e.work_id=w.id and e.version=w.published, jsonb_array_elements(e.content->'plot'->'world'->'combat'->'foes') f where w.id=${r.opening.workId}::uuid and f->>'id'=${foe} limit 1`,
  );
  return now?.id ?? undefined;
}
const preferred = (r: { opening: { model?: string; tier?: string } | null }) =>
  (!r.opening?.tier && models.safeParse(r.opening?.model).data) || first;
async function* mock(text: string, facts: string[]) {
  yield "“" + text.slice(0, 40) + "” … ";
  await new Promise((resolve) => setTimeout(resolve, 40));
  yield facts.length
    ? "기억해요. " + facts[0]
    : "막차가 오기 전까지 조금 더 이야기할까요?";
}
async function handlePOST(req: Request) {
  const profile = await identity(req);
  if (profile instanceof Response) return profile;
  if (!profile) return status(401);
  const user = profile.id;
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return status(400);
  const { requestId, chatId, expectedHead, regenerate } = parsed.data;
  if (live() && parsed.data.expectedPrice === undefined) return status(400);
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!parsed.data.free && live() && !apiKey) return status(503);
  const db = database();
  const job = await db.transaction(async (tx) => {
    await lock(tx, user);
    const r = await room(tx, user, chatId);
    if (!r) return status(404);
    if (expectedHead !== undefined && expectedHead !== r.head)
      return status(409);
    const rows = await path(tx, r);
    if (
      r.opening &&
      (
        await tx.execute(
          sql`select 1 from works where id=${r.opening.workId} and (suspended or blocked(owner_id,${user}) or work_hidden(${user},id))`,
        )
      ).length
    )
      return status(403);
    const revision = rows.at(-1)?.free_actions?.length ?? 0;
    if ((parsed.data.revision ?? 0) !== revision) return status(409);
    if (
      parsed.data.free &&
      (!r.opening?.tier ||
        !r.head ||
        expectedHead !== r.head ||
        !parsed.data.text ||
        parsed.data.expectedPrice !== 0 ||
        revision >= 500)
    )
      return status(409);
    const previousLife = regenerate ? rows.at(-1)?.npcDrafts : undefined;
    const previousNPC = regenerate ? rows.at(-1)?.npcPicks : undefined;
    const previousProposal = regenerate ? rows.at(-1)?.proposal : undefined;
    const previousAction = regenerate ? rows.at(-1)?.action_id : undefined;
    const text =
      parsed.data.choice !== undefined
        ? rows.at(-1)?.choices[parsed.data.choice]
        : regenerate
          ? rows.pop()?.question
          : parsed.data.text;
    if (!text) return status(409);
    if ([text, r.persona, r.pinned].some((v) => v && forbiddenRequest(v)))
      return Response.json({ error: "unsupported_request" }, { status: 422 });
    // The choice being answered, and what was shown beside it.
    const tail = rows.at(-1);
    const chosen = tail?.choices.indexOf(text) ?? -1;
    const check = tail?.checks?.[chosen];
    const [secret] =
      r.opening || r.character_id
        ? await tx.execute<import("../../../lib/context").PrivateContext>(
            sql`select prompt,lorebook,events,cast_data,settings from chat_secrets where chat_id=${r.id}`,
          )
        : [];
    const npcCast = secret?.cast_data;
    const tier = r.opening?.tier;
    let curated: Awaited<ReturnType<typeof stylePool>> = {
      genre: "",
      pool: [],
      history: [],
    };
    let frozenPlot: Plot | undefined;
    let scenePlan: ReturnType<typeof direct> | undefined;
    let blocked: string[] = [];
    let samples: Plot["samples"] = [];
    let library: string[] = [];
    if (tier && r.opening) {
      if (!secret) return status(400);
      const {
        plot,
        genre,
        examples = [],
        ...base
      } = JSON.parse(secret.prompt) as {
        plot: Plot;
        genre?: string;
        examples?: string[];
      };
      if (parsed.data.free) {
        const initial = direct(
          plot,
          r.opening.start,
          rows,
          "",
          undefined,
          r.id,
          undefined,
          tracked(r, secret.settings as Partial<Settings>),
        );
        if (initial.ended || !initial.world?.freeCommands?.includes(text))
          return status(409);
        const tail = rows.at(-1)!;
        const commands = [...(tail.free_actions ?? []), text];
        const result = direct(
          plot,
          r.opening.start,
          [...rows.slice(0, -1), { ...tail, free_actions: commands }],
          "",
          undefined,
          r.id,
          undefined,
          tracked(r, secret.settings as Partial<Settings>),
        );
        if (!result.world || result.freeApplied !== commands.length)
          return status(409);
        if (req.signal.aborted) return status(409);
        const done = await tx.execute(
          sql`update chat_turns set usage=jsonb_set(usage,'{freeActions}',${JSON.stringify(commands)}::jsonb) where chat_id=${r.id} and owner_id=${user} and request_id=${r.head} and status='complete' and coalesce(jsonb_array_length(usage->'freeActions'),0)=${revision} and not exists(select 1 from chat_turns where chat_id=${r.id} and status='pending' and created_at>now()-interval '2 minutes') returning id`,
        );
        return done.length
          ? Response.json({ credits: 0, revision: commands.length })
          : status(409);
      }
      curated = await stylePool(tx, r, rows, genre);
      samples = [...plot.samples, ...examples.map((text) => ({ text }))];
      library = [
        ...samples.map((s) => s.text),
        ...plot.scenes.flatMap((s) => [s.passage ?? "", s.fallback ?? ""]),
      ];
      frozenPlot = plot;
      scenePlan = direct(
        plot,
        r.opening.start,
        rows,
        text,
        previousAction,
        r.id,
        undefined,
        tracked(r, secret.settings as Partial<Settings>),
        activeStyle(curated.genre),
      );
      if (scenePlan.ended)
        return Response.json({ error: "ended" }, { status: 409 });
      // A command that cannot be done costs nothing and leaves no turn.
      if (!regenerate && scenePlan.action?.status === "blocked")
        return Response.json({ error: "blocked" }, { status: 409 });
      if (scenePlan.scope) {
        const actor = secret.cast_data.find(
          (a) => a.name === scenePlan.current.speaker,
        );
        if (!actor) return status(422);
        const lead = scenePlan.ensemble
          ? {
              name: actor.name,
              description: scenePlan.ensemble.find(
                (v) => v.name === actor.name,
              )!.style,
            }
          : actor;
        secret.cast_data = [lead];
        // Someone who speaks for themselves does not read the others' settings.
        Object.assign(base, { lead, mains: undefined });
      }
      secret.prompt = JSON.stringify({ ...base, examples: [] });
      blocked = [...plot.avoid, ...scenePlan.hidden];
    }
    const selected = parsed.data.model ?? preferred(r);
    const model = live() ? engines[selected] : "mock";
    const parent = rows.at(-1)?.request_id ?? null;
    await tx.execute(
      sql`update chat_turns set status='aborted' where chat_id=${r.id} and status='pending' and created_at<=now()-interval '2 minutes'`,
    );
    if (
      (
        await tx.execute(
          sql`select 1 from chat_turns where chat_id=${r.id} and status='pending'`,
        )
      ).length
    )
      return status(409);
    const account = await wallet(tx, user, verified(profile));
    const price = quote(
      rows,
      selected,
      live(),
      r.summary_every,
      r.opening?.tier,
    ).turnPrice;
    if (
      parsed.data.expectedPrice !== undefined &&
      parsed.data.expectedPrice !== price
    )
      return status(409);
    if (live()) {
      // A development wallet must never fund paid model calls after a mode switch.
      if (
        (
          await tx.execute(
            sql`select 1 from payment_orders where owner_id=${user} and (review_at is not null or (mode='test' and (remaining>0 or state='confirming'))) limit 1`,
          )
        ).length
      )
        return status(409);
      if (
        (
          await tx.execute(
            sql`select 1 from generation_logs where owner_id=${user} and request_id=${requestId}`,
          )
        ).length
      )
        return status(429);
      if (account.available < price) return status(402);
      const denied = await gate(tx, user, network(req));
      if (denied) return denied;
    }
    if (account.available < price) return status(402);
    const accepted =
      await tx.execute(sql`insert into generation_logs(owner_id,request_id,model,status,credits)
 select ${user},${requestId},${model},'pending',${price} where
 (select count(*) from generation_logs where owner_id=${user} and created_at>now()-interval '24 hours')<100
 on conflict do nothing returning request_id`);
    if (!accepted.length) return status(429);
    if (price)
      await tx.execute(
        sql`update wallets set held=held+${price} where owner_id=${user}`,
      );
    await tx.execute(
      sql`insert into chat_turns(owner_id,summary_every,chat_id,request_id,parent_id,question,model) values(${user},${r.summary_every},${r.id},${requestId},${parent},${text},${live() ? selected : "mock"})`,
    );
    return {
      r,
      rows,
      text,
      secret,
      price,
      selected,
      model,
      scenePlan,
      frozenPlot,
      linkSheet:
        scenePlan && r.opening && !r.opening.preview
          ? (
              await tx.execute<{ live: Sheet }>(
                sql`select live from sns where work_id=${r.opening.workId} and live is not null and live->'link' @> '[{"recall":{}}]'::jsonb`,
              )
            )[0]?.live
          : undefined,
      curated,
      previousAction,
      fated: check && tail ? { check, chosen, turn: tail.request_id } : null,
      npcCast,
      previousLife,
      previousNPC,
      previousProposal,
      blocked,
      samples,
      library,
    };
  });
  if (job instanceof Response) return job;
  const { r, rows, text, model, selected } = job;
  let scenePlan = job.scenePlan;

  let choices: string[] = [];
  let sceneState: SceneState | undefined;
  const abort = new AbortController();
  const signal = AbortSignal.any([
    req.signal,
    abort.signal,
    AbortSignal.timeout(90000),
  ]);
  const { version: promptVersion, rules } = await activePrompts();
  const version = activeStyle(job.curated.genre);
  const usage: Record<string, unknown> = {
    parentCount: rows.at(-1)?.free_actions?.length ?? 0,
    promptVersion,
    tier: r.opening?.tier,

    trial: live() && !verified(profile),
  };
  let recall: import("../../../lib/foreshadow").Recall | undefined;
  let chatStarted = false;

  let relationSlot: string | undefined, chatSlot: string | undefined;
  async function permit(
    stage: "chat" | "relationship",
    m: string,
    n: number,
    out: number,
  ) {
    const ticket = await acquire(m, n + 1024 + out, signal);
    try {
      signal.throwIfAborted();
      await authorize(user, requestId, stage, m, n, out);
      return ticket;
    } catch (err) {
      await complete(ticket, "unused");
      throw err;
    }
  }
  let prepared: Awaited<ReturnType<typeof context>> | undefined;
  let stats = values(r, rows);
  let detail: Detail | null = null;
  let fate: Fate | null = null;
  // What uncertain choices can be weighed against, as it stands now.
  const skills = (now: Values) => {
    const s = job.secret?.settings?.stats
      ? (job.secret.settings as Settings)
      : null;
    if (!r.story || !s || !(s.dice || s.stats.some((x) => x.check))) return [];
    const rules = job.frozenPlot?.world?.growth?.stats;
    return abilities(
      s.stats,
      now,
      scenePlan?.world?.growth?.stats.map((x) => ({
        id: x.id,
        value: x.value + (fate?.ability === x.id ? fate.gain : 0),
        max: rules?.find((y) => y.id === x.id)?.max,
      })),
    );
  };
  const valid = (answer: string) =>
    (!scenePlan?.scope || permittedSpeech(answer, scenePlan.scope)) &&
    acceptable(answer, rows.at(-1)?.answer, job.blocked) &&
    !copies(answer, job.library);
  try {
    const lead = job.secret?.cast_data[0];
    const settings = job.secret?.settings?.stats
      ? (job.secret.settings as Settings)
      : null;
    const personal = dialogue(rows, scenePlan?.judgeScope);
    const privateInput = scenePlan?.judgeScope?.denied(text)
      ? "[비공개]"
      : text;
    const sceneGoal = job.curated.pool.length
      ? scenePlan?.current.goal
      : undefined;
    const eventRequest =
      !regenerate && scenePlan?.eventRequest
        ? {
            ...scenePlan.eventRequest,
            npcLife: scenePlan.eventRequest.npcLife && {
              ...scenePlan.eventRequest.npcLife,
              bible: job.frozenPlot?.bible.slice(0, 600),
              actors: scenePlan.eventRequest.npcLife.actors.map((a) => ({
                ...a,
                character: job.npcCast
                  ?.find((c) => c.name === a.actor)
                  ?.description.slice(0, 500),
              })),
            },
            setting: String(JSON.parse(job.secret!.prompt).world ?? "").slice(
              0,
              1400,
            ),
            goal: scenePlan.current.goal,
          }
        : undefined;
    const actions = regenerate ? [] : (scenePlan?.actions ?? []);
    const denied = scenePlan?.judgeScope?.denied;
    const who = scenePlan?.current.speaker;
    const level = scenePlan?.ties?.find((t) => t.who === who)?.title;
    const stage =
      job.frozenPlot?.world?.ties
        ?.find((t) => t.actor === who)
        ?.stages.findIndex((s) => s.title === level) ?? 0;
    const eligibleRecall =
      job.linkSheet &&
      scenePlan &&
      who &&
      !scenePlan.ensemble?.some((a) => a.name !== who) &&
      !scenePlan.scope?.people?.some((n) => n !== who) &&
      privateInput === text
        ? planRecall(
            job.linkSheet,
            rows,
            who,
            scenePlan.current.id,
            text,
            Math.max(0, stage),
            secretGuard(job.blocked),
          )
        : undefined;
    const inquiry = eligibleRecall?.inquiry;
    const measured =
      settings &&
      lead &&
      (!scenePlan || settings.stats.length || settings.emotions.length);
    if (job.fated)
      fate = draw(
        r.id,
        job.fated.turn,
        job.fated.chosen,
        job.fated.check,
        skills(values(r, rows)),
      );
    const decision = measured
      ? await judgeStats(
          r,
          personal,
          privateInput,
          lead,
          settings,
          signal,
          async (m, n) => {
            relationSlot = await permit("relationship", m, n, 1024);
          },
          rules.relationship,
          scenePlan && { actions, denied, sceneGoal, eventRequest, inquiry },
          values(r, rows),
          fate,
        )
      : await judge(
          lead
            ? { ...r, character_card: lead.name + "\n" + lead.description }
            : r,
          personal,
          privateInput,
          signal,
          async (m, n) => {
            relationSlot = await permit("relationship", m, n, 512);
          },
          rules.relationship,
          actions,
          denied,
          sceneGoal,
          eventRequest,
          inquiry,
        );
    await complete(
      relationSlot,
      decision.log.source === "fallback" ? "error" : "ok",
    );
    relationSlot = undefined;
    const dice = settings?.dice
      ? randomInt(settings.dice.min, settings.dice.max + 1)
      : null;
    if ("values" in decision) stats = decision.values;
    usage.judgment = decision.log;
    if (job.frozenPlot?.quality?.maxStep !== undefined) {
      const felt = bonds(settings?.stats);
      stats = felt.pace(values(r, rows), stats, job.frozenPlot.quality.maxStep);
      decision.relationship =
        lead && felt.has(lead.name)
          ? felt.read(lead.name, decision.relationship, stats)
          : paceRelation(
              current(r, personal),
              decision.relationship,
              job.frozenPlot.quality.maxStep,
            );
    }
    if (
      scenePlan?.paceLocked &&
      !scenePlan.scriptedLove &&
      /연인|교제|사귀|재회|약혼|결혼|부부|애인|커플|연애|dating/i.test(
        decision.relationship.status,
      )
    ) {
      const previous = current(r, personal);
      decision.relationship = {
        ...decision.relationship,
        status: previous.status,
      };
    }
    const actionId = regenerate ? job.previousAction : decision.actionId;
    if (
      job.frozenPlot &&
      r.opening &&
      (job.frozenPlot.world?.actors.some((a) => a.npcMode === "AI 자율") ||
        job.frozenPlot.world?.npcGoals?.length ||
        job.frozenPlot.world?.autonomy?.length ||
        scenePlan?.story ||
        scenePlan?.scope?.people ||
        actionId)
    ) {
      scenePlan = direct(
        job.frozenPlot,
        r.opening.start,
        rows,
        text,
        actionId,
        r.id,
        decision.relationship,
        tracked(r, settings),
        activeStyle(job.curated.genre),
        regenerate
          ? job.previousProposal
          : "proposal" in decision
            ? decision.proposal
            : undefined,
        regenerate
          ? job.previousNPC
          : "npcPicks" in decision
            ? decision.npcPicks
            : undefined,
        regenerate
          ? job.previousLife
          : "npcDrafts" in decision
            ? decision.npcDrafts
            : undefined,
      );
      if (actionId && scenePlan.action) usage.actionId = actionId;
      if (scenePlan.story?.free && job.secret) job.secret.events = [];
    }
    // When the world moved money or gave a present, its sum replaces the
    // judge's guess.
    for (const known of [scenePlan?.coin, scenePlan?.heart])
      if (settings && known)
        stats = affect(
          settings.stats,
          { ...stats, [known.stat]: values(r, rows)[known.stat] },
          [{ stat: known.stat, delta: known.delta }],
        );
    if (fate && settings)
      stats = learn(settings.stats, values(r, rows), stats, fate);
    // A relationship model cannot independently unlock a gated romance.
    if (scenePlan && scenePlan.scriptedLove) {
      const partner = scenePlan.romance?.find(
        (x) => x.who === scenePlan!.current.speaker,
      );
      const status =
        partner?.state === "dating"
          ? "연인"
          : partner?.state === "ex"
            ? "이별"
            : r.initial_relation.status;
      decision.relationship = {
        ...decision.relationship,
        status:
          partner?.secret &&
          scenePlan.ensemble &&
          !scenePlan.ensemble.every((v) =>
            scenePlan!.loveAudit
              ?.find((x) => x.who === partner.who)
              ?.known.includes(v.name),
          )
            ? r.initial_relation.status
            : status,
      };
    }
    if (
      scenePlan &&
      eligibleRecall &&
      scenePlan.current.speaker === who &&
      !scenePlan.ensemble?.some((a) => a.name !== who) &&
      !scenePlan.scope?.people?.some((n) => n !== who) &&
      !scenePlan.scope?.denied(text) &&
      (!eligibleRecall.note ||
        eligibleRecall.note.recall.scene === scenePlan.current.id)
    ) {
      const blocked = secretGuard([
        ...job.frozenPlot!.avoid,
        ...scenePlan.hidden,
      ]);
      if (
        !blocked(text) &&
        !eligibleRecall.note?.lines.some(blocked) &&
        !blocked(eligibleRecall.source?.question ?? "")
      ) {
        recall = approve(
          eligibleRecall,
          text,
          decision.recall,
          !live() || process.env.RELATION_MODE === "rules",
          randomUUID(),
        );
        if (recall?.payoff?.channel === "행동")
          scenePlan.prompt = JSON.stringify({
            ...JSON.parse(scenePlan.prompt),
            이번장면에_자연스럽게_반영할_행동: recall.payoff.lines,
          });
      }
    }
    const visibleRows = scenePlan?.scope
      ? dialogue(rows, scenePlan.scope)
      : rows;
    const visibleText = scenePlan?.scope?.denied(text) ? "[비공개]" : text;
    if (scenePlan) job.blocked = [...job.frozenPlot.avoid, ...scenePlan.hidden];
    const recent = visibleRows
      .slice(-2)
      .flatMap((row) => [row.question, row.answer])
      .join("\n");
    const policy =
      version !== 55
        ? undefined
        : stylePolicy(
            job.curated.genre,
            scenePlan?.current.tension ?? decision.cues?.tension?.[0],
          );
    const eligible = scenePlan
      ? rankLibrary(
          job.curated.pool,
          scenePlan.current,
          decision.relationship,
          visibleText,
          recent,
          decision.cues,
          policy,
        )
      : [];
    const slots = new Map(
      eligible.map((x) => [
        x.text,
        version === 65 && x.turnMatch ? "turn" : x.slot,
      ]),
    );
    const candidates = [...job.samples, ...eligible];
    const references = scenePlan
      ? selectSamples(
          candidates.filter((s) => !scenePlan.scope?.denied(s.text)),
          scenePlan.current,
          decision.relationship,
          visibleText,
          recent,
          job.blocked,
          cooldown(job.curated.pool, job.curated.history),
          (a, b) => similarity(a, b) >= 0.85,
          slots,
          policy,
        )
      : [];
    prepared = await context(
      r,
      visibleRows,
      visibleText,
      decision.relationship,
      signal,
      job.secret,
      engines[selected],
      [guide(selected, rows), rules.chat, r.story ? rules.story : ""]
        .filter(Boolean)
        .join("\n"),
      scenePlan && policy
        ? scenePlan.prompt + "\n" + policy.guide
        : scenePlan?.prompt,
      scenePlan?.keys,
      references,
      scenePlan?.scope,
      slots,
      version,
      {
        values: stats,
        profile: selected,
        priorTurns: rows.length,
        dice,
        fate,
        skills: skills(stats).map((a) => a.name),
      },
    );
    if (scenePlan) usage.styleVersion = version;
    if (settings) {
      let before = values(r, rows);
      // What was bought between two answers was seen when it was bought.
      if (scenePlan?.coin?.settled)
        before = affect(settings.stats, before, [
          { stat: scenePlan.coin.stat, delta: scenePlan.coin.settled },
        ]);
      const { event, lore } = prepared.data;
      // An event stays in view for a few turns but moves the stats only once.
      if (event && !rows.some((row) => row.detail?.event?.key === event.key))
        stats = affect(settings.stats, stats, event.effects ?? []);
      stats = affect(settings.stats, stats, scenePlan?.gains ?? []);
      detail = {
        mood: decision.relationship.mood,
        lore: prepared.used(lore),
        event: event ? prepared.used([event])[0] : null,
        dice,
        changes: diff(settings.stats, before, stats),
      };
    }
    usage.profile = selected;
    usage.prompt = prepared.metrics;
    if (scenePlan) {
      // context drops examples from the tail before reducing other prompt blocks.
      const sent = references.slice(0, prepared.metrics.referenceCount);
      job.library.push(...sent);
      usage.styleSlots = sent.map((v) => slots.get(v) ?? "style");
      usage.styleKeys = sent.map(fingerprint);
      usage.styleSamples = job.curated.pool
        .filter((e) => sent.includes(e.draft.sample.text))
        .map(({ id, revision }) => ({ id, revision }));
    }
    if (live())
      chatSlot = await permit(
        "chat",
        engines[selected],
        prepared.metrics.tokens,
        outputLimit(!!scenePlan, model),
      );
  } catch (err) {
    await complete(relationSlot, req.signal.aborted ? "cancel" : "error");
    await finish(signal.aborted ? "aborted" : "failed", null);
    if (err instanceof Overload)
      return Response.json(
        { error: "overloaded" },
        { status: 503, headers: { "Retry-After": "30" } },
      );
    return status(err instanceof BudgetExceeded ? 413 : 503);
  }
  const { system, messages: prompt, data } = prepared;
  async function finish(state: string, answer: string | null) {
    return db.transaction(async (tx) => {
      await lock(tx, user);
      const current = await room(tx, user, r.id);
      const decision = usage.judgment as
        { model?: string; usage?: unknown } | undefined;
      if (decision?.model)
        await recordCost(
          tx,
          user,
          requestId,
          "relationship",
          decision.model,
          decision.usage,
          r.id,
          decision.usage !== undefined,
        );
      if (chatStarted)
        await recordCost(
          tx,
          user,
          requestId,
          "chat",
          model!,
          usage,
          r.id,
          state === "complete",
        );
      if (
        !current ||
        signal.aborted ||
        !(
          await tx.execute(
            sql`select 1 from generation_logs where owner_id=${user} and request_id=${requestId} and status='pending' and created_at>now()-interval '2 minutes'`,
          )
        ).length
      ) {
        state = "aborted";
        answer = null;
      }
      const savedRecall =
        state === "complete" &&
        answer &&
        recall &&
        (recall.payoff || (recall.seed && heard(answer, recall.seed.who)))
          ? recall
          : undefined;
      const done = await tx.execute(
        sql`update chat_turns set status=${state},choices=${JSON.stringify(state === "complete" ? choices : [])}::jsonb,answer=${answer},
 relation=${state === "complete" ? JSON.stringify(prepared!.data.relationship) : null}::jsonb,
 active_lore=${JSON.stringify(state === "complete" ? (r.opening ? [] : (prepared?.data.lore.map((e) => e.key) ?? [])) : [])}::jsonb,usage=${JSON.stringify({ ...usage, recall: savedRecall, sceneState: state === "complete" ? sceneState : undefined, npcDrafts: state === "complete" ? scenePlan?.npcDrafts : undefined, npcPicks: state === "complete" ? scenePlan?.npcPicks : undefined, proposal: state === "complete" ? scenePlan?.proposal : undefined })}::jsonb,
 stats=${state === "complete" && detail ? JSON.stringify(stats) : null}::jsonb,detail=${state === "complete" && detail ? JSON.stringify(detail) : null}::jsonb where owner_id=${user} and request_id=${requestId} and chat_id=${r.id} and status='pending' returning id`,
      );
      if (!current || !done.length) state = "aborted";
      const settled = await settle(tx, user, requestId, state, usage);
      if (!settled && state === "complete") throw Error("Missing reservation");
      if (state !== "complete") return false;
      await tx.execute(
        sql`update chats set head=${requestId} where id=${r.id} and owner_id=${user}`,
      );
      // Include the newly completed answer at its own boundary, not one turn later.
      rows.push({
        request_id: requestId,
        parent_id: rows.at(-1)?.request_id ?? null,
        question: text,
        answer: answer!,
        levels: {},
        choices,
        summary_every: r.summary_every,
        relation: prepared!.data.relationship,
        stats: detail ? stats : null,
        detail,
        action_id: usage.actionId as number | undefined,
        active_lore: r.opening ? [] : prepared!.data.lore.map((e) => e.key),
      });
      await enqueue(tx, r.id, rows);
      return true;
    });
  }
  let saved = false;
  after(async () => {
    if (!saved) return;
    if (process.env.MEMORY_INLINE !== "off") {
      for (let i = 0; i < 3; i++) {
        if ((await runJob(r.id)) === "idle") break;
      }
    }
    try {
      await indexFacts(r.id, rows);
    } catch {
      // Best effort: an unavailable local model must not fail a completed turn.
      // A later successful response picks up unindexed facts.
    }
  });
  const stream = new ReadableStream({
    start(controller) {
      void (async () => {
        try {
          let failed = false;
          chatStarted = live();
          const generated = chatStarted
            ? streamText({
                model: model.startsWith("gemini-")
                  ? vertexModel(model)
                  : createAnthropic({ apiKey })(model),
                providerOptions: model.startsWith("gemini-")
                  ? { vertex: { thinkingConfig: { thinkingLevel: "low" } } }
                  : restrain(model, true),
                system: model.startsWith("gemini-")
                  ? system.map((m) => m.content).join("\n\n")
                  : system,
                messages: prompt,
                maxOutputTokens: outputLimit(!!scenePlan, model),
                maxRetries: 0,
                abortSignal: signal,
                onError: () => {
                  failed = true;
                },
                onFinish: (event) => {
                  if (event.finishReason === "length")
                    usage.outputTruncated = true;
                  Object.assign(usage, event.usage, {
                    cacheRead:
                      event.usage.inputTokenDetails?.cacheReadTokens ?? 0,
                    cacheWrite:
                      event.usage.inputTokenDetails?.cacheWriteTokens ?? 0,
                  });
                },
              }).textStream
            : scenePlan?.ensemble
              ? [
                  [
                    scenePlan.current.speaker,
                    ...scenePlan.ensemble
                      .map((v) => v.name)
                      .filter((n) => n !== scenePlan.current.speaker),
                  ]
                    .map(
                      (name, i) =>
                        "[대사|" +
                        name +
                        "] " +
                        (i ? "듣고 있어요." : "잠시만요.") +
                        " (" +
                        (rows.length + 1) +
                        ")",
                    )
                    .join("\n"),
                ]
              : scenePlan
                ? [
                    `창밖의 불빛이 흔들렸다. (${rows.length + 1})\n[대사|${scenePlan.current.speaker}] 잠시만요.` +
                      skills(stats)
                        .slice(0, 2)
                        .map(
                          (a, i) =>
                            `\n[선택|${a.name}|${["일반", "초급"][i]}] ${["끝까지 맞서 따진다.", "조용히 살펴본다."][i]}`,
                        )
                        .concat("\n[선택] 물러선다.")
                        .filter((_, i, all) => all.length > 1)
                        .join(""),
                  ]
                : r.story
                  ? [
                      "바람이 창문을 흔들었다.\n[대사|" +
                        r.character_card.split("\n")[0] +
                        "] 조금 더 이야기할까요?\n[독백|" +
                        r.character_card.split("\n")[0] +
                        "] 시간이 멈추면 좋을 텐데.\n[선택] 이야기를 계속한다.\n[선택] 창문을 연다.",
                    ]
                  : mock(text, [
                      ...data.lore.map((e) => e.content),
                      ...data.facts,
                    ]);
          let answer = "";
          for await (const chunk of generated) {
            signal.throwIfAborted();
            if (answer.length + chunk.length > maxResponseChars)
              throw Error("Response limit");
            answer += chunk;
          }
          signal.throwIfAborted();
          if (failed || !answer.trim()) throw Error();
          await complete(chatSlot, "ok");
          chatSlot = undefined;
          if (r.story) {
            const parsedScene = splitScene(answer, scenePlan?.scope);
            answer = parsedScene.answer;
            sceneState = parsedScene.state;
          }
          // A rejected generation releases the hold without a second model call.
          if (
            usage.outputTruncated ||
            deniesWithdrawal(selected, answer) ||
            unsafeResponse(
              answer,
              system.map((s) => s.content),
            )
          ) {
            usage.qualityFailure = usage.outputTruncated
              ? "truncated"
              : "policy";
            throw Error("quality");
          }
          if (scenePlan) {
            usage.prose = {
              version: version === 65 ? "1.2" : version === 57 ? "1.1" : "1.0",
              ...proseProfile(answer, version),
            };
            const reason = scenePlan.qualityCheck(answer);
            if (reason || usage.outputTruncated || !valid(answer)) {
              usage.qualityFailure =
                reason ?? (usage.outputTruncated ? "truncated" : "policy");
              throw Error("quality");
            }
          }
          if (r.story) {
            const told = splitStory(answer);
            ({ answer, choices } = told);
            const known = told.marks && skills(stats);
            const checks = told.marks?.map((m) => weigh(m, known!));
            if (checks?.some(Boolean) && !scenePlan?.finalTurn)
              usage.checks = checks;
          }
          if (fate) usage.fate = fate;
          if (scenePlan?.finalTurn) choices = [];

          saved = await finish("complete", answer);
          if (!saved) throw Error();
          if (sceneState) {
            console.info("scene_snapshot", {
              partial: sceneState.partial,
              people: sceneState.data.인원.length,
              props: sceneState.data.소품.length,
              compact: !!prepared?.metrics.compact,
              turn: rows.length,
            });
          }
          controller.enqueue(
            new TextEncoder().encode(
              [answer, ...choices.map((c) => "[선택] " + c)].join("\n"),
            ),
          );
          controller.close();
        } catch {
          console.warn("generation_failure", {
            stage: usage.qualityFailure ?? (chatSlot ? "provider" : "save"),
            partial: sceneState?.partial,
          });
          await complete(
            chatSlot,
            req.signal.aborted || abort.signal.aborted ? "cancel" : "error",
          );
          try {
            if (!saved)
              await finish(signal.aborted ? "aborted" : "failed", null);
          } finally {
            controller.error(Error("Generation failed"));
          }
        }
      })().catch(() => controller.error(Error("Persistence failed")));
    },
    cancel() {
      abort.abort();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Turn-Credits": String(job.price),
      "X-Chat-Id": r.id,
      "X-Turn-Id": requestId,
      // Known before the words are, so the card can be turned meanwhile.
      ...(fate ? { "X-Fate": encodeURIComponent(JSON.stringify(fate)) } : {}),
    },
  });
}

export const GET = protectedRoute(handleGET);
export const POST = protectedRoute(handlePOST);
