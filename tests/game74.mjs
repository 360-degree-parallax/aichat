import { registerHooks } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

registerHooks({
  resolve(specifier, context, next) {
    if (
      specifier.startsWith("./") &&
      context.parentURL?.includes("/src/lib/") &&
      !specifier.endsWith(".ts")
    )
      return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const { profile, feedback, style65 } = await import("../src/lib/prose.ts");
const { incidentInstructions } = await import("../src/lib/autonomy.ts");
const { brief } = await import("../src/lib/brief.ts");
test("compressed narration keeps soft guidance separate from legacy modes", () => {
  assert.ok(style65.length < 500);
  for (const n of [800, 1000])
    assert.equal(profile("가".repeat(n)).range, "target");
  assert.equal(profile("가".repeat(1100)).range, "long");
  assert.equal(profile("가".repeat(1100), 57).range, "target");
  assert.doesNotMatch(feedback(["네", "네"]).join(), /1250/);
});
test("pinned line stays intact beyond budget and chunk boundary", () => {
  const fixed = "[고정]" + "🍀".repeat(1100) + "전투 금지";
  const result = brief(
    {
      world: "밤".repeat(1000) + "\n" + fixed,
      lead: { name: "진", description: "" },
      style: "",
      examples: [],
      secretPrompt: "비밀",
    },
    { prologue: "", scenario: { scene: "" } },
    "",
    "",
    "",
  );
  assert.equal(result.core.settings.at(-1).content, fixed);
  assert.equal(result.core.secretPrompt, "비밀");
});
test("judge includes only applicable rules", () => {
  const npc = incidentInstructions({ npcOptions: [1] });
  assert.match(npc, /npcPicks.*proposal=null/);
  assert.doesNotMatch(npc, /enemiesOnly/);
  assert.match(
    incidentInstructions({
      options: [{ feature: "전투" }],
      localActivities: [1],
      followFrom: "a",
    }),
    /enemiesOnly.*localActivities.*followFrom/,
  );
});
