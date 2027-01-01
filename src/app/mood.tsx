"use client";
import "@fontsource/song-myung";
import "@fontsource/hahmlet/700.css";
import "@fontsource/diphylleia";
import "@fontsource/yeon-sung";
import Link from "next/link";
import {
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useImage } from "../lib/browser";
import { tones, type Tone } from "../lib/tone";
import { Pic } from "./studio/ui";
import { Title, type Titled } from "./title";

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
// Finished thumbnails fill the width and take turns. Each keeps its title, so
// it moves up on a short screen rather than under the words below.
function Posters({ ids }: { ids: string[] }) {
  const [at, setAt] = useState(0);
  const n = ids.length;
  const now = at % n;
  const next = (now + 1) % n;
  const ready = useImage(ids[next]);
  useEffect(() => {
    if (n < 2 || !ready) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setAt(next), 3800);
    return () => clearTimeout(t);
  }, [n, next, ready]);
  return (
    <div aria-hidden className="mood-posters absolute inset-0 overflow-hidden">
      {ids.map(
        (id, i) =>
          (i === now || i === next || i === (now + n - 1) % n) && (
            <div key={id} className="mood-poster" data-now={i === now || null}>
              <Pic id={id} alt="" className="h-full w-full bg-transparent!" />
            </div>
          ),
      )}
      <div className="absolute inset-x-0 top-0 z-[1] h-28 bg-gradient-to-b from-black/50 to-transparent" />
    </div>
  );
}
// Titles are drawn rather than typed. Longer ones get smaller, never cut.
export function Lettering({
  text,
  as: As = "h2",
  small,
}: {
  text: string;
  as?: "h1" | "h2";
  small?: boolean;
}) {
  const n = text.length;
  const size = n <= 4 ? 84 : n <= 7 ? 66 : n <= 11 ? 54 : n <= 16 ? 46 : 40;
  return (
    <As
      className="mood-title"
      style={{ fontSize: (small ? size * 0.72 : size) + "px" }}
    >
      {text}
    </As>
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
// One picture, one title, one line, one button. Reader pages start from this.
export function Cover({
  tone,
  image,
  graded,
  over,
  title,
  work,
  text,
  href,
  position,
  nav,
  framed,
  children,
}: {
  tone: Tone;
  image?: string | null;
  graded?: boolean;
  over?: ReactNode;
  title: string;
  // The title of a work wears its logo and keywords.
  work?: Titled;
  text?: ReactNode;
  href?: string;
  position?: string;
  // Leaves room for the floating menu.
  nav?: boolean;
  framed?: boolean;
  children?: ReactNode;
}) {
  return (
    <section
      style={light(tone)}
      className="relative h-full overflow-hidden text-white"
    >
      {work?.posters?.length ? (
        <Posters ids={work.posters} />
      ) : (
        <Art id={image} graded={graded} position={position} />
      )}
      {framed && !work?.posters?.length && (
        <div
          aria-hidden
          className="mood-frame absolute inset-x-3 bottom-[calc(var(--dock)-6px)] top-16"
        />
      )}
      {href && (
        <Link
          href={href}
          tabIndex={-1}
          aria-hidden
          className="absolute inset-0"
        />
      )}
      <div
        className={
          "pointer-events-none absolute inset-x-5 flex flex-col items-center text-center " +
          (nav ? "bottom-[100px]" : "bottom-6")
        }
      >
        {over && !work?.posters?.length && <p className="mood-over">{over}</p>}
        {work ? <Title work={work} /> : <Lettering text={title} />}
        {text && (
          <p className="mood-line mt-4 line-clamp-2 max-w-full">{text}</p>
        )}
        {children && (
          <div className="pointer-events-auto mt-5 w-full">{children}</div>
        )}
      </div>
    </section>
  );
}
