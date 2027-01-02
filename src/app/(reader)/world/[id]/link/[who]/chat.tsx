"use client";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import type { Talk } from "../../../../../../lib/sns";
import { Icon, Pic } from "../../../../../studio/ui";
import { State } from "../../../../cards";
import { Face, Steps, tint, Top, useSns } from "../../social";

type Line = { key: string; note: string; mine: boolean; text: string };
const linesOf = (t: Talk): Line[] =>
  t.notes.flatMap((n) => [
    ...n.lines.map((text, i) => ({
      key: n.id + i,
      note: n.id,
      mine: false,
      text,
    })),
    ...n.then.map((text, i) => ({
      key: n.id + "r" + i,
      note: n.id,
      mine: i === 0,
      text,
    })),
  ]);
// Long enough to have been typed, short enough not to wait for.
const pace = (text: string) => Math.min(1900, 650 + text.length * 32);
// What the picture shows through: a dark glass in the colour of its owner.
const glass = (color: string) => ({
  background: "color-mix(in srgb, " + tint(color) + " 86%, transparent)",
  boxShadow:
    "inset 0 0 0 1px color-mix(in srgb, " + color + " 30%, transparent)",
});

function Room({ t }: { t: Talk }) {
  const { id, see, answer } = useSns();
  const lines = linesOf(t);
  // What was read before is there at once. The rest comes line by line.
  const [shown, setShown] = useState(
    () =>
      lines.filter((l) => t.notes.find((n) => n.id === l.note)!.seen).length,
  );
  // Where the new ones begin, if something older stands above them.
  const [since] = useState(() => (shown ? lines[shown]?.key : undefined));
  const [pick, setPick] = useState<number | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const next = lines[shown];
  const done = !next;
  useEffect(() => {
    if (!next) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(
      () => setShown((n) => n + 1),
      next.mine || still ? 0 : pace(next.text),
    );
    return () => clearTimeout(timer);
  }, [next?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // A message counts as read once all of it has arrived.
  const fresh = t.notes.filter(
    (n) => !n.seen && lines.findLastIndex((l) => l.note === n.id) < shown,
  );
  const ids = fresh.map((n) => n.id).join();
  useEffect(() => {
    for (const x of ids ? ids.split(",") : []) see(x);
  }, [ids, see]);
  useEffect(() => {
    const box = end.current?.parentElement;
    box?.scrollTo({ top: box.scrollHeight });
  }, [shown, done]);
  const ask = done ? t.notes.at(-1)! : undefined;
  const face = (on: boolean) => (
    <span className="w-9 shrink-0">
      {on && <Face id={t.picture} size={36} />}
    </span>
  );
  const typing = next && !next.mine;
  const visible = lines.slice(0, shown);
  return (
    <div className="absolute inset-0 flex h-(--tall) flex-col overflow-hidden bg-[#120C1C] pb-(--dock) text-white">
      <div className="absolute inset-x-0 top-0 h-[72%] overflow-hidden">
        <span className="sns-drift absolute inset-0">
          <Pic
            id={t.picture}
            alt=""
            position="50% 4%"
            className="absolute! inset-0 bg-[#15121b]!"
          />
        </span>
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_34%,rgb(18_12_28/.72)_62%,#120C1C)]" />
      </div>
      <header className="relative flex h-[41%] shrink-0 flex-col justify-end px-5 pb-1 [text-shadow:0_1px_3px_#120C1C,0_0_14px_#120C1C]">
        <h2
          className="truncate text-[34px] font-extrabold leading-[1.25] tracking-[-.5px]"
          style={{ color: t.color }}
        >
          {t.short}
        </h2>
        {t.bond && (
          <p className="flex items-center gap-3 text-[15px] font-medium">
            <span className="truncate">{t.bond}</span>
            <Steps t={t} />
          </p>
        )}
      </header>
      <div
        role="log"
        aria-label={t.short + " 대화"}
        onClick={() => !done && setShown(lines.length)}
        className="st-strip relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 [mask-image:linear-gradient(to_bottom,transparent,#000_34px)]"
      >
        <div className="flex min-h-full flex-col justify-end pb-3 pt-9">
          {visible.map((l, i) => {
            const before = visible[i - 1];
            const head =
              !before || before.mine !== l.mine || before.note !== l.note;
            return (
              <Fragment key={l.key}>
                {l.key === since && (
                  <p className="mt-4 flex items-center gap-3 text-[13px] font-semibold text-[#FFB3D1] before:h-px before:flex-1 before:bg-[#FFB3D1]/35 after:h-px after:flex-1 after:bg-[#FFB3D1]/35">
                    새 연락
                  </p>
                )}
                {l.mine ? (
                  <p className="sns-mine ml-auto mt-3.5 max-w-[80%] break-keep rounded-[20px] rounded-br-[6px] bg-[linear-gradient(100deg,#C2347F,#7B3FC9)] px-4 py-2.5 text-[16px] font-medium leading-[1.45] shadow-[0_6px_20px_rgb(155_59_214/.35)]">
                    {l.text}
                  </p>
                ) : (
                  <div
                    className={
                      "sns-line flex items-start gap-2.5 " +
                      (head ? "mt-3.5" : "mt-1.5")
                    }
                  >
                    {face(head)}
                    <p
                      className={
                        "max-w-[80%] break-keep rounded-[20px] px-4 py-2.5 text-[16px] leading-[1.45] backdrop-blur-md " +
                        (head ? "rounded-tl-[6px]" : "")
                      }
                      style={glass(t.color)}
                    >
                      {l.text}
                    </p>
                  </div>
                )}
              </Fragment>
            );
          })}
          {typing && (
            <div
              className={
                "flex items-start gap-2.5 " +
                (visible.at(-1)?.note === next.note && !visible.at(-1)!.mine
                  ? "mt-1.5"
                  : "mt-3.5")
              }
            >
              {face(visible.at(-1)?.note !== next.note || visible.at(-1)!.mine)}
              <p
                aria-label="입력하고 있어요"
                className="sns-typing flex h-[43px] items-center gap-1.5 rounded-[20px] px-4"
                style={{ ...glass(t.color), color: t.color }}
              >
                <i />
                <i />
                <i />
              </p>
            </div>
          )}
        </div>
        <div ref={end} />
      </div>
      {ask && ask.replies.length > 0 && (
        <div
          role="group"
          aria-label="답장 고르기"
          className="sns-rise relative flex shrink-0 flex-col gap-2.5 px-4 pb-4 pt-1.5"
        >
          {ask.replies.map((text, i) => (
            <button
              key={i}
              type="button"
              disabled={pick !== null}
              onClick={async () => {
                setPick(i);
                await answer(ask.id, i as 0 | 1);
                setPick(null);
              }}
              className={
                "flex min-h-[54px] items-center gap-3 rounded-[20px] border-[1.5px] border-transparent py-2 pl-5 pr-3 text-left text-[16px] font-bold leading-[1.4] transition-[opacity,scale] duration-200 active:scale-[.98] " +
                (pick === null || pick === i ? "" : "opacity-25 ") +
                (pick === i
                  ? "bg-[linear-gradient(100deg,#C2347F,#7B3FC9)]"
                  : "[background:linear-gradient(#1D1430,#1D1430)_padding-box,var(--fever)_border-box]")
              }
            >
              <span className="min-w-0 flex-1 break-keep">{text}</span>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[image:var(--fever)]">
                <Icon name="up" size={16} />
              </span>
            </button>
          ))}
        </div>
      )}
      {ask && !ask.replies.length && (
        <div className="sns-rise relative flex shrink-0 items-center gap-3 px-5 pb-4 pt-1.5">
          <p className="min-w-0 flex-1 text-balance break-keep text-[14px] leading-[1.45] text-[#CFC6D8]">
            {t.more && "이야기를 이어가면 다음 연락이 와요."}
          </p>
          <Link
            href={"/play/" + id}
            className="mood-glass flex h-11 shrink-0 items-center gap-1 rounded-full pl-4 pr-3 text-[15px] font-bold"
          >
            이야기로 가기
            <Icon name="right" size={14} />
          </Link>
        </div>
      )}
      <Top back={"/world/" + id} label="LINK 목록으로" title="LINK" />
    </div>
  );
}
export function Chat({ who }: { who: string }) {
  const { sns } = useSns();
  const t = sns?.link.find((t) => t.name === who);
  return t ? <Room t={t} /> : <State>아직 연락이 닿지 않은 사람이에요.</State>;
}
