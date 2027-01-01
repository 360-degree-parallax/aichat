"use client";
import Link from "next/link";
import { type ReactNode } from "react";
import { explain } from "../../lib/browser";
import { short } from "../session";
import { Icon, Pic } from "../studio/ui";

export type Work = {
  id: string;
  version: number;
  author: string;
  nickname: string | null;
  mine: boolean;
  title: string;
  intro: string;
  cover: string | null;
  view: "vn" | "novel";
  genre: string;
  tags: string[];
  exclusive: boolean;
  plays: number;
  likes: number;
  liked: boolean;
  bookmarked: boolean;
  following: boolean;
  comments: number;
  rating: number | null;
  tone?: string | null;
  lead: { name: string; line: string; portrait: string | null };
  // Works with a written plot are read in one of these ways.
  tiers?: Record<"light" | "standard" | "cinematic", { base: number }>;
};
export const writer = (w: { nickname: string | null }) =>
  "@" + (w.nickname ?? "이름 없는 작가");
export const Only = ({ corner }: { corner?: boolean }) => (
  <span
    className={
      "bg-[#DC397D] px-2 py-1 text-[11px] font-extrabold leading-[1.45] tracking-[.3px] text-white " +
      (corner ? "absolute left-0 top-0 rounded-br-lg rounded-tl-xl" : "rounded")
    }
  >
    LUCID ONLY
  </span>
);
export function Card({
  work: w,
  rank,
  place,
  className = "",
}: {
  work: Work;
  rank?: number;
  // The same order as rank, small enough for a grid.
  place?: number;
  className?: string;
}) {
  return (
    <Link
      href={"/works/" + w.id}
      className={
        "flex min-w-0 snap-start flex-col gap-[3px] rounded-xl " +
        (rank ? "pl-[46px] " : "") +
        className
      }
    >
      <span className="relative mb-1.5 block">
        {rank && (
          <span
            aria-label={rank + "위"}
            className="absolute -bottom-1 -left-[46px] w-14 text-center text-[112px] font-extrabold leading-[.9] tracking-[-6px] text-white [-webkit-text-stroke:2px_#B4B4BB]"
          >
            {rank}
          </span>
        )}
        <Pic
          id={w.cover}
          alt=""
          className="relative aspect-[3/4] w-full rounded-xl"
        />
        {w.exclusive && !rank && <Only corner />}
        {place && (
          <span
            aria-label={place + "위"}
            className="absolute bottom-2 left-2 flex h-8 min-w-8 items-center justify-center rounded-lg bg-[#18181B] px-2 text-[16px] font-extrabold text-white"
          >
            {place}
          </span>
        )}
      </span>
      <span className="truncate text-[15px] font-bold">{w.title}</span>
      <span className="truncate text-[13px] text-[#71717A]">{w.intro}</span>
      <span className="flex items-center gap-2 text-[12px] text-[#71717A]">
        <span className="flex items-center gap-1">
          <Icon name="chat" size={14} />
          {short(w.plays)}
        </span>
        <span className="truncate rounded bg-[#F8F8FA] px-1">{writer(w)}</span>
      </span>
      {!rank && w.tags.length > 0 && (
        <span className="truncate text-[12px] text-[#71717A]">
          {w.tags.map((t) => "#" + t).join(" ")}
        </span>
      )}
    </Link>
  );
}
export function Shelf({
  title,
  href,
  more = "더보기",
  children,
}: {
  title: string;
  href?: string;
  more?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3 px-4">
        <h2 className="min-w-0 text-[18px] font-bold">{title}</h2>
        <div className="flex shrink-0 items-center gap-2">
          {href && (
            <Link
              href={href}
              className="flex h-11 items-center gap-0.5 text-[13px] text-[#71717A]"
            >
              {more}
              <Icon name="right" size={14} />
            </Link>
          )}
        </div>
      </div>
      <div className="st-strip flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 py-1">
        {children}
      </div>
    </section>
  );
}
export const narrow = "w-[158px] shrink-0";
export const ranked = "w-[206px] shrink-0";
export function State({
  error,
  retry,
  children,
}: {
  error?: unknown;
  retry?: () => void;
  children?: ReactNode;
}) {
  return (
    <div
      role={error ? "alert" : "status"}
      className="flex flex-col items-center gap-3 px-6 py-20 text-center text-[#71717A]"
    >
      {error ? explain(error) : (children ?? "불러오는 중이에요")}
      {!!error && retry && (
        <button
          type="button"
          onClick={retry}
          className="h-11 rounded-full border border-[#E4E4E7] px-5 font-semibold text-[#18181B]"
        >
          다시 시도
        </button>
      )}
    </div>
  );
}
