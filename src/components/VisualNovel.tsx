"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { paginate, parseStream, sentences, type Kind } from "../lib/frames";
import { panelLimit, stage } from "../lib/stage";
import type { Chat } from "./useChat";
import Icon from "./Icon";
import { useImages } from "./images";

type Frame = {
  id: string;
  turn: string;
  kind: Kind;
  speaker: string | null;
  text: string;
  portrait: string | null;
  background: string | null;
};

// The visible screen, which shrinks while the phone keyboard is up.
function useScreen() {
  const [screen, setScreen] = useState<{
    w: number;
    h: number;
    top: number;
    keyboard: boolean;
  } | null>(null);
  useEffect(() => {
    const view = window.visualViewport;
    const read = () => {
      const h = view?.height ?? innerHeight;
      setScreen({
        w: innerWidth,
        h,
        top: view?.offsetTop ?? 0,
        keyboard: innerHeight - h > 120,
      });
    };
    read();
    addEventListener("resize", read);
    view?.addEventListener("resize", read);
    view?.addEventListener("scroll", read);
    return () => {
      removeEventListener("resize", read);
      view?.removeEventListener("resize", read);
      view?.removeEventListener("scroll", read);
    };
  }, []);
  return screen;
}

const tap = "flex min-h-11 cursor-pointer items-center justify-center gap-1";

function Words({ frame }: { frame: { kind: Kind; text: string } }) {
  // A spoken line breaks at sentence ends, like a subtitle.
  return (
    <>
      {frame.kind === "dialogue"
        ? sentences(frame.text).join("\n")
        : frame.text}
    </>
  );
}
function Name({ frame }: { frame: { kind: Kind; speaker: string | null } }) {
  if (frame.kind === "narration") return null;
  return (
    <span className="block text-[15px] font-bold text-[#FCE7F0]">
      {frame.speaker}
      {frame.kind === "monologue" && (
        <span className="font-normal text-[#C4BFDA]"> · 속마음</span>
      )}
    </span>
  );
}
const tone: Record<Kind, string> = {
  narration: "font-normal text-[#E4E4E7]",
  dialogue: "font-semibold",
  monologue: "font-medium text-[#D9D6F0] italic",
  player: "font-semibold",
};

