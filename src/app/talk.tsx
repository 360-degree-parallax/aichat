"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { call, explain, Failure, request, useImage } from "../lib/browser";
import type { Detail } from "../lib/rooms";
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
export type Chat = {
  model: string;
  turnPrice: number;
  regeneratePrice: number | null;
  trial: boolean;
  prices: { id: string; name: string; price: number }[];
  room: {
    id: string;
    head: string | null;
    title: string;
    pinned: string;
    summary_every: number;
    opening: {
      workId: string;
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
  return { expressions: [], scenes: [], cast: [...cast.values()] };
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
  const [flash, setFlash] = useState("");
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
      ...stage(blocks(whole), seen, place).map((f) => ({ ...f, turn })),
    ];
  }, [live, settled, chat, seen]);
  const last = Math.max(0, frames.length - 1);
  const pos = Math.min(spot, last);
  const frame = frames[pos];
  const ended = pos >= last;
  // Leave the player's own line as soon as the answer has something to show.
  if (live && frame?.kind === "player" && pos < last && spot !== pos + 1)
    setAt(pos + 1);
  useEffect(() => {
    if (!auto || ended) return;
    const t = setTimeout(
      () => setAt(pos + 1),
      1200 + (frame?.text.length ?? 0) * 60,
    );
    return () => clearTimeout(t);
  }, [auto, ended, pos, frame]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(""), 3500);
    return () => clearTimeout(t);
  }, [flash]);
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
      if (next.play.announce && next.play.changes.length)
        setFlash(
          next.play.changes
            .map((c) => {
              const s = next.play.stats.find((s) => s.id === c.id);
              if (!s) return "";
              const n = Number(c.to) - Number(c.from ?? 0);
              return (
                label(s) +
                " " +
                (s.type === "number" ? (n > 0 ? "+" : "") + n : c.to)
              );
            })
            .filter(Boolean)
            .join(" · "),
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
    flash,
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
export type Common = {
  frames: Shown[];
  pos: number;
  ended: boolean;
  busy: boolean;
  title: string;
  sub?: string;
  meters: Meter[];
  choices: string[];
  flash: string;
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
};
export function Composer({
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
        className="my-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#C42C6B] text-white disabled:opacity-60"
      >
        <Icon name={busy ? "x" : "send"} size={18} />
      </button>
    </div>
  );
}
// The pinned row shows one meter per stat: the speaker's own, when there is one.
export function Meters({
  meters,
  speaker,
  dark,
}: {
  meters: Meter[];
  speaker?: string | null;
  dark?: boolean;
}) {
  const keys = [
    ...new Set(
      meters
        .filter((m) => m.visible && m.pinned >= 0 && m.type !== "time")
        .sort((a, b) => a.pinned - b.pinned)
        .map((m) => m.id.split(":")[0]),
    ),
  ];
  if (!keys.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {keys.map((key) => {
        const all = meters.filter((m) => m.id.split(":")[0] === key);
        const m = all.find((m) => m.who === speaker) ?? all[0];
        const full =
          m.type === "number" && m.min !== null && m.max !== null
            ? ((Number(m.value ?? m.min) - m.min) / (m.max - m.min)) * 100
            : null;
        return (
          <div
            key={key}
            className={
              "max-w-full rounded-lg px-2.5 py-1.5 text-[12px] " +
              (m.lead ? "min-w-[150px] " : "") +
              (dark ? "bg-[#0A080E]/70 text-white" : "bg-[#F4F4F5]")
            }
          >
            <div className="flex justify-between gap-3">
              <span className="truncate">{label(m)}</span>
              <b className="truncate">
                {m.value === null ? "–" : m.value + m.unit}
              </b>
            </div>
            {full !== null && (
              <div
                className={
                  "mt-1 h-1 overflow-hidden rounded-full " +
                  (dark ? "bg-white/30" : "bg-[#D4D4D8]")
                }
              >
                <div
                  className={
                    dark ? "h-full bg-[#F06AA0]" : "h-full bg-[#DC397D]"
                  }
                  style={{ width: full + "%" }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
export function Top({
  title,
  sub,
  onExit,
  exitLabel = "편집으로",
  tools,
  dark,
}: Common & { dark?: boolean }) {
  return (
    <div className="flex h-9 min-w-0 items-center gap-2.5">
      {onExit && (
        <button
          type="button"
          aria-label={exitLabel}
          className="pointer-events-auto"
          onClick={onExit}
        >
          <Icon name="left" size={24} />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-bold leading-[1.3]">
          {title}
        </div>
        <div
          className={
            "truncate text-[12px] leading-[1.3] " +
            (dark ? "text-[#D4D4D8]" : "text-[#71717A]")
          }
        >
          {sub}
        </div>
      </div>
      {tools && (
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          {tools}
        </div>
      )}
    </div>
  );
}
export function Visual(
  p: Common & {
    solo: boolean;
    auto: boolean;
    setAuto: (on: boolean) => void;
    advance: () => void;
    onPast: () => void;
  },
) {
  const { frames, pos, ended, busy, choices, solo } = p;
  const frame = frames[pos];
  // Everyone who has spoken since the background last changed stays on stage.
  const people = useMemo(() => {
    const list: { name: string; portrait: string }[] = [];
    for (let i = pos; i >= 0 && list.length < (solo ? 1 : 3); i--) {
      const f = frames[i];
      if (f.background !== frame.background) break;
      if (f.portrait && !list.some((x) => x.name === f.speaker))
        list.push({ name: f.speaker!, portrait: f.portrait });
    }
    return solo ? list : list.sort((a, b) => (a.name < b.name ? -1 : 1));
  }, [frames, pos, solo, frame?.background]);
  const talk =
    frame?.kind === "dialogue" ||
    frame?.kind === "monologue" ||
    frame?.kind === "player";
  return (
    <div className="absolute inset-0 overflow-clip bg-[#18181B] text-white">
      <Image
        id={frame?.background}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
      />
      {frame?.media ? (
        <Image
          id={frame.media}
          alt={frame.text}
          className="absolute inset-0 h-full w-full object-contain"
        />
      ) : solo ? (
        people[0] && (
          <Image
            id={people[0].portrait}
            alt={people[0].name}
            className="absolute -left-[19%] top-[16.5%] w-[138%] max-w-none @3xl:left-1/2 @3xl:top-[7.5%] @3xl:w-[min(630px,80cqh)] @3xl:-translate-x-1/2"
          />
        )
      ) : (
        people.map((x, i) => (
          <Image
            key={x.name}
            id={x.portrait}
            alt={x.name}
            className={
              "absolute top-[26%] w-[86%] max-w-none -translate-x-1/2 transition-[filter] @3xl:top-[10%] @3xl:w-[min(560px,44%)] " +
              (talk && x.name !== frame.speaker ? "brightness-50" : "")
            }
            style={{ left: ((i + 1) / (people.length + 1)) * 100 + "%" }}
          />
        ))
      )}
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(10,8,20,.6),rgba(10,8,20,0)_16%),linear-gradient(to_bottom,rgba(10,8,20,0)_36%,rgba(10,8,20,.8)_64%,rgba(10,8,20,.95))]" />
      {!ended && (
        <button
          type="button"
          aria-label="다음"
          className="absolute inset-0 outline-offset-[-3px]!"
          onClick={p.advance}
        />
      )}
      <div className="pointer-events-none absolute inset-x-4 top-3.5 flex flex-col gap-2 @3xl:inset-x-6">
        <div className={p.tools ? "" : "self-start"}>
          <Top {...p} dark />
        </div>
        <Meters
          meters={p.meters}
          speaker={talk ? frame.speaker : people[0]?.name}
          dark
        />
        {p.flash && (
          <div
            role="status"
            className="st-fade self-start rounded-lg bg-[#FCE7F0] px-2.5 py-1.5 text-[13px] font-bold text-[#9D1F54]"
          >
            {p.flash}
          </div>
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-4 bottom-4 mx-auto flex max-w-[640px] flex-col gap-3.5 @3xl:bottom-6">
        <div
          className="st-scroll max-h-[38cqh] overflow-y-auto"
          aria-live="polite"
        >
          {frame ? (
            !frame.media && (
              <>
                {talk && (
                  <div className="text-[15px] font-bold text-[#FCE7F0]">
                    {frame.speaker}
                  </div>
                )}
                <div
                  className={
                    "text-[calc(20px*var(--say,1))] font-semibold leading-[1.5] @3xl:text-[calc(22px*var(--say,1))] " +
                    (frame.kind === "monologue" ? "text-[#E4E4E7]" : "")
                  }
                >
                  {frame.kind === "monologue"
                    ? "(" + frame.text + ")"
                    : frame.text}
                </div>
              </>
            )
          ) : (
            <p className="text-[16px]">{p.empty}</p>
          )}
        </div>
        {ended && choices.length > 0 && (
          <div className="pointer-events-auto flex flex-col gap-2">
            {choices.map((c, i) => (
              <button
                key={c}
                type="button"
                onClick={() => p.onChoice(i)}
                className="min-h-12 rounded-xl border border-white/40 bg-[#141022]/80 px-4 py-2 text-left text-[15px] font-semibold hover:bg-[#2B2440] @3xl:min-h-11"
              >
                {c}
              </button>
            ))}
          </div>
        )}
        {ended && frame && (
          <div className="pointer-events-auto">
            <Composer {...p} dark />
          </div>
        )}
        <div className="pointer-events-auto flex items-center justify-between border-t border-white/25 pt-3 text-[13px] text-[#D4D4D8]">
          <div className="flex gap-4">
            <button
              type="button"
              className="flex items-center gap-1"
              onClick={p.onPast}
            >
              <Icon name="book" />
              지난 대화
            </button>
            <button
              type="button"
              aria-pressed={p.auto}
              className={
                "flex items-center gap-1 " +
                (p.auto ? "font-bold text-white" : "")
              }
              onClick={() => p.setAuto(!p.auto)}
            >
              <Icon name={p.auto ? "pause" : "play"} size={14} />
              자동
            </button>
          </div>
          <span>
            {!ended
              ? "눌러서 다음"
              : busy
                ? "대답을 쓰고 있어요"
                : p.price
                  ? "대답 " + p.price + "크레딧"
                  : ""}
          </span>
        </div>
      </div>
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
    <div className="flex flex-col gap-[18px] text-[calc(17px*var(--say,1))] leading-[1.8]">
      {frames.map((f, i) => (
        <div key={i}>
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
export function Novel(p: Common) {
  const box = useRef<HTMLDivElement>(null);
  const count = p.frames.length;
  const first = useRef(true);
  const follow = useRef(false);
  useEffect(() => {
    // Opening a prologue starts at its top. Later turns follow the newest line.
    if (first.current) {
      first.current = false;
      if (p.frames.at(-1)?.turn === -1) return;
    }
    if (p.frames.at(-1)?.turn !== -1) {
      follow.current = true;
      box.current?.scrollTo({ top: box.current.scrollHeight });
    }
  }, [count, p.frames]);
  // Pictures and choices change the height later, so the end stays in view.
  useEffect(() => {
    const size = new ResizeObserver(() => {
      if (follow.current)
        box.current?.scrollTo({ top: box.current.scrollHeight });
    });
    size.observe(box.current!);
    size.observe(box.current!.firstElementChild!);
    return () => size.disconnect();
  }, []);
  return (
    <div className="absolute inset-0 flex flex-col bg-white">
      <div className="flex flex-col gap-2 px-4 py-3.5 @3xl:px-6">
        <Top {...p} />
        <Meters meters={p.meters} />
        {p.flash && (
          <div
            role="status"
            className="st-fade self-start rounded-lg bg-[#FCE7F0] px-2.5 py-1.5 text-[13px] font-bold text-[#9D1F54]"
          >
            {p.flash}
          </div>
        )}
      </div>
      <div
        ref={box}
        className="st-scroll min-h-0 flex-1 overflow-y-auto"
        onWheel={() => (follow.current = false)}
        onTouchMove={() => (follow.current = false)}
        onKeyDown={() => (follow.current = false)}
      >
        <div className="mx-auto max-w-[640px] px-4 pb-6">
          {count ? <Lines frames={p.frames} images /> : <p>{p.empty}</p>}
        </div>
      </div>
      {count > 0 && (
        <div className="mx-auto flex w-full max-w-[640px] flex-col gap-2 px-4 pb-4 pt-2">
          {p.choices.map((c, i) => (
            <button
              key={c}
              type="button"
              onClick={() => p.onChoice(i)}
              className="min-h-12 rounded-xl border border-[#E4E4E7] px-4 py-2 text-left text-[15px] font-semibold hover:bg-[#F8F8FA]"
            >
              {c}
            </button>
          ))}
          <Composer {...p} />
          {p.price > 0 && (
            <p className="text-right text-[12px] text-[#71717A]">
              대답 {p.price}크레딧
            </p>
          )}
        </div>
      )}
    </div>
  );
}
