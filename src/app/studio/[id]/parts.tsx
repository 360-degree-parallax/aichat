"use client";
import type { ReactNode } from "react";
import { slots, type Condition, type Effect } from "../../../lib/stats";
import type { Full } from "../../../lib/upgrade";
import {
  Button,
  Grip,
  Label,
  NumberInput,
  Select,
  Square,
  useSort,
} from "../ui";
import { useEditor } from "./editor";

export function Main({ children }: { children: ReactNode }) {
  return (
    <main className="st-scroll min-h-0 min-w-0 flex-1 overflow-y-auto">
      <div className="flex flex-col gap-5 px-4 pb-10 pt-5 md:px-7">
        {children}
      </div>
    </main>
  );
}
export type Entry = {
  key: string;
  title: string;
  note?: string;
  pic?: ReactNode;
  tag?: ReactNode;
  index: number;
};
export function Column({
  title,
  max,
  total,
  items,
  selected,
  onSelect,
  onAdd,
  addLabel,
  onMove,
  before,
  width = "md:w-[212px]",
}: {
  title: string;
  max: number;
  total: number;
  items: Entry[];
  selected: number;
  onSelect: (index: number) => void;
  // Without these the list is made somewhere else.
  onAdd?: () => void;
  addLabel?: string;
  onMove?: (from: number, to: number) => void;
  before?: ReactNode;
  width?: string;
}) {
  const sort = useSort(onMove ?? (() => {}));
  return (
    <section
      aria-label={title + " 목록"}
      className={
        "st-scroll flex shrink-0 flex-col gap-1 border-[#E4E4E7] bg-[#FAFAFB] px-3 py-3 max-md:border-b md:overflow-y-auto md:border-r md:py-5 " +
        width
      }
    >
      <div className="flex items-center justify-between pb-1.5 pl-2.5 pr-1">
        <h2 className="text-[14px] font-bold">
          {title}{" "}
          <span className="text-[12px] font-normal text-[#71717A]">
            {total} / {max}
          </span>
        </h2>
        {onAdd && (
          <Square
            icon="plus"
            label={addLabel ?? "추가"}
            disabled={total >= max}
            onClick={onAdd}
          />
        )}
      </div>
      {before}
      <div className="st-strip flex gap-1 max-md:overflow-x-auto md:flex-col">
        {items.map((x) => {
          const on = x.index === selected;
          return (
            <div
              key={x.key}
              {...(onMove ? sort.row(x.index) : {})}
              className={
                "group flex items-center rounded-[10px] max-md:max-w-[200px] max-md:shrink-0 " +
                (on ? "bg-[#FCE7F0] " : "hover:bg-[#F1F1F3] ") +
                (sort.over === x.index ? "ring-2 ring-[#DC397D]" : "")
              }
            >
              <button
                type="button"
                aria-current={on || undefined}
                onClick={() => onSelect(x.index)}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] px-2.5 py-[9px] text-left"
              >
                {x.pic}
                <span className="min-w-0 flex-1">
                  <span
                    className={
                      "block truncate " + (on ? "font-bold" : "font-semibold")
                    }
                  >
                    {x.title}
                  </span>
                  {x.note && (
                    <span
                      className={
                        "block truncate text-[12px] " +
                        (on ? "text-[#9D1F54]" : "text-[#71717A]")
                      }
                    >
                      {x.note}
                    </span>
                  )}
                </span>
                {x.tag}
              </button>
              {onMove && total > 1 && (
                <span className="pr-1 opacity-0 focus-within:opacity-100 group-hover:opacity-100 max-md:hidden">
                  <Grip {...sort.handle(x.index, total, x.title)} />
                </span>
              )}
            </div>
          );
        })}
      </div>
      {onAdd && total < max && (
        <Button look="dashed" icon="plus" className="mt-1" onClick={onAdd}>
          {addLabel}
        </Button>
      )}
    </section>
  );
}
export function Empty({
  title,
  note,
  action,
  onAdd,
}: {
  title: string;
  note: string;
  action: string;
  onAdd: () => void;
}) {
  return (
    <main className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-[18px] font-bold">{title}</h1>
      <p className="max-w-[420px] text-[#71717A]">{note}</p>
      <Button look="main" icon="plus" onClick={onAdd}>
        {action}
      </Button>
    </main>
  );
}
export const numbers = (d: Full) =>
  slots(d.stats, d.cast)
    .filter((s) => s.type === "number")
    .map((s): [string, string] => [
      s.id,
      (s.who ? s.who + " · " : "") + (s.name || "이름 없음"),
    ]);
