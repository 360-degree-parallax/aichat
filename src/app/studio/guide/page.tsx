"use client";
import { Shell } from "../shell";
import { Head } from "../ui";
const steps = [
  [
    "세계관과 캐릭터를 적어요",
    "세계관, 메인 캐릭터의 프로필과 말투 예시, 비공개 지침, 문체를 합쳐 20,000자까지 쓸 수 있어요. 모두 AI만 읽어요.",
  ],
  [
    "글에서 주인공은 {user}로 써요",
    "플레이하는 사람의 이름으로 바뀌고, 은·는 같은 조사도 이름에 맞춰져요.",
  ],
  [
    "캐릭터 이미지를 넣어요",
    "기본 그림은 등장인물 소개와 목록에, 표정 그림은 씬으로 보기에서 말하는 사람이 서 있을 때 보여요. 배경이 투명한 그림이 잘 어울려요. 여러 장을 한 번에 올리려면 파일 이름을 ‘재하_긴장’처럼 지어 주세요.",
  ],
  [
    "프롤로그에서 바로 플레이해요",
    "연출 씬을 고치면 오른쪽 화면에 바로 보여요. 답장을 보내면 실제 AI가 이어서 써요.",
  ],
  [
    "상태값을 만들어요",
    "호감도나 체력처럼 변하는 값을 정하고, 무엇을 하면 얼마나 바뀌는지 출력 규칙에 적어요.",
  ],
  [
    "이벤트와 로어북으로 이야기를 넓혀요",
    "대화에 트리거가 나오고 상태값 조건이 맞을 때만 AI가 읽어요. 로어북은 한 번에 3개까지 전달돼요.",
  ],
  [
    "수정할 곳을 보고 발행해요",
    "플레이 중인 사람은 시작한 버전으로 이어서 하고, 새로 시작하는 사람부터 새 버전을 만나요.",
  ],
];
const grammar = [
  ["차가 멈췄다.", "그냥 쓴 글은 나레이션이에요."],
  ['재하::"내리지 마세요."', "캐릭터의 대사예요. 기본 그림으로 나와요."],
  ['재하_긴장::"내리지 마세요."', "씬으로 보기에서 그 표정으로 나와요."],
  ["재하::'뒤를 보지 않는다.'", "작은따옴표로 쓰면 속마음이에요."],
  ['{user}::"왜요?"', "주인공의 대사예요."],
  [
    "{bg::골목}",
    "장소를 바꿔요. 글 뒤의 배경과 음악이 바뀌어요. 한 줄에 혼자 써요.",
  ],
  [
    "{media::정장}",
    "그림이나 효과음을 불러요. 한 줄에 혼자 써요. 그림은 다음 사람이 말할 때까지 떠 있어요.",
  ],
  [
    "{media::정장|3턴}",
    "그림을 3턴 동안 띄워요. 나온 턴이 첫 턴이고, 프롤로그는 전체가 한 턴이에요. 장소가 바뀌거나 다른 그림이 나오면 먼저 끝나요.",
  ],
  ["{media::정장|5줄}", "그림을 다섯 줄 읽는 동안만 띄워요."],
  ["{music::빗소리}", "배경 음악을 바꿔요. 이름에 없음을 쓰면 꺼져요."],
  [
    "{fx::세트 폭발 강하게}",
    "그림, 빛, 글자, 소리, 진동이 함께 움직여요. 폭발, 심쿵, 위협, 저주 발작, 정적, 회상 중에 골라요.",
  ],
  ["{fx::흔들기 5 6 0.5}", "화면을 흔들어요. 누르면 세기를 바꿀 수 있어요."],
];
export default function Page() {
  return (
    <Shell>
      <main className="st-scroll min-w-0 flex-1 overflow-auto px-4 py-5 md:px-7">
        <div className="flex max-w-[680px] flex-col gap-6">
          <Head title="가이드" note="에피소드 하나를 만드는 순서예요." />
          <ol className="flex flex-col gap-6">
            {steps.map(([title, text], i) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border border-[#C9C9CF] text-[13px] font-bold">
                  {i + 1}
                </span>
                <div>
                  <h2 className="text-[15px] font-bold">{title}</h2>
                  <p className="mt-1 leading-[1.65] text-[#3F3F46]">{text}</p>
                </div>
              </li>
            ))}
          </ol>
          <section id="scene" className="flex scroll-mt-4 flex-col gap-3">
            <h2 className="text-[17px] font-bold">연출 씬 쓰기</h2>
            <p className="leading-[1.65] text-[#3F3F46]">
              한 줄이 한 프레임이에요. 외울 필요 없이 @를 치면 캐릭터, 배경,
              그림, 소리가 나와요. 빨간 밑줄이 보이면 등록되지 않은 이름이니
              오타부터 확인해 주세요.
            </p>
            <dl className="overflow-hidden rounded-xl border border-[#E4E4E7]">
              {grammar.map(([code, text]) => (
                <div
                  key={code}
                  className="grid gap-x-4 gap-y-1 border-b border-[#E4E4E7] px-4 py-3 last:border-0 sm:grid-cols-[240px_1fr]"
                >
                  <dt className="font-semibold text-[#9D1F54]">{code}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </main>
    </Shell>
  );
}
