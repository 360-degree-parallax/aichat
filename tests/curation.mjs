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
