"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { unread, type Sns } from "../../../../lib/sns";
import { Pic } from "../../../studio/ui";
import { Home } from "./home";
import { Face, New, tint, Top, useSns } from "./social";

// Two apps, half the screen each, parted by a slanted line of light.
function Half({
  href,
  name,
  n,
  picture,
  low,
  faces = [],
  children,
}: {
  href: string;
  name: string;
  n: number;
  picture: string | null;
  low?: boolean;
  faces?: Sns["link"];
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={
        "absolute inset-x-0 overflow-hidden " +
        (low
          ? "bottom-0 top-[calc(50%-20px)] [clip-path:polygon(0_40px,100%_0,100%_100%,0_100%)]"
          : "top-0 h-[calc(50%+20px)] [clip-path:polygon(0_0,100%_0,100%_calc(100%-40px),0_100%)]")
      }
    >
      <span className="sns-drift absolute inset-0">
        <Pic
          id={picture}
          alt=""
          position="50% 5%"
          className="absolute! inset-0 bg-[#15121b]!"
        />
      </span>
      <span
        className={
          "absolute inset-0 " +
          (low
            ? "bg-[linear-gradient(to_bottom,transparent_22%,rgb(18_12_28/.82)_60%,#120C1C_88%)]"
            : "bg-[linear-gradient(to_bottom,transparent_40%,rgb(18_12_28/.88)_86%)]")
        }
      />
      <span
        className={
          "sns-rise absolute inset-x-[22px] " +
          (low ? "bottom-[calc(var(--dock)+14px)]" : "bottom-[46px]")
        }
      >
        <span className="flex items-center gap-2.5">
          <b className="text-[42px] font-extrabold leading-[1.1] tracking-[1.5px]">
            {name}
          </b>
          <New n={n} />
          <span aria-hidden className="ml-auto flex gap-2.5">
            {faces.slice(0, 3).map((t) => (
              <Face key={t.name} id={t.picture} size={34} ring={t.color} />
            ))}
          </span>
        </span>
        {children}
      </span>
    </Link>
  );
}
export const byNews = (sns: Sns) =>
  [...sns.link].sort(
    (a, b) =>
      Number(b.notes.some((n) => !n.seen)) -
      Number(a.notes.some((n) => !n.seen)),
  );
// The last thing said in a talk, by whoever said it.
export const last = (t: Sns["link"][number]) => {
  const n = t.notes.at(-1)!;
  return n.seen ? (n.then.at(-1) ?? n.lines.at(-1)!) : n.lines[0];
};
export function Door({ id }: { id: string }) {
  const { sns } = useSns();
  if (!sns) return <Home id={id} />;
  const n = unread(sns);
  const talk = byNews(sns)[0];
  const post = sns.pulse.find((p) => !p.seen) ?? sns.pulse[0];
  const news = sns.link.filter((t) => t.notes.some((n) => !n.seen));
  return (
    <div className="absolute inset-0 h-(--tall) overflow-hidden bg-[#120C1C] text-white">
      <Half
        href={"/world/" + id + "/link"}
        name="LINK"
        n={n.link}
        picture={talk?.picture ?? null}
        faces={news.filter((t) => t !== talk)}
      >
        {talk ? (
          <span className="mt-2.5 flex items-center gap-2.5">
            <b className="shrink-0 text-[17px]" style={{ color: talk.color }}>
              {talk.short}
            </b>
            <span
              className="min-w-0 truncate rounded-[5px] px-3 py-2 text-[16px] leading-[1.35]"
              style={{ background: tint(talk.color) }}
            >
              {last(talk)}
            </span>
          </span>
        ) : (
          <span className="mt-2 block break-keep text-[16px] leading-[1.5]">
            이야기에서 만난 사람이 연락해 와요
          </span>
        )}
      </Half>
      <Half
        low
        href={"/world/" + id + "/pulse"}
        name="PULSE"
        n={n.pulse}
        picture={post?.picture ?? null}
      >
        {post && (
          <b
            className="mt-2 block truncate text-[17px]"
            style={{ color: post.who.color }}
          >
            {post.who.short}
            <span className="ml-2 text-[14px] font-normal text-[#CFC6D8]">
              @{post.who.handle}
            </span>
          </b>
        )}
        <span className="mt-0.5 line-clamp-2 break-keep text-[16px] leading-[1.5]">
          {post?.text ?? "아직 올라온 글이 없어요"}
        </span>
      </Half>
      <svg
        aria-hidden
        viewBox="0 0 100 40"
        preserveAspectRatio="none"
        className="sns-seam pointer-events-none absolute inset-x-0 top-[calc(50%-20px)] h-10 w-full overflow-visible"
      >
        <defs>
          <linearGradient id="sns-seam">
            <stop stopColor="#FF5E9C" />
            <stop offset="1" stopColor="#9B5CF6" />
          </linearGradient>
        </defs>
        <path
          d="M0 40 100 0"
          stroke="url(#sns-seam)"
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <Top back="/world" label="이야기 고르기로" title={sns.title} />
    </div>
  );
}
