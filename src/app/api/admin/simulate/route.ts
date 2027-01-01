import { brief } from "../../../../lib/brief";
import { z } from "zod";
import { writer } from "../../../../lib/originals";
import { protectedRoute } from "../../../../lib/security";
import { gatePolicy } from "../../../../lib/safety";
import { draft, problems, status, field } from "../../../../lib/studio";
import { direct, routeModel, tiers } from "../../../../lib/plot";
import { vertexPricing } from "../../../../lib/vertex";
const input = z.strictObject({
  draft,
  start: z.int().min(0).default(0),
  tier: tiers.default("standard"),
  text: field(2000).default(""),
  rows: z
    .array(
      z.strictObject({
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
  const plan = direct(d.plot, start, rows, text);
  const preview = brief(
    { ...d, lead: d.cast[0] },
    { prologue: d.prologue, scenario: d.starts[start] },
    text,
    plan.keys,
    rows
      .slice(-2)
      .map((r) => r.question)
      .join(" "),
  );
  return Response.json({
    compact:
      plan.ended || plan.passage || process.env.PROMPT_COMPACT === "off"
        ? null
        : {
            core: preview.core,
            selected: preview.selected,
            stats: preview.stats(),
          },
    scene: plan.current.id,
    chapter: plan.current.chapter,
    turn: plan.turn,
    ended: plan.ended,
    prompt: plan.prompt,
    passage: plan.passage,
    model:
      plan.ended || plan.passage
        ? null
        : routeModel(
            tier,
            plan.current.important,
            false,
            !!vertexPricing("gemini-3.8-flash"),
          ),
  });
});
