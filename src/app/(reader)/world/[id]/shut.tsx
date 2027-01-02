"use client";
import Link from "next/link";
import type { World } from "../../../../lib/realm";
import { Icon, Pic } from "../../../studio/ui";
import { State } from "../../cards";
import { useReader } from "../../frame";

const row = "flex min-h-[50px] items-center gap-3 px-4";
// A world that is still closed: the picture gets its colours back from the
// bottom up, a little with every turn. All words stay below it.
export function Shut({ id, world }: { id: string; world: World }) {
  const { library, libraryError } = useReader();
  // The picture comes with the list of talks; the rest can do without it.
  if (!library && !libraryError) return <State />;
  const talk = library?.sessions.find((s) => s.id === id);
  const { story, turns, opensAt } = world;
  const left = opensAt - turns;
  const picture = talk?.cover ?? talk?.last?.portrait;
  return (
    <div
      className="-mb-24 flex min-h-(--tall) flex-col bg-[#0D0A11] text-white"
      style={
        {
          "--line": left > 0 ? 100 - (100 * turns) / opensAt + "%" : "0%",
        } as React.CSSProperties
      }
    >
      <header className="flex h-14 shrink-0 items-center gap-1 px-2">
        <Link
          href="/world"
          aria-label="월드 목록으로"
          className="flex h-11 w-11 shrink-0 items-center justify-center"
        >
          <Icon name="left" size={24} />
        </Link>
        <h1 className="truncate pr-4 text-[18px] font-extrabold">
          {story.title}
        </h1>
      </header>
      <div
        aria-hidden
        className="relative min-h-[170px] flex-1 overflow-hidden"
      >
        <Pic
          id={picture}
          alt=""
          position="50% 18%"
          className="absolute! inset-0 bg-[#15121b]! text-transparent! brightness-[.34] grayscale"
        />
        <Pic
          id={picture}
          alt=""
          position="50% 18%"
          className="shut-lit absolute! inset-0 bg-transparent! text-transparent!"
        />
        {left > 0 && <span className="shut-line absolute inset-x-0" />}
      </div>
      <div className="relative -mt-6 shrink-0 rounded-t-3xl bg-[#0D0A11] px-5 pb-[calc(var(--dock)+20px)] pt-6">
        <h2 className="break-keep text-[24px] font-extrabold leading-[1.35]">
          {left > 0
            ? left + "턴만 더 이야기하면 열려요"
            : "월드를 준비하고 있어요"}
        </h2>
        {left > 0 && (
          <>
            <p className="mb-2 mt-4 flex items-baseline justify-between text-[14px] text-[#CBC4D2]">
              <b className="text-[20px] text-white">{turns}턴</b>
              {opensAt}턴에 열림
            </p>
            <div
              role="progressbar"
              aria-label="월드가 열릴 때까지"
              aria-valuenow={turns}
              aria-valuemax={opensAt}
              className="h-2.5 overflow-hidden rounded-full bg-[#332B3C]"
            >
              <span
                className="block h-full rounded-full bg-(image:--fever)"
                style={{ width: (turns / opensAt) * 100 + "%" }}
              />
            </div>
          </>
        )}
        <div className="mt-5 divide-y divide-white/[.07] rounded-[18px] bg-[#1B1622] text-[16px] font-semibold">
          <p className={row}>
            <Icon name="book" size={20} />
            {story.round}회차
            <span className="ml-auto truncate text-[14px] font-normal text-[#CBC4D2]">
              {talk?.start}
            </span>
          </p>
          {left > 0 && !!talk?.worlds && (
            <p className={row}>
              <Icon name="planet" size={20} />
              열리면 갈 수 있는 곳
              <span className="ml-auto text-[15px]">{talk.worlds}곳</span>
            </p>
          )}
        </div>
        <Link
          href={"/play/" + id}
          className="press shut-go mt-3.5 flex h-[54px] items-center justify-center rounded-2xl text-[17px] font-bold"
        >
          이어서 대화하기
        </Link>
      </div>
    </div>
  );
}
