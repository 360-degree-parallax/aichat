"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Card } from "../lib/card";
import { count, position } from "../lib/format";
import Icon from "./Icon";
import { Picture } from "./images";

const soon = "준비 중인 메뉴예요";

export default function Banner({
  works,
  genres,
  active,
}: {
  works: Card[];
  genres: string[];
  active: boolean;
}) {
  const [at, setAt] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [held, setHeld] = useState(false);
  const start = useRef<number | null>(null);
  const swiped = useRef(false);
  const total = works.length;
  const index = total ? at % total : 0;
  const move = (step: number) => setAt((i) => (i + step + total) % total);
  useEffect(() => {
    if (!active || stopped || held || total < 2) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setAt((i) => (i + 1) % total), 5000);
    return () => clearTimeout(timer);
  }, [at, active, stopped, held, total]);
  const work = works[index];
  if (!work) return null;
  const tabs = ["추천", "랭킹", "신작", "업데이트", ...genres];
  const control =
    "flex size-8 cursor-pointer items-center justify-center rounded-full";
  return (
    <section
      aria-roledescription="carousel"
      aria-label="추천 작품"
      className="on-dark relative h-[680px] max-h-[calc(100dvh-64px)] min-h-[480px] touch-pan-y overflow-hidden bg-[#17171B] text-white md:h-[620px] md:max-h-[80dvh]"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={(e) => setHeld(e.target.matches(":focus-visible"))}
      onBlur={() => setHeld(false)}
      onPointerDown={(e) => {
        start.current = e.clientX;
        swiped.current = false;
      }}
      onPointerUp={(e) => {
        const moved = e.clientX - (start.current ?? e.clientX);
        start.current = null;
        if (Math.abs(moved) > 40 && total > 1) {
          swiped.current = true;
          move(moved < 0 ? 1 : -1);
        }
      }}
      onClickCapture={(e) => {
        if (swiped.current) e.preventDefault();
        swiped.current = false;
      }}
    >
      <Link
        href={"/works/" + work.id}
        scroll={false}
        draggable={false}
        className="absolute inset-0 -outline-offset-4"
      >
        {work.cover && (
          <Picture
            id={work.cover}
            alt=""
            draggable={false}
            className="absolute inset-0 size-full object-cover"
            style={{ objectPosition: position(work, work.cover) }}
          />
        )}
        <span className="absolute inset-x-0 top-0 h-[130px] bg-[linear-gradient(to_bottom,rgba(10,8,14,.55),rgba(10,8,14,0))]" />
        <span className="absolute inset-0 hidden bg-[linear-gradient(to_left,rgba(10,8,14,0)_45%,rgba(10,8,14,.85)_95%)] md:block" />
        <span className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(10,8,14,0)_30%,rgba(10,8,14,.9)_80%)] md:bg-[linear-gradient(to_bottom,rgba(10,8,14,0)_26%,rgba(10,8,14,.88)_84%)]" />
        <span className="absolute inset-x-5 bottom-[60px] flex flex-col items-start gap-2.5 md:inset-x-9 md:bottom-[84px] md:gap-3">
          {work.lucidOnly && (
            <span className="rounded bg-[#DC397D] px-2 py-1 text-[11px] font-extrabold tracking-[.3px]">
              LUCID ONLY
            </span>
          )}
          <span className="text-[38px] leading-tight font-bold tracking-[-.5px] md:text-[60px] md:leading-[1.15] md:tracking-[-1px]">
            {work.title}
          </span>
          <span className="text-base md:text-lg">{work.tagline}</span>
          <span className="contents md:flex md:items-center md:gap-4">
            <span className="flex items-center gap-3 text-sm md:text-[15px]">
              <span className="flex items-center gap-1">
                <Icon name="chat" size={16} />
                <span className="sr-only">플레이</span>
                {count(work.plays)}
              </span>
              {work.nickname && (
                <span className="rounded bg-white/[.18] px-2 py-0.5">
                  @{work.nickname}
                </span>
              )}
            </span>
            <span className="flex flex-wrap gap-2.5 text-sm text-[#E4E4E4] md:text-[15px]">
              {work.tags.map((t) => (
                <span key={t} className="whitespace-nowrap">
                  #{t}
                </span>
              ))}
            </span>
          </span>
        </span>
      </Link>

      <div className="pointer-events-none absolute inset-x-0 top-0 md:inset-x-5 md:top-3.5">
        <div className="flex h-14 items-center justify-between px-4 md:hidden">
          <div className="flex items-center gap-3.5 text-[21px] font-bold">
            <span aria-current="page">스토리</span>
            <span className="text-white/65" aria-disabled="true" title={soon}>
              신작
            </span>
          </div>
          <div className="pointer-events-auto flex items-center gap-4">
            <button disabled aria-label="검색" title={soon}>
              <Icon name="search" />
            </button>
            <button disabled aria-label="알림" title={soon}>
              <Icon name="bell" />
            </button>
          </div>
        </div>
        <ul className="flex h-10 gap-[18px] overflow-hidden px-4 text-base whitespace-nowrap md:gap-6">
          {tabs.map((tab, i) => (
            <li
              key={tab}
              aria-current={i ? undefined : "true"}
              aria-disabled={i ? true : undefined}
              title={i ? soon : undefined}
              className={
                "pt-1 pb-3 " +
                (i ? "text-white/70" : "border-b-2 border-white font-bold")
              }
            >
              {tab}
            </li>
          ))}
        </ul>
      </div>

      <div className="pointer-events-none absolute inset-x-5 bottom-[22px] flex items-center gap-3 text-[13px] font-semibold md:inset-x-9 md:bottom-[22px] md:h-8">
        <span aria-live="off">{String(index + 1).padStart(2, "0")}</span>
        <span aria-hidden="true" className="relative h-0.5 flex-1 bg-white/35">
          <span
            className="absolute top-0 h-0.5 bg-white transition-[left] motion-reduce:transition-none"
            style={{
              left: (index / total) * 100 + "%",
              width: 100 / total + "%",
            }}
          />
        </span>
        <span className="opacity-70">{String(total).padStart(2, "0")}</span>
        <span className="pointer-events-auto hidden md:flex">
          <button
            className={control}
            onClick={() => move(-1)}
            aria-label="이전 작품"
          >
            <Icon name="back" size={18} />
          </button>
          <button
            className={control}
            onClick={() => move(1)}
            aria-label="다음 작품"
          >
            <Icon name="next" size={18} />
          </button>
          <button
            className={control}
            onClick={() => setStopped(!stopped)}
            aria-label={stopped ? "자동 넘김 켜기" : "자동 넘김 멈추기"}
          >
            <Icon name={stopped ? "play" : "pause"} size={16} />
          </button>
        </span>
      </div>
    </section>
  );
}
