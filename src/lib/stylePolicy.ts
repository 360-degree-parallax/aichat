export type ProseVersion = 54 | 55 | 57 | 65;
export function activeStyle(
  genre: string,
  mode = process.env.FEVER_STYLE_MODE,
): ProseVersion {
  if (mode === "56") return styleVersion(genre);
  if (mode === "54" || mode === "55") return mode === "54" ? 54 : 55;
  return mode === "57" ? 57 : 65;
}
export function stylePolicy(genre = "", tension?: string) {
  const [prefer, guide] = /추리|미스터리|스릴러|공포/.test(genre)
    ? ["감각 행동묘사 복선회수", "관찰한 물증과 시간 순서로 의심을 좁힌다."]
    : /스포츠|운동/.test(genre)
      ? ["행동묘사 대화", "경기 직전 몸의 감각과 경쟁의 호흡을 살린다."]
      : /SF|공상과학|사이언스/i.test(genre)
        ? [
            "감각 행동묘사 대조",
            "낯선 환경을 인물에게 익숙한 작업과 감각으로 보여 준다.",
          ]
        : /궁정|판타지|사극/.test(genre)
          ? ["침묵 행동묘사 대조", "신분과 의례가 행동에 끼치는 제약을 살린다."]
          : /로맨스|연애|미연시/.test(genre)
            ? [
                "내적논평 침묵 대화",
                "말로 감추려는 마음을 사소한 동작에 남긴다.",
              ]
            : ["", ""];
  const peak = tension === "peak",
    build = tension === "build";
  return {
    prefer: prefer.split(" ").filter(Boolean),
    max: peak ? 350 : build ? 550 : 1200,
    count: peak || build ? 1 : 2,
    guide:
      guide +
      (peak
        ? " 위기 절정. 예문은 동작의 박자만 약하게 참고. 농담·여담 없이 현재의 압박을 유지."
        : build
          ? " 긴장 상승. 예문은 관찰의 리듬만 가볍게 참고. 긴장을 풀지 않는다."
          : tension === "release"
            ? " 긴장 해소. 예문의 여운과 반응의 간격만 참고."
            : " 평상. 예문의 문장 호흡과 반응 강도만 참고."),
  };
}
export type StylePolicy = ReturnType<typeof stylePolicy>;

// First recognized genre wins for hybrid titles. Unknown genres keep the prior default.
export function styleVersion(genre: string): 54 | 55 {
  const first = genre
    .normalize("NFKC")
    .replace(/\s/g, "")
    .match(
      /궁정|스포츠|운동|SF|공상과학|사이언스|로맨스|연애|미연시|추리|미스터리|스릴러|공포/i,
    )?.[0];
  return first && /궁정|스포츠|운동|SF|공상과학|사이언스/i.test(first)
    ? 54
    : 55;
}
