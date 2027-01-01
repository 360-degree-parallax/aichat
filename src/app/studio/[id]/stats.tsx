"use client";
import { useState } from "react";
import { kindOf } from "../../../lib/bonds";
import type { Stat } from "../../../lib/stats";
import { newStat, type Full } from "../../../lib/upgrade";
import {
  Area,
  Box,
  Button,
  Chip,
  Choice,
  Dialog,
  Grip,
  Head,
  Input,
  Label,
  moved,
  NumberInput,
  Pic,
  Select,
  Square,
  Switch,
  useSort,
} from "../ui";
import { useEditor } from "./editor";
// Says what in the story looks at a stat.
const waits = (d: Full, key: string) => {
  const list = (d.plot?.world?.beats ?? []).filter((b) =>
    b.stats?.some((c) => c.stat.startsWith(key)),
  );
  const ends = list.filter((b) => b.kind === "ending").length,
    rest = list.length - ends;
  return list.length
    ? "스토리 설계의 " +
        [rest && "사건 " + rest + "개", ends && "결말 " + ends + "개"]
          .filter(Boolean)
          .join("와 ") +
        "가 이 값을 보고 열려요."
    : "기획서의 사건과 결말에 ‘호감 60’처럼 적으면 이 값을 보고 열려요.";
};
const kinds = { text: "문자", number: "숫자", time: "시간" };
const every = (d: Full) => [...d.stats.player, ...d.stats.cast];
// Nothing may keep pointing at a number that no longer exists.
function forget(d: Full, gone: (id: string) => boolean) {
  for (const e of [...d.events, ...d.lorebook])
    e.conditions = e.conditions.filter((c) => !gone(c.stat));
  for (const e of d.events) e.effects = e.effects.filter((c) => !gone(c.stat));
}
const first = (s: Stat) => s.start || s.members[0]?.start || "";
const percent = (s: Stat) =>
  s.type === "number" && s.min !== null && s.max !== null && s.max > s.min
    ? Math.min(
        100,
        Math.max(0, ((Number(first(s)) - s.min) / (s.max - s.min)) * 100),
      )
    : null;
