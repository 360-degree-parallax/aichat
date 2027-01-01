"use client";
import { useState } from "react";
import { leadText, usage } from "../../../lib/budget";
import { ImportDialog, place } from "../import";
import { Area, Button, Head, useToast } from "../ui";
import { useEditor } from "./editor";
import { Main } from "./parts";
export function Budget() {
  const { d } = useEditor();
  const { used, limit } = usage(d, leadText(d.cast[0]));
  return (
    <div className="flex items-center gap-3.5 rounded-xl bg-[#F8F8FA] px-4 py-2.5">
      <span className="shrink-0 text-[13px] font-bold">
        기본 설정 {used.toLocaleString()} / {limit.toLocaleString()}자
      </span>
      <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#E4E4E7]">
        <span
          className="block h-full bg-[#DC397D]"
          style={{ width: Math.min(100, (used / limit) * 100) + "%" }}
        />
      </span>
      <span
        className={
          "shrink-0 text-[13px] max-sm:hidden " +
          (used > limit ? "font-bold text-[#C42C6B]" : "text-[#71717A]")
        }
      >
        {used > limit
          ? (used - limit).toLocaleString() + "자를 줄여 주세요"
          : "메인 캐릭터까지 모두 합친 분량"}
      </span>
    </div>
  );
}
export function World() {
  const { d, change } = useEditor();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  return (
    <Main>
      <Head
        title="세계관"
        note="매 턴 AI가 읽는 배경과 규칙이에요. 주인공에게는 보이지 않아요."
      />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FCE7F0] px-4 py-3">
        <div>
          <div className="font-bold">써 둔 기획서가 있나요?</div>
          <div className="text-[13px] text-[#52525B]">
            붙여 넣으면 세계관부터 사건과 결말까지 알맞은 곳에 나눠 담아요.
          </div>
        </div>
        <Button icon="plus" onClick={() => setOpen(true)}>
          기획서 불러오기
        </Button>
      </div>
      <Budget />
      <Area
        label="세계관"
        required
        hidden
        rows={9}
        placeholder="이야기가 펼쳐지는 곳과 지켜야 할 규칙을 적어요. 주인공은 {user}로 써요."
        value={d.world}
        onChange={(v) => change((d) => void (d.world = v))}
      />
      <Area
        label="비공개 지침"
        hidden
        rows={3}
        hint="반전처럼 캐릭터가 먼저 말하면 안 되는 것을 적어요."
        value={d.secretPrompt}
        onChange={(v) => change((d) => void (d.secretPrompt = v))}
      />
      <Area
        label="문체"
        hidden
        rows={2}
        placeholder="예: 짧은 문장. 몸짓과 소리를 먼저 쓴다."
        value={d.style}
        onChange={(v) => change((d) => void (d.style = v))}
      />
      {open && (
        <ImportDialog
          d={d}
          action="이대로 담기"
          onClose={() => setOpen(false)}
          onApply={(r) => {
            change((d) => void place(d, r), "기획서를 나눠 담았어요.");
            setOpen(false);
          }}
        />
      )}
    </Main>
  );
}
