import { paceRelation } from "../../../lib/quality";
import { dialogue, permittedSpeech } from "../../../lib/minds";
import { copies, selectSamples } from "../../../lib/references";
import { direct, acceptable, routeModel, type Plot } from "../../../lib/plot";
import { vertexPricing } from "../../../lib/vertex";
import { acquire, complete, Overload } from "../../../lib/traffic";
import { vertexModel } from "../../../lib/vertex";
import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { splitStory, readStory } from "../../../lib/story";
import { scene } from "../../../lib/character";
import { indexFacts } from "../../../lib/recall";
import { wallet, settle, recordCost } from "../../../lib/wallet";
import { models, defaultModel, quote } from "../../../lib/pricing";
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
import { judge, judgeStats } from "../../../lib/judge";
import { bonds } from "../../../lib/bonds";
import { affect, diff } from "../../../lib/stats";
import { play } from "../../../lib/play";
import { randomInt } from "node:crypto";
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
export const runtime = "nodejs";
const status = (code: number) => new Response(null, { status: code });
const input = z
  .object({
    model: models.optional(),
    expectedPrice: z.int().nonnegative().optional(),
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
    .safeParse(params.get("model") ?? (trial ? "claude-haiku-5-5" : undefined));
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
      if (scene.scope)
        relationRows = dialogue(rows, {
          ...scene.scope,
          personal: true,
        }) as typeof rows;
      progress = {
        participants: scene.participants,
        romance: scene.romance,
        ended: scene.ended,
        world: scene.world,
        story: scene.story,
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
        ...(r.opening ? { play: await play(tx, r, rows) } : {}),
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
        mode: live() ? "Claude" : "로컬 모의 응답",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  });
}
// The author picks the first model. A reader may still choose another one.
const preferred = (r: { opening: { model?: string } | null }) =>
  models.safeParse(r.opening?.model).data ?? defaultModel();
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
  const requested =
    parsed.data.model ??
    (live() && !verified(profile) ? "claude-haiku-5-5" : undefined);
  if (live() && parsed.data.expectedPrice === undefined) return status(400);
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (live() && !apiKey) return status(503);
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
    const previousAction = regenerate ? rows.at(-1)?.action_id : undefined;
    const text =
      parsed.data.choice !== undefined
        ? rows.at(-1)?.choices[parsed.data.choice]
        : regenerate
          ? rows.pop()?.question
          : parsed.data.text;
    if (!text) return status(409);
    const [secret] =
      r.opening || r.character_id
        ? await tx.execute<import("../../../lib/context").PrivateContext>(
            sql`select prompt,lorebook,events,cast_data,settings from chat_secrets where chat_id=${r.id}`,
          )
        : [];
    const tier = r.opening?.tier;
    let frozenPlot: Plot | undefined;
    let scenePlan: ReturnType<typeof direct> | undefined;
    let blocked: string[] = [];
    let samples: Plot["samples"] = [];
    let library: string[] = [];
    if (tier && r.opening) {
      if (!secret || parsed.data.model) return status(400);
      const {
        plot,
        examples = [],
        ...base
      } = JSON.parse(secret.prompt) as { plot: Plot; examples?: string[] };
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
        Object.assign(base, { lead });
      }
      secret.prompt = JSON.stringify({ ...base, examples: [] });
      blocked = [...plot.avoid, ...scenePlan.hidden];
    }
    const selected =
      tier && scenePlan
        ? routeModel(
            tier,
            scenePlan.current.important,
            !verified(profile),
            !!vertexPricing("gemini-3.8-flash"),
          )
        : (requested ?? preferred(r));
    const model = live() ? selected : "mock";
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
      if (verified(profile) && account.available < price) return status(402);
      const denied = await gate(
        tx,
        user,
        network(req),
        model,
        verified(profile),
        profile.created_at,
      );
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
      sql`insert into chat_turns(owner_id,summary_every,chat_id,request_id,parent_id,question,model) values(${user},${r.summary_every},${r.id},${requestId},${parent},${text},${model})`,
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
      previousAction,
      blocked,
      samples,
      library,
    };
  });
  if (job instanceof Response) return job;
  const { r, rows, text, model, selected } = job;
  let scenePlan = job.scenePlan;

  let choices: string[] = [];
  const abort = new AbortController();
  const signal = AbortSignal.any([
    req.signal,
    abort.signal,
    AbortSignal.timeout(90000),
  ]);
  const { version, rules } = await activePrompts();
  const usage: Record<string, unknown> = {
    promptVersion: version,
    tier: r.opening?.tier,

    trial: live() && !verified(profile),
  };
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
    const actions = regenerate ? [] : (scenePlan?.actions ?? []);
    const denied = scenePlan?.judgeScope?.denied;
    const measured =
      settings &&
      lead &&
      (!scenePlan || settings.stats.length || settings.emotions.length);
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
          scenePlan && { actions, denied },
          values(r, rows),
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
    const actionId = regenerate ? job.previousAction : decision.actionId;
    if (
      job.frozenPlot &&
      r.opening &&
      (scenePlan?.story || scenePlan?.scope?.people || actionId)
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
      );
      if (actionId && scenePlan.action) usage.actionId = actionId;
      if (scenePlan.story?.free && job.secret) job.secret.events = [];
    }
    // A relationship model cannot independently unlock a gated romance.
    if (
      scenePlan &&
      job.frozenPlot?.romance?.some(
        (x) =>
          "minTurns" in x && x.minTurns && x.who === scenePlan!.current.speaker,
      )
    ) {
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
    const visibleRows = scenePlan?.scope
      ? dialogue(rows, scenePlan.scope)
      : rows;
    const visibleText = scenePlan?.scope?.denied(text) ? "[비공개]" : text;
    if (scenePlan) job.blocked = [...job.frozenPlot.avoid, ...scenePlan.hidden];
    const references = scenePlan
      ? selectSamples(
          scenePlan.scope
            ? job.samples.filter((s) => !scenePlan.scope.denied(s.text))
            : job.samples,
          scenePlan.current,
          decision.relationship,
          visibleText,
          visibleRows
            .slice(-2)
            .flatMap((r) => [r.question, r.answer])
            .join(" "),
          job.blocked,
        )
      : [];
    prepared = await context(
      r,
      visibleRows,
      visibleText,
      decision.relationship,
      signal,
      job.secret,
      selected,
      [rules.chat, r.story ? rules.story : ""].filter(Boolean).join("\n"),
      scenePlan?.prompt,
      scenePlan?.keys,
      references,
      scenePlan?.scope,
      { values: stats, dice },
    );
    if (settings) {
      const before = values(r, rows);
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
    usage.prompt = prepared.metrics;
    if (live())
      chatSlot = await permit(
        "chat",
        selected,
        prepared.metrics.tokens,
        outputLimit(),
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
      const done = await tx.execute(
        sql`update chat_turns set status=${state},choices=${JSON.stringify(state === "complete" ? choices : [])}::jsonb,answer=${answer},
 relation=${state === "complete" ? JSON.stringify(prepared!.data.relationship) : null}::jsonb,
 active_lore=${JSON.stringify(state === "complete" ? (r.opening ? [] : (prepared?.data.lore.map((e) => e.key) ?? [])) : [])}::jsonb,usage=${JSON.stringify(usage)}::jsonb,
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
                system: model.startsWith("gemini-")
                  ? system.map((m) => m.content).join("\n\n")
                  : system,
                messages: prompt,
                maxOutputTokens: outputLimit(),
                maxRetries: 0,
                abortSignal: signal,
                onError: () => {
                  failed = true;
                },
                onFinish: (event) => {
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
                    `창밖의 불빛이 흔들렸다. (${rows.length + 1})\n[대사|${scenePlan.current.speaker}] 잠시만요.`,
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
            answer += chunk;
            if (!scenePlan) controller.enqueue(new TextEncoder().encode(chunk));
          }
          signal.throwIfAborted();
          if (failed || !answer.trim()) throw Error();
          await complete(chatSlot, "ok");
          chatSlot = undefined;
          // A rejected generation releases the hold without a second model call.
          if (scenePlan) {
            const reason = scenePlan.qualityCheck(answer);
            if (reason || !valid(answer)) {
              usage.qualityFailure = reason ?? "policy";
              throw Error("quality");
            }
          }
          if (r.story) ({ answer, choices } = splitStory(answer));
          if (scenePlan?.finalTurn) choices = [];

          saved = await finish("complete", answer);
          if (!saved) throw Error();
          if (scenePlan)
            controller.enqueue(
              new TextEncoder().encode(
                [answer, ...choices.map((c) => "[선택] " + c)].join("\n"),
              ),
            );
          controller.close();
        } catch {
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
    },
  });
}

export const GET = protectedRoute(handleGET);
export const POST = protectedRoute(handlePOST);