export function Conditions({
  value,
  onChange,
}: {
  value: Condition[];
  onChange: (value: Condition[]) => void;
}) {
  const { d, go } = useEditor();
  const options = numbers(d);
  const set = (i: number, patch: Partial<Condition>) =>
    onChange(value.map((c, n) => (n === i ? { ...c, ...patch } : c)));
  return (
    <div className="flex flex-col gap-2">
      <Label text="상태값 조건" note="모두 맞을 때만 시작돼요">
        <Button
          icon="plus"
          small
          disabled={value.length >= 5}
          onClick={() =>
            options.length
              ? onChange([
                  ...value,
                  { stat: options[0][0], op: "gte", value: 50 },
                ])
              : go("stats")
          }
        >
          {options.length ? "조건 추가" : "숫자 상태값 만들기"}
        </Button>
      </Label>
      {value.map((c, i) => (
        <div key={i} className="flex items-center gap-2">
          <Select
            bare
            className="flex-1"
            label={i + 1 + "번째 조건의 상태값"}
            value={c.stat}
            onChange={(stat) => set(i, { stat })}
            options={options}
          />
          <NumberInput
            bare
            label="기준 값"
            value={c.value}
            onChange={(n) => set(i, { value: n ?? 0 })}
          />
          <Select
            bare
            className="w-24"
            label="비교"
            value={c.op}
            onChange={(op) => set(i, { op: op as Condition["op"] })}
            options={[
              ["gte", "이상"],
              ["lte", "이하"],
            ]}
          />
          <Square
            icon="x"
            bare
            label="조건 빼기"
            size={36}
            onClick={() => onChange(value.filter((_, n) => n !== i))}
          />
        </div>
      ))}
    </div>
  );
}
export function Effects({
  value,
  onChange,
  title = "이벤트로 바뀌는 상태값",
  note = "처음 시작될 때 한 번 바뀌어요",
}: {
  title?: string;
  note?: string;
  value: Effect[];
  onChange: (value: Effect[]) => void;
}) {
  const { d, go } = useEditor();
  const options = numbers(d);
  const set = (i: number, patch: Partial<Effect>) =>
    onChange(value.map((c, n) => (n === i ? { ...c, ...patch } : c)));
  return (
    <div className="flex flex-col gap-2">
      <Label text={title} note={note}>
        <Button
          icon="plus"
          small
          disabled={value.length >= 5}
          onClick={() =>
            options.length
              ? onChange([...value, { stat: options[0][0], delta: 10 }])
              : go("stats")
          }
        >
          {options.length ? "상태값 고르기" : "숫자 상태값 만들기"}
        </Button>
      </Label>
      {value.map((c, i) => (
        <div key={i} className="flex items-center gap-2">
          <Select
            bare
            className="flex-1"
            label={i + 1 + "번째로 바뀌는 상태값"}
            value={c.stat}
            onChange={(stat) => set(i, { stat })}
            options={options}
          />
          <NumberInput
            bare
            label="더하거나 뺄 값"
            value={c.delta}
            onChange={(n) => set(i, { delta: n ?? 0 })}
          />
          <Square
            icon="x"
            bare
            label="상태값 빼기"
            size={36}
            onClick={() => onChange(value.filter((_, n) => n !== i))}
          />
        </div>
      ))}
    </div>
  );
}
export const conditionText = (d: Full, list: Condition[]) => {
  const names = new Map(numbers(d));
  return list
    .map(
      (c) =>
        (names.get(c.stat) ?? "없는 상태값") +
        " " +
        c.value +
        (c.op === "lte" ? " 이하" : " 이상"),
    )
    .join(" · ");
};
// "재하" becomes "재하 2", then "재하 3".
export function another(name: string, taken: string[], limit = 40) {
  const base = name.replace(/ \d+$/, "");
  for (let n = 2; ; n++) {
    const next =
      Array.from(base)
        .slice(0, limit - String(n).length - 1)
        .join("") +
      " " +
      n;
    if (!taken.includes(next)) return next;
  }
}
