"use client";
import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import {
  sway,
  type Ease,
  type Motion,
  type Shake,
  type Spot,
} from "../lib/cue";
import { usePref } from "./session";
export const placed = (s: Spot) =>
  `translate(${s.x}%, ${s.y}%) scale(${s.zoom / 100})`;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// With `cover` the box also grows a little, so no gap opens at its edges.
export function shake(el: HTMLElement, s: Shake, cover = false) {
  const endless = s.seconds === 0;
  const seconds = endless ? 2 : s.seconds;
  const n = Math.max(4, Math.round(seconds * (4 + s.speed * 2.6)));
  return el.animate(
    Array.from({ length: n + 1 }, (_, i) => {
      // A single shake dies down. An endless one meets its own start.
      const size =
        i % n ? s.power * 1.7 * (endless ? 0.5 : 1.15 - (i / n) * 0.9) : 0;
      const room = cover
        ? ` scale(${1 + (size * 2.2) / (el.offsetWidth || 390)})`
        : "";
      return {
        transform: `translate(${(i % 2 ? 1 : -1) * size}px, ${Math.sin(i * 2.4) * size * 0.7}px)${room}`,
      };
    }),
    {
      duration: seconds * 1000,
      iterations: endless ? Infinity : 1,
      // Two shakes at once add up.
      composite: "add",
    },
  );
}
export type Move = { to: Spot; seconds: number; ease: Ease };
// Keeps one picture where its last command left it. Turning back simply puts
// it where it stood on that page.
export function Moving({
  motion,
  spot,
  first,
  move,
  still,
  children,
}: {
  motion?: Motion;
  spot: Spot;
  // The page on which this picture appears plays its own motion.
  first: boolean;
  move: Move | null;
  still?: boolean;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const last = useRef<string>("");
  const quiet = still || (typeof window !== "undefined" && calm());
  useLayoutEffect(() => {
    const el = box.current!;
    const target = placed(move?.to ?? spot);
    const from = last.current;
    last.current = target;
    if (!quiet && motion && first && !from && !move) {
      el.style.transform = placed(motion.to);
      el.animate(
        [{ transform: placed(motion.from) }, { transform: placed(motion.to) }],
        {
          duration: Math.max(1, motion.seconds * 1000),
          easing: motion.loop ? "ease-in-out" : motion.ease,
          ...(motion.loop
            ? { iterations: Infinity, direction: "alternate" }
            : {}),
        },
      );
      return;
    }
    if (from === target && !move) return;
    const start = from || placed(spot);
    const shown = from ? getComputedStyle(el).transform : start;
    el.getAnimations().forEach((a) => a.cancel());
    el.style.transform = target;
    if (move && !quiet)
      el.animate([{ transform: shown }, { transform: target }], {
        duration: Math.max(1, move.seconds * 1000),
        easing: move.ease,
      });
  }, [motion, spot, first, move, quiet]);
  const shaking = motion?.shake;
  // An endless shake outlasts the page it began on.
  const starts = first || shaking?.seconds === 0;
  useLayoutEffect(() => {
    if (!shaking || quiet || !starts) return;
    const a = shake(inner.current!, shaking);
    return () => a.cancel();
  }, [shaking, quiet, starts]);
  return (
    <div
      ref={box}
      className="absolute inset-0"
      style={{ transform: placed(spot) }}
    >
      <div ref={inner} className="absolute inset-0">
        {children}
      </div>
    </div>
  );
}
// For a picture with nothing of its own to show: a place, a foe.
// Its author may have said where it stands and how it moves.
export function Swaying({
  id,
  way: own,
  children,
}: {
  id: string;
  way?: Motion;
  children: ReactNode;
}) {
  const [motion] = usePref<"on" | "soft" | "off">("motion", "on");
  const way = useMemo(() => own ?? sway(id), [own, id]);
  return (
    <Moving
      motion={way}
      spot={way.to}
      first
      move={null}
      still={motion === "off"}
    >
      {children}
    </Moving>
  );
}
