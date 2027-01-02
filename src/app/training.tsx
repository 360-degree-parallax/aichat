"use client";
import { Price } from "./coin";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Scenery } from "../lib/scenery";
import { Face } from "./backdrop";
import type { Agenda } from "./day";
import { Flip, useFlip } from "./flip";
import { Icon, Pic } from "./studio/ui";

type Growth = NonNullable<Agenda["growth"]>;
export type School = Growth & { lessons: NonNullable<Growth["lessons"]> };
type Teacher = School["lessons"][number];
type Lesson = NonNullable<School["lesson"]>;
// "40이", "45가"
const gets = (n: number) => n + (/[2459]$/.test(String(n)) ? "가" : "이");

function Bar({
  value,
  from = value,
  max,
  marks,
}: {
  value: number;
  from?: number;
  max: number;
  marks: number[];
}) {
  const at = (n: number) => Math.min(100, (n / max) * 100) + "%";
  return (
    <span
      aria-hidden
      className="relative mt-3 block h-[5px] rounded-full bg-white/20"
    >
      <span
        className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(90deg,#FF5C93,#C45CF0)]"
        style={{ width: at(from) }}
      />
      {value > from && (
        <span
          className="school-gain absolute inset-y-0 rounded-full bg-[#fff] shadow-[0_0_14px_#FF8FC4]"
          style={{ left: at(from), width: ((value - from) / max) * 100 + "%" }}
        />
      )}
      {marks
        .filter((m) => m < max)
        .map((m) => (
          <span
            key={m}
            className={
              "absolute -top-0.5 h-[9px] w-0.5 " +
              (m <= value ? "bg-[#fff]" : "bg-white/50")
            }
            style={{ left: at(m) }}
          />
        ))}
    </span>
  );
}
function Score({
  name,
  value,
  from,
}: {
  name: string;
  value: number;
  from?: number;
}) {
  return (
    <h2 className="flex items-baseline justify-between gap-4 font-serif text-[30px] font-bold leading-tight tracking-[-.02em] [text-shadow:0_1px_12px_#000]">
      <span className="min-w-0 truncate">{name}</span>
      <span className="shrink-0 font-sans tabular-nums">
        {from !== undefined && from !== value && (
          <>
            <small className="mr-2.5 text-[18px] font-medium text-[#D6C6D8]">
              {from}
            </small>
            <span className="sr-only">에서 </span>
          </>
        )}
        {value}
      </span>
    </h2>
  );
}
// One teacher fills the page.
function Page({
  picture,
  place,
  low,
  children,
}: {
  picture?: string | null;
  place?: string;
  // Few words, so the picture may stand lower.
  low?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="relative h-full overflow-hidden">
      <Pic
        id={picture ?? place}
        alt=""
        position="50% 0"
        className={
          "absolute! inset-x-0 top-0 bg-[#1B1622]! " +
          (low ? "h-[80%]" : "h-[72%]") +
          (picture ? "" : " brightness-[.5]")
        }
      />
      <div
        className={
          "absolute inset-0 " + (low ? "people-shade" : "school-shade")
        }
      />
      {children}
    </div>
  );
}
function Options({
  t,
  busy,
  onPick,
}: {
  t: Teacher;
  busy: boolean;
  onPick: (command: string) => void;
}) {
  const [picked, setPicked] = useState<string>();
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(wait.current), []);
  return (
    <ul className="mt-3">
      {t.options.map((o) => (
        <li key={o.command} className="border-t border-white/[.13]">
          <button
            type="button"
            disabled={busy || !o.able || (!!picked && picked !== o.command)}
            onClick={() => {
              if (picked) return;
              setPicked(o.command);
              // The chosen line lights up before the lesson begins.
              wait.current = setTimeout(() => onPick(o.command), 550);
            }}
            className={
              "flex min-h-[60px] w-full items-center justify-between gap-4 py-2 text-left transition-opacity disabled:opacity-45 " +
              (picked === o.command
                ? "text-[#FFD0E6] [text-shadow:0_0_14px_#FF6BA6]"
                : "")
            }
          >
            <span className="min-w-0">
              <b className="block font-serif text-[17px] leading-[1.4] [overflow-wrap:anywhere]">
                {o.command}
              </b>
              {o.about && (
                <small className="block text-[13px] leading-[1.45] text-[#D6C6D8]">
                  {o.about}
                </small>
              )}
            </span>
            <span className="shrink-0 text-right">
              <b className="block text-[18px] leading-[1.35]">
                {o.gain ? "+" + o.gain : "—"}
              </b>
              <small className="block text-[13px] text-[#D6C6D8]">
                성공 {o.chance}%{o.fatigue ? " · 피로 " + o.fatigue : ""}
              </small>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
const words = {
  success: "성공",
  critical: "크게 성공",
  failure: "이번에는 잘 안 됐어요",
};
function Result({
  r,
  t,
  picture,
  place,
  onClose,
}: {
  r: Lesson;
  t: Teacher;
  picture?: string | null;
  place?: string;
  onClose: () => void;
}) {
  // Told aloud, without a ring round the way back.
  const told = useRef<HTMLDivElement>(null);
  useEffect(() => told.current?.focus({ preventScroll: true }), []);
  const notes = [
    ...(r.gains ?? []),
    ...(r.fatigue ? ["피로 +" + r.fatigue] : []),
  ];
  return (
    <Page picture={picture} place={place} low>
      <div
        ref={told}
        role="status"
        tabIndex={-1}
        className="mood-rise absolute inset-x-[26px] bottom-[calc(var(--dock)+10px)]"
      >
        <p className="mb-2 font-serif text-[15px] font-bold text-[#FFB3D6] [text-shadow:0_1px_8px_#000]">
          {words[r.result]}
        </p>
        {r.said && (
          <p className="mb-3 break-keep font-serif text-[16px] leading-[1.7] [text-shadow:0_1px_8px_#000]">
            “{r.said}”
          </p>
        )}
        <Score name={r.stat} value={r.after} from={r.before} />
        <Bar value={r.after} from={r.before} max={t.max} marks={t.marks} />
        {r.opened?.map((x) => (
          <p
            key={x}
            className="mt-4 break-keep font-serif text-[16px] font-semibold leading-[1.5] text-[#FFD0E6] [text-shadow:0_0_14px_#FF6BA6]"
          >
            이제 {x}
          </p>
        ))}
        {notes.length > 0 && (
          <p className="mt-4 text-[14px] text-[#E0D6E4]">{notes.join(" · ")}</p>
        )}
        <button
          type="button"
          onClick={onClose}
          className="mood-choice tall mt-4 font-serif text-[16px]"
        >
          이야기로 돌아가기
        </button>
      </div>
    </Page>
  );
}
// Everyone who teaches, one picture at a time. The lesson is given on the
// same page, and its outcome waits there until the reader goes back.
export function Training({
  school,
  art,
  when,
  busy,
  price,
  onPick,
  onClose,
  onLeave,
}: {
  school: School;
  art?: Scenery;
  when?: string;
  busy: boolean;
  price: number;
  onPick: (command: string) => void;
  onClose: () => void;
  // Back past the day, to the words.
  onLeave: () => void;
}) {
  const flip = useFlip();
  const box = useRef<HTMLElement>(null);
  const [asked, setAsked] = useState<string>();
  // The answer has begun, so what comes after it is the outcome.
  const [begun, setBegun] = useState(false);
  if (asked && busy && !begun) setBegun(true);
  const r = asked && begun && !busy ? school.lesson : undefined;
  const done = r?.command === asked ? r : undefined;
  const lost = !!asked && begun && !busy && !done;
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  // No answer came. The page below tells why.
  useEffect(() => {
    if (lost) onLeave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lost]);
  const face = (t: Teacher) => t.picture ?? art?.people[t.actor];
  const working = !!asked && !done;
  const list = school.lessons;
  const any = list.some((t) => t.options.some((o) => o.able));
  const why = school.injured
    ? "다쳐서 배울 수 없어요. 먼저 쉬어야 해요."
    : school.sick
      ? "몸이 아파서 배울 수 없어요. 먼저 쉬어야 해요."
      : school.hours?.length
        ? "‘" + school.hours.join("’, ‘") + "’ 때 배울 수 있어요."
        : "지금은 배울 수 없어요.";
  const pill =
    "flex h-11 items-center rounded-full bg-[#0D0A12]/65 shadow-[inset_0_0_0_1px_rgb(255_255_255/.15)]";
  const learner =
    done && list.find((t) => t.options.some((o) => o.command === asked));
  return (
    <section
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="훈련"
      className="st-fade absolute inset-0 z-20 bg-[#0E0B12] outline-none!"
    >
      {done && learner ? (
        <Result
          r={done}
          t={learner}
          picture={face(learner)}
          place={art?.place}
          onClose={onLeave}
        />
      ) : (
        <>
          <Flip flip={flip} label="스승" className="absolute inset-0">
            {list.map((t, i) => (
              <Page
                key={t.actor + t.stat}
                picture={Math.abs(i - flip.at) < 2 ? face(t) : undefined}
                place={art?.place}
              >
                <div
                  aria-busy={working}
                  className={
                    "absolute inset-x-[26px] " +
                    (list.length > 1
                      ? "bottom-[calc(var(--dock)+88px)]"
                      : "bottom-[calc(var(--dock)+10px)]")
                  }
                >
                  {t.line && (
                    <p className="mb-3 break-keep font-serif [@media(max-height:700px)]:hidden text-[16px] leading-[1.7] [text-shadow:0_1px_8px_#000]">
                      “{t.line}”
                    </p>
                  )}
                  <Score name={t.stat} value={t.value} />
                  <Bar value={t.value} max={t.max} marks={t.marks} />
                  {t.next && (
                    <p className="mt-3.5 flex gap-2 text-[14px] leading-[1.5] text-[#EADFEE]">
                      <span className="mt-[2px] shrink-0 text-[#FFB3D6]">
                        <Icon name="lock" size={16} />
                      </span>
                      <span className="break-keep">
                        <b className="text-white">{gets(t.next.at)}</b> 되면{" "}
                        {t.next.text}
                      </span>
                    </p>
                  )}
                  {working ? (
                    <p
                      role="status"
                      className="mt-3 flex min-h-[120px] animate-pulse items-center justify-center border-t border-white/[.13] font-serif text-[16px]"
                    >
                      {t.actor.split(" ")[0]}에게 배우고 있어요
                    </p>
                  ) : (
                    <>
                      <Options
                        t={t}
                        busy={busy}
                        onPick={(c) => {
                          setAsked(c);
                          onPick(c);
                        }}
                      />
                      {!any && (
                        <p className="border-t border-white/[.13] pb-1 pt-2.5 text-[13px] leading-[1.5] text-[#FFB3D6]">
                          {why}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </Page>
            ))}
          </Flip>
          {list.length > 1 && (
            <div
              role="group"
              aria-label="스승 고르기"
              inert={working}
              className={
                "st-strip absolute inset-x-0 bottom-[calc(var(--dock)+4px)] flex overflow-x-auto px-[26px] py-1.5 transition-opacity " +
                (list.length > 4 ? "gap-5 " : "justify-between ") +
                (working ? "opacity-0" : "")
              }
            >
              {list.map((t, i) => (
                <button
                  key={t.actor + t.stat}
                  type="button"
                  aria-label={t.stat + ", " + t.actor}
                  aria-current={i === flip.at ? "true" : undefined}
                  onClick={() => flip.go(i)}
                  className={
                    "flex min-w-[56px] shrink-0 flex-col items-center gap-1.5 text-[13px] " +
                    (i === flip.at ? "font-bold" : "text-[#D6C6D8]")
                  }
                >
                  <Face
                    id={art?.people[t.actor]}
                    size={46}
                    className={
                      i === flip.at
                        ? "shadow-[0_0_0_2px_#0E0B12,0_0_0_4px_#FF7CB5]!"
                        : "opacity-60"
                    }
                  />
                  {t.stat}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <header className="pointer-events-none absolute inset-x-3 top-2.5 flex justify-between">
        {done || working ? (
          <i className="w-11" />
        ) : (
          <button
            type="button"
            aria-label="돌아가기"
            onClick={onClose}
            className={pill + " pointer-events-auto w-11 justify-center"}
          >
            <Icon name="left" size={20} />
          </button>
        )}
        <h1 className={pill + " min-w-0 px-4 text-[14px] font-semibold"}>
          <span className="truncate">
            {done ? "훈련 결과" : (when ?? "훈련")}
          </span>
        </h1>
        <p className={pill + " gap-1.5 px-3.5 text-[13px] text-[#E0D6E4]"}>
          피로 <b className="text-[16px] text-white">{school.fatigue}</b>
        </p>
      </header>
      {!done && !working && any && price > 0 && (
        <p className="absolute right-4 top-[62px] text-[12px] text-white/85 [text-shadow:0_1px_6px_#000]">
          AI 응답 <Price n={price} />
        </p>
      )}
    </section>
  );
}
