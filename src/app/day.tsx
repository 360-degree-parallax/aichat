"use client";
import { useEffect, useId, useRef } from "react";
import { period } from "../lib/calendar";
import type { createWorld } from "../lib/world";
import type { Scenery } from "../lib/scenery";
import { Backdrop, Face } from "./backdrop";
import { Sheet } from "./(full)/play/[id]/options";

type World = ReturnType<ReturnType<typeof createWorld>["view"]>;
export type Agenda = Pick<
  World,
  | "day"
  | "timetable"
  | "calendar"
  | "dispatch"
  | "freeCommands"
  | "bars"
  | "events"
  | "inventory"
  | "place"
  | "actors"
  | "errands"
  | "growth"
>;

const weekdays = "월화수목금토일";

// What can be done with the time left today, in place of the lines.
export function DayPanel({
  agenda,
  art,
  busy,
  onPick,
  onWeek,
  onSchool,
  onClose,
}: {
  agenda: Agenda;
  art?: Scenery;
  busy: boolean;
  onPick: (command: string) => void;
  onWeek: (from: HTMLElement) => void;
  onSchool: (from: HTMLElement) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLElement>(null);
  const strip = useRef<HTMLOListElement>(null);
  const name = useId();
  const now = agenda.timetable!;
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const el = strip.current!,
      on = el.children[now.index] as HTMLElement;
    el.scrollLeft = on.offsetLeft - (el.clientWidth - on.clientWidth) / 2;
  }, [now.index]);
  // Who is around, as far as they have a face.
  const here = agenda.actors.filter((a) => art?.people[a.id]);
  // Lessons have a page of their own.
  const lessons = agenda.growth?.lessons ?? [];
  const taught = lessons.flatMap((t) => t.options);
  const open = taught.some((o) => o.able);
  const choices = now.choices.filter(
    (c) => !taught.some((o) => o.command === c.command),
  );
  const first = choices.find((c) => !("blocked" in c));
  // Ways to skip ahead stand side by side under the things worth doing.
  const skips = choices.some((c) => c.gain)
    ? choices.filter((c) => !c.gain && !c.cost)
    : [];
  const choice = (c: (typeof now.choices)[number]) => {
    const blocked = "blocked" in c;
    return (
      <button
        key={c.command}
        type="button"
        disabled={busy || blocked}
        onClick={() => onPick(c.command)}
        className={
          "mood-choice tall flex items-center justify-between gap-4 font-serif text-[calc(16px*var(--say,1))] " +
          (c === first ? "mood-main" : "disabled:opacity-40")
        }
      >
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {c.command}{" "}
          {agenda.freeCommands?.includes(c.command) && (
            <b className="text-xs">무료</b>
          )}
          {"end" in c && (
            <small className="block">
              {c.command === "통상 근무" ? "첫 구간 " : ""}
              {Math.floor(c.end / 1440) + 1}일 {Math.floor((c.end % 1440) / 60)}
              :{String(c.end % 60).padStart(2, "0")} 종료{" "}
              {c.expense && "add" in c.expense && ` · ${c.expense.add}G`}
              {c.conflict && " · 약속 주의 " + c.conflict}
            </small>
          )}
        </span>
        {(blocked || c.cost > 0 || c.gain) && (
          <span className="shrink-0 font-sans text-[13px] font-normal opacity-90">
            {blocked
              ? "지금은 못 해요"
              : [c.gain, c.cost > 0 && "행동력 " + c.cost]
                  .filter(Boolean)
                  .join(" · ")}
          </span>
        )}
      </button>
    );
  };
  return (
    <section
      ref={box}
      tabIndex={-1}
      aria-labelledby={name}
      className="mood-rise st-strip relative flex max-h-[82%] shrink-0 flex-col overflow-y-auto outline-none!"
    >
      {art?.place && (
        <Backdrop id={art.place} dim className="top-0 h-[230px]" />
      )}
      <div
        className={
          "relative mt-auto px-6 pb-1 " + (art?.place ? "pt-[118px]" : "pt-4")
        }
      >
        {here.length > 0 && (
          <p className="mb-2 flex items-center gap-2.5 text-[13px] text-white/90 [text-shadow:0_1px_8px_#000]">
            <span className="flex -space-x-2.5">
              {here.slice(0, 4).map((a) => (
                <Face
                  key={a.id}
                  id={art!.people[a.id]}
                  size={38}
                  className="ring-2 ring-black/50"
                />
              ))}
            </span>
            <span className="min-w-0 truncate">
              {here.map((a) => a.id.split(" ")[0]).join(", ")}
            </span>
          </p>
        )}
        <div className="flex items-end justify-between gap-4">
          <h2
            id={name}
            className="font-serif text-[26px] font-bold leading-[1.3] tracking-[-.02em] [overflow-wrap:anywhere] [text-shadow:0_2px_14px_rgb(0_0_0/.65)]"
          >
            <span className="block text-[14px] font-medium leading-[1.7] tracking-normal text-[var(--high)]">
              DAY {agenda.day}
              {agenda.calendar &&
                " " + weekdays[agenda.calendar.weekday - 1] + "요일"}
              {art && agenda.place && " · " + agenda.place}
            </span>
            {now.title}
          </h2>
          {now.points !== undefined && (
            <span className="shrink-0 pb-1.5 text-[13px] tabular-nums text-white/75">
              행동력{" "}
              <b className="text-[16px] text-white">
                {now.left}/{now.points}
              </b>
            </span>
          )}
        </div>
        <ol
          ref={strip}
          className="day-slots st-strip relative -mx-6 mt-1.5 px-4"
        >
          {now.slots.map((slot, i) => (
            <li
              key={i}
              data-past={i < now.index}
              aria-current={i === now.index ? "step" : undefined}
            >
              {slot}
            </li>
          ))}
        </ol>
        <div className="mt-5 flex flex-col">
          {!agenda.dispatch &&
            agenda.events?.slice(-3).map((e, i) => <p key={i}>{e}</p>)}
          {agenda.dispatch && (
            <div className="mb-3 rounded-xl bg-white/10 p-3 text-sm">
              <b>연락과 기록</b>
              {agenda.dispatch.reviews.length > 0 && (
                <details>
                  <summary>진행 기록</summary>
                  {agenda.dispatch.reviews.map((x) => (
                    <p key={x}>{x}</p>
                  ))}
                </details>
              )}
              {agenda.dispatch.notice.map((s, i) => (
                <p key={i}>{s}</p>
              ))}
              {agenda.dispatch.messages.length > 0 && (
                <details open={agenda.dispatch.messages.some((m) => m.clash)}>
                  <summary>
                    받은 연락 · {agenda.dispatch.messages.length}
                  </summary>
                  {agenda.dispatch.messages.map((m) => (
                    <p key={m.id} className="my-2">
                      {m.day}일 {m.actor} · {m.channel} · {m.status}
                      {m.clash && " · 같은 시각에 다른 약속이 있어요"}
                      <br />
                      {m.message}{" "}
                      {m.time !== undefined &&
                        ` / ${Math.floor(m.time / 1440) + 1}일 ${Math.floor((m.time % 1440) / 60)}:${String(m.time % 60).padStart(2, "0")} ${m.place}`}
                    </p>
                  ))}
                </details>
              )}
              {agenda.dispatch.commands.map((s) => (
                <button
                  key={s}
                  disabled={busy}
                  className="mr-2 mt-2 rounded-full border px-2 py-1"
                  onClick={() => onPick(s)}
                >
                  {s} {agenda.freeCommands?.includes(s) && " · 무료"}
                </button>
              ))}
            </div>
          )}
          {choices.filter((c) => !skips.includes(c)).map(choice)}
          {lessons.length > 0 && (
            <button
              type="button"
              disabled={busy}
              className="mood-choice tall flex items-center justify-between gap-4 font-serif text-[calc(16px*var(--say,1))]"
              onClick={(e) => onSchool(e.currentTarget)}
            >
              {open ? "배우러 가기" : "내 능력 보기"}
              <span className="shrink-0 font-sans text-[13px] opacity-90">
                {open
                  ? "스승 " +
                    lessons.filter((t) => t.options.some((o) => o.able))
                      .length +
                    "명"
                  : lessons.length + "가지"}
              </span>
            </button>
          )}
          {skips.length > 0 && (
            <div className="flex gap-5">{skips.map(choice)}</div>
          )}
          <div className="flex gap-5">
            {agenda.calendar && (
              <button
                type="button"
                className="mood-choice tall font-serif text-[15px]"
                onClick={(e) => onWeek(e.currentTarget)}
              >
                이번 주 보기
              </button>
            )}
            <button
              type="button"
              className="mood-choice tall font-serif text-[15px]"
              onClick={onClose}
            >
              이야기로
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

const states = {
  planned: "예정",
  waiting: "기다리는 중",
  onTime: "지켰어요",
  late: "늦었어요",
  missed: "놓쳤어요",
};
// One thing on a day: the day on the left, what it is on the right.
function Entry({
  day,
  under,
  tone = "",
  title,
  note,
  end,
}: {
  day: number;
  under: string;
  tone?: string;
  title: string;
  note?: string;
  end?: string;
}) {
  return (
    <li className="mood-card grid grid-cols-[44px_1fr_auto] items-center gap-4 p-[18px]">
      <b
        className={
          "text-center font-serif text-[21px] font-semibold leading-[1.15] " +
          tone
        }
      >
        {day}
        <span className="block font-sans text-[12px] font-normal leading-normal text-[#D6C6D8]">
          {under}
        </span>
      </b>
      <div className="min-w-0 border-l border-white/[.12] pl-4">
        <b className="block font-serif text-[16px] font-semibold leading-normal [overflow-wrap:anywhere]">
          {title}
        </b>
        {note && (
          <span className="mt-0.5 block text-[13px] text-[#D6C6D8] [overflow-wrap:anywhere]">
            {note}
          </span>
        )}
      </div>
      {end && (
        <span className="shrink-0 text-[13px] text-[var(--high)]">{end}</span>
      )}
    </li>
  );
}

// Monday to Sunday around today. Most works make their dates up, so only
// the story's day numbers and weekdays are shown.
export function Week({
  agenda,
  onClose,
}: {
  agenda: Agenda;
  onClose: () => void;
}) {
  const { day: today, timetable } = agenda;
  const calendar = agenda.calendar!;
  const monday = today - calendar.weekday + 1;
  const weekday = (day: number) => weekdays[(((day - monday) % 7) + 7) % 7];
  const listed = calendar.appointments
    .filter((a) => a.day >= monday || a.status === "waiting")
    .sort((a, b) => a.day - b.day || a.minute - b.minute);
  // This week, and the next one to look forward to.
  const later = listed.findIndex((a) => a.day > monday + 6);
  const appointments = later < 0 ? listed : listed.slice(0, later + 1);
  const anniversaries = [
    ...calendar.anniversaries.map((title) => ({ title, day: today })),
    ...calendar.soon,
  ];
  const yesterday =
    timetable?.previous?.day === today - 1 && timetable.previous.actions;
  return (
    <Sheet title="이번 주" back="하루로 돌아가기" onClose={onClose}>
      <ol className="grid grid-cols-7 pt-2 text-center">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => {
          const day = monday + i;
          const now = day === today;
          return (
            <li
              key={i}
              aria-current={now ? "date" : undefined}
              className="flex min-h-[84px] flex-col items-center gap-2"
            >
              <span
                className={
                  "text-[12px] leading-none " +
                  (now ? "font-semibold" : "text-white/70")
                }
              >
                {weekdays[i]}
              </span>
              <b
                className={
                  "flex h-[38px] w-[38px] items-center justify-center rounded-full font-serif text-[17px] tabular-nums " +
                  (now
                    ? "bg-(image:--fever) shadow-[inset_0_1px_rgb(255_255_255/.4),0_6px_18px_rgb(197_58_166/.6)]"
                    : "font-medium " + (day < today ? "text-white/60" : ""))
                }
              >
                {/* The story may begin in the middle of a week. */}
                {day > 0 ? day : ""}
              </b>
              <span className="flex h-[7px] gap-1.5">
                {appointments.some((a) => a.day === day) && (
                  <i className="h-1.5 w-1.5 rounded-full bg-[#FF6BA6] shadow-[0_0_8px_#FF6BA6]">
                    <span className="sr-only">약속</span>
                  </i>
                )}
                {anniversaries.some((a) => a.day === day) && (
                  <i className="h-1.5 w-1.5 rotate-45 rounded-[1px] bg-[#FFD48A] shadow-[0_0_8px_#FFC96B]">
                    <span className="sr-only">기념일</span>
                  </i>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {!appointments.length && !anniversaries.length && (
        <p className="px-1 font-serif text-[15px] leading-[1.8] text-white/80">
          이번 주에는 잡힌 약속이나 기념일이 없어요.
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {appointments.map((a, i) => (
          <Entry
            key={i}
            day={a.day}
            under={weekday(a.day)}
            tone="text-[#FF9CC3]"
            title={a.title}
            note={a.actor + " · " + period(a.minute)}
            end={
              a.status === "planned" && a.day > monday + 6
                ? a.day - today + "일 남았어요"
                : states[a.status]
            }
          />
        ))}
        {anniversaries.map((a) => (
          <Entry
            key={a.title + a.day}
            day={a.day}
            under={weekday(a.day)}
            tone="text-[#FFD99A]"
            title={a.title}
            end={a.day === today ? "오늘" : a.day - today + "일 남았어요"}
          />
        ))}
        {yesterday && (
          <Entry
            day={today - 1}
            under="어제"
            title="어제 한 일"
            note={yesterday.join(" → ")}
          />
        )}
      </ul>
    </Sheet>
  );
}
