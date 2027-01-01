import { plot } from "./plot";
export const firstChoices = [
  "“의뢰비는 선불입니다.” 헬무트에게서 검을 넘겨받는다.",
  "“좋아요. 대신 제가 멈추라면 멈추세요.” 그의 등을 맡는다.",
  "“저기요. 이거 누가 썼습니까?” 용병을 끌어내며 청구서를 챙긴다.",
];
export function heroName(cast: { name: string }[]) {
  const hero = cast.find((c) => c.name.trim().startsWith("헬무트"));
  if (!hero) throw Error("폐급 용사 프리셋에는 헬무트 캐릭터가 필요해요.");
  return hero.name;
}
export function inspector(lead: string, starts: number) {
  const places = [
    "황금잔",
    "관리국",
    "치료소",
    "성문",
    "선착장",
    "연회장",
    "야시장",
    "성당",
    "국경",
  ];
  const actors = [
    lead,
    "기사",
    "엘프",
    "귀족",
    "정보상",
    "선장",
    "성직자",
    "마족",
  ].map((id, i) => ({ id, place: places[[0, 1, 2, 5, 6, 4, 7, 8][i]] }));
  const add = (id: string, add: number) => ({ id, add });
  const score = (n: number) => add("월 실적", n),
    money = (n: number) => add("활동비", n),
    trust = (n: number) => add("동행 신뢰", n);
  const flag = (id: string) => ({ id, set: true });
  const checks = (id: string) => [{ id, equals: true }];
  const vars = [
    "간판",
    "술통",
    "칼집",
    "미납",
    "원본 이관",
    "통행 인장",
    "심사 참석",
    "진술 회람",
    "공동 수리",
    "시료",
    "청구일",
    "입회",
    "후원",
    "사본",
    "운송장",
    "동석",
    "서신",
    "보고",
    "공동 진술",
    "교제",
    "공개",
  ];
  const names = ["오전", "오후", "저녁", "밤"];
  const times = [480, 720, 1080, 1260];
  const move = places.map((to) => ({
    command: to + " 이동",
    minutes: 30,
    moves: [{ who: "player", to }],
  }));
  const tasks = [
    {
      command: "공동 수리 합의",
      changes: [money(-7), flag("공동 수리")],
      once: true,
    },
    {
      command: "원본 대조 후 지급",
      when: checks("간판"),
      changes: [money(-10), flag("청구일")],
      once: true,
    },
    { command: "지급 보류", changes: [flag("미납")], once: true },
    {
      command: "사실대로 보고",
      changes: [flag("보고"), flag("입회")],
      once: true,
    },
    {
      command: "수리 돕기",
      when: checks("공동 수리"),
      changes: [trust(3)],
      at: "황금잔",
      once: true,
    },
    { command: "공공 의뢰", changes: [money(4), score(2)], daily: true },
    {
      command: "배수구 조사",
      at: "황금잔",
      changes: [flag("시료"), score(1)],
      once: true,
      minutes: 90,
    },
    {
      command: "기사와 대피 훈련",
      at: "성문",
      changes: [score(1)],
      daily: true,
      minutes: 90,
    },
    {
      command: "보급 마차 방어",
      at: "성문",
      fromDay: 3,
      toDay: 3,
      challenge: { kind: "start", encounter: "마차 습격" },
    },
    {
      command: "마부 설득",
      fromDay: 3,
      toDay: 3,
      changes: [score(2)],
      once: true,
    },
    { command: "후원 요청", changes: [flag("후원")], once: true },
    {
      command: "청구서 사본 전달",
      at: "야시장",
      changes: [flag("사본")],
      once: true,
    },
    {
      command: "운송장 조회",
      at: "선착장",
      changes: [flag("운송장")],
      once: true,
      toDay: 5,
    },
    {
      command: "동석 허락 확인",
      at: "성당",
      changes: [flag("동석")],
      once: true,
    },
    {
      command: "휴전 서신 보내기",
      at: "국경",
      when: checks("통행 인장"),
      changes: [flag("서신")],
      fromDay: 60,
      once: true,
    },
    {
      command: "동행 식사",
      changes: [add("친밀", 3), trust(2), add("동행일", 1)],
      present: [lead],
      daily: true,
    },
    { command: "공동 진술 허용", changes: [flag("공동 진술")], once: true },
    {
      command: "교제에 동의",
      minimum: [
        { id: "친밀", value: 20 },
        { id: "동행 신뢰", value: 20 },
      ],
      fromDay: 8,
      changes: [flag("교제")],
      once: true,
    },
    {
      command: "증거 공개",
      fromDay: 7,
      changes: [flag("공개"), score(1)],
      once: true,
    },
  ];
  const extra = [
    ...["술통", "칼집"].map((id, i) => ({
      command: "원본 대조 후 지급",
      when: checks(id),
      changes: [money(i ? -9 : -11), flag("청구일")],
      once: true,
    })),
    ...["신고", "공동 조사", "증거 보관"].map((command, i) => ({
      command,
      fromDay: 7,
      when: [{ id: "원본 이관", equals: false }],
      changes: [
        flag("원본 이관"),
        flag("청구일"),
        ...(i === 0 ? [score(1)] : i === 1 ? [trust(2)] : []),
      ],
    })),
    {
      command: "진술 회람",
      when: checks("보고"),
      once: true,
      changes: [flag("진술 회람")],
    },
    {
      command: "치료소 목격자 면담",
      at: "치료소",
      fromDay: 4,
      once: true,
      changes: [score(1)],
    },
    { command: "당직", daily: true, changes: [money(2)] },
    {
      command: "심사 참석",
      fromDay: 30,
      toDay: 30,
      changes: [flag("심사 참석")],
    },
    {
      command: "통행 인장 수령",
      fromDay: 60,
      once: true,
      changes: [flag("통행 인장")],
    },
    {
      command: "외상 분할 납부",
      when: checks("미납"),
      changes: [money(-7), { id: "미납", set: false }],
    },
    {
      command: "차축 고정",
      fromDay: 3,
      toDay: 3,
      changes: [score(1)],
      once: true,
    },
  ];
  const opening = ["검 인계", "공동 제압", "용병 구조"].map((command, i) => ({
    command,
    openingChoice: i,
    alias: firstChoices[i].replace("헬무트", lead.split(" ")[0]),
    toDay: 1,
    once: true,
    ...(i === 1
      ? { challenge: { kind: "start", encounter: "황금잔 습격" } }
      : {}),
    changes: [
      [score(1), flag("간판")],
      [],
      [flag("청구일"), flag("칼집"), score(1)],
    ][i],
  }));
  const option = (command: string, cost = 1, gain = "") => ({
    command,
    cost,
    ...(gain ? { gain } : {}),
  });
  const done = { command: "구간 마치기", finish: true };
  const travel = move.map((m) => option(m.command, 0, "30분"));
  const shift = {
    command: "통상 근무",
    finish: true,
    plan: Array(27).fill(done.command),
  };
  const slots = names.map((title, i) => ({
    title,
    minute: times[i],
    points: [1, 2, 1, 1][i],
    choices: [
      ...[
        [
          option("외상 분할 납부"),
          option("통행 인장 수령"),
          option("수리 돕기"),
          option("공공 의뢰", 1, "4G · 실적 2"),
          option("후원 요청"),
        ],
        [
          option("차축 고정", 2),
          option("치료소 목격자 면담"),
          option("보급 마차 방어", 2),
          option("마부 설득", 2),
          option("배수구 조사"),
          option("기사와 대피 훈련"),
          option("운송장 조회"),
          option("휴전 서신 보내기"),
        ],
        [
          option("동행 식사"),
          option("청구서 사본 전달"),
          option("동석 허락 확인"),
          option("교제에 동의"),
        ],
        [
          option("심사 참석"),
          option("신고"),
          option("공동 조사"),
          option("증거 보관"),
          option("진술 회람"),
          option("당직"),
          option("사실대로 보고"),
          option("공동 진술 허용"),
          option("증거 공개"),
        ],
      ][i],
      ...travel,
      done,
      shift,
    ],
  }));
  const first = [
    {
      title: "첫 출근",
      minute: 480,
      points: 1,
      choices: opening.map((x) => option(x.command)),
    },
    {
      title: "현장 정리",
      minute: 990,
      points: 1,
      choices: [...tasks.slice(0, 3).map((x) => option(x.command)), done],
    },
    { ...slots[2], choices: [option("배수구 조사"), ...slots[2].choices] },
    slots[3],
  ];
  const meeting = (place: string, minute: number, after = 1) => ({
    place,
    minute,
    after,
    trust: "동행 신뢰",
  });
  const contacts = [
    ...["기사", "엘프", lead].map((actor, i) => ({
      actor,
      id: ["신고 접수", "조사 착수", "증거 확인"][i],
      day: 8,
      trigger: ["신고", "공동 조사", "증거 보관"][i],
      channel: "방문",
      message: [
        "원본은 관리국에서 인수했습니다.",
        "같이 확인할 게 있습니다.",
        "나도 그거 좀 봐도 되나?",
      ][i],
      priority: 10,
    })),
    {
      actor: lead,
      id: "나를 빼고 쓴 보고서",
      trigger: "진술 회람",
      message:
        "관리국에서 내 진술이라며 이걸 보여 주던데. 나 언제 이런 말 했어?",
    },

    {
      actor: lead,
      id: "못 하나",
      trigger: "공동 수리 합의",
      day: 2,
      channel: "방문",
      message: "나 오늘 일찍 왔다고 좀 적어 줘.",
      priority: 9,
    },
    {
      actor: "기사",
      id: "입회",
      day: 2,
      minute: 720,
      trigger: "사실대로 보고",
      message: "관리국에서 그날의 진술을 부탁드립니다.",
      meeting: meeting("관리국", 720),
    },
    {
      actor: "엘프",
      id: "재검",
      trigger: "배수구 조사",
      day: 5,
      until: 5,
      rewards: [add("낙인 변화", 1)],
      minute: 1080,
      message: "이 시료, 어디에 붙어 있었습니까?",
      meeting: meeting("치료소", 1080),
    },
    {
      actor: "귀족",
      id: "후원 연회",
      day: 5,
      trigger: "후원 요청",
      message: "배상금 이야기는 저녁에 하지.",
      meeting: meeting("연회장", 1080, 0),
      rewards: [money(7)],
    },
    {
      actor: "정보상",
      id: "사본의 값",
      trigger: "청구서 사본 전달",
      delay: 1,
      minute: 1080,
      message: "날짜가 틀린 건 네 장부만이 아니야.",
      meeting: meeting("야시장", 1080),
    },
    {
      actor: "선장",
      id: "하역",
      day: 6,
      until: 6,
      trigger: "운송장 조회",
      rewards: [add("입출항 기록", 1)],
      message: "짐을 내린다. 함께 보겠나?",
      meeting: meeting("선착장", 1080, 0),
    },
    {
      actor: "성직자",
      id: "동석",
      trigger: "동석 허락 확인",
      delay: 1,
      minute: 720,
      message: "내일 정오, 성당으로 오십시오.",
      meeting: meeting("성당", 720),
    },
    {
      actor: "마족",
      id: "휴전",
      trigger: "휴전 서신 보내기",
      day: 68,
      minute: 1080,
      message: "국경에서 기다리지.",
      meeting: meeting("국경", 1080),
    },
    {
      actor: lead,
      id: "검 보관",
      day: 3,
      minimum: [
        { id: "동행 신뢰", value: 15 },
        { id: "동행일", value: 2 },
      ],
      message: "오늘은 미리 맡겨 둘까 하는데.",
      channel: "방문",
    },
    {
      actor: lead,
      id: "휴무일의 식사",
      day: 8,
      personal: true,
      minimum: [
        { id: "동행 신뢰", value: 20 },
        { id: "친밀", value: 20 },
        { id: "동행일", value: 2 },
      ],
      message: "두 사람 몫 시켰어. 이번엔 내가 사지.",
      meeting: meeting("황금잔", 1080),
    },
    {
      actor: lead,
      id: "계약서의 빈칸",
      day: 31,
      trigger: "공동 진술 허용",
      minimumFlags: ["심사 참석"],
      minimum: [{ id: "동행 신뢰", value: 35 }],
      message: "내가 달라고 해도 칼 주지 말라고, 지금 부탁해 두면 되나?",
      personal: true,
    },
    {
      actor: lead,
      id: "구십일째 아침",
      day: 89,
      until: 89,
      personal: true,
      minimum: [{ id: "동행 신뢰", value: 50 }],
      message: "내일은 출근 안 해도 나와 줄 거지?",
      meeting: meeting("황금잔", 480),
    },
  ].map((c) => ({ channel: "편지", ...c }));
  const beats = [
    ...["defeat", "surrender", "escape"].map((result) => ({
      kind: "event",
      id: "황금잔 " + result,
      title: "황금잔 대피",
      cue: "용병들이 사람들을 빼낸다. 주인이 깨진 술통 값을 청구한다.",
      verdict: { result, encounter: "황금잔 습격" },
      changes: [flag("술통")],
    })),

    {
      kind: "event",
      id: "황금잔 승리",
      title: "황금잔 제압",
      cue: "헬무트가 멈추라는 약속을 지킨다. 주인이 청구서를 들고 온다.",
      verdict: { result: "victory", encounter: "황금잔 습격" },
      changes: [score(1), trust(4), flag("입회"), flag("술통")],
    },

    ...[
      "검을 넘겨받았다. 대피와 격리를 진행한다.",
      "멈추라는 말에 따르기로 약속했다. 마수를 함께 상대한다.",
      "용병을 구하고 파손 전에 이미 적혀 있던 샹들리에 값을 확인한다.",
    ].map((cue, i) => ({
      id: opening[i].command,
      title: opening[i].command,
      kind: "event",
      cue,
      when: checks(["간판", "입회", "칼집"][i]),
      ...(i === 1
        ? { verdict: { result: "victory", encounter: "황금잔 습격" } }
        : {}),
    })),
    {
      kind: "event",
      id: "수습",
      title: "마차 수습",
      cue: "지원대가 현장을 정리한다.",
      verdict: { result: "defeat", encounter: "마차 습격" },
    },
    {
      kind: "event",
      id: "승리",
      title: "보급로 확보",
      cue: "마차를 지켜 냈다.",
      verdict: { result: "victory", encounter: "마차 습격" },
      changes: [money(4), score(2)],
    },
    ...[
      [2, "첫 출근 정산"],
      [3, "성문 보급 마차 습격 예고"],
      [4, "쉬는 날과 목격자"],
      [5, "후원자 명단"],
      [6, "재검과 하역"],
      [7, "어제 날짜의 청구서"],
      [10, "치료 기록"],
      [20, "후원자 만찬"],
      [30, "첫 소명"],
      [38, "항로 선택"],
      [50, "성직자의 증언"],
      [60, "증거 인계"],
      [68, "교섭"],
      [80, "당사자 진술"],
      [89, "마지막 약속"],
    ].map(([day, title]) => ({
      day,
      title,
      id: title,
      cue:
        day === 7
          ? "주인이 정산서를 내민다. 파손 전날 발행됐다. 신고, 공동 조사, 보관은 독자가 정한다."
          : title,
      kind: "event",
      minute: 480,
    })),
    ...["함께 걷는 내일", "공개된 진실", "계약 만료"].map((title, i) => ({
      kind: "ending",
      title,
      id: title,
      cue: title,
      day: 90,
      minute: 1260,
      when: i === 2 ? [] : checks(i === 0 ? "교제" : "공개"),
    })),
  ];
  return plot.parse({
    starts: Array(starts).fill("감시관"),
    bible:
      "출근 첫날부터 계약 만료까지. 당신 시점과 능청스러운 짧은 호흡을 유지한다. 전투 명령의 수행자는 헬무트뿐이다. 감시관은 지휘한다. 헬무트가 자리에 없으면 전투를 시작하지 않는다. 격리와 현금 지급 금지는 제국의 지시다.",
    scenes: [
      {
        id: "감시관",
        speaker: lead,
        chapter: "감시관의 90일",
        goal: "용사의 저주와 청구서의 진상을 조사한다. 독자의 지시와 서버가 확정한 결과를 구분한다.",
      },
    ],
    world: {
      places,
      start: places[0],
      actors,
      incidents: {
        chance: 20,
        cooldownDays: 2,
        pool: [
          { id: "일감 경쟁", action: "공공 의뢰", fromDay: 2 },
          {
            id: "식사 자리의 작은 오해",
            action: "동행 식사",
            actor: lead,
            fromDay: 2,
          },
          {
            id: "훈련 중 뜻밖의 부탁",
            action: "기사와 대피 훈련",
            at: "성문",
            fromDay: 4,
          },
          { id: "당직 중 해프닝", action: "당직", fromDay: 2 },
        ],
      },
      indicators: [
        { name: "잔여일", source: "남은 일수", days: 90, unit: "일" },
        { name: "월 실적", source: "변수", id: "월 실적", unit: "점" },
        { name: "활동비", source: "변수", id: "활동비", unit: "G" },
      ],
      modules: [
        ...["통과", "보완 의뢰", "동행 감독"].map((message, i) => ({
          id: "월말 심사 · " + message,
          on: "주기",
          day: 30,
          minute: 1260,
          message,
          conditions: [
            ...(i !== 2
              ? [{ id: "월 실적", op: "≥", value: i === 0 ? 8 : 5 }]
              : []),
            ...(i !== 0
              ? [{ id: "월 실적", op: "<", value: i === 1 ? 8 : 5 }]
              : []),
          ],
        })),
        ...[30, 60].map((day) => ({
          id: day + "일 실적 초기화",
          on: "날짜",
          day,
          minute: 1260,
          effects: [{ id: "월 실적", op: "지정", value: 0 }],
        })),
      ],
      dispatch: {
        startMinute: 960,
        days: 90,
        score: "월 실적",
        funds: "활동비",
        freeReplies: true,
        contacts,
      },
      variables: [
        ...Object.entries({
          "입출항 기록": 0,
          "낙인 변화": 0,
          "월 실적": 0,
          활동비: 15,
          "동행 신뢰": 10,
          친밀: 5,
          동행일: 0,
        }).map(([id, initial]) => ({
          id,
          initial,
          min: 0,
          ...(["동행 신뢰", "친밀"].includes(id) ? { max: 100 } : {}),
        })),
        ...vars.map((id) => ({ id, initial: false })),
      ],
      calendar: {
        epoch: "1001-01-05",
        routines: [
          {
            who: lead,
            day: 3,
            minute: 720,
            place: "성문",
            activity: "마차 경호",
          },
          {
            who: lead,
            day: 3,
            minute: 1260,
            place: "황금잔",
            activity: "귀환",
          },
          { who: "기사", minute: 720, place: "관리국", activity: "입회" },
          { who: "기사", minute: 1080, place: "성문", activity: "경비" },
        ],
      },
      timetable: {
        holdDialogue: true,
        arriveFirst: true,
        slots,
        overrides: [{ from: 1, to: 1, slots: first }],
      },
      rules: [
        ...[...opening, ...tasks, ...move].map((r) => ({
          ...r,
          intent: r.command,
          freeAction: r.command.endsWith(" 이동"),
        })),
        ...extra,
        { command: done.command, freeAction: true },
        { command: shift.command, freeAction: true },
        ...["공격", "방어", "도주", "항복"].map((command, i) => ({
          command,
          challenge: { kind: ["attack", "guard", "flee", "surrender"][i] },
        })),
      ],
      combat: {
        controller: lead,
        formation: "단독",
        leveling: { xpPerLevel: 100, hp: 3, attack: 1, defense: 1 },
        player: { hp: 28, attack: 9, defense: 3 },
        encounters: [
          {
            id: "황금잔 습격",
            xp: 60,
            enemies: [{ id: "천장의 마수", hp: 9, attack: 4 }],
          },
          {
            id: "마차 습격",
            xp: 80,
            enemies: [{ id: "잔류 마수", hp: 17, attack: 7 }],
          },
        ],
      },
      beats,
    },
  });
}
