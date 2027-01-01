"use client";
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { call, explain, Failure, request, useImage } from "../lib/browser";
import type { Detail } from "../lib/rooms";
import { colors, type Moment } from "../lib/cue";
import {
  arrivals,
  shownIn,
  split,
  type Leaf,
  type Person,
  type Shown,
} from "../lib/scene";
import { Moving, placed, shake } from "./motion";
import { buzz, moment } from "./moment";
import { music, play } from "./sound";
import { usePref } from "./session";
import { blocks, stage, type Frame, type Look } from "../lib/script";
import { label, type Value } from "../lib/stats";
import { Icon } from "./studio/ui";
import { DayPanel, Week, type Agenda } from "./day";
import { dealt, Health, Moves, type Fight } from "./fight";

export type { Shown };
export type Meter = {
  id: string;
  name: string;
  who: string | null;
  type: "text" | "number" | "time";
  unit: string;
  min: number | null;
  max: number | null;
  visible: boolean;
  pinned: number;
  lead: boolean;
  value: Value;
};
// What one answer did to a value.
export type Gain = { meter: Meter; from: Value };
export type Chat = {
  model: string;
  turnPrice: number;
  regeneratePrice: number | null;
  trial: boolean;
  // Set when the work has a written plot.
  tier?: string;
  progress?: {
    receipt?: string;
    offer?: { title: string; phase: string; feature: string };
    revision?: number;
    ended: boolean;
    story?: { ending?: string };
    world?: Agenda & {
      challenge?: Fight;
      inventory?: { currency: string };
    };
  };
  prices: { id: string; name: string; price: number }[];
  room: {
    id: string;
    head: string | null;
    title: string;
    pinned: string;
    summary_every: number;
    opening: {
      workId: string;
      tone?: string;
      version: number;
      start: number;
      scenario: { title: string };
    };
  };
  memory: {
    summary: string;
    facts: string[];
    fromTurn: number;
    toTurn: number;
  }[];
  turns: { request_id: string; parent_id: string | null }[];
  reader: {
    openingFrames: Frame[];
    turns: { turnId: string; frames: Frame[] }[];
    choices: string[];
  };
  play: {
    view: "vn" | "novel";
    stage: "group" | "solo";
    announce: boolean;
    stats: Meter[];
    changes: { id: string; from: Value; to: Value }[];
    history: {
      turn: number;
      moves: { id: string; from: Value; to: Value }[];
    }[];
    used?: Detail | null;
  };
};
const at = (id: string, model?: string) =>
  "chatId=" + id + (model ? "&model=" + model : "");
export const read = (id: string, model?: string) =>
  call<Chat>("chat?mode=vn&" + at(id, model));
