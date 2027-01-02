"use client";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { option } from "../lib/options";
import { outcomes, type Check, type Fate } from "../lib/fate";
import { FateCard, type Draw } from "./fate";
import { call, explain, Failure, request, useImage } from "../lib/browser";
import type { News, stand } from "../lib/errands";
import type { Detail } from "../lib/rooms";
import { colors, type Moment, type Spot, habit } from "../lib/cue";
import {
  arrivals,
  split,
  type Leaf,
  type Person,
  type Shown,
} from "../lib/scene";
import { Moving, placed, shake, Swaying } from "./motion";
import { buzz, moment } from "./moment";
import { music, play } from "./sound";
import { usePref } from "./session";
import { blocks, stage, type Frame, type Look } from "../lib/script";
import { label, type Value } from "../lib/stats";
import { Icon } from "./studio/ui";
import { DayPanel, Week, type Agenda } from "./day";
import { Training, type School } from "./training";
import type { Scenery } from "../lib/scenery";
import Link from "next/link";
import { Face } from "./backdrop";
import { Price } from "./coin";
import { BagPanel, GiftNotes, type Bag } from "./bag";
import {
  dealt,
  ended as settle,
  Arena,
  Foes,
  Moves,
  Ours,
  usePlayback,
  type Ending,
  type Fight,
} from "./fight";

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
  // Bad news when it rises.
  bad?: boolean;
  // The folder it is kept in.
  group?: string;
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
    };
    art?: Scenery;
    endings?: Ending[];
    papers?: (News & { turn: number })[];
    ties?: ReturnType<typeof stand>[];
    lessons?: {
      turn: number;
      stat: string;
      result: "success" | "critical" | "failure";
      before: number;
      after: number;
      opened?: string[];
    }[];
    grounds?: Record<string, string>;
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
    faces?: { name: string; expressions: Look["expressions"] }[];
    turns: { turnId: string; frames: Frame[]; fate?: Fate }[];
    choices: string[];
    checks?: (Check | null)[];
  };
  play: {
    view: "vn" | "novel";
    stage: "group" | "solo";
    announce: boolean;
    judged?: boolean;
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
function lookFrom(
  frames: Frame[],
  faces: { name: string; expressions: Look["expressions"] }[] = [],
): Look {
  const cast = new Map<string, NonNullable<Look["cast"]>[number]>();
  for (const f of frames) {
    if (!f.portrait || !f.speaker) continue;
    const c = cast.get(f.speaker) ?? {
      name: f.speaker,
      expressions: faces.find((x) => x.name === f.speaker)?.expressions ?? [],
    };
    c.portrait = f.portrait;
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
  // The cards of an uncertain choice, until the reader has seen them.
  const [card, setCard] = useState<Draw | null>(null);
  const drawn = useCallback(() => setCard(null), []);
  const [fate, setFate] = useState<Fate | null>(null);
  const [error, setError] = useState("");
  const [gains, setGains] = useState<Gain[]>([]);
  const notes = useMemo(
    () => tellings(chat, announce ?? chat?.play.announce ?? false),
    [chat, announce],
  );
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
  const seen = useMemo(
    () => look ?? lookFrom(settled, chat?.reader.faces),
    [look, settled, chat],
  );
  const frames = useMemo<Shown[]>(() => {
    if (!live) return settled;
    const turn = chat?.reader.turns.length ?? 0;
    const place = settled.at(-1)?.background ?? seen.background ?? null;
    // Only whole lines are safe to read while an answer is still arriving.
    const whole = live.answer
      .slice(0, live.answer.lastIndexOf("\n") + 1)
      .split("\n")
      .filter((s) => !option(s))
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
  // Leave the player's own line as soon as the answer has something to show.
  if (
    live &&
    !card &&
    frame?.kind === "player" &&
    pos < last &&
    spot !== pos + 1
  )
    setAt(pos + 1);
  useEffect(() => {
    if (!gains.length) return;
    const t = setTimeout(() => setGains([]), 4800);
    return () => clearTimeout(t);
  }, [gains]);
  const tell = (e: unknown) => setError(describe(e));
  function clear() {
    abort.current?.abort();
    setCard(null);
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
        setError(
          "잔액이 변동됐어요. 엠버와 플레어를 확인한 뒤 다시 보내 주세요.",
        );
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
      const asked =
        input.choice !== undefined && now!.reader.checks?.[input.choice];
      setFate(null);
      setLive({ said, answer: "" });
      setCard(asked ? { said } : null);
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
      const told = response.headers.get("X-Fate");
      const fell: Fate | null = told && JSON.parse(decodeURIComponent(told));
      setFate(fell);
      setCard((c) => c && { ...c, fate: fell });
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
      setCard(null);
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
            "답변을 불러오지 못해 엠버를 쓰지 않았어요. 다시 시도해 주세요.",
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
    notes,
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
    card,
    drawn,
    checks: busy ? undefined : chat?.reader.checks,
    fates: [
      ...(chat?.reader.turns.map((t) => t.fate) ?? []),
      ...(live && fate ? [fate] : []),
    ],
  };
}
// What each answer changed, told in a line of its own after the words.
function tellings(chat: Chat | null, values: boolean) {
  const notes: Record<number, string[]> = {};
  const add = (turn: number, line: string) => (notes[turn] ??= []).push(line);
  for (const e of chat?.progress?.endings ?? [])
    add(
      e.turn,
      settle(e, chat!.progress!.world?.inventory?.currency).join(" · "),
    );
  const money = chat?.progress?.world?.inventory?.currency ?? "골드";
  const words = {
    step: "의뢰 진행",
    complete: "의뢰 완료",
    fail: "의뢰 기한 지남",
    drop: "의뢰 포기",
  };
  for (const n of chat?.progress?.papers ?? [])
    add(
      n.turn,
      [
        words[n.status],
        n.id,
        ...(n.gold ? [money + " +" + n.gold.toLocaleString("ko")] : []),
        ...(n.item ? [n.item + " " + n.count + "개"] : []),
      ].join(" · "),
    );
  for (const l of chat?.progress?.lessons ?? []) {
    const by = l.after - l.before;
    add(
      l.turn,
      [
        l.stat + (by ? " +" + by : ""),
        ...(l.result === "critical" ? ["크게 성공"] : []),
        ...(l.result === "failure" ? ["훈련 실패"] : []),
        ...(l.opened ?? []),
      ].join(" · "),
    );
  }
  if (!chat || !values) return notes;
  // Pay that was told above is not told twice.
  const paid = new Set([
    ...(chat.progress?.papers ?? []).flatMap((n) => (n.gold ? [n.turn] : [])),
    ...(chat.progress?.endings ?? []).flatMap((e) =>
      e.reward?.gold ? [e.turn] : [],
    ),
  ]);
  const put = new Map(chat.play.stats.map((s) => [s.id, s]));
  const rank = (id: string) => (put.get(id)!.pinned + 99) % 99;
  for (const { turn, moves } of chat.play.history) {
    const shown = moves.filter(
      (m) =>
        put.get(m.id)?.visible &&
        // Told with the card already.
        chat.reader.turns[turn - 1]?.fate?.id !== m.id &&
        m.from !== m.to &&
        !(put.get(m.id)!.name === money && paid.has(turn - 1)),
    );
    const told = shown
      .sort((a, b) => rank(a.id) - rank(b.id))
      .slice(0, 3)
      .map((m) => {
        const s = put.get(m.id)!;
        const who = s.who?.split(" ")[0];
        const name = (who ? who + " " : "") + s.name;
        if (s.type !== "number") return { name, by: "" };
        const by = Number(m.to) - Number(m.from ?? 0);
        return {
          name,
          up: by > 0,
          by: (by > 0 ? "+" : "−") + Math.abs(by).toLocaleString("ko"),
        };
      });
    if (!told.length) continue;
    add(turn - 1, told.map((x) => x.name + " " + (x.by || "변동")).join(" · "));
  }
  return notes;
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
  const art = chat?.progress?.art;
  // Things change hands between two answers, so the first must have come.
  const bag =
    chat?.reader.turns.length && !chat.progress?.ended && !fight?.active
      ? now.inventory?.deals && now.inventory
      : undefined;
  const offer = chat?.progress?.ended ? undefined : chat?.progress?.offer;
  const school =
    now.growth?.lessons?.length &&
    chat?.reader.turns.length &&
    !chat.progress?.ended &&
    !fight?.active
      ? (now.growth as School)
      : undefined;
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
      art,
      fight,
      bag,
      school,
      bars,
      receipt,
      offer,
      standalone:
        chat?.reader.turns.length && !chat.progress?.ended && !fight?.active
          ? now.freeCommands?.filter(
              (c) =>
                !now.inventory?.deals?.some((d) => d.command === c) &&
                !now.errands?.some((e) => e.command === c),
            )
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
    return { art, day, bars, fight, receipt };
  // A fight stops the clock, so only its own moves are offered.
  return now.challenge?.active
    ? { art, day, bars, fight }
    : { art, day, bars, fight, receipt, offer, bag, school, agenda: now };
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
  bag?: Bag;
  school?: School;
  art?: Scenery;
  // A fight stands between the picture and the words, while the day waits.
  fight?: Fight;
  receipt?: string;
  offer?: { title: string; phase: string; feature: string };
  onPass?: (command: string, free?: true) => void;
  // The jobs in the notebook, and the way there.
  jobs?: { list: NonNullable<Agenda["errands"]>; href: string };
  // What a choice asks for, the cards being turned, and how each turn went.
  checks?: (Check | null)[];
  // Every choice says its odds. One with nothing to weigh cannot fail.
  judged?: boolean;
  card?: Draw | null;
  drawn?: () => void;
  fates?: (Fate | undefined)[];
  gains: Gain[];
  // What each turn changed, by turn.
  notes?: Record<number, string[]>;
  // The studio preview stays silent until it is really played.
  quiet?: boolean;
  // Lines follow one another by themselves.
  auto?: boolean;
  // How fast the words come. 1 is the usual.
  pace?: number;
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
          busy ? "멈추기" : "보내기" + (price ? ", 엠버 " + price + "개" : "")
        }
        title={busy ? "멈추기" : price ? "엠버 " + price + "개" : "보내기"}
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
  // A range as wide as a purse would always look empty.
  m.type === "number" &&
  m.min !== null &&
  m.max !== null &&
  m.max - m.min <= 10000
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
// A few numbers in the title row. A tap shows all of them.
function Gauges({
  meters,
  speaker,
  open,
  setOpen,
  gains,
  art,
}: {
  gains: Gain[];
  art?: Scenery;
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
  // What is not on top is kept per person: who they are, and how they stand.
  const others = meters.filter(
    (m) => m.visible && m.pinned < 0 && m.who && m.type === "number" && m.value,
  );
  // The reader's own, by folder. Those on top stay above unless kept in one.
  const own = meters.filter(
    (m) =>
      m.visible && !m.who && (m.group || (m.pinned < 0 && m.type === "number")),
  );
  const folders = [...new Set(own.map((m) => m.group ?? ""))].sort(
    (a, b) => +!!a - +!!b,
  );
  const people = [...new Set(others.map((m) => m.who!))].sort(
    (a, b) => +(b === speaker) - +(a === speaker),
  );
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
          className={
            "block h-full rounded-full transition-[width] duration-1000 " +
            (m.bad
              ? "bg-[linear-gradient(90deg,#8E2C4E,#FF4D5E)]"
              : "bg-[linear-gradient(90deg,#FF5C93,#B45CF0)]")
          }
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
        className="mood-glass flex h-11 max-w-full items-center gap-3.5 rounded-full px-4"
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
              <b
                className={
                  "text-[15px] tabular-nums " +
                  (m.type === "number" ? "shrink-0" : "truncate")
                }
              >
                {m.type === "number" && m.value !== null ? (
                  <Tick value={Number(m.value)} />
                ) : (
                  show(m)
                )}
                {m.unit.length === 1 && (
                  <small className="ml-px text-[11px] font-normal">
                    {m.unit}
                  </small>
                )}
              </b>
            </span>
            {bar(m, "")}
          </span>
        ))}
      </button>
      {open && (
        <div className="st-fade st-strip absolute -inset-x-9 top-[54px] flex max-h-[62cqh] flex-col gap-3.5 overflow-y-auto rounded-2xl border border-white/15 bg-[#17141D] p-5">
          {all
            .filter((m) => m.who || !m.group)
            .map((m) => (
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
          {folders.map((name) => (
            <section
              key={name}
              aria-label={name || undefined}
              className={
                "flex flex-col gap-2.5 border-white/10 " +
                (name ? "border-t pt-3.5" : "")
              }
            >
              {name && (
                <h3 className="font-serif text-[15px] font-bold">{name}</h3>
              )}
              <div className="grid grid-cols-2 gap-x-5 gap-y-3">
                {own
                  .filter((m) => (m.group ?? "") === name)
                  .map((m) => (
                    <div
                      key={m.id}
                      className={
                        "flex min-w-0 flex-col gap-1.5 text-[14px] " +
                        (m.type === "number" ? "" : "col-span-2")
                      }
                    >
                      <span className="flex justify-between gap-2">
                        <span className="min-w-0 truncate text-white/80">
                          {m.name}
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
            </section>
          ))}
          {people.map((who) => (
            <div
              key={who}
              className="flex items-center gap-3 border-t border-white/10 pt-3.5 text-[14px]"
            >
              <Face id={art?.people[who]} />
              <span className="min-w-0 flex-1">
                <b className="block truncate">{who}</b>
                <span className="block text-[13px] text-white/80">
                  {others
                    .filter((m) => m.who === who)
                    .map((m) => m.name + " " + show(m) + m.unit)
                    .join(" · ")}
                </span>
              </span>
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
// Someone cut out stands lower, so their hair clears the row of buttons.
export const Picture = ({ url, face }: { url: string; face?: boolean }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img
    src={url}
    alt=""
    draggable={false}
    className={
      "absolute inset-0 h-full w-full max-w-none object-cover " +
      (face ? "top-[50px]! object-[50%_0%]" : "st-fade object-[50%_12%]")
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
export const Letters = ({
  text,
  n = Infinity,
}: {
  text: string;
  n?: number;
}) => (
  <>
    <span className="sr-only">{text}</span>
    <span aria-hidden>
      {[...text].map((c, i) => (
        <span
          key={i}
          data-letter
          className={"relative" + (i < n ? "" : " invisible")}
        >
          {c}
        </span>
      ))}
    </span>
  </>
);
// A line as it is being told. The rest already holds its place, so no word
// moves to another row on the way.
function Telling({
  text,
  pace,
  telling,
  letters,
  onTold,
}: {
  text: string;
  pace: number;
  telling: boolean;
  letters: boolean;
  onTold: () => void;
}) {
  const all = useMemo(() => [...text], [text]);
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!telling) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onTold();
      return;
    }
    const from = performance.now();
    const t = setInterval(() => {
      const n = Math.floor(((performance.now() - from) * pace) / 45);
      setCount(n);
      if (n >= all.length) {
        clearInterval(t);
        onTold();
      }
    }, 30);
    return () => clearInterval(t);
  }, [telling, pace, all.length, onTold]);
  const n = telling ? count : all.length;
  if (letters) return <Letters text={text} n={n} />;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {all.slice(0, n).join("")}
        {n < all.length && (
          <span className="invisible">{all.slice(n).join("")}</span>
        )}
      </span>
    </>
  );
}
// What is said and what is done in a choice, each on its own line.
const voiced = (c: string) =>
  c
    .split(/(["“][^"”]+["”])/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((text) => ({ text, said: /^["“]/.test(text) }));
// Only a gamble is lit. What cannot fail says so quietly, after its words.
function Odds({ check }: { check: Check }) {
  return (
    <span className="flex w-11 shrink-0 flex-col items-center gap-1 font-sans">
      <span
        className="mood-odds"
        style={{ "--odds": check.chance + "%" } as CSSProperties}
      >
        <span className="sr-only">성공률 </span>
        <b>{check.chance}%</b>
      </span>
      <span className="whitespace-nowrap text-[13px] leading-none text-[#E6D6E8]">
        {check.ability}
      </span>
    </span>
  );
}
// Screen commands and sounds of the page that just opened.
function useCues(
  leaf: Leaf | undefined,
  track: Leaf["music"],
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
    const less = Number(g.meter.value) < Number(g.from);
    play(less === !g.meter.bad ? "down" : "up", latest.current.loud);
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
    // The fuller rules land blow by blow, as the stage plays them.
    if (before === undefined || !now?.log?.length || now.beats) return;
    const ours = now.units!.filter((u) => !u.enemy);
    const hurt = ours.some((u) => dealt(now, u.id).sum < 0);
    const weak = now.units!.some((u) => u.enemy && dealt(now, u.id).weak);
    const hit = now.units!.some((u) => dealt(now, u.id).sum < 0);
    if (hit) return land(hurt, weak);
  }, [round]);
  function land(hurt: boolean, weak: boolean) {
    const { loud, k, shaken } = latest.current;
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
        veil.current!.animate([{ opacity: 0.22 * k }, { opacity: 0 }], {
          duration: 420,
          easing: "ease-out",
        }),
      );
    }
    return () => running.forEach((a) => a.cancel());
  }
  return {
    page,
    veil,
    still,
    land,
    loud,
    shaken,
    chime: () => play("pick", loud),
  };
}
// A full picture, set between the lines.
function Plate({
  id,
  leaf,
  still,
  line,
  opacity,
  nth,
}: {
  id: string;
  // How many pictures came before it.
  nth: number;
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
            motion={leaf.motion ?? habit(nth)}
            spot={leaf.spot}
            first={leaf.first}
            move={leaf.move}
            still={still}
          >
            <Picture url={url} />
          </Moving>
        </div>
      )}
    </div>
  );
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
type Pose = { name: string; url: string; clear: boolean; spot: Spot };
// Whoever speaks stands in the place. One who leaves, and a look that passes,
// fade out under the next. A picture never cut out fills the whole stage.
function Standing({
  who,
  leaf,
  still,
}: {
  who: Person | null;
  leaf: Leaf;
  still: boolean;
}) {
  const url = useImage(who?.id);
  const clear = useCut(url);
  const [now, setNow] = useState<Pose | null>(null);
  const [past, setPast] = useState<Pose | null>(null);
  // Until the next one has loaded, the last one stays.
  const next = !who
    ? null
    : url && clear !== undefined
      ? { name: who.name, url, clear, spot: leaf.spot }
      : now;
  if (next?.url !== now?.url || next?.name !== now?.name) {
    setPast(now);
    setNow(next);
  }
  const same = !!past && past.name === now?.name;
  return (
    <>
      {past && !same && (
        <div
          key={"past " + past.name}
          className="mood-gone absolute inset-0"
          style={{ transform: placed(past.spot) }}
        >
          <Picture url={past.url} face={past.clear} />
        </div>
      )}
      {now && (
        <div
          key={now.name}
          data-person
          data-shade={!!who?.shade}
          className="mood-person absolute inset-0"
        >
          <Moving
            motion={leaf.motion}
            spot={leaf.spot}
            first={leaf.first}
            move={leaf.move}
            still={still}
          >
            {same && (
              <div key={past.url} className="mood-gone absolute inset-0">
                <Picture url={past.url} face={past.clear} />
              </div>
            )}
            <div
              key={now.url}
              className={"absolute inset-0" + (same ? " mood-come" : "")}
            >
              <Picture url={now.url} face={now.clear} />
            </div>
          </Moving>
        </div>
      )}
    </>
  );
}
// The scene way of reading: one picture stays on top, with the words under it.
// Without a full picture it is the place, with the one who speaks in it.
function Stage({
  cg,
  who,
  place,
  leaf,
  nth,
  still,
  small,
}: {
  cg: string | null;
  who: Person | null;
  place?: string | null;
  leaf: Leaf;
  nth: number;
  still: boolean;
  // It gives way when the choices need the room.
  small: boolean;
}) {
  const id = cg ?? place;
  const url = useImage(id);
  // The last picture stays up until the next one is ready.
  const [kept, keep] = useState<{ id: string; url: string } | null>(null);
  if (id && url && kept?.url !== url) keep({ id, url });
  return (
    <div
      aria-hidden
      className="mood-stage relative shrink-0"
      data-small={small}
    >
      {kept && (
        <div
          key={kept.id}
          className="mood-cut absolute inset-0 overflow-hidden"
        >
          <div data-picture className="absolute inset-0">
            {cg ? (
              <Moving
                motion={leaf.motion ?? habit(nth)}
                spot={leaf.spot}
                first={leaf.first}
                move={leaf.move}
                still={still}
              >
                <Picture url={kept.url} />
              </Moving>
            ) : (
              <Swaying id={kept.id}>
                <Picture url={kept.url} />
              </Swaying>
            )}
          </div>
        </div>
      )}
      {!cg && (
        <div data-picture className="mood-cut absolute inset-0 overflow-hidden">
          <Standing who={who} leaf={leaf} still={still} />
        </div>
      )}
    </div>
  );
}
// The place they are in, always there and always dim behind the words.
function Ground({ id }: { id?: string | null }) {
  const url = useImage(id);
  return url ? (
    <div
      aria-hidden
      className="mood-ground pointer-events-none absolute inset-0"
    >
      <Swaying key={id} id={id!}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt=""
          draggable={false}
          className="st-fade absolute inset-0 h-full w-full object-cover"
        />
      </Swaying>
    </div>
  ) : null;
}
const said = (f: Shown) =>
  f.kind === "player"
    ? "— " + f.text
    : f.kind === "dialogue"
      ? "“" + f.text.replace(/^["“]|["”]$/g, "") + "”"
      : f.text;
// The newest line is bright. The ones before it sink back as they rise.
const faded = [1, 0.8, 0.72, 0.66, 0.6];
const Line = memo(function Line({
  f,
  i,
  named,
  opacity,
  letters,
  telling,
  pace,
  onTold,
}: {
  f: Shown;
  i: number;
  named: boolean;
  opacity: number;
  letters: boolean;
  telling: boolean;
  pace: number;
  onTold: () => void;
}) {
  // Kept after it is told, so that it is not read aloud twice.
  const [live] = useState(telling);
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
      {live || telling || letters ? (
        <Telling
          text={said(f)}
          pace={pace}
          telling={telling}
          letters={letters}
          onTold={onTold}
        />
      ) : (
        said(f)
      )}
    </p>
  );
});
// What changed, as quiet as a stage direction.
const Note = ({ text }: { text: string }) => (
  <p role="status" className="mood-note">
    <span>
      {text
        .split(/([+−][\d,]+)/)
        .map((s, i) => (i % 2 ? <b key={i}>{s}</b> : s))}
    </span>
  </p>
);
// The talk: one line after another, with full pictures between the lines.
// Earlier lines rise and fade, and come back when the reader scrolls up.
export function Book(p: Common) {
  const { setAt, onLook } = p;
  const answer = !p.busy;
  const list = useMemo(() => split(p.frames), [p.frames]);
  const [own, setOwn] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const comes = useMemo(() => arrivals(list), [list]);
  // As a story with pictures between the lines, or as scenes under one picture.
  const [reading, setReading] = usePref<"story" | "scene">("view", "story");
  const scenic = reading === "scene";
  const last = Math.max(0, list.length - 1);
  const now = Math.max(
    0,
    list.findLastIndex((l) => l.from <= p.pos),
  );
  const leaf = list[now];
  const end = now === last;
  // Lines up to here have been told in full. The newest comes letter by letter.
  const [told, setTold] = useState(-1);
  if (told > last) setTold(last);
  // Starting over tells everything again. One step back does not.
  const [was, setWas] = useState(now);
  if (was !== now) {
    setWas(now);
    if (now < was - 1) setTold(now - 1);
  }
  const words = leaf?.lines[0];
  const telling = !!words && words.kind !== "player" && !p.quiet && now > told;
  const onTold = useCallback(() => setTold(now), [now]);
  const pace = p.pace ?? 1;
  const asking = end && answer && !telling && !p.finish && !!leaf;
  // The next picture is fetched early, so it turns together with its words.
  useImage(list[now + 1]?.cg);
  useImage(list[now + 1]?.who?.id);
  const to = (i: number) => {
    const next = list[Math.min(last, Math.max(0, i))];
    if (next) setAt(next.to);
  };
  // The world knows where the reader went. The story may name a place later.
  const since = p.art?.place ? p.art.since : undefined;
  const ground =
    leaf?.back &&
    !(since !== undefined && leaf.turn >= since && leaf.named < since)
      ? leaf.back
      : p.art?.place;
  // The song goes with them, unless the story has put on another one since.
  const before = list.findLast((l) => since !== undefined && l.turn < since);
  const track =
    leaf && ground !== leaf.back && leaf.music?.id === before?.music?.id
      ? (p.art?.music ?? leaf.music)
      : leaf?.music;
  const { page, veil, still, chime, land, loud, shaken } = useCues(
    leaf,
    track,
    leaf ? leaf.turn + "." + now : "",
    p.gains,
    p.quiet,
    p.fight,
  );
  const shown = comes.findLastIndex((id, i) => !!id && i <= now);
  // It gives way to the next one who speaks, or after the time it was given.
  // What belongs to the place they left does not follow them to the next one.
  const here = (turn: number) =>
    ground === leaf?.back || (since !== undefined && turn >= since);
  const cg = leaf && here(leaf.came) ? leaf.cg : null;
  const who = leaf && here(leaf.spoke) ? leaf.who : null;
  // A foe that was only just met waits until the words have introduced it.
  // Once it stands there it stays, also while the next answer is written.
  const [met, setMet] = useState(false);
  const faced = !!p.fight && (met || asking || !!p.fight.round);
  if (met !== faced) setMet(faced);
  const fight = faced ? p.fight : undefined;
  const battle = asking && !!p.fight?.active;
  // Once it is over and told, the words take the whole page again.
  const stage = fight && (fight.active || !asking) ? fight : undefined;
  const play = usePlayback(stage, land);
  const [choosing, setChoosing] = useState(false);
  const asked = useRef(0);
  useEffect(() => {
    asked.current = performance.now();
  }, [asking, now]);
  // The first job in hand, or else one on offer.
  const job = p.jobs?.list.find(
    (j) => j.status === "active" || (j.status === "offer" && j.command),
  );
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
  const room = useRef("");
  // When the reader last moved the words by hand.
  const hand = useRef(-Infinity);
  const size = () =>
    log.current!.clientHeight + ":" + log.current!.scrollHeight;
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
    room.current = size();
    hint(el);
    if (line) stood.current = { i, y: line.offsetTop - el.scrollTop };
  };
  useLayoutEffect(() => {
    const el = log.current;
    if (!el) return;
    const before = stood.current;
    // Earlier lines are being read while the newest one finishes.
    if (look.current && before?.i === now) return;
    el.scrollTop = home(now);
    turnTo(false);
    const line =
      before && (before.i === now - 1 || before.i === now) && lineAt(before.i);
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
  }, [now, leaf?.turn, telling]);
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
  // The other way of reading opens at the line the reader was on.
  useLayoutEffect(() => {
    const el = log.current;
    if (!el) return;
    el.scrollTop = home(now);
    turnTo(false);
    note(now);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenic]);
  const back = () =>
    log.current?.scrollTo({
      top: home(now),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  // The day with the week over it, or the bag with its notes. Each is a step in history, so the phone's
  // own back button closes one at a time.
  type View = "day" | "week" | "bag" | "notes" | "school";
  const [view, setView] = useState<View | null>(null);
  const carried = view === "bag" || view === "notes";
  const panel = (carried ? p.bag : view === "school" ? p.school : p.agenda)
    ? view
    : null;
  // A panel brings its own picture, so the scene steps aside for it.
  const scene = scenic && !stage && !panel && !!leaf && !!(cg ?? ground ?? who);
  const over = panel === "week" || panel === "notes" || panel === "school";
  const openers = useRef<HTMLElement[]>([]);
  const leaving = useRef(false);
  const clear = useRef(false);
  const text = useRef<HTMLDivElement>(null);
  const unfold = (next: View, from: HTMLElement) => {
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
  // Everything closes at once, back to the words.
  const leave = () => {
    if (leaving.current) return;
    leaving.current = clear.current = true;
    history.go(-openers.current.length);
  };
  // A fight or the last page came instead.
  useEffect(() => {
    if (view === "school" && !p.school) leave();
  });
  useEffect(() => {
    if (!view) return;
    const popped = () => {
      leaving.current = false;
      const all = clear.current;
      clear.current = false;
      const under = openers.current.length > 1;
      setView(
        all
          ? null
          : view === "week" || (view === "school" && under)
            ? "day"
            : view === "notes"
              ? "bag"
              : null,
      );
      const from = openers.current.pop();
      if (all) openers.current = [];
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
  // The next line comes by itself once this one has been told and read.
  const held =
    !p.auto ||
    telling ||
    end ||
    looking ||
    !!panel ||
    open ||
    !!play.beat ||
    !!p.card;
  const rest = !words
    ? 1400
    : words.kind === "player"
      ? 700
      : 900 + said(words).length * 20 + (momentOf(leaf) ? 1200 : 0);
  const next = useRef(() => {});
  useEffect(() => {
    next.current = () => to(now + 1);
  });
  useEffect(() => {
    if (held) return;
    let t: ReturnType<typeof setTimeout>;
    // Nothing goes by while the page is out of sight.
    const wait = () => {
      clearTimeout(t);
      if (!document.hidden) t = setTimeout(() => next.current(), rest / pace);
    };
    wait();
    document.addEventListener("visibilitychange", wait);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", wait);
    };
  }, [held, now, rest, pace]);
  const forward = () => {
    if (panel) return;
    if (open) setOpen(false);
    else if (looking) back();
    else if (telling) onTold();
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
      {stage && !panel ? (
        <Arena fight={stage} play={play} art={p.art} />
      ) : (
        !scene && <Ground id={ground} />
      )}
      <Layers />
      <div
        inert={over}
        className="pointer-events-none absolute inset-x-0 top-0 z-10 px-3 pt-2.5 [&_button]:pointer-events-auto [&_.st-strip]:pointer-events-auto"
      >
        <Top {...p} />
        {leaf && !stage && !panel && (
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              aria-label={scenic ? "스토리로 보기" : "씬으로 보기"}
              title={scenic ? "스토리로 보기" : "씬으로 보기"}
              onClick={() => {
                // The lines move to other places, so nothing slides up to them.
                stood.current = null;
                setReading(scenic ? "story" : "scene");
              }}
              className="mood-glass flex h-11 w-11 items-center justify-center rounded-full"
            >
              <Icon name={scenic ? "book" : "image"} size={20} />
            </button>
          </div>
        )}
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
          art={p.art}
          open={open}
          setOpen={setOpen}
        />
      </div>
      <div
        ref={text}
        inert={over}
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
        <div
          className={
            "relative flex min-h-0 flex-1 flex-col " +
            (leaf && !scene ? "mt-[58px]" : "")
          }
        >
          {stage && !panel && <Foes fight={stage} play={play} />}
          {scene && (
            <Stage
              cg={cg}
              who={who}
              place={ground}
              leaf={leaf}
              nth={comes.slice(0, shown).filter(Boolean).length}
              still={still}
              small={asking && p.choices.length > 0}
            />
          )}
          {!leaf ? (
            <p className="p-6 pt-20 font-serif">{p.empty}</p>
          ) : (
            <div
              ref={log}
              inert={!!panel}
              className={
                (scene ? "" : "mood-wide ") +
                "mood-log st-strip min-h-0 overflow-y-auto overscroll-contain transition-opacity " +
                (stage && !panel
                  ? "fight-log mb-3 mt-auto max-h-[calc(var(--tall)*.21)] text-center "
                  : "flex-1 ") +
                (panel ? "opacity-60" : stage && choosing ? "opacity-0" : "")
              }
              onWheel={() => (hand.current = performance.now())}
              onTouchMove={() => (hand.current = performance.now())}
              onScroll={(e) => {
                const y = e.currentTarget.scrollTop;
                if (y >= home(now) - 24) turnTo(false);
                // Room that changed moves the page too. That is not the reader.
                else if (
                  y < top.current &&
                  (room.current === size() ||
                    performance.now() - hand.current < 400)
                )
                  turnTo(true);
                top.current = y;
                hint(e.currentTarget);
              }}
            >
              <div ref={body} className="relative flex min-h-full flex-col">
                <div
                  role="log"
                  className={
                    "flex flex-col gap-[14px] px-7 leading-[1.8] " +
                    // The lines start below the button over them.
                    (scene ? "pt-4 " : "pt-14 ") +
                    say +
                    (asking || !end || stage ? "pb-1" : "pb-[72px]")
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
                          telling={i === now && telling}
                          pace={pace}
                          onTold={onTold}
                          opacity={
                            looking ? 0.92 : (faded[now - i] ?? faded.at(-1)!)
                          }
                        />
                      );
                    });
                    // The turn's own account, once its words are all read.
                    if (
                      list[i + 1]?.turn !== l.turn &&
                      (i < last || answer) &&
                      !(i === now && telling)
                    )
                      for (const n of p.notes?.[l.turn] ?? [])
                        words.push(<Note key={i + n} text={n} />);
                    const fell =
                      l.lines[0]?.kind === "player" && !(i === now && p.card)
                        ? p.fates?.[l.turn]
                        : undefined;
                    if (fell)
                      words.push(
                        <p
                          key={"fate " + i}
                          className="fate-told st-fade"
                          style={{
                            opacity: looking || i >= now - 1 ? 1 : 0.66,
                          }}
                        >
                          {outcomes[fell.result]}
                          <small>
                            {fell.ability} +{fell.gain}
                          </small>
                        </p>,
                      );
                    const id = comes[i];
                    if (!id || scene) return words;
                    let to = i;
                    while (to < now && list[to + 1].cg === id) to++;
                    return [
                      <Plate
                        key={"picture " + i}
                        id={id}
                        nth={comes.slice(0, i).filter(Boolean).length}
                        leaf={list[to]}
                        still={still}
                        line={words.length ? undefined : i}
                        opacity={looking || to === now ? 1 : 0.4}
                      />,
                      ...words,
                    ];
                  })}
                  {end && p.busy && !telling && !panel && !p.card && (
                    <p role="status" className="animate-pulse opacity-80">
                      이어지는 이야기를 쓰고 있어요
                    </p>
                  )}
                </div>
                {!end && (
                  <div
                    aria-hidden
                    className={
                      "flex shrink-0 justify-center " +
                      (stage ? "h-7 pt-1" : "h-[68px] pt-6")
                    }
                  >
                    <i
                      className={"mood-next" + (telling ? " invisible" : "")}
                    />
                  </div>
                )}
                {end && answer && !telling && (
                  <div
                    className={
                      "flex flex-col gap-2.5 px-5 pb-1 pt-3 " +
                      (battle && own !== leaf.turn && !p.receipt && !p.offer
                        ? "hidden "
                        : "") +
                      (panel ? "hidden" : "")
                    }
                  >
                    {p.finish ?? (
                      <>
                        <div className="flex flex-col px-2 empty:hidden">
                          {(battle ? [] : p.choices).map((c, i) => (
                            <button
                              key={c}
                              type="button"
                              style={{ "--i": i } as CSSProperties}
                              data-picked={
                                picked === null ? undefined : picked === i
                              }
                              onClick={() => pick(i)}
                              className="mood-choice mood-pick font-serif"
                            >
                              <span className="min-w-0 flex-1">
                                {voiced(c).map((s, k, all) => (
                                  <span
                                    key={k}
                                    className={
                                      "flex items-baseline justify-between gap-3 " +
                                      (all.length > 1 && !s.said
                                        ? "mood-deed"
                                        : "")
                                    }
                                  >
                                    <span>{s.text}</span>
                                    {p.judged &&
                                      !p.checks?.[i] &&
                                      k === all.length - 1 && (
                                        <span className="shrink-0 font-sans text-[13px] tabular-nums text-[#CDBBD0]">
                                          <span className="sr-only">
                                            성공률{" "}
                                          </span>
                                          100%
                                        </span>
                                      )}
                                  </span>
                                ))}
                              </span>
                              {p.judged && p.checks?.[i] && (
                                <Odds check={p.checks[i]} />
                              )}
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
                        {(p.agenda || p.bag) && (
                          <div className="flex gap-3 px-2 min-[385px]:gap-5">
                            {p.agenda && (
                              <button
                                type="button"
                                disabled={picked !== null}
                                className="mood-choice flex items-center justify-between gap-2 font-serif text-[calc(16px*var(--say,1))]"
                                onClick={(e) => unfold("day", e.currentTarget)}
                              >
                                <span className="shrink-0">오늘 할 일</span>
                                <span className="shrink-0 font-sans text-[13px] text-[#D6C6D8]">
                                  {p.agenda.timetable!.slots.length -
                                    p.agenda.timetable!.index}
                                  칸 남음
                                </span>
                              </button>
                            )}
                            {p.bag && (
                              <button
                                type="button"
                                disabled={picked !== null}
                                className="mood-choice flex items-center justify-between gap-2 font-serif text-[calc(16px*var(--say,1))]"
                                onClick={(e) => unfold("bag", e.currentTarget)}
                              >
                                <span className="shrink-0">가방</span>
                                <span className="shrink-0 truncate font-sans text-[13px] text-[#D6C6D8]">
                                  {p.bag.offers.length
                                    ? "상점 열림"
                                    : p.bag.items.length + "종류"}
                                </span>
                              </button>
                            )}
                          </div>
                        )}
                        {p.school && !p.agenda && (
                          <div className="mx-2">
                            <button
                              type="button"
                              disabled={picked !== null}
                              className="mood-choice flex items-center justify-between gap-4 font-serif text-[calc(16px*var(--say,1))]"
                              onClick={(e) => unfold("school", e.currentTarget)}
                            >
                              배우러 가기
                              <span className="shrink-0 font-sans text-[13px] text-[#D6C6D8]">
                                스승 {p.school.lessons.length}명
                              </span>
                            </button>
                          </div>
                        )}
                        {p.jobs && !!job && (
                          <div className="mx-2">
                            <Link
                              href={p.jobs.href}
                              className="mood-choice flex items-center justify-between gap-4 font-serif text-[calc(16px*var(--say,1))]"
                            >
                              <span className="shrink-0">의뢰</span>
                              <span className="min-w-0 truncate font-sans text-[13px] text-[#D6C6D8]">
                                {job.status === "active"
                                  ? job.steps[job.step]
                                  : "새 의뢰가 있어요"}
                              </span>
                            </Link>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
          {stage && !panel && (
            <>
              <Ours fight={stage} play={play} art={p.art} />
              <Moves
                key={stage.round}
                fight={stage}
                ready={battle && !play.beat}
                onOpen={setChoosing}
                onMove={(c) => {
                  if (performance.now() - asked.current < 800) return;
                  chime();
                  p.onPass?.(c);
                }}
              />
            </>
          )}
          {panel && carried && (
            <BagPanel
              bag={p.bag!}
              art={p.art}
              busy={p.busy}
              onDo={(d) => {
                if (!d.free) fold();
                else chime();
                p.onPass?.(d.command, d.free);
              }}
              onNotes={(from) => unfold("notes", from)}
              onClose={fold}
            />
          )}
          {panel && !carried && p.agenda && (
            <DayPanel
              agenda={p.agenda!}
              art={p.art}
              busy={p.busy}
              onPick={(command) => {
                const free = p.agenda?.freeCommands?.includes(command);
                if (!free) fold();
                p.onPass?.(command, free ? true : undefined);
              }}
              onWeek={(from) => unfold("week", from)}
              onSchool={(from) => unfold("school", from)}
              onClose={fold}
            />
          )}
        </div>
      </div>
      <div
        inert={over}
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
            {stage ? (
              battle && (
                <button
                  type="button"
                  aria-expanded={own === leaf?.turn}
                  className="flex min-h-9 items-center gap-1.5 px-3 text-[var(--high)]"
                  onClick={() => setOwn(own === leaf!.turn ? null : leaf!.turn)}
                >
                  <Icon name="pen" size={13} />
                  {own === leaf?.turn ? "그만 쓰기" : "직접 쓰기"}
                </button>
              )
            ) : p.agenda ? (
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
        {p.busy && !panel && (
          <button
            type="button"
            className="absolute right-5 h-9 text-[13px]"
            onClick={p.onStop}
          >
            멈추기
          </button>
        )}
        {!p.busy &&
          ((end && !telling) || panel) &&
          p.price > 0 &&
          !p.finish && (
            <span className="absolute right-7 text-[12px] opacity-80">
              {panel && (carried ? "선물 " : "AI 응답 ")}
              <Price n={p.price} />
            </span>
          )}
      </div>
      {p.card && (
        <FateCard
          draw={p.card}
          picture={cg ?? ground}
          volume={loud}
          shaken={shaken}
          still={still}
          onDone={p.drawn!}
        />
      )}
      {panel === "week" && <Week agenda={p.agenda!} onClose={fold} />}
      {panel === "school" && (
        <Training
          school={p.school!}
          art={p.art}
          when={p.day?.replace(/ \(.\)/, "")}
          busy={p.busy}
          price={p.price}
          onPick={(command) => p.onPass?.(command)}
          onClose={fold}
          onLeave={leave}
        />
      )}
      {panel === "notes" && (
        <GiftNotes bag={p.bag!} art={p.art} onClose={fold} />
      )}
    </div>
  );
}
