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
const { context, BudgetExceeded } = await import("../src/lib/context.ts");
const { judge, judgeStats } = await import("../src/lib/judge.ts");
const { cover } = await import("../src/lib/hierarchy.ts");
const relation = { affinity: 99, trust: 1, status: "초면", mood: "평온" };
const room = {
  character_card: "역무원",
  initial_relation: relation,
  relation_rules: [],
  lorebook: [],
  pinned: "필수",
  persona: "여행자",
};
const signal = new AbortController().signal;
const row = () => ({ question: "기차", answer: "막차", levels: {} });
test("Claude structured decision: clamp, reject invalid changes, honor author rules", async (t) => {
  Object.assign(process.env, {
    CHAT_MODE: "claude",
    ANTHROPIC_API_KEY: "fixture",
    ANTHROPIC_MODEL: "claude-sonnet-4-5",
    RELATION_MODE: "auto",
  });
  let delta = 3;
  let reply;
  const stub = t.mock.method(globalThis, "fetch", async (_, options) => {
    const body = JSON.parse(options.body);
    const input = reply ?? {
      cues: ["emotion=안도", "purpose=접근", "purpose=위조"],
      actionId: 1,
      affinity: delta,
      trust: -2,
      status: null,
      mood: "안도",
    };
    return Response.json({
      type: "message",
      id: "msg_test",
      model: body.model,
      role: "assistant",
      content: body.tools
        ? [
            {
              type: "tool_use",
              id: "tool_test",
              name: body.tools[0].name,
              input,
            },
          ]
        : [{ type: "text", text: JSON.stringify(input) }],
      stop_reason: body.tools ? "tool_use" : "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 8 },
    });
  });
  const first = await judge(
    room,
    [],
    "안녕",
    signal,
    undefined,
    "",
    [{ id: 1, intent: "인사" }],
    undefined,
    "만남",
  );
  assert.equal(stub.mock.callCount(), 1);
  assert.deepEqual(first.cues, { emotion: ["안도"], purpose: ["접근"] });
  assert.equal(first.actionId, 1);
  assert.deepEqual(first.relationship, {
    ...relation,
    affinity: 100,
    trust: 0,
    mood: "안도",
  });
  delta = 99;
  assert.equal((await judge(room, [], "안녕", signal)).log.source, "fallback");
  const scripted = await judge(
    {
      ...room,
      relation_rules: [{ keywords: ["안녕"], affinity: -2, trust: 0 }],
    },
    [],
    "안녕",
    signal,
  );
  assert.equal(scripted.relationship.affinity, 97);
  assert.equal(stub.mock.callCount(), 2);

  // A plotted work with its own stats settles both in one call.
  const settings = {
    emotions: ["안도"],
    stats: [
      { id: "hp", key: "hp", name: "체력", type: "number", min: 0, max: 100 },
    ],
  };
  const settle = (denied) =>
    judgeStats(
      room,
      [],
      "문을 연다",
      { name: "재하", description: "경호원" },
      settings,
      signal,
      undefined,
      "",
      { actions: [{ id: 1, intent: "문 열기" }], denied, sceneGoal: "탐색" },
      { hp: 50 },
    );
  reply = {
    affinity: 2,
    trust: 1,
    status: null,
    mood: "안도",
    actionId: 1,
    changes: [{ id: "hp", delta: -5, value: null }],
    cues: ["purpose=탐색"],
  };
  const both = await settle();
  assert.equal(both.log.source, "claude");
  assert.equal(both.values.hp, 45);
  assert.equal(both.relationship.trust, relation.trust + 1);
  assert.equal(both.actionId, 1);
  assert.deepEqual(both.cues, { purpose: ["탐색"] });
  reply = { ...reply, actionId: 9 };
  assert.equal((await settle()).actionId, undefined);
  // A secret in the verdict changes nothing.
  reply = { ...reply, mood: "범인" };
  const kept = await settle((text) => text.includes("범인"));
  assert.equal(kept.log.source, "protected");
  assert.equal(kept.values.hp, 50);
});
test("count and trim whole turns, cache stable prefix only, reject oversized required content", async (t) => {
  Object.assign(process.env, {
    CHAT_MODE: "claude",
    CHAT_INPUT_TOKENS: "8000",
    CLAUDE_CACHE: "on",
  });
  const rows = Array.from({ length: 8 }, row);
  const stub = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.match(String(url), /count_tokens$/);
    const b = JSON.parse(options.body);
    return Response.json({
      input_tokens: b.messages.length > 11 ? 9000 : 7000,
    });
  });
  const p = await context(room, rows, "현재", relation, signal);
  assert.ok(p.metrics.recentTurns < 8 && p.metrics.recentTurns > 0);
  assert.equal(p.messages.length % 2, 1);
  assert.equal(JSON.parse(p.messages.at(-1).content).input, "현재");
  assert.equal(
    p.system[0].providerOptions.anthropic.cacheControl.type,
    "ephemeral",
  );
  assert.ok(p.messages.at(-2).providerOptions);
  assert.equal(p.messages.at(-1).providerOptions, undefined);
  process.env.CLAUDE_CACHE = "off";
  const { system, ...rest } = await context(
    room,
    rows,
    "현재",
    relation,
    signal,
    "private-fixture",
  );
  assert.match(system[0].content, /private-fixture/);
  assert.doesNotMatch(JSON.stringify(rest), /private-fixture/);
  const plain = await context(room, rows, "변경", relation, signal);
  assert.equal(plain.system[0].content, p.system[0].content);
  assert.equal(plain.system[0].providerOptions, undefined);
  stub.mock.mockImplementation(async (_, options) =>
    Response.json({
      input_tokens: JSON.parse(options.body).messages.length > 1 ? 30000 : 7999,
    }),
  );
  const minimal = await context(room, [row()], "현재", relation, signal);
  assert.equal(minimal.messages.length, 1);
  assert.equal(minimal.metrics.tokens, 7999);
  stub.mock.mockImplementation(async () => new Response(null, { status: 503 }));
  assert.equal(
    (await context(room, [], "안녕", relation, signal)).metrics.method,
    "bytes",
  );
  process.env.CHAT_INPUT_TOKENS = "1";
  await assert.rejects(
    context(room, [], "안녕", relation, signal),
    BudgetExceeded,
  );
});
test("cover does not duplicate descendants or suppress later summaries after a failed interval", () => {
  const rows = Array.from({ length: 80 }, row);
  for (let i = 7; i < 80; i += 8)
    rows[i].levels[1] = { summary: "L1", facts: [] };
  for (let i = 23; i < 80; i += 24)
    rows[i].levels[2] = { summary: "L2", facts: [] };
  rows[71].levels[3] = { summary: "L3", facts: [] };
  assert.deepEqual(
    cover(rows).map((b) => b.level),
    [3, 1],
  );
  rows[7].levels = {};
  assert.deepEqual(
    cover(rows.slice(0, 16)).map((b) => b.start),
    [9],
  );
});

