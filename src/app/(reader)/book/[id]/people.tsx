"use client";
import { Face } from "../../../backdrop";
import { kindOf } from "../../../../lib/bonds";
import { Flip, useFlip } from "../../../flip";
import { Icon, Pic } from "../../../studio/ui";
import { show, type Chat, type Meter } from "../../../talk";

export type Person = { name: string; portrait: string | null; said: string };
export const me = "나";
type Tie = NonNullable<NonNullable<Chat["progress"]>["ties"]>[number];
const part = (m: Meter) =>
  m.type === "number" &&
  m.min !== null &&
  m.max !== null &&
  m.max > m.min &&
  // A purse has no end to fill.
  m.max - m.min <= 1000
    ? Math.min(
        1,
        Math.max(0, (Number(m.value ?? m.min) - m.min) / (m.max - m.min)),
      )
    : null;
function Gauge({ m, cool }: { m: Meter; cool?: boolean }) {
  const full = part(m);
  return (
    <div className="min-w-0">
      <p className="flex items-baseline justify-between gap-2 text-[14px] text-[#E0D6E4]">
        {m.name}
        <b className="text-[20px] leading-tight text-white">
          {show(m)}
          {m.unit && <small className="text-[13px]">{m.unit}</small>}
        </b>
      </p>
      {full !== null && (
        <span
          aria-hidden
          className="mt-1.5 block h-1 overflow-hidden rounded-full bg-white/20"
        >
          <span
            className={
              "block h-full rounded-full " +
              (m.bad
                ? "bg-[linear-gradient(90deg,#8E2C4E,#FF4D5E)]"
                : cool
                  ? "bg-[#9DBCFF]"
                  : "bg-[linear-gradient(90deg,#FF5C93,#C45CF0)]")
            }
            style={{ width: full * 100 + "%" }}
          />
        </span>
      )}
    </div>
  );
}
function One({
  p,
  tie,
  stats,
  place,
  near,
}: {
  p: Person;
  tie?: Tie;
  stats: Meter[];
  place?: string | null;
  near: boolean;
}) {
  // How they feel comes first, then the other numbers, then the words.
  const rank = (m: Meter) =>
    ({ affinity: 0, trust: 1, other: 2 })[kindOf(m.name) ?? "other"];
  const numbers = stats
    .filter((m) => m.type === "number")
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 4);
  const words = stats.filter((m) => m.type !== "number" && m.value);
  const picture = p.name === me ? place : tie?.picture;
  const need = [
    tie?.next?.affinity !== undefined && "호감도 " + tie.next.affinity,
    tie?.next?.trust !== undefined && "신뢰도 " + tie.next.trust,
  ].filter(Boolean);
  return (
    <section aria-label={p.name} className="relative h-full">
      {near && (
        <>
          <Pic
            id={picture ?? place}
            alt=""
            position="50% 0"
            className={
              "absolute! inset-x-0 top-0 h-[78%] bg-[#1B1622]! " +
              (picture ? "" : "brightness-[.4]")
            }
          />
          {!picture && p.portrait && (
            <Pic
              id={p.portrait}
              alt=""
              position="50% 0"
              className="absolute! inset-x-0 top-[8%] h-[72%] bg-transparent!"
            />
          )}
        </>
      )}
      <div className="people-shade absolute inset-0" />
      <div className="absolute inset-x-[26px] bottom-[162px]">
        {p.said && (
          <p className="mb-3.5 line-clamp-2 font-serif text-[16px] leading-[1.65] [text-shadow:0_1px_8px_#000]">
            “{p.said.replace(/^[“"]|[”"]$/g, "")}”
          </p>
        )}
        <h2 className="font-serif text-[30px] font-bold leading-tight tracking-[-.02em] [text-shadow:0_1px_12px_#000]">
          {p.name}
        </h2>
        {tie?.title && (
          <p className="mt-1 font-serif text-[16px] text-[#F3D9EE]">
            {tie.title}
          </p>
        )}
        {numbers.length > 0 && (
          <div className="mt-[18px] grid grid-cols-2 gap-x-[22px] gap-y-3.5">
            {numbers.map((m) => (
              <Gauge key={m.id} m={m} cool={kindOf(m.name) === "trust"} />
            ))}
          </div>
        )}
        {words.slice(0, p.name === me ? 3 : 1).map((m) => (
          <p
            key={m.id}
            className="mt-3.5 flex gap-3 text-[14px] leading-[1.5] text-[#E0D6E4]"
          >
            <span className="shrink-0">{m.name}</span>
            <span className="line-clamp-2 min-w-0 text-white">
              {String(m.value).replace(/\s*\|\s*/g, " · ")}
            </span>
          </p>
        ))}
        {tie?.next && need.length > 0 && (
          <p className="mt-4 flex gap-2 text-[14px] leading-[1.5] text-[#EADFEE]">
            <span className="mt-[2px] shrink-0 text-[#FFB3D6]">
              <Icon name="lock" size={16} />
            </span>
            <span>
              <b className="text-white">{need.join(", ")}</b>
              {/* "40이", "45가" */}
              {/[2459]$/.test(need.at(-1)! as string) ? "가" : "이"} 되면{" "}
              {tie.next.hint}
            </span>
          </p>
        )}
        {!numbers.length && !words.length && !tie && (
          <p className="mt-3 text-[14px] text-[#E0D6E4]">
            아직 보여 드릴 상태가 없어요.
          </p>
        )}
      </div>
    </section>
  );
}
// Everyone the reader has met, one picture at a time.
export function People({
  list,
  stats,
  ties,
  place,
}: {
  list: Person[];
  stats: Meter[];
  ties?: Tie[];
  place?: string | null;
}) {
  const flip = useFlip();
  if (!list.length)
    return (
      <p className="absolute inset-x-10 top-[38%] text-center font-serif text-[17px] leading-[1.8]">
        아직 만난 사람이 없어요.
      </p>
    );
  const tie = (name: string) => ties?.find((t) => t.who === name);
  return (
    <>
      <Flip flip={flip} label="만난 사람" className="absolute inset-0">
        {list.map((p, i) => (
          <One
            key={p.name}
            p={p}
            tie={tie(p.name)}
            place={place}
            near={Math.abs(i - flip.at) < 2}
            stats={stats.filter((m) =>
              p.name === me ? !m.who : m.who === p.name,
            )}
          />
        ))}
      </Flip>
      {list.length > 1 && (
        <div
          role="group"
          aria-label="사람 고르기"
          className="st-strip absolute inset-x-0 bottom-[92px] flex gap-3 overflow-x-auto px-[26px] py-1.5"
        >
          {list.map((p, i) => (
            <button
              key={p.name}
              type="button"
              aria-label={p.name}
              aria-current={i === flip.at ? "true" : undefined}
              onClick={() => flip.go(i)}
              className={
                "shrink-0 rounded-full " +
                (i === flip.at
                  ? "shadow-[0_0_0_2px_#0E0B12,0_0_0_4px_#FF7CB5]"
                  : "opacity-60")
              }
            >
              {p.name === me ? (
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#2A2029] text-[15px] font-bold">
                  나
                </span>
              ) : (
                <Face id={p.portrait} size={48} />
              )}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
