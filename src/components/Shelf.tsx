"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Card } from "../lib/card";
import { count, position } from "../lib/format";
import Icon from "./Icon";
import { Picture } from "./images";

// A titled row of works that scrolls sideways.
export default function Shelf({
  title,
  works,
  ranked,
  exclusive,
}: {
  title: string;
  works: Card[];
  ranked?: boolean;
  exclusive?: boolean;
}) {
  const row = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });
  const measure = useCallback(() => {
    const el = row.current;
    if (el)
      setEdge({
        start: el.scrollLeft < 2,
        end: el.scrollLeft + el.clientWidth > el.scrollWidth - 2,
      });
  }, []);
  useEffect(() => {
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, [measure, works.length]);
  if (!works.length) return null;
  const scroll = (step: number) =>
    row.current?.scrollBy({
      left: step * row.current.clientWidth,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  const arrow =
    "flex size-[30px] cursor-pointer items-center justify-center rounded-full border border-[#E4E4E7] disabled:cursor-default disabled:text-[#BDBDBD]";
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <div className="flex items-center justify-between px-4 md:px-9">
        <h2 className="text-lg font-bold md:text-xl">{title}</h2>
        {!(edge.start && edge.end) && (
          <div className="hidden gap-2 md:flex">
            <button
              className={arrow}
              disabled={edge.start}
              onClick={() => scroll(-1)}
              aria-label={title + " 이전"}
            >
              <Icon name="back" size={16} />
            </button>
            <button
              className={arrow}
              disabled={edge.end}
              onClick={() => scroll(1)}
              aria-label={title + " 다음"}
            >
              <Icon name="next" size={16} />
            </button>
          </div>
        )}
      </div>
      <div className="md:px-9">
        <ul
          ref={row}
          onScroll={measure}
          className={
            "-my-1 flex scroll-px-4 snap-x items-start overflow-x-auto px-4 py-1 [scrollbar-width:none] md:-mx-1 md:scroll-px-1 md:px-1 " +
            (ranked ? "gap-3.5 md:gap-5" : "gap-3 md:gap-4")
          }
        >
          {works.map((work, i) => (
            <li
              key={work.id}
              className={
                "relative flex-none snap-start " +
                (ranked
                  ? "w-[206px] md:w-[calc((100%-40px)/3)] xl:w-[calc((100%-60px)/4)]"
                  : "w-[158px] md:w-[calc((100%-48px)/4)] xl:w-[calc((100%-64px)/5)]")
              }
            >
              <Link
                href={"/works/" + work.id}
                scroll={false}
                className={
                  "flex min-w-0 flex-col gap-[3px] rounded-xl " +
                  (ranked ? "pl-[46px]" : "")
                }
              >
                <span className="relative block">
                  {ranked && (
                    <span
                      aria-label={i + 1 + "위"}
                      className="absolute -bottom-1 -left-[46px] w-14 text-center text-[112px] leading-[.9] font-extrabold tracking-[-6px] text-white [-webkit-text-stroke:2px_#B4B4BB]"
                    >
                      {i + 1}
                    </span>
                  )}
                  <span className="relative block aspect-square overflow-hidden rounded-xl bg-[#F1F1F4]">
                    {work.cover && (
                      <Picture
                        id={work.cover}
                        alt=""
                        className="size-full object-cover"
                        style={{ objectPosition: position(work, work.cover) }}
                      />
                    )}
                    {exclusive && (
                      <span className="absolute top-0 left-0 rounded-br-lg bg-[#DC397D] px-2 py-1 text-[11px] font-extrabold tracking-[.3px] text-white">
                        LUCID ONLY
                      </span>
                    )}
                  </span>
                </span>
                <span className="mt-1.5 truncate text-[15px] font-bold">
                  {work.title}
                </span>
                <span className="truncate text-[13px] text-[#71717A]">
                  {work.tagline || work.intro}
                </span>
                <span className="flex items-center gap-2 text-xs text-[#71717A]">
                  <span className="flex items-center gap-1">
                    <Icon name="chat" size={14} />
                    <span className="sr-only">플레이</span>
                    {count(work.plays)}
                  </span>
                  {work.nickname && (
                    <span className="truncate rounded bg-[#F8F8FA] px-1">
                      @{work.nickname}
                    </span>
                  )}
                </span>
                {!ranked && work.tags.length > 0 && (
                  <span className="truncate text-xs text-[#71717A]">
                    {work.tags
                      .slice(0, 2)
                      .map((t) => "#" + t)
                      .join(" ")}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