const { rank, embed, searchFacts } = await import("../src/lib/recall.ts");
test("keyword and semantic rankings combine, deduplicate and respect candidate scope", () => {
  const hit = (fact) => ({ fact, endId: "segment", ordinal: 0 });
  const hits = [
    "첫차",
    "기차표",
    "보리",
    "첫차",
    "서울역",
    "막차",
    "부산역",
  ].map(hit);
  const semantic = ["다른 분기", "보리", "기차표"].map((fact) => ({
    ...hit(fact),
    similarity: 0.9,
  }));
  const result = rank(hits, "기차표", semantic);
  assert.equal(result.length, 5);
  assert.equal(result[0].fact, "기차표");
  assert.equal(result[1].fact, "보리");
  assert.equal(result[1].semantic, true);
  assert.equal(result[1].keyword, false);
  assert.equal(result.filter((h) => h.fact === "첫차").length, 1);
  assert.ok(!result.some((h) => h.fact === "다른 분기"));
});
test("invalid local embeddings and model outage preserve keyword recall", async (t) => {
  const saved = process.env.LOCAL_EMBED_MODEL;
  t.after(() => {
    if (saved === undefined) delete process.env.LOCAL_EMBED_MODEL;
    else process.env.LOCAL_EMBED_MODEL = saved;
  });
  process.env.LOCAL_EMBED_MODEL = "fixture";
  const stub = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ embeddings: [[0, 0]] }),
  );
  await assert.rejects(embed("fixture", ["테스트"], signal));
  stub.mock.mockImplementation(async () => {
    throw Error("offline");
  });
  const result = await searchFacts(
    "chat",
    [{ request_id: "a", levels: { 1: { facts: ["파란 열쇠", "연필"] } } }],
    "열쇠",
    signal,
  );
  assert.equal(result.mode, "fallback");
  assert.equal(result.hits[0].fact, "파란 열쇠");
  assert.equal(
    stub.mock.calls[1].arguments[0],
    "http://127.0.0.1:11434/api/embed",
  );
});

