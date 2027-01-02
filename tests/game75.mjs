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
const { compactScene, uniqueFacts } =
  await import("../src/lib/compactScene.ts");
const { restrain } = await import("../src/lib/thinking.ts");
const { brief } = await import("../src/lib/brief.ts");
test("packed values preserve owner, false, zero, strings and negative state", () => {
  const k = "확정값(소유자,항목,값)";
  const rows = [
    ...Array.from({ length: 20 }, (_, i) => ["player", "flag" + i, false]),
    ["B", "flag0", 0],
    ["player", "item", "false"],
    ["B", "item", -1],
  ];
  const raw = JSON.stringify({ [k]: rows, 문체: "지침", 화자: "검사" });
  const packed = JSON.parse(compactScene(raw, ["지침"]));
  assert.equal(packed.문체, undefined);
  assert.equal(packed.화자, "검사");
  assert.deepEqual(
    packed["확정값(소유자,값,해당항목목록)"].flatMap(([o, v, ids]) =>
      ids.map((id) => [o, id, v]),
    ),
    rows,
  );
  assert.equal(compactScene(raw + "\n다른 지시"), raw + "\n다른 지시");
  assert.equal(JSON.parse(compactScene(raw)).문체, "지침");
});
test("retain partial matches and restore facts after summary eviction", () => {
  const f = ["열쇠", "약속", "약속"];
  assert.deepEqual(uniqueFacts(f, ["열쇠 분실\n약속"]), ["열쇠"]);
  assert.deepEqual(uniqueFacts(f, []), ["열쇠", "약속"]);
});
test("repeated world lines collapse without losing pinned content", () => {
  const r = brief(
    {
      world: "[고정] 날씨\n[고정] 날씨\n비",
      lead: { description: "", name: "진" },
      secretPrompt: "",
      style: "",
      examples: [],
    },
    { prologue: "", scenario: { scene: "" } },
    "",
    "",
    "",
  );
  assert.deepEqual(
    r.core.settings.map((x) => x.content),
    ["[고정] 날씨", "비"],
  );
});
test("chat effort does not raise judge or non-thinking models", () => {
  const old = process.env.CLAUDE_CHAT_EFFORT;
  try {
    for (const e of ["low", "medium", "high", "invalid"]) {
      process.env.CLAUDE_CHAT_EFFORT = e;
      assert.equal(
        restrain("claude-opus-5-5", true).anthropic.effort,
        e === "invalid" ? "low" : e,
      );
      assert.equal(restrain("claude-opus-5-5").anthropic.effort, "low");
      assert.equal(
        restrain("claude-sonnet-5-5", true).anthropic.thinking.type,
        "between_tools",
      );
      assert.equal(
        restrain("claude-haiku-5-5", true).anthropic.thinking.type,
        "disabled",
      );
    }
  } finally {
    if (old === undefined) delete process.env.CLAUDE_CHAT_EFFORT;
    else process.env.CLAUDE_CHAT_EFFORT = old;
  }
});
test("every main character is part of the settings of each turn", () => {
  const r = brief(
    {
      world: "",
      lead: { description: "의사", name: "진" },
      mains: [
        { description: "기사", name: "윤" },
        { description: "가".repeat(3000), name: "한" },
      ],
      secretPrompt: "",
      style: "",
      examples: [],
    },
    { prologue: "", scenario: { scene: "" } },
    "",
    "",
    "",
  );
  assert.deepEqual(
    r.core.settings.map((c) => [c.field, c.content.length]),
    [
      ["주인공", 2],
      ["윤", 2],
      ["한", 500],
      ["한", 500],
    ],
  );
});