export default function VisualNovel({
  chat: { data, pending, error, send },
}: {
  chat: Chat;
}) {
  const router = useRouter();
  const path = usePathname();
  const room = data!.room;
  const reader = data!.reader!;
  const visuals = room.visuals;
  const screen = useScreen();
  const [view, setView] = useState<"art" | "text">("art");
  const [index, setIndex] = useState<number | null>(null);
  const [auto, setAuto] = useState(false);
  const [menu, setMenu] = useState(false);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [jump, setJump] = useState<string | null>(null);
  const [panelHeight, setPanelHeight] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDialogElement>(null);
  const prose = useRef<HTMLDivElement>(null);

  // Opening first, then every turn.
  const segments: Frame[] = [
    ...(reader.prelude && "frames" in reader.prelude
      ? reader.prelude.frames.map((f) => ({
          ...f,
          turn: "opening",
          background: reader.prelude!.stage.background,
        }))
      : []),
    ...reader.turns.flatMap((t) =>
      "frames" in t
        ? t.frames.map((f) => ({
            ...f,
            turn: t.turnId,
            background: t.stage.background,
          }))
        : [],
    ),
  ];
  const frames = segments.flatMap((s) =>
    paginate(s.text).map((text) => ({ ...s, text })),
  );
  const last = Math.max(0, frames.length - 1);
  // A new room starts at the opening; a played one where it left off.
  const at = Math.min(index ?? (reader.turns.length ? last : 0), last);
  const ended = at === last;

  const lead = room.character_card.split("\n")[0].trim();
  const portraitOf = (name: string | null) =>
    name === lead
      ? (reader.turns.at(-1)?.stage.portrait ?? visuals?.portrait ?? null)
      : (visuals?.standings?.find((s) => s.name === name)?.assetId ?? null);
  const streamed = pending
    ? parseStream(pending.answer).map((s) => ({
        ...s,
        text: paginate(s.text).at(-1)!,
        portrait: portraitOf(s.speaker),
      }))
    : [];
  const shown = pending
    ? (streamed.at(-1) ?? {
        kind: "player" as Kind,
        speaker: "나",
        text: paginate(pending.question).at(-1)!,
      })
    : frames[at];

  // The last two speakers who have a picture stand on stage.
  const cast: { name: string; portrait: string }[] = [];
  const history = pending ? [...frames, ...streamed] : frames.slice(0, at + 1);
  for (let i = history.length - 1; i >= 0 && cast.length < 2; i--) {
    const f = history[i];
    if (f.portrait && f.speaker && !cast.some((c) => c.name === f.speaker))
      cast.push({ name: f.speaker, portrait: f.portrait });
  }
  const order = visuals?.standings?.map((s) => s.name) ?? [];
  const front = cast[0]?.name;
  const onStage = [...cast].sort(
    (a, b) => order.indexOf(a.name) - order.indexOf(b.name),
  );
  const background =
    (pending ? frames.at(-1) : frames[at])?.background ??
    visuals?.background ??
    null;
  const images = useImages([
    background,
    ...(visuals?.standings?.map((s) => s.assetId) ?? []),
    visuals?.portrait,
    ...cast.map((c) => c.portrait),
  ]);

  const choices = reader.turns.length
    ? reader.choices
    : (reader.prelude?.choices ?? []);
  const deciding = ended && !pending;
  const keyboard = !!screen?.keyboard && typing;

  const move = (step: number) => {
    if (pending) return;
    setIndex(Math.max(0, Math.min(last, at + step)));
  };

  // After a reply, read it from its first line.
  useEffect(() => {
    if (!jump) return;
    const first = frames.findIndex(
      (f) => f.turn === jump && f.kind !== "player",
    );
    if (first >= 0) {
      setIndex(first);
      setJump(null);
    }
  });
  useEffect(() => {
    if (!auto || pending || view !== "art") return;
    if (ended) return setAuto(false);
    const timer = setTimeout(
      () => setIndex(at + 1),
      1200 + 70 * frames[at].text.length,
    );
    return () => clearTimeout(timer);
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!path.startsWith("/play") || view !== "art" || log.current?.open)
        return;
      if (e.key === "Escape") return setMenu(false);
      const target = e.target as HTMLElement;
      if (target.closest("input,textarea,dialog")) return;
      const press = e.key === " " || e.key === "Enter";
      if (press && target.closest("button,a")) return;
      if (press || e.key === "ArrowRight") move(1);
      else if (e.key === "ArrowLeft") move(-1);
      else return;
      e.preventDefault();
      setAuto(false);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setPanelHeight(element.offsetHeight),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [view, !!screen]);

  // Text mode opens at the line on stage and hands the position back.
  const atRef = useRef(at);
  atRef.current = at;
  useEffect(() => {
    const box = prose.current;
    if (view !== "text" || !box) return;
    if (atRef.current === last) box.scrollTop = box.scrollHeight;
    else
      box
        .querySelector('[data-id="' + frames[atRef.current].id + '"]')
        ?.scrollIntoView({ block: "start" });
  }, [view, frames.length, pending?.answer]);
  function show(next: "art" | "text") {
    const box = prose.current;
    if (next === "art" && view === "text" && box) {
      const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 8;
      const edge = box.getBoundingClientRect().top;
      const id = [...box.querySelectorAll<HTMLElement>("[data-id]")].find(
        (p) => p.getBoundingClientRect().bottom > edge + 8,
      )?.dataset.id;
      // Stay on the same page when the reader did not move to another line.
      if (atEnd) setIndex(last);
      else if (id && id !== frames[at].id)
        setIndex(frames.findIndex((f) => f.id === id));
    }
    setAuto(false);
    setView(next);
  }

  async function submit(input: { text: string } | { choice: number }) {
    const turn = await send(input);
    if (!turn) return false;
    setJump(turn);
    return true;
  }
  const choose = (label: string, i: number) =>
    submit(reader.turns.length ? { choice: i } : { text: label });
  async function type(e: React.FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value || pending) return;
    (document.activeElement as HTMLElement)?.blur();
    // The text stays in the box unless the turn was saved.
    if (await submit({ text: value })) setText("");
  }

  const openLog = () => {
    setMenu(false);
    setAuto(false);
    log.current?.showModal();
    const list = log.current?.querySelector("ol");
    if (list) list.scrollTop = list.scrollHeight;
  };
  if (!screen)
    return <main className="h-dvh bg-[#0A0814]" aria-busy="true"></main>;

  const choosing = deciding || keyboard;
  const pad = keyboard ? 12 : 16;
  const panelTop = screen.h - panelHeight - pad;
  const layout = stage(
    screen.w,
    screen.h,
    panelTop,
    onStage.length > 1,
    choosing,
  );
  const short = layout.screen === "short";
  const wide = layout.screen === "wide";
  const light = view === "text";
  const when = [room.opening?.scenario.when, room.opening?.scenario.where]
    .filter(Boolean)
    .join(" · ");
  const workId = room.opening?.workId;
  const fill = choosing ? (keyboard ? [42, 70] : [34, 60]) : [54, 76];
  const stops = wide ? [36, 64] : fill;

  const tools = (
    <div className="flex gap-4 text-[13px] text-[#D4D4D8]">
      <button className={tap} onClick={openLog}>
        <Icon name="box" size={15} />
        지난 대화
      </button>
      <button
        className={tap}
        aria-pressed={auto}
        onClick={() => setAuto(!auto)}
      >
        <Icon name={auto ? "pause" : "play"} size={15} />
        {auto ? "멈춤" : "자동"}
      </button>
    </div>
  );
  const answers = (
    <div className="flex min-h-0 flex-col gap-3">
      {!keyboard && choices.length > 0 && (
        <div
          role="group"
          aria-label="선택지"
          className="flex min-h-0 flex-col gap-2 overflow-y-auto"
        >
          {choices.map((label, i) => (
            <button
              key={label}
              onClick={() => choose(label, i)}
              className={
                "flex-none cursor-pointer rounded-xl border px-4 py-2 text-left text-[15px] font-semibold " +
                (wide || screen.h < 700 ? "min-h-11 " : "min-h-12 ") +
                (light
                  ? "border-[#E4E4E7] bg-white"
                  : "border-white/40 bg-[rgba(20,16,34,.82)]")
              }
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={type}
        className={
          "flex h-12 flex-none items-center gap-1 rounded-full pr-0.5 pl-5 " +
          (light
            ? "bg-[#F1F1F4]"
            : "bg-white/[.14] focus-within:bg-white focus-within:text-[#18181B]")
        }
      >
        <input
          aria-label="직접 말하거나 행동하기"
          placeholder="직접 말하거나 행동하기"
          value={text}
          maxLength={1500}
          enterKeyHint="send"
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
          className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-current placeholder:opacity-75"
        />
        <button
          aria-label="보내기"
          disabled={!text.trim()}
          // Keep the keyboard up until the tap lands.
          onPointerDown={(e) => e.preventDefault()}
          className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full bg-[#C42C6B] text-white disabled:cursor-default"
        >
          <Icon name="send" size={20} stroke={2.2} />
        </button>
      </form>
    </div>
  );
  const notice = error && (
    <p
      role="alert"
      className="flex-none rounded-lg bg-[#FCE7F0] px-3 py-2 text-sm text-[#18181B]"
    >
      {error}
    </p>
  );
  const chip = (on: boolean) =>
    "flex h-8 items-center gap-1 rounded-full whitespace-nowrap px-2 sm:px-3 " +
    (on
      ? light
        ? "bg-white"
        : "bg-white/[.22]"
      : light
        ? "text-[#71717A]"
        : "text-white/70");
  const round =
    "flex size-9 items-center justify-center rounded-full " +
    (light ? "bg-[#F1F1F4]" : "bg-[rgba(10,8,14,.55)]");

  return (
    <main
      className={
        "fixed inset-x-0 overflow-hidden text-[15px] " +
        (light
          ? "bg-white text-[#18181B]"
          : "on-dark bg-[#0A0814] text-white select-none")
      }
      style={{ top: screen.top, height: screen.h }}
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (menu) return setMenu(false);
        if (light || target.closest("button,a,input,form,dialog,[data-ui]"))
          return;
        move(1);
      }}
    >
      <h1 className="sr-only">{room.title}</h1>
      {!light && (
        <div aria-hidden="true" className="absolute inset-0 cursor-pointer">
          {background && images[background] && (
            <img
              key={background}
              data-background
              src={images[background]}
              alt=""
              draggable={false}
              className="fade absolute inset-0 size-full object-cover"
              style={{
                objectPosition: wide
                  ? "50% 50%"
                  : (visuals?.backgroundFocus ?? 50) + "% 50%",
              }}
            />
          )}
          {onStage.map((c, i) => {
            const speaking = c.name === front;
            const spot = speaking ? layout.front : layout.back;
            return (
              images[c.portrait] && (
                <img
                  key={c.portrait}
                  data-figure={c.name}
                  src={images[c.portrait]}
                  alt=""
                  draggable={false}
                  className="fade absolute w-auto max-w-none"
                  style={{
                    height: spot.height,
                    top: spot.top,
                    left: layout.place[i],
                    transform: "translateX(-50%)",
                    zIndex: speaking ? 1 : 0,
                    filter: speaking
                      ? undefined
                      : "brightness(.55) saturate(.8)",
                  }}
                />
              )
            );
          })}
          <div className="absolute inset-0 z-[2] bg-[linear-gradient(to_bottom,rgba(10,8,20,.6),rgba(10,8,20,0)_16%)]" />
          <div
            className="absolute inset-0 z-[2]"
            style={{
              background: `linear-gradient(to bottom,rgba(10,8,20,0) ${stops[0]}%,rgba(10,8,20,.8) ${stops[1]}%,rgba(10,8,20,.95) 100%)`,
            }}
          />
        </div>
      )}

      <header
        data-ui
        className="absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 px-2 pt-[max(8px,env(safe-area-inset-top))] pr-[max(12px,env(safe-area-inset-right))] pl-[max(4px,env(safe-area-inset-left))] md:px-3"
      >
        <div className="flex min-w-0 items-center">
          <button
            aria-label="뒤로"
            className={tap + " w-11 flex-none"}
            onClick={() => router.push("/")}
          >
            <Icon name="back" />
          </button>
          <div className="flex min-w-0 flex-col leading-[1.3]">
            <span className="truncate font-bold">{room.title}</span>
            {when && (
              <span
                className={
                  "truncate text-xs " +
                  (light ? "text-[#71717A]" : "text-[#D4D4D8]")
                }
              >
                {when}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-none items-center gap-1 text-[13px] font-semibold">
          <div role="group" aria-label="보기 방식" className="relative flex">
            <span
              aria-hidden="true"
              className={
                "absolute inset-x-0 inset-y-1 rounded-full " +
                (light ? "bg-[#F1F1F4]" : "bg-[rgba(10,8,14,.55)]")
              }
            />
            {(["art", "text"] as const).map((v) => (
              <button
                key={v}
                aria-pressed={view === v}
                onClick={() => show(v)}
                className={tap + " relative px-0.5"}
              >
                <span className={chip(view === v)}>
                  <Icon name={v} size={15} />
                  {v === "art" ? "씬" : "스토리"}
                </span>
              </button>
            ))}
          </div>
          <div className="relative">
            <button
              aria-label="메뉴"
              aria-expanded={menu}
              className={tap + " w-11"}
              onClick={(e) => {
                e.stopPropagation();
                setMenu(!menu);
              }}
            >
              <span className={round}>
                <Icon name="more" size={19} stroke={3} />
              </span>
            </button>
            {menu && (
              <ul className="absolute top-12 right-0 z-20 w-40 overflow-hidden rounded-xl bg-white py-1 font-medium text-[#18181B] shadow-lg">
                <li>
                  <button
                    className={tap + " w-full justify-start! px-4"}
                    onClick={openLog}
                  >
                    지난 대화
                  </button>
                </li>
                <li>
                  <button
                    className={tap + " w-full justify-start! px-4"}
                    onClick={() => {
                      setIndex(0);
                      setView("art");
                      setMenu(false);
                    }}
                  >
                    처음부터 보기
                  </button>
                </li>
                {workId && (
                  <li>
                    <Link
                      href={"/works/" + workId}
                      scroll={false}
                      className={tap + " justify-start! px-4"}
                      onClick={() => setMenu(false)}
                    >
                      작품 소개
                    </Link>
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
      </header>

      <p aria-live="polite" className="sr-only">
        {pending
          ? "답을 받는 중"
          : frames[at] &&
            (frames[at].speaker ? frames[at].speaker + ": " : "") +
              frames[at].text}
      </p>

      {light ? (
        <div className="absolute inset-0 mx-auto flex max-w-[640px] flex-col px-5 pt-16 pb-[max(16px,env(safe-area-inset-bottom))]">
          <div
            ref={prose}
            tabIndex={0}
            aria-label="이야기"
            className="min-h-0 flex-1 overflow-y-auto pb-4 text-[17px] leading-[1.8]"
          >
            {data!.novel &&
              [
                ...(data!.novel.prelude && "paragraphs" in data!.novel.prelude
                  ? data!.novel.prelude.paragraphs
                  : []),
                ...data!.novel.turns.flatMap((t) =>
                  "paragraphs" in t ? t.paragraphs : [],
                ),
              ].map((p) => (
                <p
                  key={p.id}
                  data-id={p.id}
                  className={
                    "mb-4 whitespace-pre-wrap " +
                    (p.kind === "monologue"
                      ? "text-[#71717A] italic"
                      : p.kind === "player"
                        ? "text-right font-semibold"
                        : "")
                  }
                >
                  {p.display}
                </p>
              ))}
            {pending && (
              <>
                <p className="mb-4 text-right font-semibold">
                  나 “{pending.question}”
                </p>
                {parseStream(pending.answer).map((s, i) => (
                  <p key={i} className="mb-4">
                    {s.speaker ? s.speaker + " " : ""}
                    {s.text}
                  </p>
                ))}
              </>
            )}
          </div>
          <div className="flex max-h-[55%] flex-none flex-col gap-2">
            {notice}
            {pending ? (
              <p role="status" className="py-3 text-center text-[#71717A]">
                답을 쓰는 중…
              </p>
            ) : (
              answers
            )}
          </div>
        </div>
      ) : (
        <div
          ref={panel}
          className={
            "absolute z-[5] flex flex-col gap-3 " +
            (short
              ? "right-[max(16px,env(safe-area-inset-right))] left-[46%]"
              : "inset-x-4 mx-auto max-w-[640px]")
          }
          style={{
            bottom: keyboard
              ? pad
              : `max(${pad}px, env(safe-area-inset-bottom))`,
            maxHeight: panelLimit(screen.w, screen.h),
          }}
        >
          <div className="flex min-h-0 flex-none items-end justify-between gap-3 px-1">
            {shown && (
              <div data-text className="min-w-0">
                <Name frame={shown} />
                <p
                  className={
                    "leading-normal whitespace-pre-line " +
                    tone[shown.kind] +
                    (wide
                      ? " text-[22px]"
                      : choosing || short
                        ? " text-[17px]"
                        : " text-xl")
                  }
                >
                  <Words frame={shown} />
                  {!ended && !pending && (
                    <span aria-hidden="true" className="text-[13px]">
                      {" "}
                      ▼
                    </span>
                  )}
                </p>
              </div>
            )}
            {(wide || short) && !keyboard && <div data-ui>{tools}</div>}
          </div>
          {notice}
          {pending ? (
            <p role="status" className="px-1 pb-2 text-sm text-[#D4D4D8]">
              답을 쓰는 중…
            </p>
          ) : deciding ? (
            answers
          ) : (
            !wide &&
            !short && (
              <div
                data-ui
                className="flex items-center justify-between border-t border-white/20 px-1 pt-1"
              >
                {tools}
                <button
                  className={tap + " text-[13px] text-[#D4D4D8]"}
                  onClick={() => move(1)}
                >
                  눌러서 다음
                </button>
              </div>
            )
          )}
          {!deciding && !pending && (wide || short) && (
            <button
              className={tap + " self-end text-[13px] text-[#D4D4D8]"}
              onClick={() => move(1)}
            >
              눌러서 다음
            </button>
          )}
        </div>
      )}

      <dialog
        ref={log}
        aria-label="지난 대화"
        className="m-auto h-[85dvh] w-[min(640px,calc(100vw-24px))] max-w-none rounded-2xl bg-white p-0 text-[#18181B] backdrop:bg-black/70 open:flex open:flex-col"
      >
        <div className="flex flex-none items-center justify-between border-b border-[#E4E4E7] py-1 pr-2 pl-5">
          <h2 className="text-lg font-bold">지난 대화</h2>
          <button
            aria-label="닫기"
            className={tap + " w-11"}
            onClick={() => log.current?.close()}
          >
            <Icon name="close" size={19} />
          </button>
        </div>
        <ol className="min-h-0 flex-1 overflow-y-auto px-5 py-4 select-text">
          {segments.map((s) => (
            <li key={s.id} className="mb-3">
              {s.speaker && <b className="block text-[13px]">{s.speaker}</b>}
              <span
                className={
                  "whitespace-pre-wrap " +
                  (s.kind === "monologue" ? "text-[#71717A] italic" : "")
                }
              >
                {s.text}
              </span>
            </li>
          ))}
        </ol>
      </dialog>
    </main>
  );
}