const { readStory, splitStory } = await import("../src/lib/story.ts");
const { heal } = await import("../src/lib/options.ts");
test("a numbered list becomes choices and a roll stays out of the prose", () => {
  const told =
    "그가 웃는다.\n\n주사위 결과(8)로는 큰 단서는 보이지 않는다.\n주사위는 19였다. 당신은 균형을 잡았다.\n\n1. 문을 연다.\n2. **이름을 묻는다.**\n3) 물러선다.";
  const { answer, choices } = splitStory(told);
  assert.deepEqual(choices, ["문을 연다.", "이름을 묻는다.", "물러선다."]);
  assert.equal(
    answer,
    "그가 웃는다.\n\n큰 단서는 보이지 않는다.\n당신은 균형을 잡았다.",
  );
  for (const s of [
    "비.\n- [선택] a\n- [선택] b",
    "비.\n**[선택1]** a\n**[선택2]** b",
    "비.\n선택지:\n① a\n② b",
  ])
    assert.deepEqual(splitStory(s), { answer: "비.", choices: ["a", "b"] });
  // A list inside the story, or one out of order, is the story's own.
  for (const s of [
    "1. 첫째\n2. 둘째\n그가 말했다.",
    "그는 셌다.\n3. 셋\n4. 넷",
  ])
    assert.equal(splitStory(s).answer, s);
  // Answers kept before this was understood read the same, and only those.
  const stock = ["조금 더 이야기해 줘.", "잠시 주변을 살핀다."];
  assert.deepEqual(heal({ answer: told, choices: stock }).choices, choices);
  assert.deepEqual(
    heal({ answer: "비.\n1. a\n2. b", choices: [] }).choices,
    [],
  );
  assert.deepEqual(heal({ answer: "비.", choices: ["x", "y"] }).choices, [
    "x",
    "y",
  ]);
  assert.equal(
    splitStory("주사위를 굴리는 소리가 났다.").answer,
    "주사위를 굴리는 소리가 났다.",
  );
});

