import { registerHooks } from "node:module";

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
import assert from "node:assert/strict";
import test from "node:test";
const {
  draftSample,
  labels,
  analyze,
  suggest,
  rankLibrary,
  cooldown,
  similarity,
  fingerprint,
  scopeFor,
} = await import("../src/lib/curation.ts");
const { selectSamples } = await import("../src/lib/references.ts");
const text = "그때 건네받은 계약서에는 커피 냄새가 아직도 배어 있었다.";
const base = {
  target: { kind: "common" },
  source: "작가",
  rights: "original",
  sample: { text },
};
const entry = {
  draft: draftSample.parse(base),
  labels: labels.parse({ situation: ["업무"], technique: ["회상"] }),
};
const scene = { id: "a", speaker: "진", goal: "일반", chapter: "첫날" };
const r = { mood: "긴장", status: "동료", affinity: 2, trust: 7 };
test("six-axis evidence, negative contexts, abstention and manual correction", () => {
  const { evidence, unresolved } = suggest(text);
  assert.deepEqual(
    evidence.map((x) => x.label).sort(),
    ["업무", "회상", "후각", "감각"].sort(),
  );
  assert.ok(unresolved.includes("tension"));
  for (const x of evidence)
    assert.equal(text.slice(x.offset, x.offset + x.match.length), x.match);
  for (const s of [
    "전 남자친구",
    "질투하지 않았다",
    "책상 위로 올렸다",
    "연인이 아니다",
    "사과 한 알",
  ])
    assert.ok(
      !suggest(s).evidence.some((x) =>
        ["연인", "질투", "위로", "사과"].includes(x.label),
      ),
    );
  assert.deepEqual(suggest("벽은 그대로였다.").evidence, []);
  assert.equal(
    labels.safeParse({ emotion: ["재회"], technique: ["회상"] }).success,
    false,
  );
  assert.equal(labels.safeParse({}).success, false);
  assert.equal(
    labels.safeParse({ technique: ["대화"], tension: ["peak", "calm"] })
      .success,
    false,
  );
  assert.deepEqual(labels.parse({ technique: ["대화", "대화"] }).technique, [
    "대화",
  ]);
});
test("source, scope and cooldown validation", () => {
  for (const patch of [
    { source: "" },
    { cooldown: 0 },
    { cooldown: 51 },
    { sample: { text, speakers: ["진"] } },
    { target: { kind: "genre", genre: "..." } },
  ])
    assert.equal(draftSample.safeParse({ ...base, ...patch }).success, false);
  assert.equal(
    scopeFor({ kind: "genre", genre: "현대 로맨스" }),
    "genre:현대로맨스",
  );
});
test("ranking gates include reviewed labels, original filters, and no auto tag leakage", () => {
  const strict = {
    ...entry,
    labels: labels.parse({
      relationship: ["동료"],
      emotion: ["불안"],
      situation: ["업무"],
      tension: ["build"],
    }),
  };
  const match = (state, s) =>
    rankLibrary([strict], s, state, "계약서", "").length;
  assert.equal(match(r, scene), 0);
  assert.equal(
    match({ ...r, mood: "걱정" }, { ...scene, tension: "build" }),
    1,
  );
  assert.equal(
    match(
      { ...r, status: "친구", mood: "걱정" },
      { ...scene, tension: "build" },
    ),
    0,
  );
  assert.equal(rankLibrary([entry], scene, r, "축구", "").length, 0);
  const edited = { ...entry, labels: labels.parse({ situation: ["전투"] }) };
  assert.equal(rankLibrary([edited], scene, r, "회의", "").length, 0);
  const ranked = rankLibrary([entry], scene, r, "계약서", "");
  assert.deepEqual(
    selectSamples([{ ...ranked[0], minTrust: 9 }], scene, r, "계약서", "", []),
    [],
  );
  assert.deepEqual(selectSamples(ranked, scene, r, "계약서", "", ["커피"]), []);
});
test("dedup, branch-local cooldown and fallback", () => {
  const altered = text.replace("커피", "홍차");
  assert.equal(fingerprint(text), fingerprint(text + " !!"));
  assert.ok(similarity(text, text + " 이제.") >= 0.85);
  assert.ok(similarity(text, altered) < 1);
  const history = [[fingerprint(text)]];
  const blocked = cooldown([entry], history);
  assert.equal(blocked(text), true);
  assert.equal(cooldown([entry], [])(text), false);
  assert.equal(
    cooldown([entry], [...history, ...Array(10).fill([])])(text),
    false,
  );
  assert.deepEqual(
    selectSamples(
      [base.sample],
      { ...scene, fallback: text },
      r,
      "",
      "",
      [],
      blocked,
    ),
    [],
  );
  assert.deepEqual(
    selectSamples(
      [base.sample, { text: text + " 이제." }],
      scene,
      r,
      "",
      "",
      [],
      () => false,
      (a, b) => similarity(a, b) >= 0.85,
    ),
    [text],
  );
});
test("editor review separates cited past from current state, and measures visible rhythm", () => {
  const info = analyze(
    "그때 옛 연인은 말없이 앉아 있었다.\n「안도의 한숨이 나왔다.」",
  );
  assert.ok(info.caution.length >= 2);
  assert.equal(info.signals.pattern, "글말");
  assert.ok(info.evidence.some((x) => x.label === "release"));
  assert.equal(
    info.evidence.some((x) => x.label === "연인"),
    false,
  );
  assert.equal(
    info.evidence.some((x) => x.label === "이별"),
    true,
  );
  assert.equal(
    suggest("고백하지 마.").evidence.some((x) => x.label === "고백"),
    false,
  );
  assert.equal(cooldown([{ ...entry, id: "xyz" }], [["xyz"]])(text), true);
});
test("label regression: counted sessions, professions and incidental scene cues", () => {
  const has = (s, v) => suggest(s).evidence.some((x) => x.label === v);
  assert.equal(
    has("저거 내 돈으로 끊어 준 피티 삼십 회의 덕도 꽤 컸다.", "업무"),
    false,
  );
  assert.equal(has("서 변호사님, 잘 주무셨어요?", "업무"), false);
  assert.equal(has("남자 친구랑 놀러 간다고.", "친구"), false);
  assert.equal(has("전 남자 친구랑 놀러 간다고.", "연인"), false);
  assert.equal(has("아침 회의에 가요.", "업무"), true);
  assert.equal(has("내일 너한테 돈 빌리러 갈게.", "비밀공개"), false);
  assert.equal(has("「키스.」 얼굴보다 대답이 먼저 왔다.", "친밀감"), true);
  assert.ok(
    analyze("키스? 이러다 회의에 늦는다.").caution.some((x) =>
      x.includes("배경"),
    ),
  );
});
test("context labels require passage evidence, not surrounding notes", async () => {
  const { grounded } = await import("../src/lib/labeler.ts");
  const data = grounded(
    {
      slot: "style",
      evidence: [
        { cue: "technique=회상", quote: "그때" },
        { cue: "purpose=접근", quote: "다가왔다" },
        { cue: "emotion=감자", quote: "커피" },
      ],
    },
    draftSample.parse({ ...base, context: { before: "다가왔다" } }),
  );
  assert.equal(data.state, "review");
  assert.equal(data.evidence.length, 1);
  assert.deepEqual(data.labels.purpose, []);
});
test("cross-scene purpose, role separation, direction, avoid, and combined limit", async () => {
  const { parseCues } = await import("../src/lib/curation.ts");
  const cues = parseCues([
    "purpose=회피",
    "emotion=불안",
    "direction=인물→유저",
    "expression=억제",
    "technique=회상",
    "situation=수사",
  ]);
  const build = (text, props) => ({
    draft: { ...base, sample: { text } },
    labels: labels.parse({ purpose: ["회피"], situation: ["업무"], ...props }),
  });
  const staging = {
    slot: "emotion",
    emotion: ["불안"],
    direction: ["인물→유저"],
    expression: ["억제"],
  };
  const pool = [
    build("가", {}),
    build("나", { technique: ["회상"] }),
    build("다", staging),
    build("라", { ...staging, direction: ["인물→타인"] }),
    build("마", { avoid: ["수사"] }),
  ];
  const ranked = rankLibrary(pool, scene, r, "", "", cues);
  assert.deepEqual(
    ranked.map((x) => x.text),
    ["나", "다", "가"],
  );
  const slots = new Map(ranked.map((x) => [x.text, x.slot]));
  assert.deepEqual(
    selectSamples(ranked, scene, r, "", "", [], undefined, undefined, slots),
    ["나", "다"],
  );
  assert.equal(rankLibrary(pool, scene, r, "", "").length, 0);
  const big = "가".repeat(900),
    second = "나".repeat(301);
  assert.deepEqual(
    selectSamples(
      [{ text: second }, { text: big }],
      scene,
      r,
      "",
      "",
      [],
      undefined,
      undefined,
      new Map([[second, "emotion"]]),
    ),
    [big],
  );
});
test("admin proposal sends only passage and supplied context once", async (t) => {
  const { labelDraft } = await import("../src/lib/labeler.ts");
  process.env.ANTHROPIC_API_KEY = "fixture";
  let request;
  const mock = t.mock.method(globalThis, "fetch", async (_, opts) => {
    request = JSON.parse(opts.body);
    const input = {
      slot: "style",
      evidence: [{ cue: "technique=회상", quote: "그때" }],
    };
    return Response.json({
      type: "message",
      id: "msg_test",
      role: "assistant",
      model: request.model,
      content: request.tools
        ? [
            {
              type: "tool_use",
              id: "tool_test",
              name: request.tools[0].name,
              input,
            },
          ]
        : [{ type: "text", text: JSON.stringify(input) }],
      stop_reason: request.tools ? "tool_use" : "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 8 },
    });
  });
  const result = await labelDraft(
    { ...base, source: "private-source", context: { before: "이전장면" } },
    new AbortController().signal,
  );
  assert.equal(mock.mock.callCount(), 1);
  assert.match(JSON.stringify(request.messages), /이전장면/);
  assert.doesNotMatch(JSON.stringify(request.messages), /private-source/);
  assert.equal(result.state, "review");
  assert.deepEqual(result.labels.technique, ["회상"]);
});
test("review context preserves long surrounding passages while bounding metadata", () => {
  for (const [field, max] of Object.entries({
    before: 800,
    after: 800,
    input: 500,
    scene: 200,
    roles: 200,
  })) {
    const valid = (n) =>
      draftSample.safeParse({ ...base, context: { [field]: "가".repeat(n) } })
        .success;
    assert.ok(valid(max));
    assert.ok(!valid(max + 1));
  }
});
test("genre signals rerank and tension caps both slots including legacy passages", async () => {
  const { stylePolicy } = await import("../src/lib/stylePolicy.ts");
  const peak = stylePolicy("궁정 판타지", "peak"),
    build = stylePolicy("시대 미스터리", "build"),
    calm = stylePolicy("SF", "release");
  const a = "가".repeat(351),
    b = "나".repeat(300),
    c = "다".repeat(551);
  const run = (policy) =>
    selectSamples(
      [{ text: a }, { text: b }],
      { ...scene, passage: c },
      r,
      "",
      "",
      [],
      undefined,
      undefined,
      new Map([[b, "emotion"]]),
      policy,
    );
  assert.deepEqual(run(peak), [b]);
  assert.deepEqual(run(build), [a]);
  assert.deepEqual(run(calm), [c, b]);
  const ranked = rankLibrary(
    ["회상", "감각"].map((t) => ({
      ...entry,
      labels: labels.parse({ technique: [t] }),
    })),
    scene,
    r,
    "",
    "",
    {},
    calm,
  );
  assert.equal(ranked[0].weights.genreFit, 12);
  assert.equal(ranked[1].weights.genreFit, 0);
});
test("FEVER genre routing 56 keeps historical style and feedback paired", async () => {
  const { styleVersion } = await import("../src/lib/stylePolicy.ts");
  const { feedback, style54, lucidStyle } = await import("../src/lib/prose.ts");
  for (const g of ["현대 로맨스", "시대 미스터리", "추리", "모험", ""])
    assert.equal(styleVersion(g), 55);
  for (const g of [
    "궁정 판타지",
    "스포츠 성장물",
    "sf 드라마",
    "공상 과학",
    "ＳＦ 로맨스",
  ])
    assert.equal(styleVersion(g), 54);
  assert.match(style54, /70~80%/);
  assert.match(lucidStyle, /75~80%/);
  const h = Array(2).fill("가".repeat(73) + "\n“" + "나".repeat(25) + "”");
  assert.doesNotMatch(JSON.stringify(feedback(h, 54)), /관찰과 행동 보강/);
  assert.match(JSON.stringify(feedback(h, 55)), /관찰과 행동 보강/);
});
test("57 uses 54 rhythm across genres and preserves comparison modes", async () => {
  const { activeStyle } = await import("../src/lib/stylePolicy.ts");
  const { feedback, style54, style57 } = await import("../src/lib/prose.ts");
  for (const g of [
    "현대 로맨스",
    "시대 미스터리",
    "궁정 판타지",
    "스포츠",
    "SF",
    "",
  ]) {
    assert.equal(activeStyle(g, "57"), 57);
    assert.equal(activeStyle(g, "54"), 54);
    assert.equal(activeStyle(g, "55"), 55);
  }
  assert.equal(activeStyle("로맨스", "56"), 55);
  assert.equal(activeStyle("SF", "56"), 54);
  assert.equal(activeStyle("SF", ""), 65);
  assert.match(style57, /v1\.1/);
  assert.match(style54, /v1\.0/);
  const h = Array(3).fill("가".repeat(73) + "\n“" + "나".repeat(25) + "”");
  assert.deepEqual(feedback(h, 57), feedback(h, 54));
});

