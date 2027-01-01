import { dialogue } from "../../../../lib/minds";
import { selectSamples } from "../../../../lib/references";
import { relation } from "../../../../lib/character";
import { brief } from "../../../../lib/brief";
import { initial, slots } from "../../../../lib/stats";
import { z } from "zod";
import { writer } from "../../../../lib/originals";
import { protectedRoute } from "../../../../lib/security";
import { gatePolicy } from "../../../../lib/safety";
import { draft, problems, status, field } from "../../../../lib/studio";
import { direct, routeModel, tiers } from "../../../../lib/plot";
import { vertexPricing } from "../../../../lib/vertex";
const input = z.strictObject({
  draft,
  state: relation.optional(),
  seed: z.string().max(64).optional(),
  actionId: z.int().min(1).max(200).optional(),
  start: z.int().min(0).default(0),
  tier: tiers.default("standard"),
  text: field(2000).default(""),
  rows: z
    .array(
      z.strictObject({
        action_id: z.int().min(1).max(200).optional(),
        stats: z
          .record(
            z.string().max(80),
            z.union([z.string(), z.number(), z.null()]),
          )
          .optional(),
        answer: field(6000).default(""),
        question: field(2000).min(1),
        relation: z
          .strictObject({
            affinity: z.int().min(0).max(100),
            trust: z.int().min(0).max(100),
          })
          .nullable()
          .default(null),
      }),
    )
    .max(500)
    .default([]),
});
export const POST = protectedRoute(async (req) => {
  const user = await writer(req, true);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const denied = await gatePolicy(user);
  if (denied) return denied;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return status(400);
  const { draft: d, start, tier, text, rows } = parsed.data;
  if (!d.plot || problems(d).length || !d.starts[start]) return status(422);
  const tracked = slots(d.stats, d.cast);
  const plan = direct(
    d.plot,
    start,
    rows,
    text,
    parsed.data.actionId,
    parsed.data.seed,
    parsed.data.state,
    { slots: tracked, initial: initial(tracked) },
  );
  const personal = dialogue(rows, plan.scope);
  const preview = brief(
    {
      ...d,
      examples: [],
      lead: plan.ensemble
        ? {
            name: plan.current.speaker,
            description: plan.ensemble.find(
              (v) => v.name === plan.current.speaker,
            )!.style,
          }
        : plan.scope
          ? d.cast.find((c) => c.name === plan.current.speaker)
          : d.cast[0],
    },
    { prologue: d.prologue, scenario: d.starts[start] },
    text,
    plan.keys,
    personal
      .slice(-2)
      .map((r) => r.question)
      .join(" "),
  );
  return Response.json({
    compact:
      plan.ended || process.env.PROMPT_COMPACT === "off"
        ? null
        : {
            core: preview.core,
            selected: preview.selected,
            stats: preview.stats(),
          },
    threads: plan.threadAudit,
    minds: plan.audit,
    romance: plan.loveAudit,
    speaker: plan.current.speaker,
    participants: plan.ensemble?.map((v) => v.name),
    story: plan.story,
    finalTurn: plan.finalTurn,
    actions: plan.actions,
    action: plan.action,
    world: plan.privateWorld,
    scene: plan.current.id,
    chapter: plan.current.chapter,
    turn: plan.turn,
    ended: plan.ended,
    prompt: plan.prompt,
    references: plan.ended
      ? []
      : selectSamples(
          [...d.plot.samples, ...d.examples.map((text) => ({ text }))],
          plan.current,
          parsed.data.state ?? {
            affinity: 0,
            trust: 0,
            status: "초면",
            mood: "평온",
            ...personal.at(-1)?.relation,
          },
          text,
          personal
            .slice(-2)
            .flatMap((r) => [r.question, r.answer])
            .join(" "),
          [...d.plot.avoid, ...plan.hidden],
        ),
    model: plan.ended
      ? null
      : routeModel(
          tier,
          plan.current.important,
          false,
          !!vertexPricing("gemini-3.8-flash"),
        ),
  });
});
