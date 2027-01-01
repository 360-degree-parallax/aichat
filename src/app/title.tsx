"use client";
import { useEffect, useId, useState, type CSSProperties } from "react";
import { assetUrl } from "../lib/browser";
import {
  keywords,
  lockup,
  logoOf,
  type Lettering,
  type LogoName,
} from "../lib/logo";

type Look = {
  name: string;
  font: string;
  weight?: number;
  // Only the chosen lettering is fetched.
  load: () => Promise<unknown>;
  // Space between letters, in hundredths of the letter size.
  space: number;
  // How large the small lines are next to the large one.
  small: number;
  // The large phrase from top to bottom, as colour and place.
  fill: [string, number][];
  tint: string;
  line?: [string, number];
  glow: string;
  slant?: number;
  // Letters drawn taller than they are wide.
  tall?: number;
  // Size, rise and turn of each letter, as a lettering artist would vary them.
  beat?: [size: number, rise: number, turn: number][];
  // Room over and under the words for what is drawn there.
  room?: [number, number];
  extra?: "stroke" | "depth";
};
const high = "var(--high)";
const key = "var(--key)";
const soft = "color-mix(in srgb, var(--key) 45%, #fff)";
const shade = "drop-shadow(0 2px 3px rgb(0 0 0 / .75))";
export const looks: Record<LogoName, Look> = {
  pearl: {
    name: "진주",
    font: "Song Myung",
    load: () => import("@fontsource/song-myung"),
    space: -7,
    small: 0.42,
    fill: [
      ["#fff", 0.05],
      ["#ffe9f8", 0.3],
      [high, 0.48],
      ["#cfe2ff", 0.66],
      ["#fff", 0.95],
    ],
    tint: "#fff",
    line: ["#fff", 5],
    glow: shade + " drop-shadow(0 0 14px " + key + ")",
    beat: [
      [1.16, 0, 0],
      [0.94, 0.02, 0],
      [1.04, -0.02, 0],
      [0.94, 0.02, 0],
      [1.1, 0, 0],
    ],
    room: [30, 70],
  },
  gilt: {
    name: "금박",
    font: "Hahmlet",
    weight: 900,
    load: () => import("@fontsource/hahmlet/900.css"),
    space: -7,
    small: 0.4,
    fill: [
      ["#fffbe8", 0.06],
      ["#f8dd94", 0.34],
      ["#c98a2e", 0.52],
      ["#8f5617", 0.56],
      ["#f0c873", 0.78],
      ["#fff3c8", 1],
    ],
    tint: "#fbe2a0",
    glow: shade + " drop-shadow(0 6px 16px rgb(0 0 0 / .55))",
    tall: 1.1,
    room: [96, 70],
  },
  brush: {
    name: "붓",
    font: "East Sea Dokdo",
    load: () => import("@fontsource/east-sea-dokdo"),
    space: -3,
    small: 0.55,
    fill: [
      ["#fff", 0.5],
      ["#efe6ea", 0.95],
    ],
    tint: "#fff",
    glow: shade,
    slant: -5,
    extra: "stroke",
  },
  poster: {
    name: "포스터",
    font: "Black Han Sans",
    load: () => import("@fontsource/black-han-sans"),
    space: -3,
    small: 0.42,
    fill: [
      ["#fff", 0.5],
      [high, 0.95],
    ],
    tint: "#fff",
    line: ["#0c0710", 16],
    glow: shade,
    slant: -8,
    extra: "depth",
  },
  neon: {
    name: "네온",
    font: "Gugi",
    load: () => import("@fontsource/gugi"),
    space: -2,
    small: 0.4,
    fill: [
      ["#fff", 0.5],
      [high, 0.95],
    ],
    tint: "#fff",
    glow:
      "drop-shadow(0 0 3px " +
      soft +
      ") drop-shadow(0 0 10px " +
      key +
      ") drop-shadow(0 0 24px " +
      key +
      ")",
  },
  romance: {
    name: "로맨스",
    font: "Diphylleia",
    load: () => import("@fontsource/diphylleia"),
    space: -6,
    small: 0.42,
    fill: [
      ["#fff", 0.2],
      ["#ffe0ec", 0.5],
      ["#ff8fb8", 1],
    ],
    tint: "#fff3f7",
    line: ["#8a1749", 22],
    glow: shade + " drop-shadow(0 0 16px rgb(255 105 160 / .7))",
    beat: [
      [1.2, 0.03, -3],
      [0.92, -0.04, 2],
      [1.06, 0.03, -2],
      [0.9, -0.03, 3],
      [1.16, 0.03, 1],
    ],
    room: [60, 100],
  },
  ink: {
    name: "잉크",
    font: "Yeon Sung",
    load: () => import("@fontsource/yeon-sung"),
    space: -6,
    small: 0.4,
    fill: [
      ["#fff", 0.3],
      ["#fff", 0.6],
      [high, 1],
    ],
    tint: "#fff",
    glow: "drop-shadow(0 3px 8px rgb(0 0 0 / .5))",
    slant: -3,
    beat: [
      [1.24, 0.05, -4],
      [0.9, -0.03, 3],
      [1.1, 0.04, -2],
      [0.88, -0.02, 4],
      [1.2, 0.05, -1],
    ],
    room: [70, 70],
  },
  film: {
    name: "영화",
    font: "Noto Serif KR Variable",
    weight: 900,
    load: () => import("@fontsource-variable/noto-serif-kr"),
    space: -4,
    small: 0.3,
    fill: [
      ["#fff", 0.1],
      ["#eef1f8", 0.5],
      ["#9aa3b8", 0.98],
    ],
    tint: "#fff",
    glow: shade,
    tall: 1.38,
    room: [20, 40],
  },
};
const W = 1000;
type Glyph = { text: string; x: number; y: number; size: number; turn: number };
type Row = {
  glyphs: Glyph[];
  size: number;
  y: number;
  left: number;
  right: number;
};
type Drawn = { rows: Row[]; large: Row; height: number };
// Sizes are measured with the real letters, so every title fills its width.
function draw(title: string, accent: string | undefined, look: Look): Drawn {
  const pen = document.createElement("canvas").getContext("2d")!;
  pen.font = (look.weight ?? 400) + ' 100px "' + look.font + '"';
  const beat = (i: number, large: boolean) =>
    (large && look.beat?.[i % look.beat.length]) || [1, 0, 0];
  const steps = (text: string, large: boolean) =>
    [...text].map(
      (ch, i) =>
        (pen.measureText(ch).width * (ch === " " && large ? 0.8 : 1) +
          (large ? look.space : Math.max(look.space, -3))) *
        beat(i, large)[0],
    );
  const width = (text: string, large = false) =>
    steps(text, large).reduce((a, b) => a + b, 0);
  const lines = lockup(title, accent);
  const lead = lines.find((l) => l.large)!;
  const tall = look.tall ?? 1;
  const big = Math.min(330 / tall, (96 * W) / width(lead.text, true));
  const wide = (width(lead.text, true) * big) / 100;
  const [over, under] = look.room ?? [10, 24];
  let y = over;
  const rows = lines.map((l, n) => {
    const size = l.large
      ? big
      : Math.min(
          Math.max(big * tall * look.small, 80),
          (100 * Math.max(wide * 0.94, 820)) / width(l.text),
        );
    y += l.large
      ? size * tall * 0.98
      : size * (lines[n - 1]?.large ? 1.3 : 1.12);
    const row = (width(l.text, l.large) * size) / 100;
    let x = (W - row) / 2;
    const glyphs = steps(l.text, l.large).map((step, i) => {
      const [scale, rise, turn] = beat(i, l.large);
      const at = x + (step * size) / 200;
      x += (step * size) / 100;
      return {
        text: [...l.text][i],
        x: at,
        y: y + rise * size,
        size: size * scale,
        turn,
      };
    });
    return { glyphs, size, y, left: (W - row) / 2, right: (W + row) / 2 };
  });
  return {
    rows,
    large: rows[lines.indexOf(lead)],
    height: y + big * 0.14 + under,
  };
}
const star = (x: number, y: number, r: number) =>
  `M${x} ${y - r}Q${x + r * 0.1} ${y - r * 0.1} ${x + r} ${y}Q${x + r * 0.1} ${y + r * 0.1} ${x} ${y + r}Q${x - r * 0.1} ${y + r * 0.1} ${x - r} ${y}Q${x - r * 0.1} ${y - r * 0.1} ${x} ${y - r}Z`;
