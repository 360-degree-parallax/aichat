"use client";
import Link from "next/link";
import { opensAt } from "../../../lib/realm";
import { Icon } from "../../studio/ui";
import { usePages } from "../../flip";
import { State } from "../cards";
import { useReader } from "../frame";
import { Scene } from "../scene";

// The way in. Every talk has a world of its own, so a reader picks the talk.
export default function Worlds() {
  const { library, libraryError, reloadLibrary } = useReader();
  const rank = (s: { worlds: number; turns: number }) =>
    s.worlds ? (s.turns >= opensAt ? 2 : 1) : 0;
  const talks = [...(library?.sessions ?? [])].sort(
    (a, b) =>
      rank(b) - rank(a) ||
      // The closest to opening comes first, then the latest.
      (rank(a) === 1 ? b.turns - a.turns : 0),
  );
  const pages = usePages(talks, 4);
  if (!library) return <State error={libraryError} retry={reloadLibrary} />;
  if (!talks.length)
    return (
      <State>
        <span className="text-white/80">
          <Icon name="planet" size={44} />
        </span>
        <h1 className="text-[20px] font-bold text-[#18181B]">
          이야기마다 월드가 하나씩 생겨요
        </h1>
        <span className="text-balance">
          대화를 {opensAt}턴 나누면 그 이야기의 월드가 열려요.
        </span>
        <Link
          href="/"
          className="flex h-11 items-center rounded-full bg-[#C42C6B] px-5 font-semibold text-white"
        >
          이야기 고르기
        </Link>
      </State>
    );
  return (
    <>
      <header className="flex h-14 items-center justify-between pl-5 pr-2">
        <h1 className="text-[22px] font-extrabold">월드</h1>
        {pages.controls}
      </header>
      <div className="px-5 pb-4">
        <p className="mb-4 text-[14px] text-white/65">
          어느 이야기의 세계로 들어갈까요?
        </p>
        <ul className="flex flex-col gap-3">
          {pages.shown.map((s) => {
            const open = s.turns >= opensAt;
            const ready = open && s.worlds > 0;
            return (
              <li key={s.id}>
                <Link
                  href={ready ? "/world/" + s.id : "/play/" + s.id}
                  className={
                    "relative block h-[136px] overflow-hidden rounded-[22px] border " +
                    (ready ? "border-[#FFB3D1]/60" : "border-white/12")
                  }
                >
                  <span
                    className={
                      "absolute inset-0 " +
                      (ready ? "" : "brightness-[.5] grayscale-[.6]")
                    }
                  >
                    <Scene talk={s} side />
                  </span>
                  <span className="absolute inset-y-0 left-[18px] flex w-[62%] flex-col justify-center">
                    <b className="line-clamp-2 break-keep text-[17px] font-extrabold leading-[1.3]">
                      {s.title}
                    </b>
                    <span className="mt-0.5 truncate text-[13px] text-white/70">
                      {s.round}회차
                      {s.last?.speaker && " · " + s.last.speaker}
                    </span>
                    {ready ? (
                      <span className="mt-2.5 flex items-center gap-1.5 text-[14px] font-bold text-[#FFB3D1]">
                        <Icon name="planet" size={18} />갈 수 있는 곳 {s.worlds}
                        <Icon name="right" size={14} />
                      </span>
                    ) : !s.worlds ? (
                      <span className="mt-2.5 text-[13px] text-white/75">
                        월드를 준비하고 있어요
                      </span>
                    ) : (
                      <>
                        <span
                          role="progressbar"
                          aria-label="월드가 열릴 때까지"
                          aria-valuenow={s.turns}
                          aria-valuemax={opensAt}
                          className="mt-3 block h-1.5 overflow-hidden rounded-full bg-white/20"
                        >
                          <span
                            className="block h-full rounded-full bg-(image:--fever)"
                            style={{ width: (s.turns / opensAt) * 100 + "%" }}
                          />
                        </span>
                        <span className="mt-1.5 flex items-center gap-1 text-[13px] text-white/85">
                          <Icon name="lock" size={14} />
                          {s.turns} / {opensAt}턴
                          <span className="text-white/60">
                            · {opensAt - s.turns}턴 뒤에 열려요
                          </span>
                        </span>
                      </>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
