"use client";
import { useEffect, useState } from "react";
import type { Entry } from "../../../../../lib/sns";
import { Flip, useFlip } from "../../../../flip";
import { short } from "../../../../session";
import { Icon, Pic } from "../../../../studio/ui";
import { State } from "../../../cards";
import { Dots, Face, Top, useSns } from "../social";

function One({ p, near }: { p: Entry; near: boolean }) {
  const { like } = useSns();
  // The heart answers at once. The server follows.
  const [liked, setLiked] = useState(p.liked);
  const likes = p.likes - Number(p.liked) + Number(liked);
  return (
    <article className="flex min-h-full flex-col pb-[calc(var(--dock)+34px)]">
      <div className="relative grow shrink-0 basis-[calc(var(--tall)*.46)] overflow-hidden">
        <span className="sns-drift absolute inset-0">
          <Pic
            id={near ? p.picture : undefined}
            alt=""
            position="50% 8%"
            className="absolute! inset-0 bg-[#15121b]! text-transparent!"
          />
        </span>
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_66%,#120C1C)]" />
      </div>
      <div className="sns-rise relative -mt-6 px-5">
        <div className="flex items-center gap-3.5 pl-1">
          <Face id={near ? p.who.picture : null} size={46} ring={p.who.color} />
          <div className="min-w-0">
            <b
              className="block truncate text-[18px] leading-[1.3]"
              style={{ color: p.who.color }}
            >
              {p.who.short}
            </b>
            <span className="text-[14px] text-[#BDB4C6]">@{p.who.handle}</span>
          </div>
        </div>
        <p className="mt-2.5 whitespace-pre-line break-keep text-[20px] font-bold leading-[1.45]">
          {p.text}
        </p>
        <div className="mt-1 flex items-center gap-5 text-[15px] text-[#D9D2DF]">
          <button
            type="button"
            aria-pressed={liked}
            aria-label={"좋아요 " + likes}
            onClick={() => {
              setLiked(!liked);
              like(p.id, !liked);
            }}
            className={
              "flex h-11 items-center gap-1.5 " +
              (liked ? "text-[#FF8FBD]" : "")
            }
          >
            <span
              key={String(liked)}
              className={liked && !p.liked ? "sns-pop" : ""}
            >
              <Icon name="heart" size={20} fill={liked} />
            </span>
            {likes < 10000 ? likes.toLocaleString("ko") : short(likes)}
          </button>
          <span className="flex items-center gap-1.5">
            <Icon name="chat" size={20} />
            <span className="sr-only">댓글</span>
            {p.talks.toLocaleString("ko")}
          </span>
          <span className="flex items-center gap-1.5">
            <Icon name="share" size={20} />
            <span className="sr-only">퍼간 수</span>
            {p.shares.toLocaleString("ko")}
          </span>
        </div>
        {p.comments.length > 0 && (
          <ul className="flex flex-col gap-2.5 border-t border-white/15 pt-3">
            {p.comments.map((c, i) => (
              <li key={i} className="flex items-center gap-2.5">
                <Face id={near ? c.picture : null} size={32} />
                <p className="min-w-0 break-keep text-[15px] leading-[1.4] text-[#E4DDEA]">
                  <b className="mr-2" style={{ color: c.color ?? "#FFFFFF" }}>
                    {c.who}
                  </b>
                  {c.text}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
function Feed({ list }: { list: Entry[] }) {
  const { see } = useSns();
  const flip = useFlip();
  const now = list[Math.min(flip.at, list.length - 1)];
  const fresh = now && !now.seen ? now.id : null;
  useEffect(() => {
    if (fresh) see(fresh);
  }, [fresh, see]);
  if (!now)
    return (
      <p className="flex h-full items-center justify-center text-balance break-keep px-10 text-center text-[17px] leading-[1.6]">
        이야기에서 만난 사람의 글이 여기 모여요.
      </p>
    );
  return (
    <>
      <Flip flip={flip} label="PULSE" className="h-full">
        {list.map((p, i) => (
          <One key={p.id} p={p} near={Math.abs(i - flip.at) < 2} />
        ))}
      </Flip>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[calc(var(--dock)+34px)] bg-[linear-gradient(to_top,#120C1C_72%,transparent)]" />
      <Dots n={list.length} at={flip.at} />
    </>
  );
}
export default function Pulse() {
  const { id, sns } = useSns();
  const [tab, setTab] = useState<"all" | "met">("all");
  if (!sns) return <State>지금은 들어갈 수 없는 곳이에요.</State>;
  const list = tab === "all" ? sns.pulse : sns.pulse.filter((p) => p.met);
  return (
    <div className="absolute inset-0 h-(--tall) overflow-hidden bg-[#120C1C] text-white">
      <Feed key={tab} list={list} />
      <Top back={"/world/" + id} label="LINK와 PULSE 고르기로" title="PULSE">
        {(
          [
            ["all", "추천"],
            ["met", "팔로잉"],
          ] as const
        ).map(([key, name]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
            className="flex h-11 items-center pl-4 text-[16px]"
          >
            <span
              className={
                "border-b-[3px] pb-0.5 " +
                (tab === key
                  ? "border-white font-bold"
                  : "border-transparent text-white/85")
              }
            >
              {name}
            </span>
          </button>
        ))}
      </Top>
    </div>
  );
}