export function Image({
  id,
  alt,
  className,
  style,
}: {
  id?: string | null;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const url = useImage(id);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={alt} className={className} style={style} />
  ) : null;
}
// A whole picture on any screen. Its own blur fills what is left over.
export const Still = ({ id, alt }: { id: string; alt: string }) => (
  <>
    <Image
      id={id}
      alt=""
      className="absolute inset-0 h-full w-full scale-110 object-cover blur-xl brightness-75"
    />
    <Image
      id={id}
      alt={alt}
      className="absolute inset-0 h-full w-full object-contain"
    />
  </>
);
// Remembers how everyone looked, so a streaming answer can be staged too.
function lookFrom(frames: Frame[]): Look {
  const cast = new Map<string, NonNullable<Look["cast"]>[number]>();
  for (const f of frames) {
    if (!f.portrait || !f.speaker) continue;
    const c = cast.get(f.speaker) ?? { name: f.speaker, expressions: [] };
    if (!f.mood || !c.portrait) c.portrait = f.portrait;
    if (f.mood && !c.expressions.some((e) => e.mood === f.mood))
      c.expressions.push({ mood: f.mood, assetId: f.portrait });
    cast.set(f.speaker, c);
  }
  const motions = Object.assign({}, ...frames.map((f) => f.motions ?? {}));
  return { expressions: [], scenes: [], cast: [...cast.values()], motions };
}
// One conversation on screen: reading position, sending, streaming and undo.
export function useTalk<S = undefined>({
  look,
  opening,
  model,
  start,
  prepare,
  tell: describe = explain,
  onStart,
  onSaved,
  pace,
  announce,
}: {
  look?: Look;
  opening: Frame[];
  model?: string;
  start?: { text?: string; at?: number };
  // Opens a room on the first message, when there is none yet.
  prepare?: (
    signal: AbortSignal,
  ) => Promise<{ id: string; chat: Chat; source: S }>;
  tell?: (e: unknown) => string;
  onStart?: () => void;
  onSaved?: () => void;
  // How fast pages turn by themselves. 0 holds still.
  pace?: number;
  // The reader's own wish about value changes, over the work's.
  announce?: boolean;
}) {
  const [room, setRoom] = useState<{ id: string; source?: S } | null>(null);
  const [chat, setChat] = useState<Chat | null>(null);
  const [text, setText] = useState(start?.text ?? "");
  // The place in the script. Infinity stands for its end, wherever that is.
  const [spot, setAt] = useState(start?.at ?? 0);
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<{ said: string; answer: string } | null>(
    null,
  );
  const [error, setError] = useState("");
  const [gains, setGains] = useState<Gain[]>([]);
  const abort = useRef<AbortController | null>(null);
  const pending = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => () => abort.current?.abort(), []);
  const settled = useMemo<Shown[]>(
    () => [
      ...(chat?.reader.openingFrames ?? opening).map((f) => ({
        ...f,
        turn: -1,
      })),
      ...(chat?.reader.turns ?? []).flatMap((t, turn) =>
        t.frames.map((f) => ({ ...f, turn })),
      ),
    ],
    [chat, opening],
  );
  const seen = useMemo(() => look ?? lookFrom(settled), [look, settled]);
  const frames = useMemo<Shown[]>(() => {
    if (!live) return settled;
    const turn = chat?.reader.turns.length ?? 0;
    const place = settled.at(-1)?.background ?? seen.background ?? null;
    // Only whole lines are safe to read while an answer is still arriving.
    const whole = live.answer
      .slice(0, live.answer.lastIndexOf("\n") + 1)
      .split("\n")
      .filter((s) => !s.trim().startsWith("[선택]"))
      .join("\n");
    return [
      ...settled,
      {
        kind: "player",
        speaker: "나",
        text: live.said,
        portrait: null,
        background: place,
        turn,
      },
      ...stage(
        blocks(whole),
        seen,
        place,
        undefined,
        settled.at(-1)?.music,
      ).map((f) => ({ ...f, turn })),
    ];
  }, [live, settled, chat, seen]);
  const last = Math.max(0, frames.length - 1);
  const pos = Math.min(spot, last);
  const frame = frames[pos];
  const ended = pos >= last;
  const speed = pace ?? (auto ? 1 : 0);
  // Leave the player's own line as soon as the answer has something to show.
  if (live && frame?.kind === "player" && pos < last && spot !== pos + 1)
    setAt(pos + 1);
  useEffect(() => {
    if (!speed || ended) return;
    const t = setTimeout(
      () => setAt(pos + 1),
      (1200 + (frame?.text.length ?? 0) * 60) / speed,
    );
    return () => clearTimeout(t);
  }, [speed, ended, pos, frame]);
  useEffect(() => {
    if (!gains.length) return;
    const t = setTimeout(() => setGains([]), 4800);
    return () => clearTimeout(t);
  }, [gains]);
  const tell = (e: unknown) => setError(describe(e));
  function clear() {
    abort.current?.abort();
    setRoom(null);
    setChat(null);
    setLive(null);
    setAt(0);
    setAuto(false);
    setError("");
  }
  async function send(input: {
    text?: string;
    choice?: number;
    regenerate?: true;
    free?: true;
  }) {
    if (busy) return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setError("");
    onStart?.();
    let id = room?.id;
    let now = chat;
    let sent = false;
    try {
      await pending.current;
      if (!id) {
        const made = await prepare!(controller.signal);
        if (controller.signal.aborted) return;
        id = made.id;
        now = made.chat;
        setRoom({ id, source: made.source });
        setChat(now);
      }
      const revision = now!.progress?.revision ?? 0;
      const exact = input.text?.trim();
      if (
        input.free ||
        (exact &&
          now!.room.head &&
          now!.progress?.world?.freeCommands?.includes(exact))
      ) {
        input = { free: true, text: exact };
        sent = true;
        await call("chat", "POST", {
          ...input,
          chatId: id,
          requestId: crypto.randomUUID(),
          expectedHead: now!.room.head,
          expectedPrice: 0,
          revision,
        });
        setChat(await read(id, model));
        if (exact === text.trim()) setText("");
        onSaved?.();
        return;
      }
      const expected = input.regenerate
        ? now!.regeneratePrice!
        : now!.turnPrice;
      const fresh = input.regenerate
        ? expected
        : (await call<Chat>("chat?quote=1&" + at(id, model))).turnPrice;
      if (fresh > expected) {
        setChat(await read(id, model));
        setError("크레딧이 바뀌었어요. 확인하고 다시 보내 주세요.");
        return;
      }
      const rows = now!.reader.turns;
      const said = input.regenerate
        ? (rows.at(-1)!.frames[0]?.text ?? "")
        : (input.text ?? now!.reader.choices[input.choice!]);
      const before =
        now!.reader.openingFrames.length +
        rows
          .slice(0, input.regenerate ? -1 : undefined)
          .reduce((n, t) => n + t.frames.length, 0);
      if (input.regenerate)
        setChat({
          ...now!,
          reader: { ...now!.reader, turns: rows.slice(0, -1) },
        });
      setLive({ said, answer: "" });
      setAt(before);
      sent = true;
      const response = await request(
        "chat",
        "POST",
        {
          ...input,
          chatId: id,
          requestId: crypto.randomUUID(),
          expectedHead: now!.room.head,
          expectedPrice: fresh,
          revision,
          model: now!.model,
        },
        controller.signal,
      );
      setText("");
      const reader = response
        .body!.pipeThrough(new TextDecoderStream())
        .getReader();
      for (let all = ""; ;) {
        const { done, value } = await reader.read();
        if (done) break;
        all += value;
        setLive({ said, answer: all });
      }
      const next = await read(id, model);
      setChat(next);
      setLive(null);
      if ((announce ?? next.play.announce) && next.play.changes.length)
        setGains(
          next.play.changes.flatMap((c) => {
            const meter = next.play.stats.find((s) => s.id === c.id);
            return meter ? [{ meter, from: c.from }] : [];
          }),
        );
      onSaved?.();
    } catch (e) {
      if (controller.signal.aborted && !sent) return;
      setLive(null);
      setAt(Infinity);
      if (id && sent) {
        if (input.text && !input.free) setText(input.text);
        // The stream may have been saved even if the connection dropped.
        const next = await read(id, model).catch(() => null);
        if (next && abort.current === controller) setChat(next);
      }
      if (!controller.signal.aborted)
        if (e instanceof Failure) tell(e);
        else
          setError(
            "대답을 받지 못했어요. 크레딧은 쓰지 않았어요. 다시 보내 주세요.",
          );
    } finally {
      if (abort.current === controller) setBusy(false);
    }
  }
  async function back() {
    if (!room || !chat?.reader.turns.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const head =
        chat.turns.find((t) => t.request_id === chat.room.head)?.parent_id ??
        null;
      await call("chats", "PATCH", { chatId: room.id, head });
      setChat(await read(room.id, model));
      setAt(Infinity);
      onStart?.();
    } catch (e) {
      tell(e);
    } finally {
      setBusy(false);
    }
  }
  return {
    room,
    setRoom,
    chat,
    setChat,
    text,
    setText,
    setAt,
    auto,
    setAuto,
    busy,
    error,
    setError,
    gains,
    frames,
    pos,
    frame,
    ended,
    abort,
    pending,
    tell,
    clear,
    send,
    back,
  };
}
// "DAY 3 (수) · 아침 점검", and what the reader can do to move on.
export function today(
  chat: (Pick<Chat, "progress"> & { reader: { turns: unknown[] } }) | null,
) {
  const now = chat?.progress?.world;
  if (!now) return {};
  // A fight, and the turn that ended one.
  const fight = now.challenge?.units?.length
    ? { ...now.challenge, currency: now.inventory?.currency }
    : undefined;
  const receipt = chat?.progress?.receipt;
  const offer = chat?.progress?.ended ? undefined : chat?.progress?.offer;
  const hud = now.dispatch;
  const bars =
    now.bars ??
    (hud?.scoreName && hud.fundsName
      ? [
          { name: "잔여일", unit: "일", value: hud.remaining },
          { name: hud.scoreName, unit: "점", value: hud.score },
          { name: hud.fundsName, unit: "G", value: hud.funds },
        ]
      : []);
  if (!now.timetable)
    return {
      fight,
      bars,
      receipt,
      offer,
      standalone:
        chat?.reader.turns.length && !chat.progress?.ended && !fight?.active
          ? now.freeCommands
          : undefined,
    };
  const weekday = now.calendar && "월화수목금토일"[now.calendar.weekday - 1];
  const day =
    "DAY " +
    now.day +
    (weekday ? " (" + weekday + ")" : "") +
    " · " +
    now.timetable.title;

  if (!chat!.reader.turns.length || chat!.progress!.ended)
    return { day, bars, fight, receipt };
  // A fight stops the clock, so only its own moves are offered.
  return now.challenge?.active
    ? { day, bars, fight }
    : { day, bars, fight, receipt, offer, agenda: now };
}
export type Common = {
  frames: Shown[];
  pos: number;
  setAt: (n: number) => void;
  busy: boolean;
  title: string;
  sub?: string;
  // Where the story stands, shown in place of the page number.
  day?: string;
  meters: Meter[];
  choices: string[];
  // The plans of a story that runs by the day.
  bars?: Agenda["bars"];
  standalone?: string[];
  agenda?: Agenda;
  // A fight stands between the picture and the words, while the day waits.
  fight?: Fight;
  receipt?: string;
  offer?: { title: string; phase: string; feature: string };
  onPass?: (command: string, free?: true) => void;
  gains: Gain[];
  // The studio preview stays silent until it is really played.
  quiet?: boolean;
  text: string;
  setText: (text: string) => void;
  sendText: () => void;
  price: number;
  onChoice: (i: number) => void;
  onStop: () => void;
  onExit?: () => void;
  exitLabel?: string;
  // The reader has scrolled up to earlier lines, or come back.
  onLook?: (looking: boolean) => void;
  // Controls at the end of the title row.
  tools?: ReactNode;
  empty?: string;
  // Shown in place of the answer box once the story has ended.
  finish?: ReactNode;
};
function Composer({
  dark,
  text,
  setText,
  sendText,
  busy,
  onStop,
  price,
}: Common & { dark?: boolean }) {
  return (
    <div
      className={
        "flex min-h-12 items-end rounded-3xl pl-5 pr-1 text-[15px] has-[:focus-visible]:outline-2 " +
        (dark
          ? "bg-white/15 text-white has-[:focus-visible]:outline-white"
          : "bg-[#F4F4F5] has-[:focus-visible]:outline-[#C42C6B]")
      }
    >
      <textarea
        aria-label="직접 말하거나 행동하기"
        placeholder={busy ? "대답을 쓰고 있어요" : "직접 말하거나 행동하기"}
        rows={1}
        maxLength={2000}
        disabled={busy}
        className={
          "max-h-28 min-w-0 flex-1 resize-none! bg-transparent py-[13px] leading-[1.45] outline-none! " +
          (dark ? "placeholder:text-[#E4E4E7]!" : "")
        }
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            sendText();
          }
        }}
      />
      <button
        type="button"
        aria-label={
          busy ? "멈추기" : "보내기" + (price ? ", " + price + "크레딧" : "")
        }
        title={busy ? "멈추기" : price ? price + "크레딧" : "보내기"}
        disabled={!busy && !text.trim()}
        onClick={busy ? onStop : sendText}
        className="my-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-(image:--fever) text-white disabled:opacity-60"
      >
        <Icon name={busy ? "x" : "send"} size={18} />
      </button>
    </div>
  );
}
export const show = (m: Meter, value = m.value) =>
  value === null
    ? "–"
    : m.type === "number"
      ? Number(value).toLocaleString("ko")
      : String(value);