const fate = await import("../src/lib/fate.ts");
test("an uncertain choice is weighed, settled once and kept out of the words", () => {
  const told = splitStory(
    "비.\n[선택|협상|숙련] 값을 깎는다.\n[선택] 떠난다.\n[선택] 설득한다 [성공률 60% | 협상 +3]",
  );
  assert.deepEqual(told, {
    answer: "비.",
    choices: ["값을 깎는다.", "떠난다.", "설득한다"],
    marks: ["협상|숙련", undefined, "성공률|협상"],
  });
  const slot = (id, name, rest = {}) => ({
    id,
    name,
    who: null,
    type: "number",
    min: 0,
    max: 100,
    check: true,
    ...rest,
  });
  const list = [slot("a", "협상"), slot("b", "오염", { check: false })];
  const known = fate.abilities(list, { a: 30, b: 90 });
  assert.deepEqual(known, [{ name: "협상", id: "a", value: 30 }]);
  const check = fate.weigh("협상|숙련", known);
  assert.deepEqual(check, { ability: "협상", chance: 50, prize: 4 });
  assert.equal(fate.weigh("협상|특수", known).chance, 5);
  assert.equal(fate.weigh("협상|초급", known).chance, 95);
  assert.equal(fate.weigh("오염|초급", known), null);
  // The same place gives the same card, and each ending has its share.
  const all = Array.from({ length: 4000 }, (_, i) =>
    fate.draw("room", "turn" + i, 0, check, known),
  );
  assert.deepEqual(fate.draw("room", "turn7", 0, check, known), all[7]);
  const share = (r) => all.filter((f) => f.result === r).length / 40;
  assert.ok(Math.abs(share("success") - 50) < 4, String(share("success")));
  assert.ok(Math.abs(share("near") - 10) < 3, String(share("near")));
  const won = all.find((f) => f.result === "success");
  assert.deepEqual([won.gain, won.id], [4, "a"]);
  assert.deepEqual(fate.learn(list, { a: 98, b: 1 }, { a: 50, b: 2 }, won), {
    a: 100,
    b: 2,
  });
  // Works from before kept several abilities in one text.
  const text = [slot("t", "역량", { type: "text", check: undefined })];
  const now = { t: "행정10 | 협상20" };
  assert.deepEqual(fate.abilities(text, now), [
    { name: "행정", value: 10 },
    { name: "협상", value: 20 },
  ]);
  assert.deepEqual(fate.learn(text, now, now, { ...won, id: undefined }), {
    t: "행정10 | 협상24",
  });
  let n = 0;
  const made = fate.divided(
    {
      key: "t",
      name: "업무평가",
      type: "text",
      start: "실적0P|신용50",
      rule: "r",
    },
    () => "k" + n++,
  );
  assert.deepEqual(
    made.map((s) => [s.key, s.name, s.start, s.unit, s.group, s.check]),
    [
      ["k0", "실적", "0", "P", "업무평가", undefined],
      ["k1", "신용", "50", "", "업무평가", undefined],
    ],
  );
  assert.deepEqual(fate.unbundle("그냥 글 | 3"), []);
  assert.ok(!JSON.stringify(fate.told(won)).match(/\d/));
});

test("story options stay outside memory and scenes follow each speaker", () => {
  const { answer, choices } = splitStory(
    "비가 온다.\n[대사|윤] 안녕\n[독백|진] 늦었다\n[선택] a\n[선택] a\n[선택] b",
  );
  assert.deepEqual(choices, ["a", "b"]);
  assert.ok(!answer.includes("[선택]"));
  assert.throws(() => splitStory("[선택] a"));
  assert.equal(splitStory("자유 형식").choices.length, 2);
  const snapshot = {
    ...room,
    character_card: "윤\n설명",
    visuals: {
      portrait: "base",
      expressions: [{ mood: "기쁨", assetId: "smile" }],
      background: "home",
      scenes: [
        { keywords: ["공원"], assetId: "park" },
        { keywords: ["귀가"], assetId: "home" },
      ],
    },
  };
  const rows = ["공원", "안녕", "귀가"].map((question, i) => ({
    question,
    answer,
    request_id: String(i),
    relation: { mood: "기쁨" },
    choices,
  }));
  const { turns } = readStory(snapshot, rows, "vn");
  assert.deepEqual(
    turns.map((t) => t.stage.background),
    ["park", "park", "home"],
  );
  assert.equal(turns[0].frames[2].portrait, "smile");
  assert.equal(turns[0].frames[3].portrait, null);
});

