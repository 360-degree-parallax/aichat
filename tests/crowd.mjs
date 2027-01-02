import { registerHooks } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

// Node 24 strips TypeScript but requires explicit extensions outside Next.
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
const { castLimit, initial, near, slots } = await import("../src/lib/stats.ts");
const { draft } = await import("../src/lib/studio.ts");
const people = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: "c" + i,
    name: "인물" + String(i).padStart(2, "0") + " 성씨" + i + "가",
    description: "설명",
  }));
const stats = (cast) => ({
  player: [{ key: "gold", name: "자금", type: "number", start: "5" }],
  cast: [
    {
      key: "love",
      name: "호감도",
      type: "number",
      members: cast.map((c) => ({ id: c.id, start: "10" })),
    },
  ],
});
const made = (n) => {
  const cast = people(n);
  return draft.safeParse({ title: "별", cast, stats: stats(cast) });
};
const listed = (n) => {
  const d = made(n).data;
  return slots(d.stats, d.cast);
};
const whose = (list) => list.map((s) => s.who);

test("a work holds fifty characters, each with their own values", () => {
  assert.equal(castLimit, 50);
  assert.equal(made(50).success, true);
  assert.equal(made(51).success, false);
  assert.equal(Object.keys(initial(listed(50))).length, 51);
});
test("a cast of up to twenty-one sends every value, as before", () => {
  const list = listed(21);
  assert.equal(near(list, [], []), list);
});
test("a larger cast sends only the values of those in the scene", () => {
  const list = listed(50),
    [lead, second, third] = people(50).map((c) => c.name);
  assert.deepEqual(whose(near(list, [], ["조용한 밤"])), [null]);
  assert.deepEqual(whose(near(list, [lead], [])), [null, lead]);
  // Either part of a name is enough.
  assert.deepEqual(
    whose(near(list, [lead], ["인물01이 웃었다.", "성씨2가 왔다."])),
    [null, lead, second, third],
  );
});
test("the prompt of a large cast carries the lead and whoever was named", async (t) => {
  const { context } = await import("../src/lib/context.ts");
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ input_tokens: 1000 }),
  );
  const cast = people(50),
    list = listed(50);
  const room = {
    id: crypto.randomUUID(),
    title: "별",
    story: true,
    persona: "",
    pinned: "",
    character_card: "",
    lorebook: [],
    opening: { prologue: "", scenario: { title: "", scene: "" } },
  };
  const built = await context(
    room,
    [],
    "인물07을 불렀다",
    { affinity: 0, trust: 0, status: "", mood: "" },
    AbortSignal.timeout(5000),
    {
      prompt: "고정",
      cast_data: cast,
      events: [],
      lorebook: [],
      settings: {
        stats: list,
        emotions: [],
        media: [],
        minimal: false,
        dice: null,
      },
    },
    undefined,
    "",
    undefined,
    undefined,
    [],
    undefined,
    undefined,
    undefined,
    { values: initial(list), dice: null },
  );
  const sent = JSON.parse(built.messages.at(-1).content);
  assert.equal(sent.stats.length, 3);
});
test("any number of main characters may pass the limit for the others", () => {
  const long = "가".repeat(3500);
  const cast = (main) =>
    ["진", "윤", "한", "서"].map((name) => ({
      name,
      description: long,
      ...(main ? { main } : {}),
    }));
  assert.equal(
    draft.safeParse({ title: "별", cast: cast(false) }).success,
    false,
  );
  assert.equal(
    draft.safeParse({ title: "별", cast: cast(true) }).success,
    true,
  );
  // All of them share one allowance.
  assert.equal(
    draft.safeParse({
      title: "별",
      cast: cast(true).map((c) => ({ ...c, description: long + long })),
    }).success,
    false,
  );
});