const share = (m: Meter, value: Value) =>
  m.type === "number" && m.min !== null && m.max !== null
    ? Math.min(
        100,
        Math.max(0, ((Number(value ?? m.min) - m.min) / (m.max - m.min)) * 100),
      )
    : null;
// Counts up or down to a new number.
function Tick({ value }: { value: number }) {
  const [now, set] = useState(value);
  const shown = useRef(value);
  useEffect(() => {
    const from = shown.current;
    if (from === value) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const began = performance.now();
    let id = requestAnimationFrame(function step(t) {
      const k = still ? 1 : Math.min(1, Math.max(0, (t - began) / 1100));
      shown.current = Math.round(from + (value - from) * (1 - (1 - k) ** 3));
      set(shown.current);
      if (k < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [value]);
  return now.toLocaleString("ko");
}
// The moment a value moves, written over the picture.
function Gains({ gains }: { gains: Gain[] }) {
  const list = gains
    .filter((g) => g.meter.visible)
    .sort((a, b) => a.meter.pinned - b.meter.pinned)
    .slice(0, 3);
  const one = list.length === 1;
  if (!list.length) return null;
  return (
    <div role="status" className="mood-gain">
      {list.map(({ meter: m, from }, i) => {
        const moved =
          m.type === "number" ? Number(m.value) - Number(from ?? 0) : null;
        const before = share(m, from);
        const after = share(m, m.value);
        const down = moved !== null && moved < 0;
        return (
          <div
            key={m.id}
            className={
              "flex min-w-0 flex-col items-center " + (down ? "down" : "")
            }
            style={{ "--i": i } as CSSProperties}
          >
            <span
              className={
                "mood-over max-w-full text-[14px]! " +
                (one ? "" : "before:hidden after:hidden")
              }
            >
              <span className="truncate">{m.name}</span>
            </span>
            <span
              className={"mood-title " + (one ? "text-[62px]" : "text-[42px]")}
            >
              {moved === null
                ? show(m)
                : (down ? "−" : "+") + Math.abs(moved).toLocaleString("ko")}
            </span>
            {before !== null && after !== null && (
              <span
                aria-hidden
                className="relative mt-1 block h-1 w-24 overflow-hidden rounded-full bg-white/25"
              >
                <i
                  className="absolute inset-y-0 left-0 bg-[linear-gradient(90deg,#FF5C93,#B45CF0)]"
                  style={{ width: Math.min(before, after) + "%" }}
                />
                <i
                  className="mood-fill absolute inset-y-0"
                  style={{
                    left: Math.min(before, after) + "%",
                    width: Math.max(2, Math.abs(after - before)) + "%",
                  }}
                />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
// A few numbers in the title row. A tap shows all of them.
function Gauges({
  meters,
  speaker,
  open,
  setOpen,
  gains,
}: {
  gains: Gain[];
  meters: Meter[];
  speaker?: string | null;
  open: boolean;
  setOpen: (on: boolean) => void;
}) {
  const all = meters
    .filter((m) => m.visible && m.pinned >= 0 && m.type !== "time")
    .sort((a, b) => a.pinned - b.pinned);
  // Of a value everyone has, the row shows the speaker's own.
  const row = [...new Set(all.map((m) => m.id.split(":")[0]))]
    .map((key) => {
      const same = all.filter((m) => m.id.split(":")[0] === key);
      return same.find((m) => m.who === speaker) ?? same[0];
    })
    .sort((a, b) => +(b.type === "number") - +(a.type === "number"))
    .slice(0, 3);
  if (!row.length) return null;
  const moved = (m: Meter) => gains.some((g) => g.meter.id === m.id);
  const bar = (m: Meter, className: string) => {
    const full = share(m, m.value);
    return full === null ? null : (
      <span
        className={
          "block h-[3px] overflow-hidden rounded-full bg-white/25 " + className
        }
      >
        <span
          className="block h-full rounded-full bg-[linear-gradient(90deg,#FF5C93,#B45CF0)] transition-[width] duration-1000"
          style={{ width: full + "%" }}
        />
      </span>
    );
  };
  return (
    <div className="absolute inset-x-[62px] top-2.5 flex flex-col items-center">
      <button
        type="button"
        aria-expanded={open}
        aria-label={
          "상태값, " + row.map((m) => label(m) + " " + show(m)).join(", ")
        }
        onClick={() => setOpen(!open)}
        className="mood-glass flex h-11 max-w-full items-center gap-4 rounded-full px-5"
      >
        {row.map((m) => (
          <span
            key={m.id}
            className={
              "flex min-w-0 flex-col gap-[3px] " + (moved(m) ? "mood-glow" : "")
            }
          >
            <span className="flex items-baseline gap-1.5 leading-none">
              <span className="truncate text-[11px] text-white/80">
                {m.name}
              </span>
              <b className="truncate text-[15px] tabular-nums">
                {m.type === "number" && m.value !== null ? (
                  <Tick value={Number(m.value)} />
                ) : (
                  show(m)
                )}
              </b>
            </span>
            {bar(m, "")}
          </span>
        ))}
      </button>
      {open && (
        <div className="st-fade st-strip absolute -inset-x-9 top-[54px] flex max-h-[50cqh] flex-col gap-3.5 overflow-y-auto rounded-2xl border border-white/15 bg-[#17141D] p-5">
          {all.map((m) => (
            <div key={m.id} className="flex flex-col gap-1.5 text-[14px]">
              <span className="flex justify-between gap-4">
                <span className="min-w-0 truncate text-white/80">
                  {label(m)}
                </span>
                <b className="tabular-nums">
                  {show(m)}
                  {m.value !== null && m.unit}
                </b>
              </span>
              {bar(m, "w-full")}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
function Top({ title, sub, onExit, exitLabel = "편집으로", tools }: Common) {
  return (
    <div className="flex h-11 items-center justify-between">
      {onExit && (
        <button
          type="button"
          aria-label={exitLabel}
          className="mood-glass flex h-11 w-11 items-center justify-center rounded-full"
          onClick={onExit}
        >
          <Icon name="left" size={22} />
        </button>
      )}
      <h1 className="sr-only">
        {title} {sub}
      </h1>
      {tools}
    </div>
  );
}
export function Lines({
  frames,
  images,
}: {
  frames: Shown[];
  images?: boolean;
}) {
  return (
    <div className="text-[calc(17px*var(--say,1))] leading-[1.8]">
      {frames.map((f, i) => (
        <div key={i} className="mb-[18px] last:mb-0">
          {images &&
            !f.media &&
            f.background &&
            f.background !== frames[i - 1]?.background && (
              <Image
                id={f.background}
                alt=""
                className="mb-[18px] h-[180px] w-full rounded-2xl object-cover @3xl:h-[280px]"
              />
            )}
          {f.media ? (
            <Image
              id={f.media}
              alt={f.text}
              className="max-h-[420px] w-full rounded-2xl object-contain"
            />
          ) : f.kind === "player" ? (
            <p className="rounded-xl bg-[#F4F4F5] px-4 py-2">{f.text}</p>
          ) : (
            <>
              {f.speaker && (
                <div className="text-[14px] font-bold text-[#C42C6B]">
                  {f.speaker}
                </div>
              )}
              <p
                className={
                  f.kind === "dialogue"
                    ? "font-semibold"
                    : f.kind === "monologue"
                      ? "text-[#52525B]"
                      : ""
                }
              >
                {f.kind === "monologue" ? "(" + f.text + ")" : f.text}
              </p>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
// The studio frames a picture exactly as the reader will see it.
export const Picture = ({ url, face }: { url: string; face: boolean }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img
    src={url}
    alt=""
    draggable={false}
    className={
      "absolute inset-0 h-full w-full max-w-none object-cover " +
      (face ? "top-[50px]! object-[50%_6%]" : "st-fade object-[50%_12%]")
    }
  />
);
// The last one written wins, since two sets at once would only be noise.
const momentOf = (leaf: Leaf | undefined) =>
  leaf?.effects.findLast((e): e is Moment => e.kind === "set");
// What a scene set draws on, over the picture and under the buttons.
export const Layers = () => (
  <>
    <div
      data-fx="glow"
      aria-hidden
      className="pointer-events-none absolute inset-0 z-[6] opacity-0"
    />
    <canvas
      data-fx="air"
      aria-hidden
      className="pointer-events-none absolute inset-0 z-[6] h-full w-full"
    />
  </>
);
// The same words, one letter at a time. Screen readers get them whole.
export const Letters = ({ text }: { text: string }) => (
  <>
    <span className="sr-only">{text}</span>
    <span aria-hidden>
      {[...text].map((c, i) => (
        <span key={i} data-letter className="relative">
          {c}
        </span>
      ))}
    </span>
  </>
);
// Screen commands and sounds of the page that just opened.
function useCues(
  leaf: Leaf | undefined,
  at: string,
  gains: Gain[],
  quiet?: boolean,
  fight?: Fight,
) {
  const page = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const [motion] = usePref<"on" | "soft" | "off">("motion", "on");
  const [vibration] = usePref<"on" | "off">("vibration", "on");
  const [song] = usePref<"on" | "off">("music", "on");
  const [songLevel] = usePref<string>("musicVolume", "60");
  const [sound] = usePref<"on" | "off">("sound", "on");
  const [soundLevel] = usePref<string>("soundVolume", "70");
  const loud = quiet || sound === "off" ? 0 : Number(soundLevel);
  const still = motion === "off";
  const track = leaf?.music;
  const volume = quiet || song === "off" ? 0 : Number(songLevel);
  const [id, own] = [track?.id, track?.volume ?? 0];
  useEffect(() => {
    music(id ? { id, volume: own } : null, volume);
  }, [id, own, volume]);
  useEffect(() => () => music(null, 0), []);
  const k = still ? 0 : motion === "soft" ? 0.5 : 1;
  const shaken = vibration === "on" && !quiet;
  const latest = useRef({ leaf, loud, k, shaken });
  useEffect(() => {
    latest.current = { leaf, loud, k, shaken };
  });
  // Sounds may arrive a moment after the words, when an answer is saved.
  const cue = at + JSON.stringify([leaf?.effects, leaf?.sounds]);
  const opened = useRef("");
  useEffect(() => {
    const { leaf, loud, k, shaken } = latest.current;
    if (!leaf) return;
    // A new picture turns like a page. Plain lines pass in silence.
    if (opened.current && opened.current !== at && leaf.turned)
      play("turn", loud);
    opened.current = at;
    for (const s of leaf.sounds) play(s, loud);
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const set = momentOf(leaf);
    const stop =
      set &&
      moment(page.current!, set, { k, calm, volume: loud, buzz: shaken });
    if (!k || calm) return stop;
    const running = leaf.effects.flatMap((e) => {
      if (e.kind === "set") return [];
      if (e.kind === "shake") {
        if (shaken) buzz(page.current!, [Math.min(400, 20 + e.power * 12)]);
        return [shake(page.current!, { ...e, power: e.power * k }, true)];
      }
      const dark = e.kind === "dark";
      veil.current!.style.background =
        e.kind === "flash" ? colors[e.color] : "#000";
      const top = e.kind === "flash" ? 0.9 * k : 1;
      return [
        veil.current!.animate(
          dark
            ? [{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }]
            : [{ opacity: top }, { opacity: 0 }],
          {
            duration: (e.kind === "move" ? 0 : e.seconds) * 1000,
            easing: "ease-out",
          },
        ),
      ];
    });
    return () => {
      stop?.();
      running.forEach((a) => a.cancel());
    };
  }, [at, cue]);
  useEffect(() => {
    if (!gains.length) return;
    const g = gains[0];
    play(
      Number(g.meter.value) < Number(g.from) ? "down" : "up",
      latest.current.loud,
    );
  }, [gains]);
  // A blow lands once, when its round arrives while the reader is here.
  const blow = useRef<string | undefined>(undefined);
  const round = fight && fight.round + ":" + (fight.log ?? []).join("|");
  const struck = useRef(fight);
  useEffect(() => {
    struck.current = fight;
  });
  useEffect(() => {
    const before = blow.current;
    blow.current = round ?? "";
    const now = struck.current;
    if (before === undefined || !now?.log?.length) return;
    const { loud, k, shaken } = latest.current;
    const ours = now.units!.filter((u) => !u.enemy);
    const hurt = ours.some((u) => dealt(now, u.id).sum < 0);
    const weak = now.units!.some((u) => u.enemy && dealt(now, u.id).weak);
    const hit = now.units!.some((u) => dealt(now, u.id).sum < 0);
    if (!hit) return;
    play("hit", loud);
    if (shaken) buzz(page.current!, hurt ? [60, 40, 90] : [50]);
    if (!k || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const running = [
      shake(
        page.current!,
        {
          kind: "shake",
          power: (hurt ? 5 : 3) * k,
          speed: 6,
          seconds: 0.45,
        } as Parameters<typeof shake>[1],
        true,
      ),
    ];
    if (weak || hurt) {
      veil.current!.style.background = hurt ? "#c2244f" : "#fff";
      running.push(
        veil.current!.animate([{ opacity: 0.38 * k }, { opacity: 0 }], {
          duration: 420,
          easing: "ease-out",
        }),
      );
    }
    return () => running.forEach((a) => a.cancel());
  }, [round]);
  return { page, veil, still, chime: () => play("pick", loud) };
}
// Whether a picture was cut out, so that the place can show around it.
const cut = new Map<string, Promise<boolean>>();
function useCut(url: string | null) {
  const [state, set] = useState<{ url: string; cut: boolean }>();
  useEffect(() => {
    if (!url) return;
    let on = true;
    let ask = cut.get(url);
    if (!ask) {
      ask = (async () => {
        const img = new window.Image();
        img.src = url;
        await img.decode();
        const box = document.createElement("canvas");
        box.width = box.height = 8;
        const pen = box.getContext("2d")!;
        pen.drawImage(img, 0, 0, 8, 8);
        const { data } = pen.getImageData(0, 0, 8, 1);
        return data[3] < 128 || data[31] < 128;
      })().catch(() => false);
      cut.set(url, ask);
    }
    ask.then((cut) => on && set({ url, cut }));
    return () => {
      on = false;
    };
  }, [url]);
  return state?.url === url ? state?.cut : undefined;
}
// Keeps the last picture up until the next one is ready.
function useKept(url: string | null) {
  const [kept, keep] = useState(url);
  if (url && url !== kept) keep(url);
  return url ?? kept;
}
// How far each person stands from the middle, in widths of the stage.
const places = [[0], [-24, 24], [-32, 0, 32]];
function Standing({
  person,
  leaf,
  at,
  still,
}: {
  person: Person;
  leaf: Leaf;
  at: number;
  still: boolean;
}) {
  const url = useKept(useImage(person.id));
  const clear = useKept(useCut(url) ? url : null);
  const lead = person.name === leaf.scene.lead;
  if (!clear) return null;
  return (
    <div
      className="mood-person absolute inset-0"
      data-shade={!lead || !leaf.scene.speaking}
      data-lead={lead}
      style={{ transform: `translateX(${at}%)` }}
    >
      {lead ? (
        <Moving
          motion={leaf.motion}
          spot={leaf.spot}
          first={leaf.first}
          move={leaf.move}
          still={still}
        >
          <Picture url={clear} face />
        </Moving>
      ) : (
        <div
          className="absolute inset-0"
          style={{ transform: placed(person.spot) }}
        >
          <Picture url={clear} face />
        </div>
      )}
    </div>
  );
}
// The moment itself, or the place with whoever is in it. A speaker whose
// picture was never cut out has the stage alone.
function Scenery({
  leaf,
  gains,
  still,
  small,
  day,
  fight,
}: {
  leaf: Leaf;
  gains: Gain[];
  still: boolean;
  small: boolean;
  day: boolean;
  fight: boolean;
}) {
  const { scene } = leaf;
  const id = shownIn(scene);
  const url = useImage(id);
  const back = useKept(useImage(scene.back));
  const face = !scene.cg && !!scene.lead;
  const whole = useCut(face ? url : null) === false;
  const alone = scene.cg || whole || !scene.cast.length;
  return (
    // It gives way when the choices need the room.
    <div
      className="mood-stage relative shrink-0"
      data-small={small}
      data-day={day}
      data-fight={fight}
    >
      {alone && url ? (
        <div
          key={id}
          aria-hidden
          className={
            "mood-cut absolute inset-0 overflow-hidden" +
            (whole ? " mood-plain" : "")
          }
        >
          <div data-picture className="absolute inset-0">
            <Moving
              motion={leaf.motion}
              spot={leaf.spot}
              first={leaf.first}
              move={leaf.move}
              still={still}
            >
              <Picture url={url} face={whole} />
            </Moving>
          </div>
        </div>
      ) : (
        <div
          key={"place " + scene.back}
          aria-hidden
          className="mood-cut absolute inset-0 overflow-hidden"
        >
          <div data-picture className="absolute inset-0">
            {back && <Picture url={back} face={false} />}
            {scene.cast.map((p, i) => (
              <Standing
                key={p.name}
                person={p}
                leaf={leaf}
                at={places[scene.cast.length - 1][i]}
                still={still}
              />
            ))}
          </div>
        </div>
      )}
      <Gains gains={gains} />
    </div>
  );
}
// The same full picture, set between the lines.
function Plate({
  id,
  leaf,
  still,
  line,
  opacity,
}: {
  id: string;
  // The last page read that still shows it.
  leaf: Leaf;
  still: boolean;
  // Set when no words came with it.
  line?: number;
  opacity: number;
}) {
  const url = useImage(id);
  return (
    <div
      aria-hidden
      data-line={line}
      style={{ opacity }}
      className="relative my-2 aspect-[5/6] max-h-[calc(var(--tall)*0.5)] w-full overflow-hidden rounded-2xl bg-black/25 transition-opacity duration-500"
    >
      {url && (
        <div data-picture className="absolute inset-0">
          <Moving
            motion={leaf.motion}
            spot={leaf.spot}
            first={leaf.first}
            move={leaf.move}
            still={still}
          >
            <Picture url={url} face={false} />
          </Moving>
        </div>
      )}
    </div>
  );
}
const said = (f: Shown) =>
  f.kind === "player"
    ? "— " + f.text
    : f.kind === "dialogue"
      ? "“" + f.text.replace(/^["“]|["”]$/g, "") + "”"
      : f.text;
// The newest line is bright. The ones before it sink back as they rise.
const faded = [1, 0.5, 0.3, 0.19, 0.12];
const Line = memo(function Line({
  f,
  i,
  named,
  opacity,
  letters,
}: {
  f: Shown;
  i: number;
  named: boolean;
  opacity: number;
  letters: boolean;
}) {
  return (
    <p
      data-line={i}
      style={{ opacity }}
      className={
        "mood-line " +
        (f.kind === "player"
          ? "text-[var(--high)]"
          : f.kind === "monologue"
            ? "italic"
            : "")
      }
    >
      {named && (
        <span className="block font-[family-name:var(--hand)] text-[15px] leading-[1.7] text-[var(--high)]">
          {f.speaker}
        </span>
      )}
      {letters ? <Letters text={said(f)} /> : said(f)}
    </p>
  );
});
// The talk: a picture on top and the story under it, one line for each tap.
// Earlier lines rise and fade, and come back when the reader scrolls up.
export function Book(p: Common) {
  const { setAt, onLook } = p;
  const answer = !p.busy;
  const list = useMemo(() => split(p.frames), [p.frames]);
  const [own, setOwn] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  // On a stage with places and people, or as a story with pictures between.
  const [reading, setReading] = usePref<"stage" | "story">("reading", "stage");
  const story = reading === "story";
  const comes = useMemo(() => (story ? arrivals(list) : []), [list, story]);
  const last = Math.max(0, list.length - 1);
  const now = Math.max(
    0,
    list.findLastIndex((l) => l.from <= p.pos),
  );
  const leaf = list[now];
  const end = now === last;
  const asking = end && answer && !p.finish && !!leaf;
  // The next picture is fetched early, so it turns together with its words.
  const next = list[now + 1];
  useImage(next && shownIn(next.scene));
  useImage(next?.scene.back);
  const to = (i: number) => {
    const next = list[Math.min(last, Math.max(0, i))];
    if (next) setAt(next.to);
  };
  const { page, veil, still, chime } = useCues(
    leaf,
    leaf ? leaf.turn + "." + now : "",
    p.gains,
    p.quiet,
    p.fight,
  );
  // A foe that was only just met waits until the words have introduced it.
  const fight = p.fight?.round || (asking && p.fight) ? p.fight : undefined;
  const battle = asking && !!p.fight?.active;
  const asked = useRef(0);
  useEffect(() => {
    asked.current = performance.now();
  }, [asking, now]);
  const [picked, setPicked] = useState<number | null>(null);
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(waiting.current), []);
  // The chosen line lights up before the story answers it.
  const pick = (i: number) => {
    // A tap meant for the last line must not choose by accident.
    if (picked !== null || performance.now() - asked.current < 800) return;
    setPicked(i);
    chime();
    waiting.current = setTimeout(() => {
      setPicked(null);
      p.onChoice(i);
    }, 550);
  };
  const log = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [looking, setLooking] = useState(false);
  const look = useRef(false);
  const top = useRef(0);
  // Where the newest line stood, so the next one can push it up from there.
  const stood = useRef<{ i: number; y: number } | null>(null);
  const turnTo = (on: boolean) => {
    if (look.current === on) return;
    look.current = on;
    setLooking(on);
    onLook?.(on);
  };
  const lineAt = (i: number) =>
    body.current?.querySelector<HTMLElement>('[data-line="' + i + '"]');
  // The end of the story, unless its last line would start above the view.
  const home = (i: number) => {
    const el = log.current!;
    const line = lineAt(i);
    const most = el.scrollHeight - el.clientHeight;
    return line ? Math.min(most, Math.max(0, line.offsetTop - 28)) : most;
  };
  // The bottom edge fades while there is more to read below it.
  const hint = (el: HTMLElement) => {
    const rest = el.scrollHeight - el.clientHeight - el.scrollTop;
    el.dataset.more = String(rest > 8);
  };
  const note = (i: number) => {
    const line = lineAt(i);
    const el = log.current!;
    top.current = el.scrollTop;
    hint(el);
    if (line) stood.current = { i, y: line.offsetTop - el.scrollTop };
  };
  useLayoutEffect(() => {
    const el = log.current;
    if (!el) return;
    const before = stood.current;
    el.scrollTop = home(now);
    turnTo(false);
    const line = before?.i === now - 1 && lineAt(now - 1);
    const by = line ? before!.y - (line.offsetTop - el.scrollTop) : 0;
    note(now);
    if (
      by > 0 &&
      by < el.clientHeight &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      body.current!.animate(
        [{ transform: "translateY(" + by + "px)" }, { transform: "none" }],
        { duration: 420, easing: "cubic-bezier(.22,.8,.3,1)" },
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, leaf?.turn, story]);
  // The picture and the choices change the room there is for words.
  useEffect(() => {
    const el = log.current;
    if (!el) return;
    const keep = new ResizeObserver(() => {
      if (look.current) return;
      const y = home(now);
      if (el.scrollTop < y) el.scrollTop = y;
      note(now);
    });
    keep.observe(el);
    keep.observe(body.current!);
    return () => keep.disconnect();
  }, [now]);
  const back = () =>
    log.current?.scrollTo({
      top: home(now),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  // The day, and the week over it. Each is a step in history, so the phone's
  // own back button closes one at a time.
  const [view, setView] = useState<"day" | "week" | null>(null);
  const panel = p.agenda ? view : null;
  const openers = useRef<HTMLElement[]>([]);
  const leaving = useRef(false);
  const text = useRef<HTMLDivElement>(null);
  const unfold = (next: "day" | "week", from: HTMLElement) => {
    openers.current.push(from);
    history.pushState(history.state, "");
    setView(next);
  };
  const fold = () => {
    // A second tap before the first lands would leave the page.
    if (leaving.current) return;
    leaving.current = true;
    history.back();
  };
  useEffect(() => {
    if (!view) return;
    const popped = () => {
      leaving.current = false;
      setView(view === "week" ? "day" : null);
      const from = openers.current.pop();
      requestAnimationFrame(() =>
        (from?.isConnected && !from.matches(":disabled")
          ? from
          : text.current
        )?.focus(),
      );
    };
    window.addEventListener("popstate", popped);
    return () => window.removeEventListener("popstate", popped);
  }, [view]);
  const forward = () => {
    if (panel) return;
    if (open) setOpen(false);
    else if (looking) back();
    else if (!end) to(now + 1);
  };
  const say = "font-serif text-[calc(18px*var(--say,1))] ";
  return (
    <div
      ref={page}
      className="mood-paper absolute inset-0 mx-auto flex max-w-[430px] flex-col pb-[var(--dock)]"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !panel) return;
        e.stopPropagation();
        fold();
      }}
    >
      <div
        ref={veil}
        data-fx="veil"
        aria-hidden
        className="pointer-events-none absolute inset-0 z-20 opacity-0"
      />
      <Layers />
      <div
        inert={panel === "week"}
        className="pointer-events-none absolute inset-x-0 top-0 z-10 px-3 pt-2.5 [&_button]:pointer-events-auto [&_.st-strip]:pointer-events-auto"
      >
        <Top {...p} />
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            aria-label={story ? "씬으로 보기" : "스토리로 보기"}
            title={story ? "씬으로 보기" : "스토리로 보기"}
            onClick={() => {
              // The lines move to other places, so nothing slides up to them.
              stood.current = null;
              setReading(story ? "stage" : "story");
            }}
            className="mood-glass flex h-11 w-11 items-center justify-center rounded-full"
          >
            <Icon name={story ? "image" : "book"} size={20} />
          </button>
        </div>
        <Gauges
          meters={
            p.bars?.length
              ? [
                  ...p.bars.map((b, i): Meter => ({
                    ...b,
                    id: "game-" + i,
                    who: null,
                    type: "number",
                    min: null,
                    max: null,
                    visible: true,
                    pinned: i,
                    lead: false,
                  })),
                  ...p.meters.map((m) => ({
                    ...m,
                    pinned: m.pinned < 0 ? -1 : m.pinned + 3,
                  })),
                ]
              : p.meters
          }
          speaker={leaf?.lines.findLast((f) => f.portrait)?.speaker}
          gains={p.gains}
          open={open}
          setOpen={setOpen}
        />
      </div>
      <div
        ref={text}
        inert={panel === "week"}
        role="group"
        aria-label="본문. 누르거나 오른쪽 화살표로 다음 줄을 읽고, 위로 올려 지난 줄을 봐요"
        tabIndex={0}
        className="relative flex min-h-0 flex-1 flex-col outline-offset-[-3px]"
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (["ArrowRight", "ArrowDown", " ", "Enter"].includes(e.key))
            forward();
          else if (e.key === "ArrowLeft") to(now - 1);
          else if (e.key === "ArrowUp") log.current?.scrollBy({ top: -140 });
          else return;
          e.preventDefault();
        }}
        onClick={(e) => {
          if ((e.target as Element).closest("button,a,textarea")) return;
          forward();
        }}
      >
        {leaf && story && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[5] h-[54%]">
            <Gains gains={open ? [] : p.gains} />
          </div>
        )}
        {leaf && !story && (
          <Scenery
            leaf={leaf}
            gains={open ? [] : p.gains}
            still={still}
            small={asking && p.choices.length > 0}
            day={!!panel}
            fight={!!fight}
          />
        )}
        <div
          className={
            "relative flex min-h-0 flex-1 flex-col " +
            (story && leaf ? "mt-[58px]" : "")
          }
        >
          {fight && !panel && (
            <Health fight={fight} done={asking} beside={story} />
          )}
          {!leaf ? (
            <p className="p-6 pt-20 font-serif">{p.empty}</p>
          ) : (
            <div
              ref={log}
              inert={!!panel}
              className={
                "mood-log st-strip min-h-0 flex-1 overflow-y-auto overscroll-contain " +
                (panel ? (story ? "opacity-60" : "invisible") : "")
              }
              onScroll={(e) => {
                const y = e.currentTarget.scrollTop;
                if (y >= home(now) - 24) turnTo(false);
                else if (y < top.current) turnTo(true);
                top.current = y;
                hint(e.currentTarget);
              }}
            >
              <div
                ref={body}
                className="relative flex min-h-full flex-col justify-end"
              >
                <div
                  role="log"
                  className={
                    "flex flex-col gap-[14px] px-7 pt-8 leading-[1.8] " +
                    say +
                    (asking || !end ? "pb-1" : "pb-[72px]")
                  }
                >
                  {list.slice(0, now + 1).flatMap((l, i) => {
                    const words = l.lines.map((f) => {
                      const before = list[i - 1];
                      return (
                        <Line
                          key={i}
                          f={f}
                          i={i}
                          named={
                            !!f.speaker &&
                            f.kind !== "player" &&
                            (before?.turn !== l.turn ||
                              f.speaker !== before.lines[0]?.speaker)
                          }
                          letters={i === now && !!momentOf(l)}
                          opacity={
                            looking ? 0.92 : (faded[now - i] ?? faded.at(-1)!)
                          }
                        />
                      );
                    });
                    const id = comes[i];
                    if (!id) return words;
                    let to = i;
                    while (to < now && list[to + 1].scene.cg === id) to++;
                    return [
                      <Plate
                        key={"picture " + i}
                        id={id}
                        leaf={list[to]}
                        still={still}
                        line={words.length ? undefined : i}
                        opacity={looking || to === now ? 1 : 0.4}
                      />,
                      ...words,
                    ];
                  })}
                  {end && p.busy && (
                    <p role="status" className="animate-pulse opacity-80">
                      이어지는 이야기를 쓰고 있어요
                    </p>
                  )}
                </div>
                {!end && (
                  <div
                    aria-hidden
                    className="flex h-[68px] shrink-0 justify-center pt-6"
                  >
                    <i className="mood-next" />
                  </div>
                )}
                {end && answer && (
                  <div
                    className={
                      "flex flex-col gap-2.5 px-5 pb-1 pt-3 " +
                      (panel ? "hidden" : "")
                    }
                  >
                    {p.finish ?? (
                      <>
                        <div className="flex flex-col px-2 empty:hidden">
                          {battle && (
                            <Moves
                              key={p.fight!.round}
                              fight={p.fight!}
                              onMove={(c) => {
                                if (performance.now() - asked.current < 800)
                                  return;
                                chime();
                                p.onPass?.(c);
                              }}
                              onWrite={
                                own === leaf.turn
                                  ? undefined
                                  : () => setOwn(leaf.turn)
                              }
                            />
                          )}
                          {(battle ? [] : p.choices).map((c, i) => (
                            <button
                              key={c}
                              type="button"
                              style={{ "--i": i } as CSSProperties}
                              data-picked={
                                picked === null ? undefined : picked === i
                              }
                              onClick={() => pick(i)}
                              className="mood-choice font-serif text-[calc(16px*var(--say,1))]"
                            >
                              {c}
                            </button>
                          ))}
                          {!battle &&
                            !!p.choices.length &&
                            own !== leaf.turn && (
                              <button
                                type="button"
                                disabled={picked !== null}
                                className="flex min-h-11 items-center gap-2 border-t border-white/[.11] text-left font-serif text-[14px] text-[var(--high)] opacity-80"
                                onClick={() => setOwn(leaf.turn)}
                              >
                                <Icon name="pen" size={14} />
                                직접 쓰기
                              </button>
                            )}
                        </div>
                        {(own === leaf.turn ||
                          (!battle && !p.choices.length)) && (
                          <Composer {...p} dark />
                        )}
                        {p.receipt && (
                          <p
                            role="status"
                            className="rounded-lg bg-black/70 p-2 text-center text-sm text-white"
                          >
                            {p.receipt}
                          </p>
                        )}
                        {p.offer && (
                          <div className="rounded-lg bg-black/50 p-2 text-center text-sm text-white">
                            <p>
                              {p.offer.feature} · {p.offer.title}
                            </p>
                            {(p.offer.phase === "제안"
                              ? ["제안 수락", "제안 거절"]
                              : ["진행 포기"]
                            ).map((s) => (
                              <button
                                type="button"
                                key={s}
                                disabled={p.busy}
                                className="min-h-10 px-3"
                                onClick={() => p.onPass?.(s)}
                              >
                                {s}
                              </button>
                            ))}
                          </div>
                        )}
                        {p.standalone?.map((c) => (
                          <button
                            key={c}
                            disabled={p.busy}
                            className="mood-choice"
                            onClick={() => p.onPass?.(c, true)}
                          >
                            {c} · 무료
                          </button>
                        ))}
                        {p.agenda && (
                          <div className="px-2">
                            <button
                              type="button"
                              disabled={picked !== null}
                              className="mood-choice flex items-center justify-between gap-4 font-serif text-[calc(16px*var(--say,1))]"
                              onClick={(e) => unfold("day", e.currentTarget)}
                            >
                              <span>오늘 할 일 고르기</span>
                              <span className="shrink-0 font-sans text-[13px] text-[#D6C6D8]">
                                남은 시간{" "}
                                {p.agenda.timetable!.slots.length -
                                  p.agenda.timetable!.index}
                                칸
                              </span>
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
          {panel && (
            <DayPanel
              agenda={p.agenda!}
              over={story}
              busy={p.busy}
              onPick={(command) => {
                const free = p.agenda?.freeCommands?.includes(command);
                if (!free) fold();
                p.onPass?.(command, free ? true : undefined);
              }}
              onWeek={(from) => unfold("week", from)}
              onClose={fold}
            />
          )}
        </div>
      </div>
      <div
        inert={panel === "week"}
        className={
          "relative flex shrink-0 items-center justify-center font-serif text-[13px] " +
          (p.agenda ? "h-11" : "h-9")
        }
      >
        {looking && !panel ? (
          <button
            type="button"
            className="h-9 px-4 font-semibold text-[var(--high)]"
            onClick={back}
          >
            읽던 곳으로 ↓
          </button>
        ) : (
          <span aria-live="polite">
            {p.agenda ? (
              <button
                type="button"
                aria-expanded={!!panel}
                disabled={p.busy && !panel}
                className="flex min-h-11 max-w-[206px] items-center gap-1.5 px-2"
                onClick={(e) =>
                  panel ? fold() : unfold("day", e.currentTarget)
                }
              >
                <span className="truncate border-b border-(--pink) leading-[1.7]">
                  {p.day}
                </span>
                <Icon name="down" size={14} />
              </button>
            ) : (
              p.day
            )}
          </span>
        )}
        {p.busy && (
          <button
            type="button"
            className="absolute right-5 h-9 text-[13px]"
            onClick={p.onStop}
          >
            멈추기
          </button>
        )}
        {!p.busy && (end || panel) && p.price > 0 && !p.finish && (
          <span className="absolute right-7 text-[12px] opacity-80">
            {panel && "AI 응답 "}
            {p.price}크레딧
          </span>
        )}
      </div>
      {panel === "week" && <Week agenda={p.agenda!} onClose={fold} />}
    </div>
  );
}
