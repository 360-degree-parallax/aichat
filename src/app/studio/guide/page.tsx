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
    "감정마다 이미지를 넣으면 대사에 맞춰 바뀌어요. 여러 장을 한 번에 올리려면 파일 이름을 ‘재하_긴장’처럼 지어 주세요.",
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
        </div>
      </main>
    </Shell>
  );
}
