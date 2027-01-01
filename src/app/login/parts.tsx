"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { FeverBrand } from "../fever";

// One question on one screen, with its answer button at the bottom.
export function Ask({
  title,
  note,
  onBack,
  step,
  children,
  foot,
}: {
  title: ReactNode;
  note?: ReactNode;
  onBack?: () => void;
  step?: [number, number];
  children?: ReactNode;
  foot: ReactNode;
}) {
  return (
    <div className="relative flex min-h-(--tall) flex-col px-6 pb-7">
      <div className="relative -mx-3 flex h-16 items-center justify-center">
        {onBack && (
          <button
            type="button"
            aria-label="뒤로"
            className="absolute left-0 flex size-11 items-center justify-center"
            onClick={onBack}
          >
            <Mark d="M15 5l-7 7 7 7" />
          </button>
        )}
        <Link href="/" className="text-[20px] font-extrabold">
          <FeverBrand />
        </Link>
      </div>
      {step && (
        <div
          role="img"
          aria-label={step[1] + "단계 중 " + step[0] + "단계"}
          className="mt-3 flex gap-1.5"
        >
          {Array.from({ length: step[1] }, (_, i) => (
            <i
              key={i}
              className={
                "h-1 flex-1 rounded-full " +
                (i < step[0] ? "bg-[#FF5C93]" : "bg-white/15")
              }
            />
          ))}
        </div>
      )}
      <h1 className="mt-10 text-balance text-[26px] font-bold leading-[1.35]">
        {title}
      </h1>
      {note && (
        <p className="mt-2.5 text-[15px] leading-[1.6] text-white/75">{note}</p>
      )}
      <div className="mt-8">{children}</div>
      <div className="mt-auto flex flex-col gap-2 pt-8">{foot}</div>
    </div>
  );
}
export const wide =
  "flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-[16px] font-bold disabled:bg-white/15 disabled:bg-none disabled:text-white/60 ";
export const main =
  wide + "bg-[linear-gradient(100deg,#DC397D,#9B3BD6)] text-white";
export const box =
  "h-14 w-full rounded-2xl border border-white/25 bg-white/10 px-5 text-[17px] text-white outline-none placeholder:text-white/60 focus:border-[#FF8FB6]";
export const Mark = ({ d, size = 22 }: { d: string; size?: number }) => (
  <svg
    aria-hidden
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);
export const Kakao = () => (
  <svg aria-hidden width={20} height={20} viewBox="0 0 24 24">
    <path
      fill="#191600"
      d="M12 3.5C6.5 3.5 2 7 2 11.3c0 2.8 1.9 5.2 4.7 6.6l-.9 3.5c-.1.4.3.7.6.5l4.1-2.8 1.5.1c5.5 0 10-3.5 10-7.9S17.500 3.500 12 3.500z"
    />
  </svg>
);
export const Google = () => (
  <svg aria-hidden width={20} height={20} viewBox="0 0 48 48">
    <path
      fill="#FFC107"
      d="M43.600 20.100H42V20H24v8h11.300C33.700 32.700 29.200 36 24 36c-6.600 0-12-5.400-12-12s5.400-12 12-12c3.100 0 5.900 1.200 8 3.100l5.700-5.700C34 6.100 29.300 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.300-.1-2.600-.4-3.900z"
    />
    <path
      fill="#FF3D00"
      d="M6.300 14.700l6.600 4.800C14.700 15.100 19 12 24 12c3.100 0 5.900 1.200 8 3.100l5.700-5.700C34 6.100 29.300 4 24 4 16.300 4 9.700 8.300 6.300 14.700z"
    />
    <path
      fill="#4CAF50"
      d="M24 44c5.200 0 9.900-2 13.400-5.200l-6.200-5.200C29.200 35.100 26.700 36 24 36c-5.200 0-9.600-3.300-11.300-7.900l-6.500 5C9.500 39.600 16.200 44 24 44z"
    />
    <path
      fill="#1976D2"
      d="M43.600 20.100H42V20H24v8h11.300c-.8 2.200-2.200 4.200-4.100 5.600l6.200 5.200C37 39.200 44 34 44 24c0-1.300-.1-2.600-.4-3.900z"
    />
  </svg>
);
