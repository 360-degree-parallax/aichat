import { readFileSync, writeFileSync } from "node:fs";
import { review } from "./engine.mjs";
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const reviews = [
  [
    "gpt-6-luna",
    [3, 2, 4, 3],
    "배급 인장이 채무자의 숨과 이어진다. 미라가 ‘숨부터’를 끝에 붙인다는 지시와 실제 대사 위치가 다르다.",
  ],
  [
    "gpt-6.3-astra",
    [5, 5, 5, 4],
    "짠맛이 나는 동전으로 법칙을 체험시킨다. 거꾸로 찍힌 이름이 결말까지 남는다. 세 번째 선택의 위조 서명은 앞에서 더 짚어 줄 필요가 있다.",
  ],
  [
    "gpt-6.2-sol",
    [4, 5, 5, 4],
    "두 번과 세 번의 종소리가 대사에서 결말로 넘어간다. 후반의 폐를 내주는 계약은 원리를 더 설명해야 한다.",
  ],
  [
    "gpt-5.6-luna",
    [3, 3, 2, 2],
    "봉인 캡슐은 선택을 예고한다. ‘마레의 과거가 회수되고’는 독자가 보게 될 사건을 작법 용어로 대신한다.",
  ],
  [
    "gpt-6.2-astra",
    [5, 5, 5, 5],
    "거스름돈 소리, 부상세, 부레가 하나의 물리적 원리로 이어진다. 살릴 대상을 바꾸면 반대편의 관이 찌그러지는 이유도 명확하다.",
  ],
  [
    "gpt-6.1-terra",
    [3, 3, 3, 4],
    "피난종과 도시 중 어디에 공기를 보낼지 선명하다. 도입의 ‘무엇을 할까?’는 이 작품만의 선택을 보여주지 못한다.",
  ],
  [
    "gpt-6.1-sol",
    [4, 4, 5, 5],
    "한 번 붙으면 굳는 소금 유리가 양자택일을 납득시킨다. 어머니 번호 아래 주인공의 번호가 새겨지는 결말이 좋다.",
  ],
  [
    "gpt-6-sol",
    [2, 3, 3, 3],
    "피가 녹으로 보인다는 발상이 좋다. 첫 문장의 ‘유리의 호흡 유리관’은 인명과 재질이 겹쳐 이해가 늦다.",
  ],
  [
    "gpt-6-astra",
    [5, 5, 4, 5],
    "동생의 외상 부탁이 화폐 설정을 가족의 문제로 바꾼다. 탈출선 표가 장례 명패가 되는 대가도 뚜렷하다.",
  ],
  [
    "gpt-6-luna (high)",
    [3, 3, 3, 3],
    "눈금과 토큰의 감각은 분명하다. 종핵에 든 아버지와 동생의 숨이 어떻게 연결되는지 보강할 필요가 있다.",
  ],
];
const results = reviews.map(([model, scores, note], index) => {
  const id = String.fromCharCode(97 + index);
  const b = read("samples/" + id + ".json");
  const r = review(b);
  if (r.issues.length || r.warnings.length) throw Error(id);
  return {
    id,
    b,
    model,
    scores,
    note,
    paths: r.report.paths.map((x) => x.turns),
    w: r.witnesses,
    hits: r.report.beats.filter((x) => x.kind === "ending" && x.hits).length,
  };
});
const sum = (a) => a.reduce((x, y) => x + y, 0);
const report = `# LUCID 46차 · 마지막 공기를 누구에게 줄까

> ${read("briefs.json")[1]}

같은 [설계 지시문](scripts/author/spec.txt)으로 독립된 모델 에이전트가 생성한 원문이다. 각 1건, 추론 강도 medium, J만 high. 모델 이름을 가리고 도입부를 먼저 읽을 수 있도록 평가표는 뒤에 두었다. 원문의 어색한 표현도 유지했다. 결말은 펼치면 보인다.

${results
  .map(
    ({ id, b, w }) => `## ${id.toUpperCase()} · ${b.title}

${b.opening}

${b.cast.map((c) => "- **" + c.name + "**　" + c.voice).join("\n")}

<details><summary>세계관 · 동기 · 복선 · 결말 원문과 재생 기록</summary>

${b.world}

${b.cast.map((c) => "- " + c.name + "　" + c.goal + " " + c.bond + " (신뢰 " + c.trust + ")").join("\n")}

**물증**　${b.clue}

**반전**　${b.reveal}

${b.endings
  .map(
    (e, i) => `**${e.choice}**　${e.result}

${w[i].length}턴　${w[i].join(" → ")}`,
  )
  .join("\n\n")}

[원본 JSON](scripts/author/samples/${id}.json)

</details>`,
  )
  .join("\n\n")}

## 비교 결과

도입의 구체성, 인물별 대사 구분, 단서와 반전의 연결, 선택과 대가의 인과를 각 5점으로 읽고 평가했다. 1은 누락·모순, 3은 기능 충족, 5는 작품 고유의 장치가 장면에 자연스럽게 작용한 경우다. 단일 평가자의 주관이며 블라인드 심사나 모델 평균이 아니다. 가격 및 처리 시간은 측정하지 않았다.

|표본|모델|도입|대사|복선|대가|합계 /20|자유 탐색 발견 / 전체|탐색 3회 턴 수|
|---|---|---:|---:|---:|---:|---:|---:|---|
${results.map((r) => "|" + [r.id.toUpperCase(), r.model, ...r.scores, sum(r.scores), r.hits + "/" + r.w.length, r.paths.join(", ")].join("|") + "|").join("\n")}

${results.map((r) => "- **" + r.id.toUpperCase() + "** " + r.note).join("\n")}

표본별 45차 자동 플레이 3회, 회당 최대 100턴. 총 ${sum(results.flatMap((r) => r.paths))}턴을 탐색했다. 별도 목표 경로로 ${sum(results.map((r) => r.w.length))}개 결말 모두 도달했다. 최초 설계 수정은 없었다. 공통 컴파일러가 일과와 규칙을 구성했으므로 이 수치로 모델 자체의 게임 로직 작성 실력을 평가할 수 없다.
`;
writeFileSync(new URL("../../AUTHOR46.md", import.meta.url), report);
