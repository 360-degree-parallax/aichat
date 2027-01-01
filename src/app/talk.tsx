"use client";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { call, explain, Failure, request, useImage } from "../lib/browser";
import type { Detail } from "../lib/rooms";
import {
  colors,
  rest,
  type Effect,
  type Motion,
  type Sound,
  type Spot,
} from "../lib/cue";
import { Moving, shake, type Move } from "./motion";
import { music, play } from "./sound";
import { usePref } from "./session";
import { blocks, stage, type Frame, type Look } from "../lib/script";
import { label, type Value } from "../lib/stats";
import { Icon } from "./studio/ui";

export type Shown = Frame & { turn: number };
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
  // Rooms with a written plot choose the model by themselves.
  tier?: string;
  progress?: {
    ended: boolean;
    story?: { ending?: string };
    world?: {
      day: number;
      timetable?: { title: string; choices: { command: string }[] };
      calendar?: { weekday: number };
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
          ...(now!.tier ? {} : { model: now!.model }),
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
        if (input.text) setText(input.text);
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
export function today(chat: Chat | null) {
  const now = chat?.progress?.world;
  if (!now?.timetable) return {};
  const weekday = now.calendar && "월화수목금토일"[now.calendar.weekday - 1];
  return {
    day:
      "DAY " +
      now.day +
      (weekday ? " (" + weekday + ")" : "") +
      " · " +
      now.timetable.title,
    passing: chat!.reader.turns.length
      ? now.timetable.choices.map((c) => c.command)
      : [],
  };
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
  // Ways to let time pass in a story that runs by the day.
  passing?: string[];
  onPass?: (command: string) => void;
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
type Scene = { cg: string | null; back: string | null; face: string | null };
export const shownIn = (s: Scene) => s.cg ?? s.face ?? s.back;
type Leaf = {
  turn: number;
  from: number;
  to: number;
  scene: Scene;
  lines: Shown[];
  // Where the picture stands, and whether it just came on.
  spot: Spot;
  motion?: Motion;
  first: boolean;
  move: Move | null;
  effects: Effect[];
  sounds: Sound[];
  music?: Sound | null;
};
const weigh = (l: Leaf) => l.lines.reduce((n, f) => n + f.text.length + 26, 0);
// A few lines to a page, and a new page whenever the picture changes.
export function split(frames: Shown[], answer: boolean) {
  const list: Leaf[] = [];
  let scene: Scene = { cg: null, back: null, face: null };
  let spot = rest;
  const motions: Record<string, Motion> = {};
  for (const [i, f] of frames.entries()) {
    const was = scene;
    let now = list.at(-1);
    // A full picture lasts for its own turn, then the speaker returns.
    if (now && now.turn !== f.turn && (was.face || was.back))
      scene = { ...scene, cg: null };
    if (f.background && f.background !== scene.back)
      scene = { cg: null, back: f.background, face: null };
    if (f.media) scene = { ...scene, cg: f.media };
    if (f.portrait) scene = { ...scene, face: f.portrait };
    const moved =
      scene.cg !== was.cg ||
      (!scene.cg &&
        (scene.back !== was.back || (was.face && scene.face !== was.face)));
    if (
      !now ||
      now.turn !== f.turn ||
      (moved && (now.lines.length || (f.media && now.scene.cg))) ||
      ((f.effects || f.sounds) && now.lines.length) ||
      (now.lines.length && weigh(now) + f.text.length > 190)
    )
      list.push(
        (now = {
          turn: f.turn,
          from: i,
          to: i,
          scene,
          lines: [],
          spot,
          motion: motions[shownIn(was) ?? ""],
          first: false,
          move: null,
          effects: [],
          sounds: [],
        }),
      );
    Object.assign(motions, f.motions);
    const id = shownIn(scene);
    if (id && id !== shownIn(was)) {
      now.motion = motions[id];
      now.first = true;
      now.move = null;
      now.spot = spot = now.motion?.to ?? rest;
    }
    for (const e of f.effects ?? [])
      if (e.kind === "move") {
        now.move = e;
        spot = e.to;
      } else now.effects.push(e);
    now.sounds.push(...(f.sounds ?? []));
    if (f.music !== undefined) now.music = f.music;
    now.to = i;
    now.scene = scene;
    if (!f.media) now.lines.push(f);
  }
  // The choices need room under the last words.
  const end = list.at(-1);
  if (answer && end && end.lines.length > 1 && weigh(end) > 60) {
    list.push({
      ...end,
      from: end.to,
      lines: end.lines.splice(-1),
      spot,
      first: false,
      move: null,
      effects: [],
      sounds: [],
    });
    end.to--;
  }
  return list;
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
// Screen commands and sounds of the page that just opened.
function useCues(
  leaf: Leaf | undefined,
  at: string,
  gains: Gain[],
  quiet?: boolean,
) {
  const page = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const [motion] = usePref<"on" | "off">("motion", "on");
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
  const latest = useRef({ leaf, loud, still });
  useEffect(() => {
    latest.current = { leaf, loud, still };
  });
  // Sounds may arrive a moment after the words, when an answer is saved.
  const cue = at + JSON.stringify([leaf?.effects, leaf?.sounds]);
  const opened = useRef("");
  useEffect(() => {
    const { leaf, loud, still } = latest.current;
    if (!leaf) return;
    if (opened.current && opened.current !== at) play("turn", loud);
    opened.current = at;
    for (const s of leaf.sounds) play(s, loud);
    if (still || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const running = leaf.effects.map((e) => {
      if (e.kind === "shake") return shake(page.current!, e);
      const dark = e.kind === "dark";
      veil.current!.style.background =
        e.kind === "flash" ? colors[e.color] : "#000";
      return veil.current!.animate(
        dark
          ? [{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }]
          : [{ opacity: 0.9 }, { opacity: 0 }],
        {
          duration: (e.kind === "move" ? 0 : e.seconds) * 1000,
          easing: "ease-out",
        },
      );
    });
    return () => running.forEach((a) => a.cancel());
  }, [at, cue]);
  useEffect(() => {
    if (!gains.length) return;
    const g = gains[0];
    play(
      Number(g.meter.value) < Number(g.from) ? "down" : "up",
      latest.current.loud,
    );
  }, [gains]);
  return { page, veil, still, chime: () => play("pick", loud) };
}
// One picture: the moment itself, or else the speaker, in its own colours.
function Scenery({
  leaf,
  gains,
  still,
}: {
  leaf: Leaf;
  gains: Gain[];
  still: boolean;
}) {
  const { scene } = leaf;
  const face = scene.cg ? null : scene.face;
  const id = shownIn(scene);
  const url = useImage(id);
  return (
    // It gives way when the choices need the room.
    <div className="relative -mt-[64px] min-h-[36%] flex-[0_1_54%]">
      {url && (
        <div
          key={id}
          aria-hidden
          className={
            "mood-cut absolute inset-0 overflow-hidden" +
            (face ? " mood-plain" : "")
          }
        >
          <Moving
            motion={leaf.motion}
            spot={leaf.spot}
            first={leaf.first}
            move={leaf.move}
            still={still}
          >
            <Picture url={url} face={!!face} />
          </Moving>
        </div>
      )}
      <Gains gains={gains} />
    </div>
  );
}
// The talk is a small book: a picture on top, a few lines under it, turned by a tap.
export function Book(p: Common) {
  const { setAt } = p;
  const answer = !p.busy;
  const list = useMemo(() => split(p.frames, answer), [p.frames, answer]);
  const [own, setOwn] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const from = useRef<number | null>(null);
  const swiped = useRef(false);
  const last = Math.max(0, list.length - 1);
  const now = Math.max(
    0,
    list.findLastIndex((l) => l.from <= p.pos),
  );
  const leaf = list[now];
  const end = now === last;
  // The next picture is fetched early, so it turns together with its words.
  const next = list[now + 1];
  useImage(next && shownIn(next.scene));
  const to = (i: number) => {
    const next = list[Math.min(last, Math.max(0, i))];
    if (next) setAt(next.to);
  };
  const { page, veil, still, chime } = useCues(
    leaf,
    leaf ? leaf.turn + "." + now : "",
    p.gains,
    p.quiet,
  );
  const [picked, setPicked] = useState<number | null>(null);
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(waiting.current), []);
  // The chosen line lights up before the story answers it.
  const pick = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    chime();
    waiting.current = setTimeout(() => {
      setPicked(null);
      p.onChoice(i);
    }, 550);
  };
  const say = "font-serif text-[calc(17px*var(--say,1))] ";
  return (
    <div
      ref={page}
      className="mood-paper absolute inset-0 mx-auto flex max-w-[430px] flex-col pb-[var(--dock)]"
    >
      <div
        ref={veil}
        aria-hidden
        className="pointer-events-none absolute inset-0 z-20 opacity-0"
      />
      <div className="relative z-10 px-3 pt-2.5">
        <Top {...p} />
        <Gauges
          meters={p.meters}
          speaker={leaf?.lines.findLast((f) => f.portrait)?.speaker}
          gains={p.gains}
          open={open}
          setOpen={setOpen}
        />
      </div>
      <div
        role="group"
        aria-label="본문. 왼쪽과 오른쪽 화살표로 넘겨요"
        tabIndex={0}
        className="st-strip -mt-[54px] flex min-h-0 flex-1 touch-pan-y flex-col overflow-y-auto pt-[64px] outline-offset-[-3px]"
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "ArrowRight") to(now + 1);
          if (e.key === "ArrowLeft") to(now - 1);
        }}
        onPointerDown={(e) => {
          from.current = e.clientX;
          swiped.current = false;
        }}
        onPointerUp={(e) => {
          const move = e.clientX - (from.current ?? e.clientX);
          from.current = null;
          if (Math.abs(move) < 40) return;
          swiped.current = true;
          to(now + (move < 0 ? 1 : -1));
        }}
        onPointerCancel={() => (from.current = null)}
        onClick={(e) => {
          if (
            swiped.current ||
            (e.target as Element).closest("button,a,textarea")
          )
            return;
          if (open) return setOpen(false);
          const b = e.currentTarget.getBoundingClientRect();
          to(now + (e.clientX - b.left < b.width / 3 ? -1 : 1));
        }}
      >
        {leaf && (
          <Scenery leaf={leaf} gains={open ? [] : p.gains} still={still} />
        )}
        {!leaf ? (
          <p className="p-6 font-serif">{p.empty}</p>
        ) : (
          <div
            key={leaf.turn + "." + now}
            className="flex shrink-0 grow flex-col"
            aria-live="polite"
          >
            <div
              className={
                "mood-ink flex flex-col gap-[18px] px-7 leading-[1.85] " +
                say +
                "pt-4"
              }
            >
              {leaf.lines.map((f, i) => (
                <p
                  key={i}
                  style={{ "--i": i } as CSSProperties}
                  className={
                    f.kind === "player"
                      ? "text-[var(--high)]"
                      : f.kind === "monologue"
                        ? "italic opacity-85"
                        : ""
                  }
                >
                  {f.speaker &&
                    f.kind !== "player" &&
                    f.speaker !== leaf.lines[i - 1]?.speaker && (
                      <span className="block font-[family-name:var(--hand)] text-[15px] leading-[1.7] text-[var(--high)]">
                        {f.speaker}
                      </span>
                    )}
                  {f.kind === "player"
                    ? "— " + f.text
                    : f.kind === "dialogue"
                      ? "“" + f.text.replace(/^["“]|["”]$/g, "") + "”"
                      : f.text}
                </p>
              ))}
              {end && p.busy && (
                <p role="status" className="animate-pulse opacity-80">
                  다음 장을 쓰고 있어요
                </p>
              )}
            </div>
            {end && answer && (
              <div className="mt-auto flex flex-col gap-2.5 px-5 pt-6">
                {p.finish ?? (
                  <>
                    {p.choices.map((c, i) => (
                      <button
                        key={c}
                        type="button"
                        style={{ "--i": i } as CSSProperties}
                        data-picked={picked === null ? undefined : picked === i}
                        onClick={() => pick(i)}
                        className={"mood-choice " + say}
                      >
                        {c}
                      </button>
                    ))}
                    {own === leaf.turn || !p.choices.length ? (
                      <Composer {...p} dark />
                    ) : (
                      <button
                        type="button"
                        disabled={picked !== null}
                        className="mx-auto flex min-h-11 items-center gap-2 px-4 font-serif text-[15px] text-[var(--high)]"
                        onClick={() => setOwn(leaf.turn)}
                      >
                        <Icon name="pen" size={14} />
                        직접 쓰기
                      </button>
                    )}
                    {!!p.passing?.length && (
                      <div
                        role="group"
                        aria-label="시간 보내기"
                        className="flex flex-wrap justify-center gap-x-1 border-t border-white/15 pt-1.5"
                      >
                        {p.passing.map((c) => (
                          <button
                            key={c}
                            type="button"
                            disabled={picked !== null}
                            className="min-h-11 px-2.5 text-[13px] text-white/75 hover:text-white"
                            onClick={() => p.onPass?.(c)}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="relative flex h-9 shrink-0 items-center justify-center font-serif text-[14px]">
        <span aria-live="polite" className={p.day ? "text-[13px]" : ""}>
          {p.day ?? "- " + (now + 1) + " -"}
        </span>
        {p.busy && (
          <button
            type="button"
            className="absolute right-5 h-9 text-[13px]"
            onClick={p.onStop}
          >
            멈추기
          </button>
        )}
        {!p.busy && end && p.price > 0 && !p.finish && (
          <span className="absolute right-7 text-[12px] opacity-80">
            {p.price}크레딧
          </span>
        )}
      </div>
    </div>
  );
}
