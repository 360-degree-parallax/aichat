"use client";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import type { Talk } from "../../../../../../lib/sns";
import { Price } from "../../../../../coin";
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
    ...n.talk.flatMap((t) =>
      [t.text, ...t.lines].map((text, i) => ({
        key: t.id + i,
        note: n.id,
        mine: i === 0,
        text,
      })),
    ),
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
  const { id, sns, see, write } = useSns();
  const lines = linesOf(t);
  // What was read before is there at once. The rest comes line by line.
  const [shown, setShown] = useState(
    () =>
      lines.filter((l) => t.notes.find((n) => n.id === l.note)!.seen).length,
  );
  // Where the new ones begin, if something older stands above them.
  const [since] = useState(() => (shown ? lines[shown]?.key : undefined));
  const [text, setText] = useState("");
  // Sent and waiting for what they say to it.
  const [sent, setSent] = useState("");
  const [short, setShort] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const next = lines[shown];
  const done = !next && !sent;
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
    // The box grows with what is written and would cover the last line.
  }, [shown, done, sent, text]);
  const face = (on: boolean) => (
    <span className="w-9 shrink-0">
      {on && <Face id={t.picture} size={36} />}
    </span>
  );
  const typing = sent || (next && !next.mine);
  const price = sns!.price;
  const submit = async () => {
    const words = text.replace(/\s+/g, " ").trim();
    if (!words || !done) return;
    setShort(false);
    setSent(words);
    setText("");
    const wrong = await write(t.name, words);
    setSent("");
    // Mine is on the page already, so only what came back is typed out.
    if (!wrong) return setShown((n) => n + 1);
    setText(words);
    setShort(wrong === "short");
  };
  const visible = lines.slice(0, shown);
  const prior = visible.at(-1);
  // Whether what is being typed begins a new run of bubbles.
  const opens = !!sent || !prior || prior.mine || prior.note !== next?.note;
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
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_16%,rgb(18_12_28/.74)_50%,#120C1C_84%)]" />
      </div>
      <header className="relative flex h-[38%] shrink-0 flex-col justify-end px-5 pb-1 [text-shadow:0_1px_3px_#120C1C,0_0_14px_#120C1C]">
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
        onClick={() => next && setShown(lines.length)}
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
                  <p className="sns-mine ml-auto mt-3.5 max-w-[80%] break-keep rounded-[20px] rounded-br-[6px] bg-[linear-gradient(100deg,#C2347F,#7B3FC9)] px-4 py-2.5 text-[16px] font-medium leading-[1.45] [overflow-wrap:anywhere]">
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
          {sent && (
            <p className="sns-mine ml-auto mt-3.5 max-w-[80%] break-keep rounded-[20px] rounded-br-[6px] bg-[linear-gradient(100deg,#C2347F,#7B3FC9)] px-4 py-2.5 text-[16px] font-medium leading-[1.45] [overflow-wrap:anywhere]">
              {sent}
            </p>
          )}
          {typing && (
            <div
              className={
                "flex items-start gap-2.5 " + (opens ? "mt-3.5" : "mt-1.5")
              }
            >
              {face(opens)}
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
      <div className="relative shrink-0 px-4 pb-4 pt-1">
        {short ? (
          <p
            role="alert"
            className="mb-1 flex items-center justify-between gap-3 pl-1 text-[14px] text-[#FBCFE0]"
          >
            엠버와 플레어가 모자라요.
            <Link
              href="/me/credit"
              className="flex h-9 shrink-0 items-center gap-1 font-bold text-white"
            >
              내 재화 보기
              <Icon name="right" size={13} />
            </Link>
          </p>
        ) : (
          <p className="mb-1 flex items-center justify-between gap-3 pl-1 text-[14px] text-[#CFC6D8]">
            <span className="min-w-0 break-keep">
              {t.more && "이야기를 이어가면 다음 연락이 와요."}
            </span>
            <Link
              href={"/play/" + id}
              className="flex h-9 shrink-0 items-center gap-1 font-bold text-white"
            >
              이야기로 가기
              <Icon name="right" size={13} />
            </Link>
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="rounded-[24px] border-[1.5px] border-transparent shadow-[0_10px_34px_rgb(0_0_0/.45)] transition-shadow duration-300 [background:linear-gradient(#1B1328,#1B1328)_padding-box,linear-gradient(100deg,rgb(255_143_189/.55),rgb(155_89_240/.55))_border-box] focus-within:shadow-[0_0_30px_rgb(214_69_160/.38)] focus-within:[background:linear-gradient(#1B1328,#1B1328)_padding-box,var(--fever)_border-box]"
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing)
                return;
              e.preventDefault();
              void submit();
            }}
            rows={1}
            maxLength={200}
            enterKeyHint="send"
            autoComplete="off"
            aria-label="답장 쓰기"
            placeholder={t.short + "에게 답장하기"}
            className="field-sizing-content block max-h-[112px] min-h-[50px] w-full resize-none! bg-transparent px-5 pb-1 pt-[15px] text-[17px] leading-[1.45] outline-none! placeholder:text-[#B9AEC6]"
          />
          <div className="flex items-center gap-3 pb-2 pl-5 pr-2">
            <span className="flex flex-1 items-center gap-2 text-[14px] text-[#CFC6D8]">
              {price > 0 && (
                <>
                  한 번 보낼 때
                  <b className="text-white">
                    <Price n={price} />
                  </b>
                </>
              )}
            </span>
            {text.length > 150 && (
              <span className="text-[13px] text-[#CFC6D8]">
                {text.length} / 200
              </span>
            )}
            <button
              disabled={!text.trim() || !done}
              aria-label={price ? "보내기, " + price + " 재화" : "보내기"}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[image:var(--fever)] shadow-[0_4px_18px_rgb(214_69_160/.5)] transition-[opacity,scale,box-shadow] duration-200 active:scale-90 disabled:opacity-40 disabled:shadow-none"
            >
              <Icon name="up" size={20} />
            </button>
          </div>
        </form>
      </div>
      <Top back={"/world/" + id} label="LINK 목록으로" title="LINK" />
    </div>
  );
}
export function Chat({ who }: { who: string }) {
  const { sns } = useSns();
  const t = sns?.link.find((t) => t.name === who);
  return t ? <Room t={t} /> : <State>아직 연락이 닿지 않은 사람이에요.</State>;
}
