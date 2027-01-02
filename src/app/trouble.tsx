"use client";
import { useEffect, useState, type ReactNode } from "react";
import { explain, Failure } from "../lib/browser";
import { Plate, PlateLink } from "./mood";

// What went wrong, in words a reader can act on.
function words(e: unknown): [title: string, note: string] {
  if (!(e instanceof Failure))
    return ["화면을 열지 못했어요", "잠시 뒤에 다시 열어 주세요."];
  if (e.status === 0)
    return [
      "인터넷이 끊긴 것 같아요",
      "연결을 확인해 주세요.\n다시 이어지면 저절로 열려요.",
    ];
  if (e.status === 401)
    return ["로그인이 풀렸어요", "다시 로그인하면 이어서 볼 수 있어요."];
  if (e.status === 404)
    return ["찾는 화면이 없어요", "지워졌거나 주소가 바뀌었을 수 있어요."];
  if (e.status === 429)
    return [
      "잠깐 쉬어 갈게요",
      "요청이 많았어요.\n잠시 뒤에 다시 열어 주세요.",
    ];
  if (e.status === 504)
    return [
      "답이 늦어지고 있어요",
      "잠시 뒤에 다시 열어 주세요.\n읽던 이야기는 그대로 있어요.",
    ];
  if (e.status >= 500)
    return [
      "잠시 문제가 생겼어요",
      "피버 쪽 문제라 조금만 기다려 주세요.\n읽던 이야기는 그대로 있어요.",
    ];
  return ["지금은 열 수 없어요", explain(e)];
}
// The mark with its light gone out, and a little warmth left inside.
export function Notice({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="st-fade flex min-h-[calc(var(--tall)*.76)] flex-col items-center justify-center px-8 py-10 text-center text-white"
    >
      <span aria-hidden className="relative h-[84px] w-[84px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/fever.svg"
          alt=""
          className="h-full w-full opacity-35 brightness-75 grayscale"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/fever.svg"
          alt=""
          className="trouble-glow absolute inset-0 h-full w-full"
        />
      </span>
      <h1 className="mt-7 break-keep text-[22px] font-bold leading-[1.4]">
        {title}
      </h1>
      <p className="mt-2 max-w-[300px] whitespace-pre-line text-balance break-keep text-[16px] leading-[1.6] text-[#CBC4D2]">
        {note}
      </p>
      {children && <div className="mt-8 w-full max-w-[240px]">{children}</div>}
    </div>
  );
}
export function Trouble({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  // The failure a press was for. A new one means that try has ended.
  const [tried, setTried] = useState<unknown>(null);
  const [title, note] = words(error);
  const code = error instanceof Failure ? error.status : null;
  useEffect(() => {
    if (code !== 0 || !retry) return;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [code, retry]);
  const busy = tried === error;
  return (
    <Notice title={title} note={note}>
      {code === 401 ? (
        <PlateLink href="/login">로그인하기</PlateLink>
      ) : code === 404 ? (
        <PlateLink href="/">홈으로 가기</PlateLink>
      ) : (
        retry && (
          <Plate
            type="button"
            disabled={busy}
            onClick={() => {
              setTried(error);
              retry();
            }}
          >
            {busy ? "다시 여는 중이에요" : "다시 시도하기"}
          </Plate>
        )
      )}
    </Notice>
  );
}
// Says so when an answer takes longer than it should.
export function Wait() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(t);
  }, []);
  return slow
    ? "조금 오래 걸리고 있어요. 잠시만 기다려 주세요."
    : "불러오는 중이에요";
}
