"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Plate } from "../mood";
import { ago } from "../session";
import type { Play } from "./frame";
import { said, Scene } from "./scene";

// Starting is always a new story. Someone with one under way is asked first.
export function Again({
  talk,
  fresh,
  onClose,
}: {
  talk: Play;
  fresh: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!box.current!.open) box.current!.showModal();
  }, []);
  return (
    <dialog
      ref={box}
      aria-labelledby="again"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      className="sheet-up"
    >
      <div className="px-5 pb-7 pt-3 text-center">
        <span
          aria-hidden
          className="mx-auto mb-5 block h-1 w-10 rounded-full bg-white/25"
        />
        <h2 id="again" className="text-[22px] font-extrabold tracking-[-.5px]">
          직전 대화에서 이어갈까요?
        </h2>
        <p className="mt-1.5 text-[14px] text-white/65">
          {talk.round}회차 · 대화 {talk.turns}턴 · {ago(talk.played_at)}
        </p>
        <div className="relative my-4 h-[228px] overflow-hidden rounded-[20px] text-left">
          <Scene talk={talk} />
          <p className="absolute inset-x-4 bottom-4 font-serif">
            <b className="block text-[13px] text-[#FFB3D1]">{talk.title}</b>
            <span className="line-clamp-2 text-[16px] leading-[1.5]">
              {said(talk)}
            </span>
          </p>
        </div>
        <Plate
          type="button"
          autoFocus
          onClick={() => router.push("/play/" + talk.id)}
        >
          이어서 하기
        </Plate>
        <button
          type="button"
          onClick={() => router.push(fresh)}
          className="mt-2.5 h-[54px] w-full rounded-[18px] border border-white/15 bg-white/[.07] text-[16px] font-bold"
        >
          처음부터 새로 시작
        </button>
        <p className="mt-3.5 text-[13px] text-white/60">
          새로 시작해도 읽던 이야기는 스토리에 그대로 남아요
        </p>
      </div>
    </dialog>
  );
}
