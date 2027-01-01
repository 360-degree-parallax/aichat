"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { call, explain, Failure } from "../../../lib/browser";
import type { Screen } from "../../../lib/review";
import { blocks, lookOf, named, stage } from "../../../lib/script";
import { coerce, initial, label, slots } from "../../../lib/stats";
import type { Full } from "../../../lib/upgrade";
import {
  Lines,
  Novel,
  read,
  useTalk,
  Visual,
  type Chat,
  type Meter,
  type Shown,
} from "../../talk";
import { Button, Square, Icon, type Shape } from "../ui";
import { useEditor } from "./editor";

export function Play({
  start,
  cue,
  big,
  setBig,
}: {
  start: number;
  cue: { frame: number; auto: boolean; n: number };
  big: boolean;
  setBig: (big: boolean) => void;
}) {
  const { d, work, flush, launch, setLaunch, go, reload } = useEditor();
  const [view, setView] = useState(d.direction.view);
  const [seed, setSeed] = useState<Record<string, number | string>>(
    () => launch?.values ?? {},
  );
  const [sheet, setSheet] = useState(false);
  const [past, setPast] = useState(false);
  const [folded, setFolded] = useState(false);
  // What the editor asked for when it opened this panel.
  const [first] = useState(() => ({
    text: launch?.text ?? "",
    at: launch ? Infinity : 0,
  }));
  useEffect(() => {
    if (launch) setLaunch(null);
  }, [launch, setLaunch]);

  const look = useMemo(() => lookOf(d), [d]);
  const local = useMemo(
    () =>
      stage(
        blocks(named(d.starts[start]?.prologue ?? "", "당신")),
        look,
        look.background ?? null,
      ),
    [d.starts, start, look],
  );
  const {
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
  } = useTalk<Full>({
    look,
    opening: local,
    start: first,
    onStart: () => setSheet(false),
    onSaved: () => void reload().catch(() => {}),
    tell: (e) =>
      e instanceof Failure && e.status === 422
        ? "세계관, 캐릭터, 프롤로그를 먼저 채워 주세요."
        : explain(e),
    async prepare() {
      const version = await flush();
      const { id } = await call<{ id: string }>("works/play", "POST", {
        id: work.id,
        version,
        preview: true,
        start,
      });
      if (Object.keys(seed).length)
        await call("relationships", "PATCH", {
          chatId: id,
          expectedHead: null,
          stats: seed,
        });
      return { id, chat: await read(id), source: d };
    },
  });
  const stale = !!room && room.source !== d;

  const [seen, setSeen] = useState(cue.n);
  if (seen !== cue.n) {
    setSeen(cue.n);
    if (!busy && (!room || cue.auto)) {
      setRoom(null);
      setChat(null);
      setAt(cue.frame);
      setAuto(cue.auto);
      setFolded(false);
    }
  }
  useEffect(() => {
    if (!big) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setBig(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [big, setBig]);

  const meters = useMemo<Meter[]>(() => {
    if (chat) return chat.play.stats;
    const list = slots(d.stats, d.cast);
    const values = initial(list);
    return list.map((s) => ({
      ...s,
      value: s.id in seed ? coerce(s, seed[s.id]) : values[s.id],
    }));
  }, [chat, d.stats, d.cast, seed]);
  const price = chat
    ? chat.turnPrice
    : (work.prices.find((p) => p.id === d.ai.model)?.price ?? 0);

  function reset() {
    clear();
    setSeed({});
    setSheet(false);
  }
  function tune(m: Meter, value: number) {
    const next = Math.min(m.max ?? 1000000, Math.max(m.min ?? -1000000, value));
    setSeed((s) => ({ ...s, [m.id]: next }));
    if (!room || !chat) return;
    setChat({
      ...chat,
      play: {
        ...chat.play,
        stats: chat.play.stats.map((s) =>
          s.id === m.id ? { ...s, value: next } : s,
        ),
      },
    });
    const body = {
      chatId: room.id,
      expectedHead: chat.room.head,
      stats: { [m.id]: next },
    };
    // Quick presses must arrive in order, and before the next message.
    pending.current = pending.current
      .then(() => call("relationships", "PATCH", body))
      .catch(tell);
  }

  const advance = () => {
    if (!ended) setAt(pos + 1);
  };
  const sendText = () => {
    if (text.trim()) void send({ text: text.trim() });
  };
  const turns = chat?.reader.turns.length ?? 0;
  const time = meters.find((m) => m.type === "time" && m.visible)?.value;
  const title = d.title || "제목 없음";
  const sub = time ? String(time) : d.starts[start]?.title;
  const choices = ended && !busy && turns ? (chat?.reader.choices ?? []) : [];
  const shared = {
    frames,
    pos,
    ended,
    busy,
    title,
    sub,
    meters,
    choices,
    flash,
    text,
    setText,
    sendText,
    price,
    onChoice: (choice: number) => void send({ choice }),
    onStop: () => abort.current?.abort(),
    empty: "왼쪽 연출 씬에 첫 줄을 쓰면 여기에 나와요.",
    onExit: big ? () => setBig(false) : undefined,
  };
  const switcher = (
    <div
      role="radiogroup"
      aria-label="보기 방식"
      className="flex shrink-0 rounded-[10px] bg-[#F4F4F5] p-0.5"
    >
      {(["vn", "novel"] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={v === view}
          onClick={() => setView(v)}
          className={
            "h-[30px] rounded-lg px-[11px] text-[13px] " +
            (v === view
              ? "bg-white font-bold text-[#18181B] shadow-sm"
              : "text-[#52525B]")
          }
        >
          {v === "vn" ? "비주얼노벨" : "노벨"}
        </button>
      ))}
    </div>
  );
  const tools = (
    <>
      <button
        type="button"
        aria-expanded={sheet}
        onClick={() => setSheet(!sheet)}
        className={
          "h-8 shrink-0 rounded-[10px] border px-[11px] text-[13px] font-semibold " +
          (sheet
            ? "border-[#FCE7F0] bg-[#FCE7F0] text-[#9D1F54]"
            : "border-[#E4E4E7] bg-white text-[#18181B]")
        }
      >
        상태값
      </button>
      <Square icon="undo" label="처음부터" onClick={reset} />
    </>
  );
  if (folded && !big)
    return (
      <aside
        aria-label="플레이"
        className="flex w-14 shrink-0 flex-col items-center gap-2.5 border-l border-[#E4E4E7] bg-[#F8F8FA] pt-2 max-[1179px]:hidden"
      >
        <Square
          icon="side"
          label="플레이 펼치기"
          onClick={() => setFolded(false)}
        />
        <span className="text-[12px] text-[#71717A]">플레이</span>
      </aside>
    );
  return (
    <aside
      aria-label="플레이"
      className={
        big
          ? "fixed inset-0 z-40 flex flex-col bg-white"
          : "relative flex w-[391px] shrink-0 flex-col overflow-clip border-l border-[#E4E4E7] max-[1179px]:hidden"
      }
    >
      <div
        className={
          big
            ? "flex h-12 shrink-0 items-center justify-between gap-2 px-2.5 md:absolute md:right-4 md:top-2 md:z-20 md:h-9"
            : "flex h-12 shrink-0 items-center justify-between border-b border-[#E4E4E7] px-2.5"
        }
      >
        {switcher}
        <div className="flex items-center gap-1.5">
          {tools}
          <Square
            icon={big ? "x" : "big"}
            label={big ? "작게" : "크게"}
            onClick={() => setBig(!big)}
          />
          {!big && (
            <Square
              icon="side"
              label="플레이 접기"
              onClick={() => setFolded(true)}
            />
          )}
        </div>
      </div>
      <div className="@container relative min-h-0 flex-1">
        {view === "vn" ? (
          <Visual
            {...shared}
            solo={d.direction.stage === "solo"}
            auto={auto}
            setAuto={setAuto}
            advance={advance}
            onPast={() => setPast(true)}
          />
        ) : (
          <Novel {...shared} />
        )}
        {(stale || error) && (
          <div
            role={error ? "alert" : "status"}
            className="absolute inset-x-3 top-[62px] z-10 mx-auto flex w-fit max-w-[420px] items-center gap-3 rounded-xl bg-[#0A080E]/85 px-3 py-2 text-[13px] font-semibold text-white"
          >
            {error || "고친 내용은 처음부터 하면 반영돼요"}
            <button
              type="button"
              className="shrink-0 font-bold text-[#FBCFE0]"
              onClick={() => (error ? setError("") : reset())}
            >
              {error ? "닫기" : "처음부터"}
            </button>
          </div>
        )}
        {past && (
          <div className="st-scroll absolute inset-0 z-20 overflow-y-auto bg-white">
            <div className="sticky top-0 flex h-12 items-center justify-between bg-white pl-4 pr-2">
              <b>지난 대화</b>
              <Square
                icon="x"
                label="닫기"
                bare
                onClick={() => setPast(false)}
              />
            </div>
            <div className="mx-auto max-w-[640px] px-4 pb-6">
              <Lines frames={frames.slice(0, pos + 1)} />
            </div>
          </div>
        )}
      </div>
      {sheet && (
        <Sheet
          big={big}
          d={d}
          frame={frame}
          meters={meters}
          chat={chat}
          price={price}
          busy={busy}
          onTune={tune}
          onGo={(screen, item) => {
            setBig(false);
            go(screen, item);
          }}
          onBack={turns ? back : undefined}
          onAgain={
            turns && chat?.regeneratePrice !== null
              ? () => void send({ regenerate: true })
              : undefined
          }
          onClose={() => setSheet(false)}
        />
      )}
    </aside>
  );
}
function Sheet({
  big,
  d,
  frame,
  meters,
  chat,
  price,
  busy,
  onTune,
  onGo,
  onBack,
  onAgain,
  onClose,
}: {
  big: boolean;
  d: Full;
  frame?: Shown;
  meters: Meter[];
  chat: Chat | null;
  price: number;
  busy: boolean;
  onTune: (m: Meter, value: number) => void;
  onGo: (screen: Screen, item?: number) => void;
  onBack?: () => void;
  onAgain?: () => void;
  onClose: () => void;
}) {
  const numbers = meters.filter((m) => m.type === "number");
  const used = frame && frame.turn >= 0 ? chat?.play.used : null;
  const question = frame && chat?.reader.turns[frame.turn]?.frames[0]?.text;
  const rows: [string, string, string, Screen, number, boolean?][] = [];
  const who = d.cast.findIndex((c) => c.name.trim() === frame?.speaker);
  if (who >= 0) {
    const lead = who === 0 && used ? used.mood : undefined;
    const mood = frame!.mood ?? (lead && lead !== "평온" ? lead : "기본");
    const missing =
      mood !== "기본" &&
      !d.cast[who].visuals?.expressions.some((e) => e.mood === mood);
    rows.push([
      "감정",
      mood,
      missing
        ? "이미지가 없어요"
        : d.cast[who].visuals?.portrait || mood !== "기본"
          ? ""
          : "이미지가 없어요",
      "images",
      0,
      missing,
    ]);
  }
  const place = d.backgrounds.find((b) => b.assetId === frame?.background);
  if (place) {
    const word = place.keywords.find((k) => question?.includes(k));
    rows.push([
      "배경",
      place.name,
      word ? "‘" + word + "’에 바뀜" : "",
      "images",
      0,
    ]);
  }
  const all = [...d.stats.player, ...d.stats.cast];
  for (const c of used?.changes ?? []) {
    const m = meters.find((m) => m.id === c.id);
    if (!m) continue;
    const n = Number(c.to) - Number(c.from ?? 0);
    rows.push([
      "상태값",
      label(m) + " " + (c.from === null ? "" : c.from + " → ") + c.to,
      m.type === "number" && c.from !== null ? (n > 0 ? "+" : "") + n : "",
      "stats",
      Math.max(
        0,
        all.findIndex((s) => s.key === c.id.split(":")[0]),
      ),
    ]);
  }
  for (const e of used?.lore ?? [])
    rows.push([
      "로어북",
      e.key,
      e.word ? "‘" + e.word + "’에 호출" : "이어서 유지",
      "lorebook",
      Math.max(
        0,
        d.lorebook.findIndex((x) => x.key === e.key),
      ),
    ]);
  if (used?.event)
    rows.push([
      "이벤트",
      used.event.key,
      used.event.word ? "‘" + used.event.word + "’에 시작" : "이어서 진행",
      "events",
      Math.max(
        0,
        d.events.findIndex((x) => x.key === used.event!.key),
      ),
    ]);
  if (used?.dice != null) rows.push(["주사위", String(used.dice), "", "ai", 0]);
  const heading = (text: string): ReactNode => (
    <h2 className="px-3 pb-1.5 font-bold">{text}</h2>
  );
  const small = (icon: Shape, text: string, run?: () => void) => (
    <Button small icon={icon} disabled={!run || busy} onClick={run}>
      {text}
    </Button>
  );
  return (
    <section
      aria-label="상태값과 쓰인 설정"
      className={
        "st-fade absolute z-30 flex flex-col gap-3 bg-white pt-3 text-[#18181B] shadow-[0_-8px_30px_rgba(0,0,0,.3)] " +
        (big
          ? "inset-x-0 bottom-0 max-h-[70%] rounded-t-[18px] md:inset-x-auto md:bottom-auto md:right-4 md:top-14 md:max-h-[80%] md:w-[360px] md:rounded-2xl"
          : "inset-x-0 bottom-0 max-h-[72%] rounded-t-[18px]")
      }
    >
      <div className="st-scroll flex min-h-0 flex-col gap-3 overflow-y-auto">
        <div>
          <div className="flex items-start justify-between pr-2">
            {heading("상태값을 바꿔 시험")}
            <Square icon="x" label="닫기" bare size={28} onClick={onClose} />
          </div>
          {numbers.length ? (
            numbers.map((m) => {
              const n = Number(m.value ?? m.min ?? 0);
              const span = (m.max ?? 100) - (m.min ?? 0);
              const step = span >= 50 ? 5 : 1;
              return (
                <div
                  key={m.id}
                  className="flex h-[38px] items-center gap-2 px-3"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {label(m)}
                    {!m.visible && (
                      <span className="text-[12px] text-[#71717A]"> 숨김</span>
                    )}
                  </span>
                  <Square
                    icon="minus"
                    size={30}
                    label={label(m) + " 낮추기"}
                    disabled={busy || n === m.min}
                    onClick={() => onTune(m, n - step)}
                  />
                  <input
                    aria-label={label(m)}
                    inputMode="numeric"
                    className="h-[30px] w-11 rounded-md text-center font-bold"
                    disabled={busy}
                    key={String(m.value)}
                    defaultValue={m.value ?? ""}
                    placeholder="–"
                    onKeyDown={(e) =>
                      e.key === "Enter" && e.currentTarget.blur()
                    }
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (
                        e.target.value.trim() &&
                        Number.isFinite(v) &&
                        v !== m.value
                      )
                        onTune(m, v);
                    }}
                  />
                  <Square
                    icon="plus"
                    size={30}
                    label={label(m) + " 높이기"}
                    disabled={busy || n === m.max}
                    onClick={() => onTune(m, n + step)}
                  />
                </div>
              );
            })
          ) : (
            <p className="px-3 text-[13px] text-[#71717A]">
              숫자 상태값을 만들면 여기서 바꿔 볼 수 있어요.
            </p>
          )}
        </div>
        <div>
          {heading("이 대사에 쓰인 설정")}
          {rows.length ? (
            rows.map(([kind, value, why, screen, item, bad], i) => (
              <button
                key={i}
                type="button"
                onClick={() => onGo(screen, item)}
                className={
                  "flex h-[38px] w-full items-center gap-2 px-3 text-left text-[13px] hover:bg-[#F8F8FA] " +
                  (bad ? "bg-[#FCE7F0]!" : "")
                }
              >
                <span
                  className={
                    "w-11 shrink-0 " +
                    (bad ? "text-[#9D1F54]" : "text-[#71717A]")
                  }
                >
                  {kind}
                </span>
                <b className="min-w-0 truncate">{value}</b>
                <span
                  className={
                    "flex-1 whitespace-nowrap text-right text-[12px] " +
                    (bad ? "text-[#9D1F54]" : "text-[#71717A]")
                  }
                >
                  {why}
                </span>
                <Icon name="right" size={12} />
              </button>
            ))
          ) : (
            <p className="px-3 text-[13px] text-[#71717A]">
              이 대사에는 쓰인 설정이 없어요.
            </p>
          )}
        </div>
      </div>
      <div className="flex h-12 shrink-0 items-center justify-between border-t border-[#E4E4E7] px-3 text-[12px] text-[#71717A]">
        <span>
          다음 대답 <b className="text-[#18181B]">{price}크레딧</b>
        </span>
        <div className="flex gap-1.5">
          {small("left", "뒤로", onBack)}
          {small("pen", "다시 쓰기", onAgain)}
        </div>
      </div>
    </section>
  );
}
