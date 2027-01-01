"use client";
import type { Model } from "../../../lib/models";

import { Box, Choice, Head, Label, NumberInput, Switch } from "../ui";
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
export function Direction() {
  const { d, change } = useEditor();
  return (
    <Main>
      <Head title="연출 설정" note="주인공이 플레이할 때 보이는 것을 정해요." />
      <Box>
        <Switch
          label="상태값 변화 표시"
          note="값이 바뀌면 그림 위에 크게 알려요. 예: 신뢰 +5"
          on={d.direction.announce}
          onChange={(on) => change((d) => void (d.direction.announce = on))}
        />
        <Switch
          label="대화 중 화면 효과"
          note="놀라거나 부딪히는 순간에 AI가 화면을 흔들거나 번쩍이게 해요."
          on={d.direction.effects ?? false}
          onChange={(on) => change((d) => void (d.direction.effects = on))}
        />
      </Box>
    </Main>
  );
}