test("B plan shared Unicode limits, legacy books and branch-relative activation", async () => {
  const { draft } = await import("../src/lib/studio.ts");
  const { profile, legacyProfile, activate, cardBudget } =
    await import("../src/lib/character.ts");
  const item = {
    key: "문",
    keywords: ["열쇠"],
    content: "비밀",
    hold: 5,
    require: ["금"],
    exclude: ["꿈"],
  };
  const book = Array.from({ length: 50 }, (_, i) => ({
    ...item,
    key: String(i),
    priority: i,
  }));
  const base = {
    name: "윤",
    world: "밤".repeat(10000),
    style: "🌙".repeat(3000),
    secretPrompt: "비".repeat(4000),
    examples: ["별".repeat(3000)],
    lorebook: book,
  };
  const parsed = profile.parse(base);
  assert.equal(cardBudget(parsed).remaining, 0);
  assert.equal(profile.safeParse({ ...base, description: "x" }).success, false);
  const legacy = { ...base, lorebook: [...book, item] };
  assert.equal(profile.safeParse(legacy).success, false);
  assert.equal(legacyProfile.parse(legacy).lorebook.length, 51);
  assert.equal(
    draft.safeParse({ title: "별", world: "빛".repeat(20000) }).success,
    true,
  );
  assert.equal(
    draft.safeParse({
      title: "별",
      world: "빛".repeat(20000),
      cast: [{ name: "윤", description: "빛" }],
    }).success,
    false,
  );
  const rows = [
    { question: "금 열쇠", answer: "문" },
    ...Array(4).fill({ question: "밤", answer: "별" }),
  ];
  const active = (text, history) =>
    activate(parsed.lorebook, relation, text, history).map((e) => e.key);
  assert.deepEqual(active("지금", rows), ["49", "48", "47"]);
  assert.deepEqual(active("꿈", rows), []);
  assert.deepEqual(active("열쇠", []), []);
  assert.deepEqual(active("지금", [...rows, rows[1]]), []);
});
test("finished thumbnails stand in for a cover, stay public and stop at ten", async () => {
  const { draft, pictures, unready } = await import("../src/lib/studio.ts");
  const ids = Array.from({ length: 11 }, () => crypto.randomUUID());
  const d = draft.parse({ title: "별", posters: ids.slice(0, 10) });
  assert.ok(!unready(d).includes("cover"));
  assert.ok(unready(draft.parse({ title: "별" })).includes("cover"));
  for (const id of ids.slice(0, 10)) assert.ok(pictures(d).open.includes(id));
  assert.equal(draft.safeParse({ title: "별", posters: ids }).success, false);
});
test("everything a prologue shows or plays is open before there is an account", async () => {
  const { draft, pictures, prologueOf } = await import("../src/lib/studio.ts");
  const [face, angry, calm, place, song, far] = Array.from({ length: 6 }, () =>
    crypto.randomUUID(),
  );
  const d = draft.parse({
    title: "별",
    cast: [
      {
        name: "윤",
        visuals: {
          portrait: face,
          expressions: [
            { mood: "분노", assetId: angry },
            { mood: "기본", assetId: calm },
          ],
        },
      },
    ],
    backgrounds: [
      { name: "역", assetId: place, keywords: [], music: song },
      { name: "집", assetId: far, keywords: [] },
    ],
    sounds: {
      items: [
        {
          name: "밤",
          assetId: song,
          kind: "music",
          use: "scene",
          when: "",
          volume: 50,
        },
      ],
    },
    starts: [
      {
        title: "처음",
        scene: "",
        prologue:
          '하나\n둘\n셋\n넷\n다섯\n여섯\n일곱\n{bg::역}\n윤_분노::"{user}!"',
      },
    ],
  });
  const { open, all } = pictures(d);
  for (const id of [face, angry, place, song]) assert.ok(open.includes(id));
  // What only an answer could bring up stays closed, like a look on a face that
  // the prologue never wears.
  for (const id of [far, calm])
    assert.ok(all.includes(id) && !open.includes(id));
  assert.equal(prologueOf(d, 0).at(-1).text, "당신!");
});
test("B plan isolates the prompt prefix and selects only relevant lore, event and supporting roles", async (t) => {
  const { draft } = await import("../src/lib/studio.ts");
  const d = draft.parse({
    title: "별",
    events: [{ key: "달", keywords: ["달"], content: "만월" }],
    lorebook: [{ key: "문", keywords: ["달"], content: "암호" }],
  });
  const privateData = {
    prompt: "고정설정",
    cast_data: [
      { name: "가" },
      { name: "진", description: "배우" },
      { name: "빈", description: "의사" },
    ],
    events: d.events,
    lorebook: d.lorebook,
  };
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ input_tokens: 1000 }),
  );
  process.env.CHAT_MODE = "claude";
  process.env.CHAT_INPUT_TOKENS = "40000";
  const p = await context(
    { ...room, opening: { scenario: { scene: "밤" } }, character_card: "원본" },
    [],
    "진 달",
    relation,
    signal,
    privateData,
  );
  assert.match(p.system[0].content, /고정설정/);
  assert.doesNotMatch(p.system[0].content, /원본|배우|의사/);
  const input = JSON.parse(p.messages.at(-1).content);
  assert.equal(input.event, "만월");
  assert.equal(input.lore[0].content, "암호");
  assert.deepEqual(input.supporting, [privateData.cast_data[1]]);
});

