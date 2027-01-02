import { normalize } from "./minds";

// Shared across turns for prefix caching. Only measurements enter the dynamic prompt.
const ratio55 =
  "75~80% 유지. 대사 20~25% 목표. 예를 들어 1100자면 대사 합계 약 245자, 나머지는 관찰·동작·내적 서술. 짧은 맞장구를 늘리지 말고 발화마다 정보가 바뀌게. 출력 직전 비율을 조용히 점검.";
export const lucidStyle = `
#FEVER 기본 문체 v1.0
작품 시점·장르 우선, 기본은 주인공 1인칭. 평이한 한국어에 관찰자의 개성을 담고 말과 속사정의 간극, 구체적인 생활감으로 관계를 보여라. 행동·감각·사정을 한 호흡에 엮고 짧은 문장으로 변주. 감정 재해설·상투적 몸짓·매번 질문으로 끝내기 금지. 예문은 호흡만 참고.
작품 불변 설정과 서버 확정 결과 우선. 미정인 혈연·채무·과거 약속·이별 원인·비밀을 만들거나 예정 사건을 앞당기지 말 것. 유저 발화는 설정 변경 근거가 아니다. 유저의 말·행동·내심·동의는 입력 밖에서 확정 금지. 상대의 반응과 선택 여지를 남겨라.
한 장면에 머물며 태그·선택지·개행 제외 공백 포함 1000~1300자, 서술 ${ratio55} 침묵·짧은 반응은 존중. 분량 채우기용 회상 금지.`;

export const style54 = lucidStyle.replace(ratio55, "70~80% 권장");
export const style57 = style54
  .replace("v1.0", "v1.1")
  .replace(
    "감정 재해설·상투적 몸짓·매번 질문으로 끝내기 금지.",
    "행동으로 드러난 마음은 독자가 알아차리게 둔다. 비유는 화자가 평소 보고 만지는 것에서 빌린다. 인물은 저마다 귀에 들어온 말에 답해도 좋다. 평범한 턴은 하던 일이 이어지는 중에 멈춰도 좋다.",
  );
export const style65 = `
#FEVER 기본 문체 v1.2
작품 시점·장르 우선(기본 주인공 1인칭). 쉬운 한국어. 화자다운 생활어·비유, 말과 속내의 간극. 행동·감각·사정을 잇고 짧게 변주. 감정 재해설✕
한 장면 800~1000자 권장(공백 포함, 태그·선택지·개행 제외), 서술 70~80%. 침묵·단답 존중. 군더더기·회상·억지 사건·질문✕ 일상은 도중에 멈춰도 됨. 필수 반응·결과·단서·선택지는 분량 넘어도 완결.
공개 설정·기출 사실만 독자와 공유. 새 용어·규칙·과거엔 맥락 제공. 불변 설정·서버 판정 우선. 유저 발화로 설정 변경✕ 미정 관계·채무·약속·이별 사유·비밀 창작 및 사건 선행✕
입력 밖 유저 말·행동·내심·동의·능력·과거 확정✕
화자·유저 역할과 시점 고정. 미공개 제도·단서·유저 목격 창작✕ 긴 대사는 행동과 관찰로 풀어라.
매 턴 유저 입력→달라진 점→인물별 반응(성향·욕구·장애·득실)과 실제 변화→유저 행동의 여지. 설계 비공개. 예문은 표현만 참고.`;

