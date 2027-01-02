"use client";
import { useEffect, useState, type ReactNode } from "react";
import { blankPlot, keepErrands, type World } from "../../../lib/gameEdit";
import { plot } from "../../../lib/plot";
import { Button, Label, NumberInput } from "../ui";
import { useEditor } from "./editor";
import { Empty } from "./parts";

// The game half of a plan. An edit that does not hold together yet stays on
// the screen and is saved as soon as it does.
export function useWorld() {
  const { d, change } = useEditor();
  const source = JSON.stringify(d.plot?.world ?? null);
  const [own, set] = useState({
    source,
    w: d.plot?.world ?? null,
    wrong: false,
  });
  if (own.source !== source)
    set({ source, w: d.plot?.world ?? null, wrong: false });
  const edit = (fn: (w: World) => World | void, undo?: string) => {
    const copy = structuredClone(
      own.w ??
        ({
          places: ["시작점"],
          start: "시작점",
          actors: [],
          rules: [],
        } as never),
    ) as World;
    const w = (fn(copy) as World | undefined) ?? copy;
    keepErrands(own.w, w);
    const next = plot.safeParse({ ...d.plot, world: w });
    if (!next.success) return set({ source, w, wrong: true });
    set({
      source: JSON.stringify(next.data.world ?? null),
      w,
      wrong: false,
    });
    change((d) => void (d.plot = next.data), undo);
  };
  return { w: own.w, wrong: own.wrong, edit, ready: !!d.plot, p: d.plot };
}
export const Wrong = ({
  on,
  children,
}: {
  on: boolean;
  children?: ReactNode;
}) =>
  on ? (
    <p
      role="status"
      className="rounded-xl bg-[#FCE7F0] px-4 py-3 text-[13px] font-semibold text-[#9D1F54]"
    >
      아직 저장되지 않았어요.{" "}
      {children ?? "빈칸이나 서로 맞지 않는 값이 있는지 확인해 주세요."}
    </p>
  ) : null;
// A work without a plan gets an empty one on the first game setting.
export function Begin({
  title,
  note,
  action,
  onAdd,
}: {
  title: string;
  note: string;
  action: string;
  onAdd?: () => void;
}) {
  const { d, change, go } = useEditor();
  const lead = d.cast[0]?.name.trim();
  const missing = !lead ? "cast" : !d.starts.length ? "prologue" : undefined;
  if (d.plot && onAdd)
    return <Empty title={title} note={note} action={action} onAdd={onAdd} />;
  return (
    <Empty
      title={title}
      note={
        missing
          ? "먼저 " +
            (missing === "cast" ? "캐릭터" : "프롤로그") +
            "를 하나 만들어 주세요."
          : note
      }
      action={
        missing === "cast"
          ? "캐릭터 만들기"
          : missing
            ? "프롤로그 만들기"
            : "게임 시작하기"
      }
      onAdd={() => {
        if (missing) return go(missing);
        const p = plot.safeParse(
          blankPlot(
            lead,
            d.starts.length,
            d.cast.map((c) => c.name.trim()).filter(Boolean),
          ),
        );
        if (p.success) change((d) => void (d.plot = p.data));
      }}
    />
  );
}
// A name other settings point at changes only when it is finished.
export function Name({
  label,
  value,
  taken,
  max = 40,
  plain,
  onChange,
}: {
  label: string;
  value: string;
  taken: string[];
  max?: number;
  plain?: boolean;
  onChange: (name: string) => void;
}) {
  const [text, write] = useState(value);
  useEffect(() => write(value), [value]);
  const check = (name: string) =>
    !name
      ? "이름을 적어 주세요."
      : name !== value && taken.includes(name)
        ? "이미 쓰고 있는 이름이에요."
        : plain && !/^[\p{L}\p{N} ·-]+$/u.test(name)
          ? "이름에는 글자와 숫자만 쓸 수 있어요."
          : "";
  const error = check(text.trim());
  const done = (typed: string) => {
    const name = typed.trim();
    if (check(name) || name === value) write(value);
    else onChange(name);
  };
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-2">
      <span className="flex items-center justify-between text-[14px] font-bold">
        {label}
        <span className="text-[12px] font-normal text-[#71717A]">
          {text.length} / {max}
        </span>
      </span>
      <input
        className="h-11 w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 text-[14px]"
        value={text}
        maxLength={max}
        aria-invalid={!!error}
        onChange={(e) => write(e.target.value)}
        onBlur={(e) => done(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing)
            e.currentTarget.blur();
        }}
      />
      {error && <span className="text-[13px] text-[#9D1F54]">{error}</span>}
    </label>
  );
}
export function Numbers<K extends string>({
  fields,
  value,
  onChange,
}: {
  fields: [key: K, label: string, min?: number, max?: number][];
  value: { [k in K]?: number };
  onChange: (key: K, n: number) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {fields.map(([k, label, min = 0, max = 10000]) => (
        <NumberInput
          key={k}
          label={label}
          value={value[k] ?? 0}
          onChange={(n) =>
            onChange(k, Math.round(Math.max(min, Math.min(max, n ?? min))))
          }
        />
      ))}
    </div>
  );
}
export function Toggles({
  label,
  note,
  options,
  value,
  onChange,
}: {
  label: string;
  note?: string;
  options: string[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <Label text={label} note={note} />
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = value.includes(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              className={
                "h-9 rounded-full border px-3.5 text-[13px] font-semibold " +
                (on
                  ? "border-[#DC397D] bg-[#FCE7F0] text-[#9D1F54]"
                  : "border-[#E4E4E7] bg-white text-[#52525B] hover:bg-[#F8F8FA]")
              }
              onClick={() =>
                onChange(on ? value.filter((x) => x !== o) : [...value, o])
              }
            >
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}
export function Rows<T>({
  title,
  note,
  add,
  list,
  max,
  onAdd,
  children,
}: {
  title: string;
  note?: string;
  add: string;
  list: T[];
  max: number;
  onAdd?: () => void;
  children: (x: T, i: number) => ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label text={title} note={note}>
        <Button
          icon="plus"
          small
          disabled={!onAdd || list.length >= max}
          onClick={onAdd}
        >
          {add}
        </Button>
      </Label>
      {list.map((x, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          {children(x, i)}
        </div>
      ))}
    </div>
  );
}
export const Group = ({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-4 rounded-[14px] border border-[#E4E4E7] p-4 md:p-5">
    <div>
      <h2 className="text-[15px] font-bold">{title}</h2>
      {note && <p className="text-[13px] text-[#71717A]">{note}</p>}
    </div>
    {children}
  </section>
);
export const elements = [
  "불",
  "물",
  "얼음",
  "번개",
  "바람",
  "땅",
  "빛",
  "어둠",
];
export const elementOptions = (
  now: string | undefined,
  none = "없음",
): [string, string][] => [
  ["", none],
  ...[...new Set([...(now ? [now] : []), ...elements])].map(
    (x): [string, string] => [x, x],
  ),
];
export const hours = (m: number) =>
  String(Math.floor(m / 60)).padStart(2, "0") +
  ":" +
  String(m % 60).padStart(2, "0");
export function Time({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (minute: number) => void;
}) {
  return (
    <input
      type="time"
      aria-label={label}
      className="h-10 shrink-0 rounded-[10px] border border-[#E4E4E7] bg-white px-2.5 text-[14px]"
      value={hours(value)}
      onChange={(e) => {
        if (e.target.value) onChange(e.target.valueAsNumber / 60000);
      }}
    />
  );
}