test("mixed intervals preserve earlier endpoints and merge three children per level", async () => {
  const { plan } = await import("../src/lib/hierarchy.ts");
  const turns = [8, 5, 20, 10, 5, 5, 5, 5, 5].flatMap((summary_every) =>
    Array.from({ length: summary_every }, () => ({ ...row(), summary_every })),
  );
  const levels = plan(turns);
  assert.deepEqual(
    levels[0].map((b) => b.end + 1),
    [8, 13, 33, 43, 48, 53, 58, 63, 68],
  );
  assert.deepEqual(levels[2][0].children, [32, 52, 67]);
  levels.forEach((blocks, i) =>
    blocks.forEach(
      (b) => (turns[b.end].levels[i + 1] = { summary: "ok", facts: [] }),
    ),
  );
  assert.deepEqual(
    cover(turns).map((b) => [b.level, b.start, b.end]),
    [[3, 1, 68]],
  );
  assert.deepEqual(
    cover(turns.slice(0, 34)).map((b) => b.end),
    [33],
  );
});
test("new lore content is limited to 500 code points without truncating old cards", async () => {
  const { profile, legacyProfile } = await import("../src/lib/character.ts");
  const card = {
    name: "윤",
    description: "설명",
    lorebook: [{ key: "문", keywords: ["문"], content: "🌙".repeat(500) }],
  };
  assert.ok(profile.safeParse(card).success);
  card.lorebook[0].content = "빛".repeat(501);
  assert.equal(profile.safeParse(card).success, false);
  assert.equal(legacyProfile.parse(card).lorebook[0].content.length, 501);
});

test("Claude caches summaries across changing inputs and leaves Vertex unmarked", async (t) => {
  Object.assign(process.env, {
    CHAT_MODE: "claude",
    CLAUDE_CACHE: "on",
    CHAT_INPUT_TOKENS: "40000",
  });
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ input_tokens: 6000 }),
  );
  const turns = Array.from({ length: 9 }, row);
  turns[7].levels[1] = { summary: "약속", facts: [] };
  const get = (input, model) =>
    context(room, turns, input, relation, signal, undefined, model);
  const a = await get("첫 요청", "claude-sonnet-5-5"),
    b = await get("다른 질문", "claude-sonnet-5-5");
  assert.deepEqual(a.system, b.system);
  assert.equal(a.metrics.cacheBreakpoints, 3);
  assert.doesNotMatch(JSON.stringify(a.system), /여행자|필수메모/);
  const fields = JSON.parse(a.messages.at(-1).content);
  assert.equal(fields.persona, room.persona);
  assert.equal(fields.pinned, room.pinned);
  assert.equal(
    a.system[1].providerOptions.anthropic.cacheControl.type,
    "ephemeral",
  );
  assert.equal(a.messages.at(-1).providerOptions, undefined);
  const v = await get("다른 질문", "gemini-3.8-flash");
  assert.equal(v.metrics.cacheBreakpoints, 0);
  assert.ok([...v.system, ...v.messages].every((m) => !m.providerOptions));
});

