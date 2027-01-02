"use client";
import { useState } from "react";
import { Flip, Step, useFlip } from "../../../flip";
import { Pic } from "../../../studio/ui";
import type { Chat } from "../../../talk";

type Job = NonNullable<
  NonNullable<NonNullable<Chat["progress"]>["world"]>["errands"]
>[number];
const seals: Partial<Record<Job["status"], string>> = {
  active: "진행 중",
  complete: "완료",
  fail: "기한 지남",
  drop: "포기",
};
const time = (j: Job) =>
  j.status === "active"
    ? j.due === undefined
      ? "없음"
      : j.due + "일까지, " + (j.left ? j.left + "일 남음" : "오늘이 마지막 날")
    : j.ended !== undefined
      ? j.ended + "일에 " + (j.status === "complete" ? "마침" : "끝남")
      : j.days
        ? "맡은 날부터 " + j.days + "일"
        : "없음";
function Paper({
  job: j,
  art,
  near,
  busy,
  wait,
  onDo,
}: {
  job: Job;
  art?: string;
  near: boolean;
  busy: boolean;
  // Why nothing can be taken or dropped just now.
  wait?: string;
  onDo: (command: string) => void;
}) {
  const [sure, setSure] = useState(false);
  const active = j.status === "active";
  const rows = [
    ["맡긴 사람", j.from],
    ["장소", j.place],
    ["기한", time(j)],
    ["보상", j.reward.map((r) => r.replaceAll(" ", "\u00a0")).join(" · ")],
  ].filter((r) => r[1]);
  return (
    <article className="paper st-strip absolute inset-x-[30px] bottom-[138px] top-[76px] flex flex-col overflow-y-auto px-[22px] pb-3 pt-[18px]">
      <header className="flex justify-between border-b border-[#2A2028]/20 pb-2.5 text-[12px] font-semibold text-[#6B5862]">
        <span>의뢰서</span>
        <span>제 {j.no}호</span>
      </header>
      {art && near && (
        <Pic
          id={art}
          alt=""
          position="50% 38%"
          className="mt-3.5 h-[calc(var(--tall)*.14)] shrink-0 [@media(max-height:700px)]:hidden w-full rounded-[3px] bg-[#D9CFC0]!"
        />
      )}
      <h2 className="mt-3.5 font-serif text-[26px] font-bold leading-[1.25] tracking-[-.02em] [word-break:keep-all]">
        {j.id}
      </h2>
      {j.about && (
        <p className="mt-2 font-serif text-[15px] leading-[1.7] text-[#4A3C45] [word-break:keep-all]">
          {j.about}
        </p>
      )}
      {seals[j.status] && (
        <span className={"paper-seal " + (active ? "" : "paper-seal-done")}>
          {seals[j.status]}
        </span>
      )}
      <dl className="mt-3.5 grid grid-cols-[68px_1fr] gap-y-1.5 border-t border-[#2A2028]/20 pt-3.5 text-[14px]">
        {rows.map(([name, text]) => (
          <div key={name} className="contents">
            <dt className="text-[13px] leading-[22px] text-[#6B5862]">
              {name}
            </dt>
            <dd className="font-serif font-semibold leading-[22px] [word-break:keep-all]">
              {text}
            </dd>
          </div>
        ))}
      </dl>
      <ol className="mt-3.5 flex flex-col gap-2 border-t border-[#2A2028]/20 pt-3.5 font-serif text-[15px] leading-[1.45]">
        {j.steps.map((text, i) => {
          const done = i < j.step;
          const now = active && i === j.step;
          return (
            <li
              key={i}
              aria-current={now ? "step" : undefined}
              className={
                "flex gap-3 [word-break:keep-all] " +
                (now ? "font-bold" : done ? "text-[#77666F]" : "text-[#4A3C45]")
              }
            >
              <i
                aria-hidden
                className={
                  "mt-[6px] h-2.5 w-2.5 shrink-0 rounded-full " +
                  (now
                    ? "bg-[#B3215C]"
                    : done
                      ? "bg-[#9B8C94]"
                      : "shadow-[inset_0_0_0_1.5px_#75626C]")
                }
              />
              {text}
              {done && <span className="sr-only">마침</span>}
            </li>
          );
        })}
      </ol>
      {(active || j.status === "offer") && (
        <div
          className={
            "mt-auto flex flex-col items-center gap-1 " +
            (active ? "pt-1" : "sticky -bottom-4 -mb-4 bg-[#F4EDE1] pb-4 pt-3")
          }
        >
          {sure && (
            <p className="text-center text-[13px] text-[#4A3C45]">
              포기하면 다시 맡을 수 없어요.
            </p>
          )}
          {active ? (
            <div className="flex gap-2">
              {sure && (
                <button
                  type="button"
                  className="h-11 px-5 text-[14px] font-semibold text-[#4A3C45]"
                  onClick={() => setSure(false)}
                >
                  계속하기
                </button>
              )}
              <button
                type="button"
                disabled={busy || !!wait || !j.command}
                className="h-11 px-5 text-[14px] font-semibold text-[#8F1A4A] disabled:opacity-50"
                onClick={() => (sure ? onDo(j.command!) : setSure(true))}
              >
                {sure ? "포기하기" : "의뢰 포기"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy || !!wait || !j.command}
              className="h-12 w-full rounded-full bg-[#2A2028] text-[16px] font-bold text-[#F4EDE1] disabled:opacity-50"
              onClick={() => onDo(j.command!)}
            >
              맡을게요
            </button>
          )}
          {!active && (wait || !j.command) && (
            <p className="text-center text-[13px] text-[#4A3C45]">
              {wait ?? "의뢰는 한 번에 세 개까지 맡을 수 있어요."}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
// One sheet at a time, those in hand first.
export function Papers({
  jobs,
  grounds,
  busy,
  wait,
  onDo,
}: {
  jobs: Job[];
  grounds?: Record<string, string>;
  busy: boolean;
  wait?: string;
  onDo: (command: string) => void;
}) {
  const flip = useFlip();
  if (!jobs.length)
    return (
      <p className="absolute inset-x-10 top-[38%] text-center font-serif text-[17px] leading-[1.8]">
        지금은 들어온 의뢰가 없어요.
        <br />
        하루를 보내면 새 의뢰가 올 수 있어요.
      </p>
    );
  return (
    <>
      {flip.at < jobs.length - 1 && <div aria-hidden className="paper-under" />}
      <Flip flip={flip} label="의뢰서" className="absolute inset-0">
        {jobs.map((j, i) => (
          <Paper
            key={j.id + j.status}
            job={j}
            art={j.picture ?? (j.place && grounds?.[j.place])}
            near={Math.abs(i - flip.at) < 3}
            busy={busy}
            wait={wait}
            onDo={onDo}
          />
        ))}
      </Flip>
      <div className="pointer-events-none absolute inset-x-0 bottom-[90px] flex justify-center">
        <Step flip={flip} count={jobs.length} />
      </div>
    </>
  );
}
