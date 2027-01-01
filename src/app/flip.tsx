"use client";
import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./studio/ui";

// Pages side by side. A swipe or a button turns them, so nothing scrolls down.
export function useFlip() {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const go = (i: number) => {
    const b = box.current;
    b?.scrollTo({
      left: i * b.clientWidth,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };
  return { box, at, setAt, go };
}
export type Turn = ReturnType<typeof useFlip>;
export function Flip({
  flip: { box, at, setAt, go },
  label,
  className = "",
  children,
}: {
  flip: Turn;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const pages = Children.toArray(children);
  return (
    <div
      ref={box}
      role="group"
      aria-roledescription="넘겨 보는 화면"
      aria-label={label}
      className={
        "st-strip flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain " +
        className
      }
      onScroll={(e) => {
        const b = e.currentTarget;
        if (e.target === b && b.clientWidth)
          setAt(Math.round(b.scrollLeft / b.clientWidth));
      }}
      onKeyDown={(e) => {
        const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!way || (e.target as HTMLElement).closest("input,textarea,select"))
          return;
        e.preventDefault();
        go(Math.min(pages.length - 1, Math.max(0, at + way)));
      }}
    >
      {pages.map((page, i) => (
        <div
          key={i}
          inert={i !== at}
          className="st-strip relative h-full w-full shrink-0 snap-start snap-always overflow-y-auto overflow-x-hidden"
        >
          {page}
        </div>
      ))}
    </div>
  );
}
// The page number, with arrows for anyone who does not swipe.
export function Step({
  flip: { at, go },
  count,
}: {
  flip: Pick<Turn, "at" | "go">;
  count: number;
}) {
  if (count < 2) return null;
  const arrow = "flex h-11 w-8 items-center justify-center disabled:opacity-30";
  return (
    <div className="pointer-events-auto flex items-center text-[13px] font-semibold">
      <button
        type="button"
        aria-label="이전"
        disabled={!at}
        className={arrow}
        onClick={() => go(at - 1)}
      >
        <Icon name="left" size={14} />
      </button>
      <span aria-live="polite">
        {at + 1} / {count}
      </span>
      <button
        type="button"
        aria-label="다음"
        disabled={at === count - 1}
        className={arrow}
        onClick={() => go(at + 1)}
      >
        <Icon name="right" size={14} />
      </button>
    </div>
  );
}
// Splits a list into screens, for the few lists that can grow long.
export function usePages<T>(list: T[], size: number) {
  const [page, setPage] = useState(0);
  const count = Math.max(1, Math.ceil(list.length / size));
  const now = Math.min(page, count - 1);
  const arrow =
    "flex h-11 w-11 items-center justify-center disabled:opacity-30";
  return {
    shown: list.slice(now * size, (now + 1) * size),
    first: () => setPage(0),
    more: now < count - 1,
    controls: count > 1 && (
      <div className="flex items-center justify-center text-[13px] font-semibold">
        <button
          type="button"
          aria-label="이전"
          disabled={!now}
          className={arrow}
          onClick={() => setPage(now - 1)}
        >
          <Icon name="left" />
        </button>
        <span aria-live="polite">
          {now + 1} / {count}
        </span>
        <button
          type="button"
          aria-label="다음"
          disabled={now === count - 1}
          className={arrow}
          onClick={() => setPage(now + 1)}
        >
          <Icon name="right" />
        </button>
      </div>
    ),
  };
}
// Names of the pages on top, so each one is also a single tap away.
export function Names({
  names,
  at,
  go,
  dark,
}: {
  names: string[];
  at: number;
  go: (i: number) => void;
  dark?: boolean;
}) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const b = box.current!;
    const now = b.children[at] as HTMLElement | undefined;
    if (now)
      b.scrollTo({ left: now.offsetLeft - b.offsetLeft - b.clientWidth / 3 });
  }, [at]);
  return (
    <nav
      ref={box}
      aria-label="화면 고르기"
      className="st-strip flex gap-5 overflow-x-auto whitespace-nowrap"
    >
      {names.map((name, i) => (
        <button
          key={i}
          type="button"
          aria-current={i === at ? "true" : undefined}
          onClick={() => go(i)}
          className={
            "h-11 shrink-0 border-b-2 text-[15px] " +
            (i === at
              ? "border-current font-bold"
              : "border-transparent " +
                (dark ? "text-white/70" : "text-[#71717A]"))
          }
        >
          {name}
        </button>
      ))}
    </nav>
  );
}
