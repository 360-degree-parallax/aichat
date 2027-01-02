"use client";
import { useEffect, useEffectEvent, useState } from "react";
import { useImage } from "../lib/browser";
import type { Beat } from "../lib/tactics";
import type { Scenery } from "../lib/scenery";
import { rest } from "../lib/cue";
import { Face } from "./backdrop";
import { Moving } from "./motion";
import { Picture } from "./picture";
import { Icon, type Shape } from "./studio/ui";

type Unit = {
  id: string;
  hp: number;
  hpMax: number;
  mp: number;
  mpMax: number;
  enemy: boolean;
  poison: number;
  stun: boolean;
  // With the fuller rules only.
  states?: { id: string; left: number; good?: boolean }[];
  charged?: boolean;
  guard?: boolean;
  gone?: boolean;
  next?: number;
};
export type Move = {
  command: string;
  kind: string;
  mana: number;
  note?: string;
  left?: number;
  scope?: string;
  // Why it cannot be used just now.
  off?: string;
};
// How a fight ended, and what it brought.
export type Ending = {
  turn: number;
  result: string;
  ran?: boolean;
  reward?: Fight["reward"];
  gains?: Fight["gains"];
};
// A fight as the server settled it. The screen only shows it.
export type Fight = {
  active?: string;
  boss?: boolean;
  escape?: number;
  round?: number;
  result?: { result: string; encounter?: string };
  units?: Unit[];
  log?: string[];
  // What happened one by one, in the order it happened.
  beats?: Beat[];
  moves?: Move[];
  reward?: {
    xp: number;
    gold?: number;
    loot: { item: string; count: number }[];
  };
  gains?: { id: string; xp: number; levels: number; learned?: string[] }[];
  fighters?: { id: string; level: number }[];
  currency?: string;
};
const named = (id: string) => (id === "player" ? "나" : id);
// What the last round did to one fighter: harm below zero, healing above.
export function dealt(fight: Fight, id: string) {
  let sum = 0;
  let weak = false;
  for (const line of fight.log ?? []) {
    const [, to, what, mark] = line.split("→");
    if (to !== id) continue;
    const healed = /^회복 HP\+(\d+)/.exec(what);
    sum += healed ? Number(healed[1]) : -(Number(what) || 0);
    weak ||= mark === "약점";
  }
  return { sum, weak };
}
// A bar with the part that was just lost still showing, pale.
function Bar({ u, by }: { u: Unit; by: number }) {
  const part = (n: number) => (Math.max(0, n) / u.hpMax) * 100 + "%";
  return (
    <div
      role="progressbar"
      aria-label={named(u.id) + " 체력"}
      aria-valuenow={u.hp}
      aria-valuemin={0}
      aria-valuemax={u.hpMax}
      className={
        "relative h-1.5 overflow-hidden rounded-full " +
        (u.enemy ? "bg-black/55" : "bg-white/20")
      }
    >
      {by < 0 && (
        <i
          className="absolute inset-y-0 left-0 rounded-full bg-white/70"
          style={{ width: part(u.hp - by) }}
        />
      )}
      <i
        className={
          "absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 " +
          (u.enemy
            ? "bg-[linear-gradient(90deg,#8E2C4E,#FF5C7F)]"
            : "bg-[linear-gradient(90deg,#FF5C93,#B45CF0)]")
        }
        style={{ width: part(u.hp) }}
      />
    </div>
  );
}
// What holds one of them right now: "출혈 2".
function Marks({ u }: { u: Unit }) {
  const marks: [string, boolean?][] = [
    ...(u.states ?? []).map((s): [string, boolean?] => [
      s.id + " " + s.left,
      s.good,
    ]),
    ...(u.poison ? [["중독 " + u.poison] as [string]] : []),
    ...(u.stun ? [["기절"] as [string]] : []),
  ];
  return marks.map(([text, good]) => (
    <span
      key={text}
      className={
        "shrink-0 text-[12px] " + (good ? "text-[#9BE8C0]" : "text-[#FFB59B]")
      }
    >
      {text}
    </span>
  ));
}
const ends: Record<string, string> = {
  victory: "승리",
  defeat: "패배",
  escape: "도주",
  surrender: "항복",
};
// One line for the story's page.
export const ended = (e: Omit<Ending, "turn">, currency = "골드") => [
  e.ran && e.result === "escape" ? "적 도주" : ends[e.result],
  ...[
    e.reward?.xp && "경험치 +" + e.reward.xp,
    e.reward?.gold && currency + " +" + e.reward.gold.toLocaleString("ko"),
    ...(e.reward?.loot.map((l) => l.item + " " + l.count + "개") ?? []),
    e.gains?.some((g) => g.levels) && "레벨 업",
    ...(e.gains
      ?.flatMap((g) => g.learned ?? [])
      .map((s) => "기술 ‘" + s + "’ 습득") ?? []),
  ].filter((s): s is string => !!s),
];
const change = (b: Beat) =>
  b.kind === "hit" || b.kind === "burst"
    ? -b.n!
    : b.kind === "heal" || b.kind === "tick"
      ? b.n!
      : 0;
