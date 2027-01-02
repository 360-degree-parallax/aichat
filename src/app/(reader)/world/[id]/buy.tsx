"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { call, explain, Failure } from "../../../../lib/browser";
import type { Place, World } from "../../../../lib/realm";
import { Coin } from "../../../coin";
import { Plate, PlateLink } from "../../../mood";

const second =
  "mt-2.5 flex h-[54px] w-full items-center justify-center rounded-[18px] border border-white/15 bg-white/[.07] text-[16px] font-bold";
// Opening a page before its turn. It says what it costs before taking it.
export function Buy({
  id,
  place,
  world,
  onClose,
  onDone,
}: {
  id: string;
  place: Place;
  world: World;
  onClose: () => void;
  onDone: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!box.current!.open) box.current!.showModal();
  }, []);
  const n = (v: number) => v.toLocaleString("ko");
  const short = place.price - world.flare;
  const open = async () => {
    setBusy(true);
    setError("");
    try {
      await call("realms/unlock", "POST", {
        chatId: id,
        id: place.id,
        price: place.price,
      });
      onDone();
    } catch (e) {
      setError(
        e instanceof Failure && e.status === 402
          ? "플레어가 부족해요."
          : e instanceof Failure && e.status === 409
            ? "가격이나 결제 상태가 바뀌었어요. 잠시 뒤에 다시 열어 주세요."
            : explain(e),
      );
      setBusy(false);
    }
  };
  const line = (label: string, value: number) => (
    <p className="flex h-12 items-center justify-between px-4 text-[15px]">
      <span className="text-[#CBC4D2]">{label}</span>
      <b className="flex items-center gap-1.5 text-[16px]">
        <Coin kind="flare" />
        {n(value)}
      </b>
    </p>
  );
  return (
    <dialog
      ref={box}
      aria-labelledby="buy"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
      className="sheet-up"
    >
      <div className="px-5 pb-7 pt-3 text-center">
        <span
          aria-hidden
          className="mx-auto mb-5 block h-1 w-10 rounded-full bg-white/25"
        />
        <h2
          id="buy"
          className="text-balance break-keep text-[22px] font-extrabold leading-[1.35] tracking-[-.5px]"
        >
          {place.name}, 지금 열까요?
        </h2>
        <p className="mt-2 text-balance break-keep text-[15px] leading-[1.55] text-[#CBC4D2]">
          한 번 열면 이 작품의 모든 회차에서 계속 들어갈 수 있어요.
        </p>
        <div className="my-5 divide-y divide-white/10 rounded-[18px] bg-white/[.06]">
          {line("필요한 플레어", place.price)}
          {line("가진 플레어", world.flare)}
        </div>
        {error && (
          <p role="alert" className="mb-3 text-[14px] text-[#FBCFE0]">
            {error}
          </p>
        )}
        {short <= 0 ? (
          <Plate type="button" disabled={busy} onClick={() => void open()}>
            {busy ? "여는 중이에요" : "플레어로 열기"}
          </Plate>
        ) : world.selling ? (
          <PlateLink href="/credits">
            플레어 {n(short)}개가 모자라요 · 충전하기
          </PlateLink>
        ) : (
          <p className="mb-1 text-balance break-keep text-[15px] leading-[1.55]">
            플레어 충전은 아직 준비하고 있어요. {place.opensAt - world.turns}턴
            더 이야기하면 그냥 열려요.
          </p>
        )}
        {short <= 0 ? (
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className={second}
          >
            다음에 열기
          </button>
        ) : (
          <Link href={"/play/" + id} className={second}>
            이어서 대화하기
          </Link>
        )}
      </div>
    </dialog>
  );
}
