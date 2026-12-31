// Sample content for the local demo. Image names are files in ./seed-images.
// Publish order matters: the last work is the newest and leads the home banner.
const person = (name, image, line, extra = {}) => ({
  name,
  description: line + " 데모용 설정.",
  line,
  image,
  ...extra,
});
function simple(title, tagline, penName, image, tags, genres, extra = {}) {
  const [name, line] = extra.lead ?? ["지호", "왔어?"];
  return {
    author: penName,
    plays: extra.plays ?? 1,
    likes: extra.likes ?? 0,
    lucidOnly: !!extra.lucidOnly,
    shelves: extra.shelves ?? [],
    draft: {
      title,
      tagline,
      intro: tagline + ".",
      world: "평범한 오늘의 도시.",
      cover: image,
      genre: genres[0],
      ageRating: "15세",
      tags,
      cast: extra.cast ?? [person(name, image, line)],
      prologue: tagline + ".",
      teaser: [{ speaker: name, text: line, asset: image }],
      starts: [
        { title: "첫 장면", scene: tagline + ". " + name + "이 말을 건다." },
      ],
    },
  };
}

const focus = [
  ["Ltk", 64, 20],
  ["Lb05", 50, 16],
  ["Lb18", 50, 16],
  ["Lb08", 52, 12],
  ["Lb07", 50, 12],
  ["ceo", 50, 12],
  ["guest", 52, 20],
  ["film", 52, 20],
  ["four", 12, 20],
];

