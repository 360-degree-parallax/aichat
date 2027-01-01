// Run with Node 24. Uses only synthetic works. No API calls, keys or user data.
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
registerHooks({
  resolve(s, c, next) {
    return next(
      s.startsWith("./") &&
        c.parentURL?.includes("/src/lib/") &&
        !s.endsWith(".ts")
        ? s + ".ts"
        : s,
      c,
    );
  },
});
Object.assign(process.env, {
  CHAT_MODE: "mock",
  CHAT_INPUT_TOKENS: "40000",
  PROMPT_COMPACT: "on",
  LOCAL_EMBED_MODEL: "",
});
const lib = (file) =>
  import(pathToFileURL(resolve("src/lib/" + file + ".ts")).href);
const { plot, direct } = await lib("plot");
const { context } = await lib("context");
const size = (s) => Array.from(s).length;
const lead = { name: "진", description: "기차역에서 일한다." };
const relation = { affinity: 0, trust: 20, mood: "평온", status: "동료" };
const text = "플랫폼을 살펴본다.";
const room = {
  story: true,
  character_card: "진",
  summary_every: 10,
  opening: {
    tier: "standard",
    prologue: "밤이다.",
    scenario: { scene: "역 앞." },
  },
  pinned: "",
  persona: "",
  lorebook: [],
};
const data = {
  cast_data: [lead],
  events: [],
  lorebook: [],
  prompt: JSON.stringify({
    lead,
    world: "낡은 역.",
    style: "간결하게",
    examples: [],
    secretPrompt: "",
  }),
};
const facts = Array.from({ length: 8 }, (_, i) => ({
  id: "f" + i,
  text: "증거물 " + i + "번은 보관함에 있다.",
}));
const actors = Array.from({ length: 6 }, (_, i) => ({
  id: "승객" + i,
  place: "승강장",
}));
const rich = {
  world: {
    places: ["승강장"],
    start: "승강장",
    actors,
    variables: actors.map(({ id }, i) => ({
      owner: id,
      id: "피로" + i,
      initial: i,
    })),
  },
  minds: {
    facts,
    rules: [
      {
        on: { enter: "s" },
        do: facts.flatMap(({ id: fact }) => [
          { op: "observe", who: "진", fact },
          { op: "disclose", who: "진", fact },
        ]),
      },
      {
        on: { enter: "s" },
        do: actors.map(({ id: to }) => ({
          op: "bond",
          from: "진",
          to,
          status: "동료",
          affinity: 10,
          trust: 20,
        })),
      },
    ],
  },
};
for (const [name, fields, turns] of [
  ["basic", {}, 0],
  ["ensemble", rich, 0],
  ["history", rich, 12],
]) {
  const p = plot.parse({
    starts: ["s"],
    bible: "감정은 표정으로.",
    scenes: [
      {
        id: "s",
        chapter: "1",
        goal: "마지막 열차를 찾는다.",
        speaker: "진",
        ending: true,
      },
    ],
    ...fields,
  });
  const guide = direct(p, 0, [], text);
  const history = Array.from({ length: turns }, (_, i) => ({
    levels: {},
    question: "어느 쪽이야? " + i,
    answer: "빛이 깜빡였다. ".repeat(30),
  }));
  const body = await context(
    room,
    history,
    text,
    relation,
    new AbortController().signal,
    data,
    undefined,
    "",
    guide.prompt,
    guide.keys,
    [],
    guide.scope,
  );
  const count = (blocks) => blocks.reduce((n, b) => n + size(b.content), 0);
  console.log(name, {
    scene: size(guide.prompt),
    system: count(body.system),
    total: count(body.system) + count(body.messages),
  });
}