test("directed prompts preserve pinned rules and retrieve relevant cards across long histories", async () => {
  process.env.CHAT_MODE = "mock";
  process.env.CHAT_INPUT_TOKENS = "40000";
  const lead = { name: "지안", description: "역".repeat(1000) };
  const world =
    "별".repeat(18000) +
    "\n달빛정원 비밀 우물\n[고정] 시간 이동 금지\n다른지역 푸른 숲";
  const data = {
    cast_data: [lead],
    prompt: JSON.stringify({
      lead,
      world,
      style: "간결",
      examples: ["종소리 기차역"],
      secretPrompt: "필수 규칙",
    }),
    lorebook: [],
    events: [],
  };
  const r = {
    ...room,
    story: true,
    opening: {
      tier: "standard",
      prologue: "밤",
      scenario: { scene: "역 앞" },
    },
  };
  const before = structuredClone(data);
  const build = (text, rows = [], keys = "") =>
    context(
      r,
      rows,
      text,
      relation,
      signal,
      data,
      undefined,
      "",
      "현재 장면",
      keys,
    );
  const hit = await build(
    "달빛정원에서 만나요",
    Array.from({ length: 1000 }, row),
    "종소리",
  );
  const body = JSON.stringify(hit.system);
  assert.match(body, /비밀 우물/);
  assert.match(body, /필수 규칙/);
  assert.match(body, /시간 이동 금지/);
  assert.match(body, /종소리 기차역/);
  assert.doesNotMatch(body, /푸른 숲/);
  assert.ok(hit.metrics.compact.sent < 2200);
  assert.ok(hit.metrics.compact.active <= 3);
  assert.equal(hit.metrics.recentTurns, 12);
  r.opening.prologue = "밤".repeat(600) + "\n문가에서 인사했다";
  const first = await build("안녕");
  assert.equal(first.metrics.compact, undefined);
  assert.equal(first.metrics.sceneCharsSaved, 0);
  assert.match(JSON.stringify(first.system), /게임 시작 후 1턴/);
  assert.match(JSON.stringify(first.system), /비밀 우물/);
  assert.match(JSON.stringify(first.system), /문가에서 인사했다/);
  const second = await build("안녕", [row(null, 0)]);
  assert.ok(second.metrics.compact);
  assert.match(JSON.stringify(second.system), /게임 시작 후 2턴/);
  assert.doesNotMatch(JSON.stringify(second.system), /비밀 우물/);
  assert.deepEqual(data, before);
  process.env.PROMPT_COMPACT = "off";
  try {
    assert.match(JSON.stringify((await build("안녕")).system), /푸른 숲/);
  } finally {
    delete process.env.PROMPT_COMPACT;
  }
});

test("directed FEVER style is fixed, output budget honors explicit limits", async () => {
  const { outputLimit } = await import("../src/lib/context.ts");
  const prior = process.env.CHAT_OUTPUT_TOKENS;
  try {
    delete process.env.CHAT_OUTPUT_TOKENS;
    assert.equal(outputLimit(true), 2048);
    assert.equal(outputLimit(false), 1024);
    process.env.CHAT_OUTPUT_TOKENS = "777";
    assert.equal(outputLimit(true), 777);
    process.env.CHAT_MODE = "mock";
    const build = (guide) =>
      context(
        { ...room, story: true },
        [],
        "안녕",
        relation,
        signal,
        undefined,
        undefined,
        "",
        guide,
      );
    assert.match(
      (await build("장면")).system[0].content,
      /FEVER 기본 문체 v1\.2[\s\S]+서술 70~80%[\s\S]+공개 설정[\s\S]+행동의 여지/,
    );
    assert.doesNotMatch((await build()).system[0].content, /FEVER 기본 문체/);
  } finally {
    if (prior === undefined) delete process.env.CHAT_OUTPUT_TOKENS;
    else process.env.CHAT_OUTPUT_TOKENS = prior;
  }
});

test("65 keeps turn material out of the fixed prefix and removes its hint when absent", async () => {
  const prior = process.env.CHAT_MODE;
  process.env.CHAT_MODE = "mock";
  try {
    const build = (refs) =>
      context(
        room,
        [],
        "안녕",
        relation,
        signal,
        undefined,
        undefined,
        "",
        "장면",
        undefined,
        refs,
        undefined,
        new Map([["이번 장면 자료", "turn"]]),
        65,
      );
    const full = await build(["문체 자료", "이번 장면 자료"]);
    const plain = await build(["문체 자료"]);
    assert.equal(full.system[0].content, plain.system[0].content);
    assert.equal(full.metrics.referenceCount, 2);
    assert.match(
      full.system.map((b) => b.content).join(""),
      /turn은 이번 턴에만.*"role":"turn"/,
    );
    assert.doesNotMatch(
      JSON.stringify(plain.system),
      /turn은 이번 턴에만|이번 장면 자료/,
    );
  } finally {
    if (prior === undefined) delete process.env.CHAT_MODE;
    else process.env.CHAT_MODE = prior;
  }
});

