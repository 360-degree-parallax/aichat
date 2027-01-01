"use client";
import Link from "next/link";
import { useState } from "react";
import { Drop } from "../../drop";
import { ago } from "../../session";
import { Icon, Pic } from "../../studio/ui";
import { State } from "../cards";
import { useReader, type Play } from "../frame";

const shown = 3;
// One work and every time the reader has played it, the newest on top.
function Work({ talks, reload }: { talks: Play[]; reload: () => void }) {
  const [all, setAll] = useState(false);
  const [drop, setDrop] = useState<Play | null>(null);
  const [latest] = talks;
  const rest = talks.length - shown;
  return (
    <section
      aria-label={latest.title}
      className="overflow-hidden rounded-[22px] border border-white/12 bg-white/[.05]"
    >
      <Link
        href={"/play/" + latest.id}
        className="relative block h-[196px] outline-offset-[-3px]!"
      >
        <Pic
          id={latest.cover}
          alt=""
          position="50% 25%"
          className="absolute! inset-0 h-full w-full bg-[#211f26]!"
        />
        <span
          aria-hidden
          className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_25%,rgb(10_8_14/.92)_88%)]"
        />
        <span className="absolute inset-x-4 bottom-4 flex items-end gap-3">
          <h2 className="line-clamp-2 min-w-0 flex-1 text-balance break-keep text-[21px] font-extrabold leading-[1.3] tracking-[-.4px]">
            {latest.title}
          </h2>
          <span className="flex h-9 shrink-0 items-center rounded-full bg-(image:--fever) px-4 text-[14px] font-bold">
            이어서 하기
          </span>
        </span>
      </Link>
      <ul className="px-4 py-1.5">
        {(all ? talks : talks.slice(0, shown)).map((s) => (
          <li
            key={s.id}
            className="flex items-center border-white/10 not-first:border-t"
          >
            <Link
              href={"/play/" + s.id}
              className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-2"
            >
              <b className="w-11 shrink-0 text-[14px] text-[#FFB3D1]">
                {s.round}회차
              </b>
              <span className="min-w-0 flex-1 truncate text-[14px] text-white/85">
                {s.last?.text ?? s.start}
              </span>
              <span className="shrink-0 text-right text-[12px] text-white/60">
                {s.turns}턴 · {ago(s.played_at)}
              </span>
            </Link>
            <button
              type="button"
              aria-label={s.round + "회차 지우기"}
              onClick={() => setDrop(s)}
              className="-mr-3 flex h-11 w-10 shrink-0 items-center justify-center text-white/45"
            >
              <Icon name="trash" size={16} />
            </button>
          </li>
        ))}
      </ul>
      {rest > 0 && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="flex h-11 w-full items-center justify-center gap-1 border-t border-white/10 text-[13px] text-white/70"
        >
          {all ? "접기" : "이전 회차 " + rest + "개 더 보기"}
          <span className={all ? "rotate-180" : ""}>
            <Icon name="down" size={15} />
          </span>
        </button>
      )}
      {drop && (
        <Drop
          id={drop.id}
          title={drop.round + "회차를 지울까요?"}
          turns={drop.turns}
          onClose={() => setDrop(null)}
          onDone={() => {
            setDrop(null);
            reload();
          }}
        />
      )}
    </section>
  );
}
// Every story under way and nothing else.
export default function Page() {
  const { library, libraryError, reloadLibrary } = useReader();
  if (!library) return <State error={libraryError} retry={reloadLibrary} />;
  if (!library.sessions.length)
    return (
      <State>
        <h1 className="text-[18px] font-bold text-white">
          아직 시작한 이야기가 없어요
        </h1>
        이야기를 시작하면 여기에서 이어갈 수 있어요.
        <Link
          href="/"
          className="flex h-11 items-center rounded-full bg-[#C42C6B] px-5 font-semibold text-white"
        >
          이야기 고르기
        </Link>
      </State>
    );
  const works = new Map<string, Play[]>();
  for (const s of library.sessions)
    works.set(s.work_id, [...(works.get(s.work_id) ?? []), s]);
  return (
    <>
      <h1 className="flex h-14 items-center px-5 text-[22px] font-extrabold">
        스토리
      </h1>
      <div className="flex flex-col gap-4 px-5 pb-4">
        {[...works].map(([id, talks]) => (
          <Work key={id} talks={talks} reload={reloadLibrary} />
        ))}
      </div>
    </>
  );
}