export const works = [
  simple(
    "첫 녹음",
    "헤드폰 너머의 목소리",
    "온점",
    "vox",
    ["음악", "일상"],
    ["현대"],
    {
      shelves: ["starter"],
      plays: 2,
    },
  ),
  simple(
    "네 번째 연습실",
    "한 명은 내일 떠난다",
    "온점",
    "four",
    ["아이돌", "팀"],
    ["아이돌"],
    {
      shelves: ["starter"],
      plays: 3,
    },
  ),
  simple(
    "밤샘 조",
    "과제는 하나, 책상도 하나",
    "유리컵",
    "film",
    ["캠퍼스", "라이벌"],
    ["캠퍼스"],
    {
      shelves: ["starter"],
      plays: 4,
    },
  ),
  simple(
    "대표님의 번호",
    "받지 말라던 전화를 받았다",
    "보리차",
    "ceo",
    ["오피스", "재회"],
    ["현대"],
    {
      shelves: ["dawn"],
      plays: 2,
    },
  ),
  simple(
    "끊지 마",
    "새벽 두 시의 통화",
    "밤산책",
    "ed2",
    ["현대", "통화"],
    ["로맨스"],
    {
      lucidOnly: true,
      shelves: ["dawn"],
      plays: 5,
    },
  ),
  simple(
    "파도가 그치면",
    "섬에 남은 건 둘뿐",
    "먹구름",
    "sea",
    ["섬", "재회"],
    ["로맨스"],
    {
      lucidOnly: true,
      shelves: ["dawn"],
      plays: 6,
    },
  ),
  simple(
    "산책 대행",
    "돈은 됐고 커피 한 잔",
    "보리차",
    "dog",
    ["일상", "힐링"],
    ["현대"],
    {
      lucidOnly: true,
      plays: 7,
    },
  ),
  simple(
    "수영장 열쇠",
    "선배가 열쇠를 두고 갔다",
    "유리컵",
    "ed3",
    ["캠퍼스", "첫사랑"],
    ["캠퍼스"],
    {
      lucidOnly: true,
      plays: 8,
      lead: ["선우", "열쇠, 네가 갖고 있지"],
    },
  ),
  simple(
    "옆방 볼륨 좀",
    "룸메이트가 문을 두드렸다",
    "온점",
    "da2",
    ["룸메이트", "음악"],
    ["현대"],
    {
      lucidOnly: true,
      plays: 9,
      lead: ["다온", "들렸어? 방금 그거"],
    },
  ),
  simple(
    "마지막 손님",
    "문 닫을 시간에 온 사람",
    "밤산책",
    "guest",
    ["현대", "카페"],
    ["현대"],
    {
      shelves: ["starter"],
      plays: 12,
      likes: 2,
      lead: ["태오", "한 잔만 더 주세요"],
    },
  ),
  simple(
    "무대 뒤 3분",
    "마이크가 아직 켜져 있다",
    "온점",
    "ia",
    ["아이돌", "비밀연애"],
    ["아이돌"],
    {
      shelves: ["starter"],
      plays: 14,
      likes: 3,
      lead: ["이안", "거기 있는 거 알아요"],
      cast: [
        person("이안", "ia", "거기 있는 거 알아요"),
        person("재하", "jae", "주차장에 차 대 놨습니다"),
        person("은호", "eun", "답장 안 해도 돼"),
        person("다온", "da", "형 지금 어디야"),
      ],
    },
  ),
  {
    author: "먹구름",
    comments: [
      [
        "달밤",
        "두 번째 밤에 편의점 가면 컵라면을 두 개 산다. 왜 두 개인지 물어보세요.",
      ],
      ["소금빵", "말이 짧은데 답은 꼭 해 줘요."],
    ],
    plays: 10,
    likes: 3,
    lucidOnly: true,
    shelves: [],
    draft: {
      title: "목적지 미정",
      tagline: "행선지를 묻지 않는 경호원",
      intro: "계약서 한 장으로 시작된 밀착 경호.",
      world:
        "현대의 서울. 의뢰인에게는 하루 종일 경호원이 따라붙는다. 계약의 이유는 아직 밝혀지지 않았다.",
      genre: "로맨스",
      ageRating: "15세",
      tags: ["경호원", "밀착", "현대", "존댓말"],
      cover: "Ltk",
      playBackground: "bgSt",
      playFocus: 62,
      gallery: ["Lb05", "Lb18", "Lb08", "Lb07"],
      cast: [
        {
          name: "재하",
          description:
            "28세 경호원. 짧은 존댓말을 쓴다. 묻는 말에만 답하고, 말하기 전에 거울을 본다.",
          age: 28,
          job: "경호원",
          line: "묻는 말에만 답한다. 먼저 묻는 건 길뿐이다.",
          traits: ["짧은 존댓말", "거울을 본다"],
          image: "Lb08",
          standing: "stJ",
        },
        {
          name: "도윤",
          description:
            "31세 대표. 반말과 존댓말을 섞는다. 약속 시간에 늦게 온다.",
          age: 31,
          job: "대표",
          line: "계약서를 쓴 사람. 이유는 아직 말하지 않았다.",
          traits: ["반말 섞음", "늦게 온다"],
          image: "ceo",
          standing: "stD",
        },
      ],
      prologue: "퇴근길, 모르는 남자가 차 문을 열어 주었다.",
      teaser: [
        { speaker: "재하", text: "오늘부터 제가 모십니다.", asset: "Ltk" },
        {
          speaker: "재하",
          text: "어디로 모실까요.\n정하실 때까지 그냥 달리겠습니다.",
          asset: "Ltk",
        },
        { speaker: "재하", text: "컵라면은 두 개 샀습니다.", asset: "Lb05" },
        { speaker: "도윤", text: "이유는 나중에 말할게.", asset: "ceo" },
        { speaker: "재하", text: "문은 열어 두겠습니다.", asset: "Lb18" },
      ],
      starts: [
        {
          title: "퇴근길 뒷좌석",
          // Tagged like a reply, so the opening plays line by line.
          scene: [
            "차가 집 앞 골목에 멈춰 선다. 나는 뒷좌석에 앉아 있다.",
            "[대사|재하] 먼저 내리지 마세요. 골목부터 보고 오겠습니다.",
            "[대사|도윤] 서명한 건 너야. 이제 와서 무서워?",
            "[선택] 같이 내린다",
            "[선택] 차 안에서 기다린다",
            "[선택] “누가 있어요?”",
          ].join("\n"),
          when: "1일차 23:41",
          where: "차 안",
          role: "나는 경호를 처음 받는 사람",
          image: "Ltk",
        },
        {
          title: "새벽 편의점",
          scene:
            "3일차 새벽 2시 10분. 집 앞 편의점에서 재하가 컵라면 두 개를 들고 서 있다.",
          when: "3일차 02:10",
          where: "집 앞",
          role: "나는 잠이 안 오는 사람",
          image: "Lb05",
        },
        {
          title: "열린 문",
          scene:
            "7일차 저녁 7시 30분. 사무실 문이 열리고 재하가 들어오려다 멈춘다.",
          when: "7일차 19:30",
          where: "사무실",
          role: "나는 계약을 끝내려는 사람",
          image: "Lb18",
        },
      ],
    },
  },
];

// Attach crop focus to every work that uses one of these images.
for (const { draft } of works) {
  const used = JSON.stringify(draft);
  const found = focus.filter(([name]) => used.includes('"' + name + '"'));
  if (found.length)
    draft.focus = found.map(([asset, x, y]) => ({ asset, x, y }));
}