const heart = (x: number, y: number, r: number) =>
  `M${x} ${y + r}C${x - r * 2} ${y - r * 0.3} ${x - r * 0.9} ${y - r * 1.5} ${x} ${y - r * 0.45}C${x + r * 0.9} ${y - r * 1.5} ${x + r * 2} ${y - r * 0.3} ${x} ${y + r}Z`;
// What each look draws behind the words and around them.
function Behind({ style, art, id }: Part) {
  const { large, height } = art;
  const mid = W / 2;
  const top = large.y - large.size * 0.9;
  if (style === "ink") {
    // A few passes of a wide brush, each starting and lifting elsewhere.
    const low = height - 46;
    const deep = (low - top) / 3;
    return (
      <g style={{ stroke: "#09070c", fill: "#09070c" }}>
        <g filter={`url(#${id}-rough)`} strokeWidth={deep * 1.3}>
          {[
            [-10, 40],
            [-66, 84],
            [30, 10],
          ].map(([from, to], i) => (
            <path
              key={i}
              fill="none"
              d={`M${large.left + from} ${top + deep * (i + 0.55)}Q${mid} ${top + deep * (i + 0.42)} ${large.right + to} ${top + deep * (i + 0.5)}`}
            />
          ))}
        </g>
        {[
          [-0.6, 0.1, 9],
          [-0.55, -0.06, 5],
          [0.62, 0.16, 7],
          [0.58, 0.98, 11],
          [0.52, 1.08, 5],
          [-0.48, 1.04, 8],
        ].map(([x, y, r]) => (
          <circle
            key={x}
            cx={mid + x * (large.right - large.left)}
            cy={top + y * (low - top)}
            r={r}
            stroke="none"
          />
        ))}
      </g>
    );
  }
  if (style === "film")
    return (
      <ellipse
        cx={mid}
        cy={large.y - large.size * 0.52}
        rx={640}
        ry={large.size * 0.62}
        fill={`url(#${id}-beam)`}
      />
    );
  return null;
}
type Part = { style: LogoName; art: Drawn; id: string };
function Around({ style, art, id }: Part) {
  const { rows, large, height } = art;
  const mid = W / 2;
  const top = large.y - large.size * 0.9;
  if (style === "pearl")
    return (
      <>
        {[-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((i) => (
          <circle
            key={i}
            cx={mid + i * 30 - Math.sign(i) * i * i * 1.1}
            cy={height - 34 - i * i * 0.9}
            r={15 - Math.abs(i) * 1.7}
            fill={`url(#${id}-bead)`}
          />
        ))}
        <path
          d={
            star(large.right - 6, top + 6, 46) +
            star(large.right + 34, top + 62, 20) +
            star(large.left + 2, large.y + 2, 26)
          }
          style={{ fill: "#fff" }}
        />
      </>
    );
  if (style === "gilt") {
    const line = { stroke: "#eac374", strokeWidth: 4, fill: "none" };
    const low = height - 30;
    return (
      <g filter={`url(#${id}-metal)`}>
        {[1, -1].map((s) => (
          <g key={s} transform={`translate(${mid} 0) scale(${s} 1)`}>
            <path
              style={line}
              d="M62 58H430M62 70H330M58 64C96 20 150 20 150 46C150 64 122 62 126 46M430 58l14 6l-14 6"
            />
            <path
              style={line}
              d={`M40 ${low}H330M330 ${low}C366 ${low} 372 ${low - 26} 350 ${low - 26}C334 ${low - 26} 336 ${low - 8} 350 ${low - 10}`}
            />
          </g>
        ))}
        <path
          style={{ fill: "#f5d48a" }}
          d={`M${mid - 46} 74L${mid - 56} 26L${mid - 26} 48L${mid} 10L${mid + 26} 48L${mid + 56} 26L${mid + 46} 74ZM${mid - 24} ${low}L${mid} ${low - 15}L${mid + 24} ${low}L${mid} ${low + 15}Z`}
        />
      </g>
    );
  }
  if (style === "romance") {
    const low = height - 52;
    return (
      <>
        {["#8a1749", "#ffd3e2"].map((c, i) => (
          <g
            key={c}
            style={{
              stroke: c,
              strokeWidth: i ? 7 : 24,
              fill: "none",
              strokeLinecap: "round",
            }}
          >
            {[1, -1].map((s) => (
              <path
                key={s}
                transform={`translate(${mid} ${low}) scale(${s} 1)`}
                d="M34 4C110 46 220 -14 330 6C420 22 452 -34 414 -52C384 -64 362 -32 388 -20M214 8C236 34 282 40 300 24"
              />
            ))}
            <path
              d={heart(mid, low, 17)}
              style={{ fill: i ? "#ff6f9f" : c, stroke: i ? "none" : c }}
            />
            <path
              d={heart(large.right - 14, top - 4, 20)}
              transform={`rotate(16 ${large.right} ${top})`}
              style={{ fill: i ? "#ff6f9f" : c, stroke: i ? "none" : c }}
            />
          </g>
        ))}
      </>
    );
  }
  if (style === "ink") {
    // The seal signs the end, clear of the last letter.
    const x = Math.min(large.right + 30, 972);
    const y = rows.at(-1)!.y + (rows.at(-1) === large ? 26 : -40);
    return (
      <g transform={`rotate(4 ${x} ${y})`}>
        <rect
          x={x - 36}
          y={y - 36}
          width={72}
          height={72}
          rx={9}
          filter={`url(#${id}-dry)`}
          style={{ fill: "#d3202c" }}
        />
        <text
          x={x}
          y={y + 20}
          fontSize={58}
          style={{ fill: "#fff", stroke: "none" }}
        >
          {large.glyphs[0].text}
        </text>
      </g>
    );
  }
  if (style === "film")
    return (
      <rect
        x={-60}
        y={large.y - large.size * 0.53}
        width={W + 120}
        height={5}
        fill={`url(#${id}-flare)`}
      />
    );
  return null;
}
function Logotype({
  title,
  lettering,
}: {
  title: string;
  lettering?: Lettering | null;
}) {
  const id = useId();
  const style = logoOf(lettering?.style);
  const accent = lettering?.accent;
  const look = looks[style];
  const [art, setArt] = useState<{ key: string; drawn: Drawn } | null>(null);
  const wanted = [style, title, accent].join("\n");
  useEffect(() => {
    let on = true;
    const face = (look.weight ?? 400) + ' 40px "' + look.font + '"';
    void look
      .load()
      .then(() => document.fonts.load(face, title))
      .catch(() => {})
      .then(
        () =>
          on &&
          title.trim() &&
          setArt({ key: wanted, drawn: draw(title, accent, look) }),
      );
    return () => {
      on = false;
    };
  }, [look, title, accent, wanted]);
  if (!art) return <span className="block pt-[32%] opacity-0">{title}</span>;
  const { rows, large, height } = art.drawn;
  const fill = "url(#" + id + ")";
  const mid = W / 2;
  const tall = look.tall ?? 1;
  const text = (dx = 0, dy = 0, paint?: CSSProperties) =>
    rows.map((r, i) =>
      r.glyphs.map((g, n) => (
        <text
          key={i + "-" + n}
          fontSize={g.size}
          transform={`translate(${g.x + dx} ${g.y + dy}) rotate(${g.turn})${r === large ? ` scale(1 ${tall})` : ""}`}
          style={
            paint ?? {
              // Small lines take one clear colour, so they stay readable.
              fill: r === large ? fill : look.tint,
              stroke: look.line?.[0],
              strokeWidth:
                look.line &&
                look.line[1] * (r === large || style === "romance" ? 1 : 0.6),
            }
          }
        >
          {g.text}
        </text>
      )),
    );
  const edge = (large.right - large.left) / 2;
  const part = { style, art: art.drawn, id };
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${W} ${Math.round(height)}`}
      className="block h-full w-full overflow-visible"
      textAnchor="middle"
      style={{
        fontFamily: '"' + look.font + '"',
        fontWeight: look.weight ?? 400,
        filter: look.glow,
        paintOrder: "stroke",
        strokeLinejoin: "round",
      }}
    >
      <defs>
        {/* In the letter's own space, so raised and tall letters match. */}
        <linearGradient
          id={id}
          gradientUnits="userSpaceOnUse"
          x1="0"
          x2={large.size * 0.06}
          y1={large.size * -0.85}
          y2={large.size * 0.12}
        >
          {look.fill.map(([c, at]) => (
            <stop key={at} offset={at} style={{ stopColor: c }} />
          ))}
        </linearGradient>
        {(style === "gilt" || style === "pearl") && (
          <filter
            id={id + "-metal"}
            x="-5%"
            y="-10%"
            width="110%"
            height="120%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur
              in="SourceAlpha"
              stdDeviation={style === "gilt" ? 2.6 : 4}
            />
            <feSpecularLighting
              surfaceScale={style === "gilt" ? 7 : 5}
              specularConstant={style === "gilt" ? 0.9 : 0.6}
              specularExponent="20"
              lightingColor={style === "gilt" ? "#fff6d2" : "#fff"}
              result="shine"
            >
              <feDistantLight azimuth="235" elevation="42" />
            </feSpecularLighting>
            <feComposite in2="SourceAlpha" operator="in" result="cut" />
            <feComposite
              in="SourceGraphic"
              in2="cut"
              operator="arithmetic"
              k2="1"
              k3="0.8"
            />
          </filter>
        )}
        {style === "pearl" && (
          <radialGradient id={id + "-bead"} cx="35%" cy="30%" r="75%">
            <stop offset="0" stopColor="#fff" />
            <stop offset=".45" stopColor="#ffeaf6" />
            <stop offset="1" style={{ stopColor: soft }} />
          </radialGradient>
        )}
        {style === "ink" && (
          <filter
            id={id + "-rough"}
            x="-10%"
            y="-15%"
            width="120%"
            height="130%"
          >
            <feTurbulence baseFrequency=".006 .09" numOctaves="3" seed="7" />
            <feDisplacementMap
              in="SourceGraphic"
              scale="70"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        )}
        {style === "ink" && (
          <filter id={id + "-dry"}>
            <feTurbulence baseFrequency=".06" numOctaves="3" seed="3" />
            <feDisplacementMap in="SourceGraphic" scale="4" />
          </filter>
        )}
        {style === "film" && (
          <>
            <radialGradient id={id + "-beam"}>
              <stop offset="0" stopOpacity=".75" style={{ stopColor: key }} />
              <stop offset="1" stopOpacity="0" style={{ stopColor: key }} />
            </radialGradient>
            <linearGradient id={id + "-flare"}>
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset=".3" style={{ stopColor: high }} />
              <stop offset=".5" stopColor="#fff" />
              <stop offset=".7" style={{ stopColor: high }} />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <clipPath id={id + "-over"}>
              <rect
                x="-100"
                y="-100"
                width="1200"
                height={large.y - large.size * 0.53 + 100}
              />
            </clipPath>
            <clipPath id={id + "-under"}>
              <rect
                x="-100"
                y={large.y - large.size * 0.52}
                width="1200"
                height="1200"
              />
            </clipPath>
          </>
        )}
      </defs>
      <g
        style={{
          transformOrigin: "50% 50%",
          transform: look.slant
            ? look.extra === "depth"
              ? `skewX(${look.slant}deg) rotate(-2deg)`
              : `rotate(${look.slant}deg)`
            : undefined,
        }}
      >
        <Behind {...part} />
        {look.extra === "stroke" && (
          <path
            d={`M${mid - edge} ${large.y + large.size * 0.06}C${mid - edge * 0.4} ${large.y - large.size * 0.05} ${mid + edge * 0.3} ${large.y + large.size * 0.1} ${mid + edge * 1.04} ${large.y - large.size * 0.08}L${mid + edge * 0.96} ${large.y + large.size * 0.02}C${mid + edge * 0.3} ${large.y + large.size * 0.17} ${mid - edge * 0.5} ${large.y + large.size * 0.08} ${mid - edge} ${large.y + large.size * 0.06}Z`}
            style={{ fill: key }}
          />
        )}
        {look.extra === "depth" &&
          [14, 7].map((d) => (
            <g key={d}>
              {text(d, d, {
                fill: key,
                stroke: key,
                strokeWidth: 14,
              })}
            </g>
          ))}
        {style === "gilt" &&
          [12, 9, 6, 3].map((d) => (
            <g key={d}>
              {text(0, d, {
                fill: "#4a2608",
                stroke: "#2a1404",
                strokeWidth: 9,
              })}
            </g>
          ))}
        {style === "film" ? (
          // Cut through the middle, with the halves a little apart.
          <>
            <g clipPath={`url(#${id}-over)`}>{text(-5)}</g>
            <g clipPath={`url(#${id}-under)`}>{text(5)}</g>
          </>
        ) : (
          <g
            filter={
              style === "gilt" || style === "pearl"
                ? `url(#${id}-metal)`
                : style === "ink"
                  ? `url(#${id}-dry)`
                  : undefined
            }
          >
            {text()}
          </g>
        )}
        <Around {...part} />
      </g>
    </svg>
  );
}
export type Titled = {
  title: string;
  posters?: string[];
  logo?: string | null;
  lettering?: Lettering | null;
  tags?: string[];
  genre?: string;
};
// A work's name as readers meet it: its own logo, or its title drawn as one.
// Three keywords follow either way.
export function Title({
  work,
  as: As = "h2",
  left,
  bare,
}: {
  work: Titled;
  as?: "h1" | "h2" | "div" | "span";
  left?: boolean;
  bare?: boolean;
}) {
  const [logo, setLogo] = useState<{ id: string; url: string | null }>();
  const id = work.logo;
  useEffect(() => {
    if (!id) return;
    let on = true;
    assetUrl(id).then(
      (url) => on && setLogo({ id, url }),
      () => on && setLogo({ id, url: null }),
    );
    return () => {
      on = false;
    };
  }, [id]);
  const ready = logo?.id === id;
  // A finished thumbnail behind it already shows the title.
  const drawn = !!work.posters?.length;
  const words = keywords(work.tags, work.genre);
  return (
    <>
      <As
        className={
          "block w-full max-w-[330px] " + (left ? "self-start" : "self-center")
        }
      >
        <span className="sr-only">{work.title}</span>
        {drawn ? null : id && !(ready && !logo!.url) ? (
          <span
            aria-hidden
            className={"block " + (bare ? "aspect-[5/2]" : "h-[124px]")}
          >
            {ready && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo!.url!}
                alt=""
                className={
                  "h-full w-full object-contain drop-shadow-[0_3px_10px_rgb(0_0_0/.7)] " +
                  (left ? "object-left-bottom" : "object-bottom")
                }
              />
            )}
          </span>
        ) : (
          <span aria-hidden className="block">
            <Logotype title={work.title} lettering={work.lettering} />
          </span>
        )}
      </As>
      {!bare && words.length > 0 && (
        <p
          className={
            (drawn ? "" : "mt-3.5 ") +
            "flex flex-wrap gap-x-2 gap-y-1.5 text-[13px] font-semibold " +
            (left ? "" : "justify-center")
          }
        >
          {words.map((w) => (
            <span
              key={w}
              className="rounded-full border border-white/30 bg-black/30 px-3 py-1 text-white/95"
            >
              {w}
            </span>
          ))}
        </p>
      )}
    </>
  );
}