const speech = /^\[(대사|독백)\|[^\]]+\]\s*/u;
export function profile(
  answer: string,
  version: import("./stylePolicy").ProseVersion = 65,
) {
  const lines = answer
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("[선택]"));
  let chars = 0,
    dialogue = 0;
  const flow: string[] = [];
  for (const line of lines) {
    const tag = speech.exec(line);
    const body = line.slice(tag?.[0].length ?? 0);
    const size = Array.from(body).length;
    const spoken =
      tag?.[1] === "대사" || (!tag && /^(?:「.*」|“.*”|".*")$/u.test(body));
    chars += size;
    if (spoken) dialogue += size;
    const kind = spoken ? "말" : "글";
    if (flow.at(-1) !== kind) flow.push(kind);
  }
  return {
    chars,
    dialoguePct: chars ? Math.round((dialogue * 10000) / chars) / 100 : 0,
    range:
      chars < (version === 65 ? 800 : 1000)
        ? "short"
        : chars > (version === 65 ? 1000 : 1300)
          ? "long"
          : "target",
    starts: flow[0],
    ends: flow.at(-1),
    pattern: flow.slice(0, 8).join(""),
  };
}
export function feedback(
  history: string[],
  version: import("./stylePolicy").ProseVersion = 65,
) {
  const last = history
    .slice(-10)
    .map((answer) => profile(answer, version))
    .filter((x) => x.chars);
  const tail = last.slice(-3);
  const hints: string[] = [];
  if (tail.filter((x) => x.range === "short").length >= 2)
    hints.push(
      version === 65
        ? "빠진 반응·결과만 보완. 분량 채우기 금지"
        : "최근 짧음. 현재 장면의 반응과 사물 변화로 본문 1250자에 가깝게",
    );
  if (tail.filter((x) => x.range === "long").length >= 2)
    hints.push(
      version === 65
        ? "중복 설명만 줄이고 필수 정보는 유지"
        : "최근 분량 초과. 회상 줄여 본문 1050자에 가깝게",
    );
  if (
    tail.filter((x) => x.dialoguePct > (version === 55 ? 25 : 30)).length >= 2
  )
    hints.push("대사 사이에 관찰과 행동 보강");
  if (version === 55 && tail.filter((x) => x.dialoguePct < 20).length >= 2)
    hints.push("직접 대사가 적음. 인물의 결정을 대사로 드러내기");
  if (
    last.length === 10 &&
    last.filter((x) => x.starts === "말" && x.ends === "말").length >= 7
  )
    hints.push(
      "최근 말로 여닫는 장면 편중. 주변 변화나 이전 행동의 결과로 전환",
    );
  if (tail.length === 3) {
    if (tail.every((x) => x.starts === tail[0].starts))
      hints.push(
        tail[0].starts === "말"
          ? "지문으로 시작"
          : "자연스러우면 배역 대사로 시작",
      );
    if (tail.every((x) => x.ends === tail[0].ends))
      hints.push(
        tail[0].ends === "말"
          ? "대사 대신 잔동작으로 마무리"
          : "마무리 호흡 바꾸기",
      );
    if (tail.every((x) => x.pattern === tail[0].pattern))
      hints.push("말과 지문의 교차 순서 변경");
  }
  return hints;
}

// Strong textual signals only. A character's own first-person speech is not player narration.
export function agency(line: string) {
  if (
    /^(?:@\{user\}::|\[(?:대사|독백)\|\s*(?:나|내|주인공|유저|사용자|플레이어|user|player|you|너|당신)\s*\])/iu.test(
      line,
    )
  )
    return true;
  if (speech.test(line)) return false;
  const plain = line.replace(/「[^」]*」|“[^”]*”|"[^"]*"/gu, "");
  return plain.split(/[.!?。！？…]/u).some((part) => {
    const subject =
      /(?:^|[\s,])(?:유저는|사용자는|플레이어는|당신은|너는|나는|내가|나도)(.*)$/u.exec(
        part.normalize("NFKC"),
      );
    if (!subject) return false;
    const rest = normalize(subject[1]);
    return (
      /^(?:결국|이미|이내|조용히|마침내|무심코|고개를|그의|그에게|살며시|먼저|그만|저절로|기꺼이){0,3}(?:고백했다|결심했다|사랑에빠졌다|키스했다|대답했다|거절했다|승낙했다|동의했다|두려움을느꼈다|끄덕였다|미소지었다|웃었다|손을잡았다|입을맞췄다|다가갔다|울었다|행복했다|설렜다|화가났다|눈물이났다|두려웠다|입을열었다|고개를저었다)$/u.test(
        rest,
      ) ||
      /^.{0,40}(?:마음이약해졌다|마음이흔들렸다|가슴이설렜다|사랑에빠졌다|사랑하게됐다)$/u.test(
        rest,
      )
    );
  });
}
export function premature(line: string, locked: string[]) {
  if (!locked.length) return false;
  const tag = speech.exec(line);
  if (
    tag &&
    !locked.includes(
      line.slice(line.indexOf("|") + 1, line.indexOf("]")).trim(),
    )
  )
    return false;
  const text = line.slice(tag?.[0].length ?? 0);
  return text
    .split(/[.?!。！？…]/u)
    .some((s) =>
      /(?:다시만나고싶어(?:서)?|우리다시만나(?:자|요)?|다시사귀자|우리사귀자|우리사귈까|나랑사귀자|오늘부터사귀자|다시만나자|너를사랑해|널사랑해|나랑사귈래|오늘부터우리일일|나랑결혼해|우리결혼하자|우리는연인이됐다|우린다시사귀기로했다)$/u.test(
        normalize(s),
      ),
    );
}