test("65 requires current situation or purpose plus corroboration for turn references", async () => {
  const { activeStyle } = await import("../src/lib/stylePolicy.ts");
  assert.equal(activeStyle("", "65"), 65);
  const candidate = {
    ...entry,
    labels: labels.parse({
      situation: ["수사"],
      purpose: ["회피"],
      technique: ["회상"],
    }),
  };
  const rank = (cues) => rankLibrary([candidate], scene, r, "", "", cues)[0];
  assert.equal(rank({ purpose: ["회피"] }).turnMatch, false);
  assert.equal(
    rank({ purpose: ["회피"], technique: ["회상"] }).turnMatch,
    true,
  );
  assert.equal(
    rank({ purpose: ["회피"], situation: ["수사"] }).turnMatch,
    true,
  );
  assert.equal(rank({ situation: ["수사"] }).turnMatch, false);
  assert.equal(rank({}), undefined);
});
test("65 keeps at most one extra turn reference last and shares the 1200 character cap", () => {
  const a = "가".repeat(400),
    b = "나".repeat(400),
    c = "다".repeat(400),
    d = "라".repeat(401);
  const slots = new Map([
    [a, "style"],
    [b, "emotion"],
    [c, "turn"],
    [d, "turn"],
  ]);
  const select = (pool, blocked = []) =>
    selectSamples(
      pool.map((text) => ({ text })),
      scene,
      r,
      "",
      "",
      blocked,
      undefined,
      undefined,
      slots,
    );
  assert.deepEqual(select([d, c, b, a]), [a, b, c]);
  assert.deepEqual(select([d, b, a]), [a, b]);
  assert.deepEqual(select([d, c]), [d]);
  assert.deepEqual(select([c, b, a], ["다"]), [a, b]);
});
