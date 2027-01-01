// What changed in the service, newest first. The line on top of home opens it.
// Add one here with the release that brings the change. Works stay unnamed.
export type Update = { date: string; title: string; lines: string[] };
export const updates: Update[] = [
  {
    date: "2027-01-02",
    title: "홈이 새로워졌어요",
    lines: [
      "큰 포스터를 옆으로 넘기며 이야기를 골라요.",
      "읽던 이야기는 홈에서 바로 이어서 읽을 수 있어요.",
    ],
  },
  {
    date: "2027-01-02",
    title: "월드가 열렸어요",
    lines: [
      "한 이야기에서 대화를 100턴 나누면 그 이야기의 월드에 들어갈 수 있어요.",
      "인물들의 소식과 작은 게임처럼 이야기 밖의 화면을 만나요.",
      "진행하던 이야기는 스토리 메뉴에 모여 있어요.",
      "작품을 다시 시작할 때 직전 대화에서 이어갈지 물어봐요.",
    ],
  },
  {
    date: "2027-01-01",
    title: "하루를 직접 골라 보내요",
    lines: [
      "이야기 속 날짜와 시간이 대화 화면 위에 보여요.",
      "오늘 할 일을 고르면 그만큼 하루가 지나가요.",
      "누구와 언제 만나기로 했는지 일주일 일정으로 볼 수 있어요.",
      "새로 시작한 이야기부터 적용돼요.",
    ],
  },
  {
    date: "2027-01-01",
    title: "글로 읽는 스토리 버전이 생겼어요",
    lines: [
      "대화 화면에서 메뉴 아래 버튼을 누르면 바뀌어요.",
      "배경과 인물 그림 대신 글이 이어지고, 중요한 순간에만 그림이 떠요.",
    ],
  },
];