function Group({
  title,
  who,
  max,
  selected,
  onSelect,
}: {
  title: string;
  who: "player" | "cast";
  max: number;
  selected: string;
  onSelect: (key: string) => void;
}) {
  const { d, change } = useEditor();
  const list = d.stats[who];
  const sort = useSort((a, b) =>
    change((d) => void (d.stats[who] = moved(d.stats[who], a, b))),
  );
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between pb-1.5 pl-2.5 pr-0.5">
        <h2 className="font-bold">
          {title}{" "}
          <span className="text-[12px] font-normal text-[#71717A]">
            {list.length} / {max}
          </span>
        </h2>
        <Square
          icon="plus"
          size={30}
          label={title + " 추가"}
          disabled={list.length >= max}
          onClick={() => {
            const key = crypto.randomUUID();
            change((d) => {
              d.stats[who].push(
                newStat(
                  key,
                  who === "cast"
                    ? {
                        type: "number",
                        min: 0,
                        max: 100,
                        members: d.cast
                          .slice(0, 1)
                          .map((c) => ({ id: c.id, start: "" })),
                      }
                    : {},
                ),
              );
            });
            onSelect(key);
          }}
        />
      </div>
      <div className="st-strip flex gap-1 max-md:overflow-x-auto md:flex-col">
        {list.map((s, i) => {
          const on = s.key === selected;
          return (
            <div
              key={s.key}
              {...sort.row(i)}
              className={
                "group flex items-center rounded-[10px] max-md:shrink-0 " +
                (on ? "bg-[#FCE7F0] " : "hover:bg-[#F1F1F3] ") +
                (sort.over === i ? "ring-2 ring-[#DC397D]" : "")
              }
            >
              <button
                type="button"
                aria-current={on || undefined}
                onClick={() => onSelect(s.key)}
                className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-[9px] text-left"
              >
                <span className="min-w-0 flex-1">
                  <span
                    className={
                      "block truncate " + (on ? "font-bold" : "font-semibold")
                    }
                  >
                    {s.name || "새 상태값"}
                  </span>
                  <span
                    className={
                      "block text-[12px] " +
                      (on ? "text-[#9D1F54]" : "text-[#71717A]")
                    }
                  >
                    {kinds[s.type]} ·{" "}
                    {s.key === "time" ? "필수" : s.visible ? "표시" : "숨김"}
                  </span>
                </span>
                {d.stats.lead === s.key && (
                  <Chip tone={on ? "white" : "gray"}>대표</Chip>
                )}
              </button>
              {list.length > 1 && (
                <span className="pr-1 opacity-0 focus-within:opacity-100 group-hover:opacity-100 max-md:hidden">
                  <Grip {...sort.handle(i, list.length, s.name || "상태값")} />
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
function Pins() {
  const { d, change } = useEditor();
  const [open, setOpen] = useState(false);
  const { pinned } = d.stats;
  const sort = useSort((a, b) =>
    change((d) => void (d.stats.pinned = moved(d.stats.pinned, a, b))),
  );
  const free = every(d).filter((s) => s.visible && !pinned.includes(s.key));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="whitespace-nowrap pr-1 font-bold">
        플레이용 상태값{" "}
        <span className="text-[12px] font-normal text-[#71717A]">
          {pinned.length} / 5
        </span>
      </h2>
      {pinned.map((key, i) => {
        const s = every(d).find((s) => s.key === key);
        if (!s) return null;
        const gauge = percent(s);
        return (
          <div
            key={key}
            {...sort.row(i)}
            className={
              "flex h-9 items-center gap-2 whitespace-nowrap rounded-[10px] border bg-white pl-1 pr-1 text-[13px] " +
              (sort.over === i ? "border-[#DC397D]" : "border-[#E4E4E7]")
            }
          >
            <Grip {...sort.handle(i, pinned.length, s.name || "상태값")} />
            <span className="text-[#52525B]">{s.name || "새 상태값"}</span>
            <b>{first(s) && first(s) + s.unit}</b>
            {gauge !== null && (
              <span className="h-[5px] w-11 overflow-hidden rounded-full bg-[#E4E4E7]">
                <span
                  className="block h-full bg-[#DC397D]"
                  style={{ width: gauge + "%" }}
                />
              </span>
            )}
            <Square
              icon="x"
              bare
              size={26}
              label={(s.name || "상태값") + " 빼기"}
              onClick={() => change((d) => void d.stats.pinned.splice(i, 1))}
            />
          </div>
        );
      })}
      {pinned.length < 5 && free.length > 0 && (
        <Button
          look="dashed"
          icon="plus"
          className="text-[13px]!"
          onClick={() => setOpen(true)}
        >
          추가
        </Button>
      )}
      {open && (
        <Dialog title="화면 위에 고정할 상태값" onClose={() => setOpen(false)}>
          <div className="flex flex-wrap gap-2">
            {free.map((s) => (
              <Button
                key={s.key}
                onClick={() => {
                  change((d) => void d.stats.pinned.push(s.key));
                  setOpen(false);
                }}
              >
                {s.name || "새 상태값"}
              </Button>
            ))}
          </div>
        </Dialog>
      )}
    </div>
  );
}
export function StatsScreen() {
  const { d, item, select } = useEditor();
  const all = every(d);
  const s = all[Math.min(item, all.length - 1)];
  const [wanted, setWanted] = useState<string | null>(null);
  // A new stat is selected by key, because its place is known only afterwards.
  const shown = all.find((x) => x.key === wanted) ?? s;
  const pick = (key: string) => {
    setWanted(key);
    const at = all.findIndex((x) => x.key === key);
    if (at >= 0) select(at);
  };
  return (
    <div className="st-scroll flex min-w-0 flex-1 flex-col max-md:overflow-y-auto">
      <div className="flex shrink-0 flex-col gap-3 border-b border-[#E4E4E7] px-4 pb-3.5 pt-4 md:px-7">
        <Head
          title="상태값"
          note="플레이하는 동안 변하는 값이에요. 매 턴 AI가 대화를 읽고 바꿔요. 플레이용으로 고른 값은 화면 위에 이 순서로 고정돼요."
        />
        <Pins />
      </div>
      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <section
          aria-label="상태값 목록"
          className="st-scroll flex shrink-0 flex-col gap-6 border-[#E4E4E7] bg-[#FAFAFB] px-3 py-4 max-md:border-b md:w-[232px] md:overflow-y-auto md:border-r"
        >
          <Group
            title="주인공 상태"
            who="player"
            max={5}
            selected={shown?.key}
            onSelect={pick}
          />
          <Group
            title="캐릭터 상태"
            who="cast"
            max={3}
            selected={shown?.key}
            onSelect={pick}
          />
        </section>
        {shown ? (
          <Edit key={shown.key} s={shown} onRemoved={() => setWanted(null)} />
        ) : (
          <p className="m-auto p-8 text-[#71717A]">상태값을 추가해 주세요.</p>
        )}
      </div>
    </div>
  );
}
function Edit({ s, onRemoved }: { s: Stat; onRemoved: () => void }) {
  const { d, change } = useEditor();
  const [adding, setAdding] = useState(false);
  const own = d.stats.player.some((x) => x.key === s.key);
  const fixed = s.key === "time";
  const lead = d.stats.lead === s.key;
  const pinned = d.stats.pinned.includes(s.key);
  const at = (d: Full) => every(d).find((x) => x.key === s.key)!;
  const set = (patch: Partial<Stat>) =>
    change((d) => void Object.assign(at(d), patch));
  const pin = (d: Full) => {
    if (!d.stats.pinned.includes(s.key) && d.stats.pinned.length < 5)
      d.stats.pinned.push(s.key);
  };
  const others = d.cast.filter((c) => !s.members.some((m) => m.id === c.id));
  const top = every(d).find((x) => x.key === d.stats.lead);
  const gauge = percent(s);
  const place = d.backgrounds.find((b) => b.assetId)?.assetId;
  const face = (own ? d.cast[0] : d.cast.find((c) => c.id === s.members[0]?.id))
    ?.visuals?.portrait;
  const startField = (
    value: string,
    label: string,
    onChange: (v: string) => void,
  ) => (
    <input
      aria-label={label}
      className="h-[38px] w-[120px] rounded-[10px] border border-[#E4E4E7] px-3"
      maxLength={30}
      inputMode={s.type === "number" ? "numeric" : undefined}
      placeholder="AI가 정함"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
  return (
    <main className="st-scroll min-w-0 flex-1 md:overflow-y-auto">
      <div className="flex gap-7 px-4 pb-10 pt-5 max-xl:flex-col md:px-7">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[18px] font-bold">{s.name || "새 상태값"}</h2>
              <Chip>{own ? "주인공 상태" : "캐릭터 상태"}</Chip>
              {lead && <Chip tone="pink">대표</Chip>}
            </div>
            {!fixed && (
              <Button
                icon="trash"
                small
                onClick={() => {
                  change(
                    (d) => {
                      d.stats.player = d.stats.player.filter(
                        (x) => x.key !== s.key,
                      );
                      d.stats.cast = d.stats.cast.filter(
                        (x) => x.key !== s.key,
                      );
                      d.stats.pinned = d.stats.pinned.filter(
                        (k) => k !== s.key,
                      );
                      if (lead) d.stats.lead = null;
                      forget(d, (id) => id.split(":")[0] === s.key);
                    },
                    (s.name || "상태값") + " 상태값을 삭제했어요.",
                  );
                  onRemoved();
                }}
              >
                삭제
              </Button>
            )}
          </div>
          <Input
            label="이름"
            required
            max={10}
            placeholder="예: 체력"
            value={s.name}
            onChange={(name) => set({ name })}
          />
          {!fixed && (
            <div className="flex flex-col gap-2">
              <Label text="유형" />
              <Choice<Stat["type"]>
                label="유형"
                value={s.type}
                onChange={(type) =>
                  change((d) => {
                    if (type !== "number")
                      forget(d, (id) => id.split(":")[0] === s.key);
                    Object.assign(
                      at(d),
                      type === "number"
                        ? { type, min: s.min ?? 0, max: s.max ?? 100 }
                        : { type, min: null, max: null, unit: "" },
                    );
                  })
                }
                options={[
                  ["text", "문자", "AI가 쓴 말 그대로"],
                  ["number", "숫자", "단위와 게이지로"],
                  ["time", "시간", "날짜와 시각"],
                ]}
              />
            </div>
          )}
          {s.type === "time" && (
            <Select
              label="표시 방식"
              value={s.format}
              onChange={(v) => set({ format: v as Stat["format"] })}
              options={[
                ["standard", "표준 · 2026-12-28 (월) 23:40"],
                ["free", "자유 · 1일차 밤 11:40, 보름달 뜬 밤"],
              ]}
            />
          )}
          {s.type === "number" && (
            <div className="flex gap-3">
              <Input
                className="flex-1"
                label="단위"
                max={8}
                placeholder="예: 점"
                value={s.unit}
                onChange={(unit) => set({ unit })}
              />
              <NumberInput
                label="최소값"
                value={s.min}
                onChange={(min) => set({ min })}
              />
              <NumberInput
                label="최대값"
                value={s.max}
                onChange={(max) => set({ max })}
              />
            </div>
          )}
          {s.min !== null && s.max !== null && s.min >= s.max && (
            <p className="-mt-3 text-[13px] text-[#9D1F54]">
              최대값은 최소값보다 커야 해요.
            </p>
          )}
          {!own && s.type === "number" && kindOf(s.name) && (
            <p className="rounded-[14px] bg-[#FCE7F0] px-4 py-3 text-[14px] leading-6 text-[#9D1F54]">
              <b className="block text-[#18181B]">이 값이 이야기를 움직여요</b>
              {waits(d, s.key)}
            </p>
          )}
          <Area
            label="출력 규칙"
            required={s.type !== "time"}
            hidden
            max={300}
            rows={4}
            placeholder={
              s.type === "time"
                ? "예: 대화 한 번에 5분쯤 흐른다. 자고 나면 다음 날 아침이 된다."
                : "무엇을 하면 얼마나 바뀌는지 적어요.\n예: 싸우다 다치면 -10, 하룻밤 쉬면 +10."
            }
            error={
              !s.rule && s.type !== "time"
                ? "출력 규칙이 비어 있으면 발행할 수 없어요."
                : undefined
            }
            value={s.rule}
            onChange={(rule) => set({ rule })}
          />
          {own ? (
            <Input
              label="시작값"
              max={30}
              numeric={s.type === "number"}
              placeholder="비워 두면 AI가 이야기에 맞게 정해요"
              value={s.start}
              onChange={(start) => set({ start })}
            />
          ) : (
            <div className="flex flex-col gap-2">
              <Label text="캐릭터 선택" required>
                {others.length > 0 && (
                  <Button icon="plus" small onClick={() => setAdding(true)}>
                    캐릭터 추가
                  </Button>
                )}
              </Label>
              {s.members.length ? (
                <ul className="overflow-hidden rounded-xl border border-[#E4E4E7]">
                  {s.members.map((m, i) => {
                    const c = d.cast.find((c) => c.id === m.id);
                    return (
                      <li
                        key={m.id}
                        className="flex h-14 items-center gap-3 border-[#F4F4F5] px-3 not-first:border-t"
                      >
                        <Pic
                          id={c?.visuals?.portrait}
                          alt=""
                          className="h-9 w-9 rounded-[9px]"
                        />
                        <span className="min-w-0 flex-1 truncate font-semibold">
                          {c?.name || "이름 없음"}
                        </span>
                        <span className="text-[13px] text-[#71717A]">
                          시작값
                        </span>
                        {startField(
                          m.start,
                          (c?.name || "캐릭터") + " 시작값",
                          (v) =>
                            change((d) => void (at(d).members[i].start = v)),
                        )}
                        <Square
                          icon="x"
                          bare
                          size={30}
                          label={(c?.name || "캐릭터") + " 빼기"}
                          onClick={() =>
                            change((d) => {
                              at(d).members.splice(i, 1);
                              forget(d, (id) => id === s.key + ":" + m.id);
                            })
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[13px] text-[#9D1F54]">
                  이 값을 가질 캐릭터를 골라 주세요.
                </p>
              )}
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-col gap-5 xl:w-[280px]">
          <Box>
            <Switch
              label="플레이에서 표시"
              note={
                lead ? "대표라서 항상 켜져 있어요" : "끄면 주인공 몰래 바뀌어요"
              }
              on={s.visible}
              locked={lead}
              onChange={(visible) =>
                change((d) => {
                  at(d).visible = visible;
                  if (!visible)
                    d.stats.pinned = d.stats.pinned.filter((k) => k !== s.key);
                })
              }
            />
            <Switch
              label="대표 상태값"
              note={
                lead || !top
                  ? "하나만 고를 수 있어요"
                  : "지금은 " + (top.name || "다른 상태값") + "예요"
              }
              on={lead}
              onChange={(on) =>
                change((d) => {
                  d.stats.lead = on ? s.key : null;
                  if (on) {
                    at(d).visible = true;
                    pin(d);
                  }
                })
              }
            />
            <Switch
              label="플레이용 상태값"
              note={
                !pinned && d.stats.pinned.length >= 5
                  ? "5개를 모두 골랐어요"
                  : "화면 위에 고정해요"
              }
              on={pinned}
              onChange={(on) =>
                change((d) => {
                  if (on) {
                    at(d).visible = true;
                    pin(d);
                  } else
                    d.stats.pinned = d.stats.pinned.filter((k) => k !== s.key);
                })
              }
            />
          </Box>
          {s.visible && (
            <div className="flex flex-col gap-2">
              <Label text="플레이 화면에서" />
              <div className="relative h-[190px] overflow-hidden rounded-[14px] bg-[#27272A]">
                <Pic
                  id={place}
                  alt=""
                  position="50% 50%"
                  className="absolute inset-0 h-full w-full bg-[#27272A]! text-transparent!"
                />
                {face && (
                  <Pic
                    id={face}
                    alt=""
                    position="50% 0%"
                    className="absolute bottom-0 left-1/2 h-[150px] w-[220px] -translate-x-1/2 bg-transparent!"
                  />
                )}
                <div className="absolute inset-x-2.5 top-2.5 rounded-[10px] bg-[#0A080E]/80 px-3 py-2 text-white">
                  <div className="flex justify-between gap-2 text-[13px]">
                    <span>
                      {!own &&
                        (d.cast.find((c) => c.id === s.members[0]?.id)?.name ??
                          "캐릭터") + " · "}
                      {s.name || "새 상태값"}
                    </span>
                    <b>{first(s) ? first(s) + s.unit : "–"}</b>
                  </div>
                  {gauge !== null && (
                    <div className="mt-1.5 h-[5px] overflow-hidden rounded-full bg-white/30">
                      <div
                        className="h-full bg-[#F06AA0]"
                        style={{ width: gauge + "%" }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      {adding && (
        <Dialog title="캐릭터 추가" onClose={() => setAdding(false)}>
          <div className="flex flex-wrap gap-2">
            {others.map((c) => (
              <Button
                key={c.id}
                onClick={() => {
                  change(
                    (d) => void at(d).members.push({ id: c.id, start: "" }),
                  );
                  setAdding(false);
                }}
              >
                {c.name || "이름 없음"}
              </Button>
            ))}
          </div>
        </Dialog>
      )}
    </main>
  );
}
