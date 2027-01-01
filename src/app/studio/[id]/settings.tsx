"use client";
import type { Model } from "../../../lib/models";
import type { Full } from "../../../lib/upgrade";
import { Box, Choice, Head, Label, NumberInput, Pic, Switch } from "../ui";
import { useEditor } from "./editor";
import { Main } from "./parts";
const notes: Record<Model, string> = {
  "claude-haiku-5-5": "빠르고 가벼워요",
  "claude-sonnet-5-5": "말투와 속도가 고르게 좋아요",
  "claude-opus-5-5": "긴 이야기를 섬세하게",
};
const order = ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"];
export function Ai() {
  const { d, work, change } = useEditor();
  const { ai } = d;
  return (
    <Main>
      <Head
        title="AI 설정"
        note="주인공이 처음 쓸 모델과 진행 규칙을 정해요."
      />
      <div className="flex flex-col gap-2">
        <Label text="기본 AI 모델" note="주인공이 플레이 중에 바꿀 수 있어요" />
        <Choice<Model>
          label="기본 AI 모델"
          value={ai.model}
          onChange={(model) => change((d) => void (d.ai.model = model))}
          options={order.map((id) => {
            const p = work.prices.find((p) => p.id === id)!;
            return [
              id as Model,
              p.name,
              notes[id as Model] + " · " + p.listPrice + "크레딧부터",
            ];
          })}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label text="진행 규칙" />
        <Box>
          <Switch
            label="주인공 대사 최소화"
            note="AI가 주인공의 말과 행동을 대신 쓰지 않게 해요"
            on={ai.minimal}
            onChange={(on) => change((d) => void (d.ai.minimal = on))}
          />
          <div className="h-px bg-[#F4F4F5]" />
          <Switch
            label="랜덤 주사위 사용"
            note="턴마다 숫자를 하나 뽑아 성공과 실패를 가려요"
            on={!!ai.dice}
            onChange={(on) =>
              change((d) => void (d.ai.dice = on ? { min: 1, max: 20 } : null))
            }
          />
          {ai.dice && (
            <>
              <div className="flex max-w-[420px] gap-3">
                <NumberInput
                  label="최소값"
                  value={ai.dice.min}
                  onChange={(n) =>
                    n !== null &&
                    change((d) => void (d.ai.dice!.min = Math.round(n)))
                  }
                />
                <NumberInput
                  label="최대값"
                  value={ai.dice.max}
                  onChange={(n) =>
                    n !== null &&
                    change((d) => void (d.ai.dice!.max = Math.round(n)))
                  }
                />
              </div>
              <p className="text-[13px] text-[#71717A]">
                세계관에 ‘Dice가 15 이상이면 성공한다’처럼 쓰면 그대로 판정해요.
              </p>
            </>
          )}
        </Box>
      </div>
    </Main>
  );
}
function Card({
  title,
  note,
  on,
  onPick,
  children,
}: {
  title: string;
  note: string;
  on: boolean;
  onPick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onPick}
      className={
        "min-w-0 flex-1 rounded-2xl p-2.5 text-left ring-inset " +
        (on ? "ring-2 ring-[#DC397D]" : "ring-1 ring-[#E4E4E7]")
      }
    >
      <span
        aria-hidden
        className="relative block h-[210px] overflow-hidden rounded-xl bg-[#27272A]"
      >
        {children}
      </span>
      <span className="block px-1.5 pb-1 pt-2.5">
        <span className="block font-bold">{title}</span>
        <span className="block text-[12px] text-[#71717A]">{note}</span>
      </span>
    </button>
  );
}
const figure = (c?: Full["cast"][number]) => c?.visuals?.portrait;
export function Direction() {
  const { d, change } = useEditor();
  const { view, stage, announce } = d.direction;
  const set = (patch: Partial<Full["direction"]>) =>
    change((d) => void Object.assign(d.direction, patch));
  const place =
    d.backgrounds.find((b) => b.assetId && !b.keywords.length)?.assetId ??
    d.backgrounds.find((b) => b.assetId)?.assetId;
  const [lead, other] = d.cast;
  const name = lead?.name || "캐릭터";
  const back = (
    <Pic
      id={place}
      alt=""
      position="50% 50%"
      className="absolute inset-0 h-full w-full bg-[#27272A]! text-transparent!"
    />
  );
  const man = (c: Full["cast"][number] | undefined, style: string) =>
    figure(c) && (
      <Pic
        id={figure(c)}
        alt=""
        position="50% 0%"
        className={"absolute bottom-0 bg-transparent! " + style}
      />
    );
  return (
    <Main>
      <Head title="연출 설정" note="주인공이 처음 보게 될 화면을 정해요." />
      <div className="flex flex-col gap-2">
        <Label text="보기 방식" note="주인공이 플레이 중에 바꿀 수 있어요" />
        <div
          role="radiogroup"
          aria-label="보기 방식"
          className="flex gap-3 max-sm:flex-col"
        >
          <Card
            title="비주얼노벨"
            note="그림이 크고 대사가 한 줄씩 넘어가요"
            on={view === "vn"}
            onPick={() => set({ view: "vn" })}
          >
            {back}
            {man(lead, "left-1/2 h-[200px] w-[280px] -translate-x-1/2")}
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-b from-transparent to-[#0A0814]/90 px-4 pb-3.5 pt-10 text-white">
              <span className="block text-[12px] font-bold text-[#FCE7F0]">
                {name}
              </span>
              <span className="block text-[15px] font-semibold">
                대사가 여기에 나와요.
              </span>
            </span>
          </Card>
          <Card
            title="노벨"
            note="아래로 내리며 소설처럼 읽어요"
            on={view === "novel"}
            onPick={() => set({ view: "novel" })}
          >
            <span className="absolute inset-0 flex gap-4 rounded-xl border border-[#E4E4E7] bg-white p-4 text-[#18181B]">
              <Pic
                id={place}
                alt=""
                position="50% 50%"
                className="h-full w-[42%] rounded-[10px]"
              />
              <span className="leading-[1.7]">
                이야기가 글로 이어져요.
                <span className="block pt-2 text-[12px] font-bold text-[#C42C6B]">
                  {name}
                </span>
                <b>대사도 글 사이에 나와요.</b>
              </span>
            </span>
          </Card>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label text="캐릭터 연출" note="비주얼노벨에서만 적용돼요" />
        <div
          role="radiogroup"
          aria-label="캐릭터 연출"
          className="flex gap-3 max-sm:flex-col"
        >
          <Card
            title="여럿이 함께"
            note="배경을 지운 이미지를 나란히 세워요"
            on={stage === "group"}
            onPick={() => set({ stage: "group" })}
          >
            {back}
            {man(lead, "left-[4%] h-[180px] w-[46%]")}
            {man(other ?? lead, "right-[4%] h-[180px] w-[46%]")}
          </Card>
          <Card
            title="한 명씩 크게"
            note="말하는 캐릭터만 크게 보여요"
            on={stage === "solo"}
            onPick={() => set({ stage: "solo" })}
          >
            {back}
            {man(lead, "left-1/2 h-[206px] w-[340px] -translate-x-1/2")}
          </Card>
        </div>
      </div>
      <Box>
        <Switch
          label="상태값 변화 표시"
          note="값이 바뀌면 화면 위에 잠깐 알려요. 예: 신뢰도 +5"
          on={announce}
          onChange={(on) => set({ announce: on })}
        />
      </Box>
    </Main>
  );
}