test("every Claude request limits thinking so the answer fits the output limit", async () => {
  const { restrain } = await import("../src/lib/thinking.ts");
  const { outputLimit } = await import("../src/lib/context.ts");
  const { createAnthropic } = await import("@ai-sdk/anthropic");
  const { generateText } = await import("ai");
  const sent = async (model) => {
    let body;
    const fetch = async (_, init) => {
      body = JSON.parse(init.body);
      return Response.json({
        id: "m",
        type: "message",
        role: "assistant",
        model,
        content: [{ type: "text", text: "네" }],
        stop_reason: "end_turn",
        usage: { input_tokens: 1, output_tokens: 1 },
      });
    };
    await generateText({
      model: createAnthropic({ apiKey: "test", fetch })(model),
      prompt: "안녕",
      maxOutputTokens: outputLimit(true, model),
      providerOptions: restrain(model),
    });
    return [body.thinking?.type, body.output_config?.effort, body.max_tokens];
  };
  assert.deepEqual(await sent("claude-haiku-5-5"), [
    "disabled",
    undefined,
    2048,
  ]);
  assert.deepEqual(await sent("claude-sonnet-5-5"), [
    "between_tools",
    undefined,
    2048,
  ]);
  assert.deepEqual(await sent("claude-opus-5-5"), [undefined, "low", 4096]);
  assert.equal(restrain("gemini-x"), undefined);
});

test("Vice limits recent dialogue independently of other profiles on the same engine", async () => {
  const rows = Array.from({ length: 6 }, row);
  const build = (profile) =>
    context(room, rows, "기차", relation, signal, undefined,
      "gemini-3.1-pro-preview", "", undefined, undefined, [], undefined,
      undefined, 65, { values: {}, dice: null, profile });
  assert.equal((await build("vice")).metrics.recentTurns, 2);
  assert.equal((await build("rouge")).metrics.recentTurns, 6);
});

test("scene snapshots are private, branch-local and replace departed occupants", async () => {
  const { splitScene } = await import("../src/lib/sceneState.ts");
  const data = {
    장소: "학생회실", 시각: "08:20", 상황: "자기소개 완료",
    인원: [["학생", "소파에 앉음", "차분", "검을 닦음"]],
    소품: [["시간표", "탁자"]],
  };
  const prose = "[대사|학생] 안녕.\n[선택] 손을 든다.\n[선택] 인사한다.";
  const turn = (state) => {
    const result = splitScene(prose + "\n[장면기록] " + JSON.stringify(state));
    assert.equal(result.answer, prose);
    return { ...row(), sceneState: result.state };
  };
  const first = turn(data);
  const next = async (rows) => {
    const out = await context({ ...room, story: true }, rows, "응", relation, signal);
    return JSON.parse(out.messages.at(-1).content).sceneState;
  };
  assert.deepEqual(await next([first]), { ...data, partial: false });
  const left = turn({ ...data, 인원: [], 소품: [["시간표", "가방"]] });
  assert.deepEqual((await next([first, left])).인원, []);
  assert.deepEqual((await next([first])).소품, data.소품);
  assert.equal(await next([]), undefined);
});

test("masked rows, different audiences and bad records cannot leak scene notes", async () => {
  const { splitScene, visibleScene } = await import("../src/lib/sceneState.ts");
  const scope = { speaker: "A", people: ["A"], denied: () => false };
  const input = '말\n[장면기록] {"장소":"홀","시각":"","상황":"비밀","인원":[],"소품":[]}';
  const last = { ...row(), sceneState: splitScene(input,scope).state };
  assert.equal(visibleScene(last,scope).장소,"홀");
  assert.equal(visibleScene(last,{...scope,people:["B"]}),undefined);
  assert.equal(visibleScene(last,{...scope,denied:()=>true}),undefined);
  assert.equal(visibleScene({...last,answer:"[비공개]"},scope),undefined);
  const bad = splitScene("[대사|A] 응\n[장면기록] {broken");
  assert.equal(bad.answer,"[대사|A] 응");
  assert.equal(bad.state.partial,true);
  assert.equal(splitScene("원문").answer,"원문");
});
