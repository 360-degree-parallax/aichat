"use client";
import { useEffect, useRef, useState } from "react";
import type { Talk } from "../../../../../../lib/sns";
import { Pic } from "../../../../../studio/ui";
import { State } from "../../../../cards";
import { tint, Top, useSns } from "../../social";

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

function Room({ t }: { t: Talk }) {
  const { id, see, answer } = useSns();
  const lines = linesOf(t);
  // What was read before is there at once. The rest comes line by line.
  const [shown, setShown] = useState(
    () =>
      lines.filter((l) => t.notes.find((n) => n.id === l.note)!.seen).length,
  );
  const [busy, setBusy] = useState(false);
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
  const ask = done ? t.notes.at(-1) : undefined;
  return (
    <div className="absolute inset-0 flex h-(--tall) flex-col overflow-hidden bg-[#120C1C] pb-(--dock) text-white">
      <div className="absolute inset-x-0 top-0 h-[64%] overflow-hidden">
        <span className="sns-drift absolute inset-0">
          <Pic
            id={t.picture}
            alt=""
            position="50% 5%"
            className="absolute! inset-0 bg-[#15121b]!"
          />
        </span>
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_44%,rgb(18_12_28/.8)_74%,#120C1C)]" />
      </div>
      <div className="relative h-[46%] shrink-0">
        <div className="absolute inset-x-5 bottom-2.5 [text-shadow:0_1px_3px_#120C1C,0_0_14px_#120C1C]">
          <h2
            className="truncate text-[32px] font-extrabold leading-[1.3]"
            style={{ color: t.color }}
          >
            {t.short}
          </h2>
          {t.bond && (
            <p className="truncate text-[15px] text-[#E4DDEA]">{t.bond}</p>
          )}
        </div>
      </div>
      <div
        role="log"
        aria-label={t.short + " 대화"}
        onClick={() => !done && setShown(lines.length)}
        className="st-strip relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-[18px] [mask-image:linear-gradient(to_bottom,transparent,#000_14px)]"
      >
        <div className="flex min-h-full flex-col justify-end gap-[7px] pb-3 pt-4">
          {lines.slice(0, shown).map((l) => (
            <p
              key={l.key}
              className={
                "sns-line max-w-[84%] break-keep rounded-[5px] px-[15px] py-2.5 text-[16px] leading-[1.45] " +
                (l.mine
                  ? "self-end bg-[linear-gradient(100deg,#C2347F,#7B3FC9)]"
                  : "self-start")
              }
              style={l.mine ? undefined : { background: tint(t.color) }}
            >
              {l.text}
            </p>
          ))}
          {next && !next.mine && (
            <p
              aria-label="입력하고 있어요"
              className="sns-typing flex h-[43px] items-center gap-1 self-start rounded-[5px] px-4"
              style={{ background: tint(t.color), color: t.color }}
            >
              <i />
              <i />
              <i />
            </p>
          )}
        </div>
        <div ref={end} />
      </div>
      {!!ask?.replies.length && (
        <div
          role="group"
          aria-label="답장 고르기"
          className="sns-rise relative flex shrink-0 flex-col gap-2 px-[18px] pb-4 pt-1"
        >
          {ask.replies.map((text, i) => (
            <button
              key={i}
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await answer(ask.id, i as 0 | 1);
                setBusy(false);
              }}
              className="min-h-[52px] break-keep rounded-[6px] border-[1.5px] border-[#B59AF0] bg-[#1D1430] active:bg-[#33264A] px-4 py-2 text-[16px] font-bold leading-[1.4] disabled:opacity-60"
            >
              {text}
            </button>
          ))}
        </div>
      )}
      <Top back={"/world/" + id + "/link"} label="LINK 목록으로" title="LINK" />
    </div>
  );
}
export function Chat({ who }: { who: string }) {
  const { sns } = useSns();
  const t = sns?.link.find((t) => t.name === who);
  return t ? <Room t={t} /> : <State>아직 연락이 닿지 않은 사람이에요.</State>;
}
