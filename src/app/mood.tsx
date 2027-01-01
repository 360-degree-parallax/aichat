"use client";
import "@fontsource/song-myung";
import "@fontsource/hahmlet/700.css";
import "@fontsource/diphylleia";
import "@fontsource/yeon-sung";
import Link from "next/link";
import {
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from "react";
import { tones, type Tone } from "../lib/tone";
import { Pic } from "./studio/ui";

export const light = (tone: Tone) =>
  ({
    "--key": tones[tone].key,
    "--high": tones[tone].high,
    "--deep": tones[tone].deep,
    "--hand": "'" + tones[tone].font + "'",
  }) as CSSProperties;
// The picture with the work's own light on it.
export function Art({
  id,
  graded,
  position = "50% 15%",
  dim,
  still,
}: {
  id?: string | null;
  // For a portrait on white or on nothing: the light falls through it.
  graded?: boolean;
  position?: string;
  dim?: boolean;
  still?: boolean;
}) {
  return (
    <div
      aria-hidden
      className={
        "mood-art absolute inset-0 " +
        (dim ? "mood-dim " : "") +
        (graded ? "mood-graded" : "")
      }
    >
      <Pic
        id={id}
        alt=""
        position={position}
        className={
          "absolute! inset-0 h-full w-full " +
          (graded
            ? "bg-transparent! mix-blend-multiply "
            : "bg-[var(--deep)]! ") +
          (still ? "" : "mood-drift")
        }
      />
      <div className="mood-light absolute inset-0" />
      {!dim && (
        <div className="absolute inset-0 overflow-hidden">
          {Array.from({ length: 12 }, (_, i) => (
            <i
              key={i}
              className="mood-ember"
              style={{
                left: ((i * 37) % 100) + "%",
                animationDelay: -i * 1.3 + "s",
                animationDuration: 9 + (i % 5) * 2 + "s",
                scale: String(0.6 + (i % 4) * 0.35),
              }}
            />
          ))}
        </div>
      )}
      <div className="mood-grain absolute inset-0" />
    </div>
  );
}
const plate =
  "mood-plate flex min-h-[56px] w-full items-center justify-center px-6 py-3 text-center text-[17px] font-extrabold leading-[1.3] tracking-[-.2px] text-white disabled:opacity-50";
export const Plate = (p: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button {...p} className={plate}>
    <span>{p.children}</span>
  </button>
);
export const PlateLink = ({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) => (
  <Link href={href} className={plate}>
    <span>{children}</span>
  </Link>
);