// The line on top of the stage while a round plays.
function caption(b: Beat) {
  const who = named(b.by);
  switch (b.kind) {
    case "hit":
    case "heal":
    case "miss":
      return (
        who + (b.name ? " · " + b.name : b.kind === "heal" ? "" : " · 공격")
      );
    case "state":
      return named(b.to!) + " · " + b.name;
    case "cure":
      return named(b.to!) + " · " + b.name + " 풀림";
    case "tick":
      return who + " · " + b.name;
    case "stuck":
      return who + " · " + b.name + "(행동 불가)";
    case "guard":
      return who + " · 방어";
    case "charge":
      return who + " · 힘 모으기";
    case "watch":
      return who + " · 지켜보기";
    case "flee":
      return who + " · 도주";
    case "stay":
      return "도주 실패";
    case "burst":
      return who + " · 자폭";
    case "surprise":
      return "기습!";
  }
}
// Plays a round move by move. A page opened in the middle of a fight, or one
// that should hold still, shows only how it stands.
export function usePlayback(
  fight: Fight | undefined,
  onLand?: (hurt: boolean, weak: boolean) => void,
) {
  const beats = fight?.beats ?? [];
  const key = fight && (fight.round ?? 0) + ":" + (fight.log ?? []).join("|");
  const [seen, setSeen] = useState(key);
  // An ambush comes before the first move, so it is always played.
  const [at, setAt] = useState(fight?.round ? beats.length : 0);
  if (seen !== key) {
    setSeen(key);
    setAt(seen === undefined && fight?.round ? beats.length : 0);
  }
  const beat = beats[at];
  const landed = useEffectEvent((b: Beat) => {
    if (b.kind !== "hit" && b.kind !== "burst") return;
    onLand?.(
      !!fight?.units?.some((u) => u.id === b.to && !u.enemy),
      !!(b.weak || b.crit),
    );
  });
  useEffect(() => {
    if (!beat) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const now = setTimeout(() => setAt(Infinity));
      return () => clearTimeout(now);
    }
    landed(beat);
    const t = setTimeout(() => setAt(at + 1), beat.n === undefined ? 650 : 800);
    return () => clearTimeout(t);
  }, [beat, at]);
  // Life as it stood at this moment of the round.
  const units = (fight?.units ?? []).map((u) => {
    if (!beat) return u;
    const mine = beats.map((b) => b.to === u.id && b.left !== undefined);
    const before = mine.lastIndexOf(true, at);
    const after = mine.indexOf(true, at);
    return {
      ...u,
      hp:
        before >= 0
          ? beats[before].left!
          : after >= 0
            ? beats[after].was!
            : u.hp,
    };
  });
  return { beat, units, at };
}
type Play = ReturnType<typeof usePlayback>;
// What the moment did to one of them.
function felt(fight: Fight, { beat }: Play, id: string) {
  if (!fight.beats) return { ...dealt(fight, id), crit: false, missed: false };
  const mine = beat?.to === id ? beat : undefined;
  return {
    sum: mine ? change(mine) : 0,
    weak: !!mine?.weak,
    crit: !!mine?.crit,
    missed: mine?.kind === "miss",
  };
}
// The foe fills the whole page behind everything else.
export function Arena({
  fight,
  play,
  art,
}: {
  fight: Fight;
  play: Play;
  art?: Scenery;
}) {
  const id = art?.foe ?? art?.place;
  const url = useImage(id);
  const way = id ? art?.motions?.[id] : undefined;
  const turn = fight.beats ? play.at : (fight.round ?? 0);
  const struck = play.units.some(
    (u) => u.enemy && felt(fight, play, u.id).sum < 0,
  );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div
        className={
          "absolute inset-0 " + (struck ? "fight-struck-" + (turn % 2) : "")
        }
      >
        {url ? (
          <Moving motion={way} spot={way?.to ?? rest} first move={null}>
            <Picture url={url} at={0} />
          </Moving>
        ) : (
          <div className="fight-bare flex h-full items-center justify-center">
            <Icon name="sword" size={84} />
          </div>
        )}
      </div>
      <div className="fight-shade absolute inset-0" />
    </div>
  );
}
// What it is up to, so the reader can answer it.
const plans = (u: Unit) =>
  u.charged
    ? "힘을 모으고 있어요. 다음 공격이 두 배예요."
    : u.guard
      ? "몸을 지키고 있어요."
      : u.next === 2
        ? "다음엔 두 번 움직여요."
        : u.next === 0
          ? "다음엔 움직이지 못해요."
          : "";
