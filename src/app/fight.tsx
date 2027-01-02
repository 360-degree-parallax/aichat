"use client";
import { useState, type CSSProperties } from "react";
import type { Scenery } from "../lib/scenery";
import { Backdrop, Face } from "./backdrop";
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
};
export type Move = {
  command: string;
  kind: string;
  mana: number;
  note?: string;
  left?: number;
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
  moves?: Move[];
  reward?: {
    xp: number;
    gold?: number;
    loot: { item: string; count: number }[];
  };
  gains?: { id: string; xp: number; levels: number }[];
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
function Row({
  u,
  fight,
  level,
  half,
}: {
  u: Unit;
  fight: Fight;
  level?: number;
  // Foes in a group stand two in a row.
  half?: boolean;
}) {
  const { sum, weak } = dealt(fight, u.id);
  const part = (u.hp / u.hpMax) * 100;
  // The letter that tells a group apart stays when a long name is cut.
  const letter = half ? / ([A-Z])$/.exec(u.id)?.[1] : undefined;
  return (
    <div
      key={fight.round}
      role="group"
      aria-label={`${named(u.id)}, 체력 ${u.hpMax} 중 ${u.hp}`}
      className={"flex flex-col gap-1 " + (u.hp ? "" : "opacity-45")}
    >
      <div
        aria-hidden
        className="flex items-baseline gap-2 text-[13px] leading-[1.35]"
      >
        <b
          className={
            "min-w-0 truncate font-serif " +
            (half
              ? "text-[13px] tracking-[-.02em]"
              : u.enemy
                ? "text-[25px] leading-[1.3] tracking-[-.02em]"
                : "text-[15px]")
          }
        >
          {letter ? u.id.slice(0, -2) : named(u.id)}
        </b>
        {letter && (
          <b className="-ml-1 shrink-0 font-serif text-[13px]">{letter}</b>
        )}
        {u.enemy && fight.boss && (
          <span className="shrink-0 text-[11px] font-bold text-[#FF9DBF]">
            보스
          </span>
        )}
        {level !== undefined && (
          <span className="shrink-0 text-[12px] text-white/70">Lv.{level}</span>
        )}
        {!!u.mpMax && !u.enemy && (
          <span className="shrink-0 text-[12px] text-[#A9C4FF]">
            마력 {u.mp}
          </span>
        )}
        {!!u.poison && (
          <span className="shrink-0 text-[12px] text-[#C9A4FF]">중독</span>
        )}
        {u.stun && (
          <span className="shrink-0 text-[12px] text-[#FFD48A]">기절</span>
        )}
        <span className="ml-auto flex shrink-0 items-baseline gap-2 tabular-nums">
          {!!sum && (!u.enemy || half) && (
            <b
              className={
                "fight-hit text-[15px] " +
                (sum > 0 ? "text-[#9BE8C0]" : "text-[#FF9DBF]")
              }
            >
              {weak && <small className="mr-1 text-[11px]">약점</small>}
              {sum > 0 ? "+" + sum : "−" + -sum}
            </b>
          )}
          <span>
            <b>{u.hp}</b>
            {!half && <span className="text-white/70"> / {u.hpMax}</span>}
          </span>
        </span>
      </div>
      <span
        aria-hidden
        className="relative block h-[7px] overflow-hidden rounded-full bg-white/15"
      >
        {/* The part just lost stays pale for a moment. */}
        <i
          className="absolute inset-y-0 left-0 rounded-full bg-white/70 transition-[width] delay-500 duration-700 motion-reduce:transition-none"
          style={{ width: part + "%" }}
        />
        <i
          className={
            "absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 motion-reduce:transition-none " +
            (u.enemy
              ? "bg-[linear-gradient(90deg,#8E2C4E,#FF5C7F)]"
              : "bg-[linear-gradient(90deg,#FF5C93,#B45CF0)]")
          }
          style={{ width: part + "%" }}
        />
      </span>
      {!!u.mpMax && !u.enemy && (
        <span
          aria-label={`마력 ${u.mpMax} 중 ${u.mp}`}
          role="img"
          className="block h-[3px] overflow-hidden rounded-full bg-white/15"
        >
          <i
            className="block h-full rounded-full bg-[#8FB4FF] transition-[width] duration-500"
            style={{ width: (u.mp / u.mpMax) * 100 + "%" }}
          />
        </span>
      )}
    </div>
  );
}
const ends: Record<string, string> = {
  victory: "이겼어요",
  defeat: "쓰러졌어요",
  escape: "빠져나왔어요",
  surrender: "항복했어요",
};
// The foe as a picture with its life under it, and our side with their faces.
export function Health({
  fight,
  done,
  art,
}: {
  fight: Fight;
  done: boolean;
  art?: Scenery;
}) {
  const units = fight.units ?? [];
  const foes = units.filter((u) => u.enemy);
  const ours = units.filter((u) => !u.enemy);
  const level = (id: string) => fight.fighters?.find((f) => f.id === id)?.level;
  const over = done && !fight.active && ends[fight.result?.result ?? ""];
  const beaten = !fight.active && fight.result?.result === "victory";
  const won = [
    fight.reward?.xp && "경험치 +" + fight.reward.xp,
    fight.reward?.gold &&
      (fight.currency ?? "골드") +
        " +" +
        fight.reward.gold.toLocaleString("ko"),
    ...(fight.reward?.loot.map((l) => l.item + " " + l.count + "개") ?? []),
    fight.gains?.some((g) => g.levels) && "레벨 상승",
  ].filter(Boolean);
  const picture = art?.foe ?? art?.place;
  const blows = foes.map((u) => dealt(fight, u.id));
  const harm = blows.reduce((n, b) => n + b.sum, 0);
  return (
    <section
      aria-label="전투"
      data-over={beaten || undefined}
      className="fight-stage relative z-[7] -mt-[58px] flex shrink-0 flex-col text-white"
    >
      <div className="relative flex h-[clamp(190px,calc(var(--tall,800px)*.36),320px)] flex-col justify-end px-6">
        {picture ? (
          <div
            className={
              "absolute inset-0 " +
              // Two names for one blow, so it lands anew each round.
              (harm < 0 ? "fight-struck-" + ((fight.round ?? 0) % 2) : "")
            }
          >
            <Backdrop id={picture} className="inset-y-0" />
          </div>
        ) : (
          <div
            aria-hidden
            className="fight-bare absolute inset-0 flex items-center justify-center"
          >
            <Icon name="sword" size={84} />
          </div>
        )}
        {harm < 0 && !over && (
          <span
            key={"h" + fight.round}
            aria-hidden
            className="fight-hit absolute right-6 top-[38%] flex flex-col items-end font-serif font-bold leading-none [text-shadow:0_3px_18px_#000,0_0_2px_#000]"
          >
            {blows.some((b) => b.weak) && (
              <small className="mb-1 text-[15px] text-[#FFE0AD]">약점</small>
            )}
            <span className="text-[58px] tracking-[-.04em]">−{-harm}</span>
          </span>
        )}
        {over ? (
          <div role="status" className="relative pb-2 text-center">
            <span className="mood-title block text-[44px]">{over}</span>
            {!!won.length && (
              <span className="mt-2 flex flex-wrap justify-center gap-1.5">
                {won.map((w) => (
                  <span
                    key={w as string}
                    className="rounded-full bg-black/55 px-3 py-1.5 text-[14px] text-[#FFE0AD]"
                  >
                    {w}
                  </span>
                ))}
              </span>
            )}
          </div>
        ) : (
          <div
            className={
              "relative grid gap-x-5 gap-y-2 " +
              (foes.length > 1 ? "grid-cols-2" : "")
            }
          >
            {foes.map((u) => (
              <Row key={u.id} u={u} fight={fight} half={foes.length > 1} />
            ))}
          </div>
        )}
      </div>
      {!over && (
        <div className="flex flex-col gap-2 px-6 pb-1 pt-3.5">
          {ours.map((u) => (
            <div key={u.id} className="flex items-center gap-3">
              <span
                key={fight.round}
                className={
                  "rounded-full " +
                  (dealt(fight, u.id).sum < 0 ? "fight-hurt" : "") +
                  (u.hp ? "" : " grayscale")
                }
              >
                <Face id={art?.people[u.id]} size={48} />
              </span>
              <div className="min-w-0 flex-1">
                <Row u={u} fight={fight} level={level(u.id)} />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
const icons: Record<string, Shape> = {
  attack: "sword",
  guard: "shield",
  flee: "run",
  use: "box",
};
// The moves of this round, where the choices usually stand.
export function Moves({
  fight,
  onMove,
  onWrite,
}: {
  fight: Fight;
  onMove: (command: string) => void;
  onWrite?: () => void;
}) {
  const [bag, setBag] = useState(false);
  // The plain blow comes first, and those that cost something after it.
  const moves = (fight.moves ?? []).toSorted((a, b) =>
    a.kind === "attack" && b.kind === "attack" ? a.mana - b.mana : 0,
  );
  const items = moves.filter((m) => m.kind === "use");
  const yielding = moves.find((m) => m.kind === "surrender");
  const main = moves.filter((m) =>
    ["attack", "guard", "flee"].includes(m.kind),
  );
  // An odd number of tiles would leave a hole, so fleeing joins the small row.
  const even = (main.length + +!!items.length) % 2 === 0;
  const flee = even ? undefined : main.find((m) => m.kind === "flee");
  const note = (m: Move) =>
    m.kind === "guard"
      ? "받는 피해 절반"
      : m.kind === "flee"
        ? fight.escape
          ? "성공 " + fight.escape + "%"
          : "도망칠 수 없어요"
        : m.mana
          ? "마력 " + m.mana
          : (m.note ?? "");
  const tile = (
    key: string,
    icon: Shape,
    name: string,
    under: string,
    act: () => void,
    off = false,
    i = 0,
  ) => (
    <button
      key={key}
      type="button"
      disabled={off}
      onClick={act}
      style={{ "--i": i } as CSSProperties}
      className="fight-move flex min-h-[58px] items-center gap-3 rounded-2xl px-3.5 text-left disabled:opacity-45"
    >
      <Icon name={icon} size={20} />
      <span className="min-w-0">
        <b className="block font-serif text-[16px] leading-[1.35] [overflow-wrap:anywhere]">
          {name}
        </b>
        {under && (
          <span className="block text-[12px] leading-[1.4] text-[#D6C6D8]">
            {under}
          </span>
        )}
      </span>
    </button>
  );
  const small =
    "flex min-h-11 items-center gap-2 px-2 font-serif text-[14px] text-[var(--high)]";
  return (
    <div role="group" aria-label="전투 행동" className="flex flex-col gap-1">
      <div className="grid grid-cols-2 gap-2">
        {bag
          ? items.map((m, i) =>
              tile(
                m.command,
                "box",
                m.command.replace(/^사용 · /, "") +
                  (m.left ? " ×" + m.left : ""),
                m.note ?? "",
                () => onMove(m.command),
                false,
                i,
              ),
            )
          : [
              ...main
                .filter((m) => m !== flee)
                .map((m, i) =>
                  tile(
                    m.command,
                    icons[m.kind],
                    m.command,
                    note(m),
                    () => onMove(m.command),
                    m.kind === "flee" && !fight.escape,
                    i,
                  ),
                ),
              ...(items.length
                ? [
                    tile(
                      "items",
                      "box",
                      "아이템",
                      items.length + "종류",
                      () => setBag(true),
                      false,
                      3,
                    ),
                  ]
                : []),
            ]}
      </div>
      <div className="flex justify-between">
        {bag ? (
          <button type="button" className={small} onClick={() => setBag(false)}>
            <Icon name="left" size={14} />
            돌아가기
          </button>
        ) : (
          <>
            {onWrite ? (
              <button type="button" className={small} onClick={onWrite}>
                <Icon name="pen" size={14} />
                직접 쓰기
              </button>
            ) : (
              <span />
            )}
            {flee && (
              <button
                type="button"
                className={small + " disabled:opacity-60"}
                disabled={!fight.escape}
                onClick={() => onMove(flee.command)}
              >
                {flee.command}
                <span className="font-sans text-[12px]">{note(flee)}</span>
              </button>
            )}
            {yielding && (
              <button
                type="button"
                className={small}
                onClick={() => onMove(yielding.command)}
              >
                {yielding.command}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