export function Foes({ fight, play }: { fight: Fight; play: Play }) {
  const foes = play.units.filter((u) => u.enemy);
  const many = foes.length > 1;
  const turn = fight.beats ? play.at : (fight.round ?? 0);
  const plan = many
    ? foes
        .filter((u) => u.hp && u.charged)
        .map((u) => u.id)
        .join(", ")
    : plans(foes[0]);
  return (
    <section
      aria-label="적"
      className="fight-stage relative flex shrink-0 flex-col items-center px-5 pt-3 text-center text-white"
    >
      <div
        className={
          many
            ? "grid w-full auto-cols-fr grid-flow-col gap-3.5"
            : "w-[262px] max-w-full"
        }
      >
        {foes.map((u) => {
          const { sum, weak, crit, missed } = felt(fight, play, u.id);
          // The letter that tells a group apart stays when a long name is cut.
          const letter = many ? / ([A-Z])$/.exec(u.id)?.[1] : undefined;
          return (
            <div
              key={u.id}
              role="group"
              aria-label={u.id}
              className={"relative " + (u.hp ? "" : "opacity-45")}
            >
              <b
                className={
                  "flex justify-center gap-1 font-serif leading-[1.5] " +
                  (many ? "text-[14px]" : "text-[22px]")
                }
              >
                <span className="truncate">
                  {letter ? u.id.slice(0, -2) : u.id}
                </span>
                {letter}
              </b>
              <div className="mt-1.5">
                <Bar u={u} by={sum} />
              </div>
              <p className="mt-1.5 flex min-h-[18px] flex-wrap justify-center gap-x-2">
                {many && !!u.hp && u.charged && (
                  <span className="text-[12px] text-[#FFE4B4]">힘 모음</span>
                )}
                {!!u.hp && <Marks u={u} />}
              </p>
              {(!!sum || missed) && (
                <span
                  key={turn}
                  aria-hidden
                  className={
                    "fight-hit pointer-events-none absolute inset-x-0 font-serif font-bold leading-none " +
                    (many ? "top-[84px]" : "top-[calc(var(--tall)*.16)]")
                  }
                >
                  {(crit || weak) && (
                    <small className="mb-1.5 block text-[14px] text-[#FFE0AD]">
                      {crit ? "치명타" : "약점"}
                    </small>
                  )}
                  <span
                    className={
                      (many ? "text-[30px] " : "text-[46px] ") +
                      (sum > 0 ? "text-[#9BE8C0]" : "")
                    }
                  >
                    {sum ? (sum > 0 ? "+" + sum : "−" + -sum) : "빗나감"}
                  </span>
                </span>
              )}
            </div>
          );
        })}
      </div>
      <p
        role="status"
        className="fight-line min-h-[22px] text-[13px] leading-[1.7]"
      >
        {play.beat ? (
          <span key={turn} className="font-serif text-[15px]">
            {caption(play.beat)}
          </span>
        ) : (
          plan && (
            <span className="text-[#FFE4B4]">
              {many ? plan + " · 다음 공격이 두 배예요." : plan}
            </span>
          )
        )}
      </p>
    </section>
  );
}
export function Ours({
  fight,
  play,
  art,
}: {
  fight: Fight;
  play: Play;
  art?: Scenery;
}) {
  const turn = fight.beats ? play.at : (fight.round ?? 0);
  return (
    <section
      aria-label="우리 편"
      className="fight-stage flex shrink-0 flex-col gap-2 px-[22px] text-white"
    >
      {play.units
        .filter((u) => !u.enemy)
        .map((u) => {
          const { sum } = felt(fight, play, u.id);
          const level = fight.fighters?.find((f) => f.id === u.id)?.level;
          return (
            <div
              key={u.id}
              role="group"
              aria-label={named(u.id)}
              className="flex items-center gap-3"
            >
              <span
                key={turn}
                className={
                  "rounded-full " +
                  (sum < 0 ? "fight-hurt" : "") +
                  (u.hp ? "" : " grayscale")
                }
              >
                <Face id={art?.people[u.id]} size={48} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="mb-1.5 flex items-baseline gap-2 text-[14px] leading-[1.5]">
                  <b className="truncate">{named(u.id).split(" ")[0]}</b>
                  {!!level && !u.states?.length && (
                    <small className="shrink-0 text-[12px] text-white/70">
                      Lv.{level}
                    </small>
                  )}
                  <Marks u={u} />
                  {!!sum && (
                    <b
                      key={turn}
                      className={
                        "fight-hit ml-auto shrink-0 " +
                        (sum < 0 ? "text-[#FF9FB2]" : "text-[#9BE8C0]")
                      }
                    >
                      {sum > 0 ? "+" + sum : "−" + -sum}
                    </b>
                  )}
                  <span
                    className={
                      "shrink-0 text-white/75 " + (sum ? "" : "ml-auto")
                    }
                  >
                    <small className="mr-1.5 text-[12px]">체력</small>
                    <b className="text-white">{u.hp}</b> / {u.hpMax}
                  </span>
                  {!!u.mpMax && (
                    <span className="shrink-0">
                      <small className="mr-1.5 text-[12px] text-white/75">
                        마력
                      </small>
                      <b>{u.mp}</b>
                    </span>
                  )}
                </p>
                <Bar u={u} by={sum} />
              </div>
            </div>
          );
        })}
    </section>
  );
}
type Menu = "attack" | "skills" | "guard" | "items" | "flee";
type Choice = {
  name: string;
  note?: string;
  off?: boolean;
  act: () => void;
};
// Five round buttons. What needs a closer choice unfolds over the words.
export function Moves({
  fight,
  ready,
  onMove,
  onOpen,
}: {
  fight: Fight;
  // False while the words are still being read or written.
  ready: boolean;
  onMove: (command: string) => void;
  onOpen?: (open: boolean) => void;
}) {
  const [menu, setMenu] = useState<Menu | null>(null);
  // A move that still needs to be told whom it is for.
  const [aim, setAim] = useState<Move | null>(null);
  const show = (next: Menu | null, move: Move | null = null) => {
    setMenu(next);
    setAim(move);
    onOpen?.(!!next);
  };
  const moves = ready ? (fight.moves ?? []) : [];
  const of = (...kinds: string[]) =>
    moves.filter((m) => kinds.includes(m.kind));
  // The plain blow, and in older works those that cost something after it.
  const blows = of("attack").toSorted((a, b) => a.mana - b.mana);
  const away = of("flee", "surrender");
  const send = (command: string) => {
    show(null);
    onMove(command);
  };
  const living = (enemy: boolean) =>
    (fight.units ?? []).filter((u) => u.enemy === enemy && u.hp > 0);
  const marks = (m: Move) =>
    !fight.beats
      ? []
      : m.scope === "ally"
        ? living(false)
        : m.kind === "attack" || m.scope === "one"
          ? living(true)
          : [];
  const pick = (m: Move, from: Menu) =>
    marks(m).length > 1 ? show(from, m) : send(m.command);
  const note = (m: Move) =>
    m.kind === "flee"
      ? fight.escape
        ? "성공 " + fight.escape + "%"
        : "도망칠 수 없어요"
      : m.off ||
        [m.note, m.mana && "마력 " + m.mana].filter(Boolean).join(" · ");
  const row = (m: Move, from: Menu): Choice => ({
    name: m.command.replace(/^사용 · /, "") + (m.left ? " ×" + m.left : ""),
    note: note(m),
    off: !!m.off || (m.kind === "flee" && !fight.escape),
    act: () => pick(m, from),
  });
  const buttons: [Menu, Shape, string, Move[]][] = [
    ["attack", "sword", "공격", blows],
    ["skills", "bolt", "기술", of("skill")],
    ["guard", "shield", "방어", of("guard")],
    ["items", "box", "아이템", of("use")],
    ["flee", "run", "도주", away],
  ];
  const rows: Choice[] = !menu
    ? []
    : aim
      ? marks(aim).map((u) => ({
          name: named(u.id),
          note: u.hp + " / " + u.hpMax,
          act: () => send(aim.command + " → " + u.id),
        }))
      : buttons.find(([k]) => k === menu)![3].map((m) => row(m, menu));
  return (
    <div
      role="group"
      aria-label="전투 행동"
      className="relative shrink-0 px-[22px] pb-1 pt-4"
    >
      {menu && !!rows.length && (
        <div className="fight-menu absolute inset-x-[22px] bottom-[calc(100%+62px)] z-10 rounded-[18px] px-4 py-1">
          {aim && (
            <p className="pt-2.5 text-[13px] text-[var(--high)]">
              {aim.command.replace(/^사용 · /, "")} · 누구에게 쓸까요?
            </p>
          )}
          <div className="st-strip max-h-[min(260px,calc(var(--tall)*.34))] overflow-y-auto">
            {rows.map((r) => (
              <button
                key={r.name}
                type="button"
                disabled={r.off}
                onClick={r.act}
                className="fight-row flex min-h-[50px] w-full items-center justify-between gap-3 text-left disabled:opacity-45"
              >
                <b className="shrink-0 font-serif text-[16px]">{r.name}</b>
                <span className="text-right text-[13px] leading-[1.4] text-[#D6C6D8]">
                  {r.note}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex justify-between">
        {buttons.map(([key, icon, name, list]) => (
          <button
            key={key}
            type="button"
            disabled={!list.length}
            aria-expanded={menu === key}
            onClick={() => {
              if (menu === key) return show(null);
              // Nothing more to choose here, so it happens at once.
              if (key === "guard" || (key === "attack" && blows.length < 2))
                return pick(list[0], key);
              show(key);
            }}
            className="fight-key flex w-[62px] flex-col items-center gap-1.5 text-[13px] text-white transition-opacity disabled:opacity-40"
          >
            <i className="flex h-[54px] w-[54px] items-center justify-center rounded-full">
              <Icon name={icon} size={22} />
            </i>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
