"use client";
import {
  useEffect,
  useId,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Icon } from "../../../studio/ui";

// A full page opened from the menu, over the story.
export function Sheet({
  title,
  back = "메뉴로 돌아가기",
  clear = false,
  onClose,
  children,
}: {
  title: string;
  back?: string;
  // The page paints its own colour up to the very top.
  clear?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus(), []);
  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="mood-paper st-fade st-strip absolute inset-0 z-20 overflow-y-auto"
    >
      <header
        className={
          "sticky top-0 z-10 flex h-[60px] items-center gap-1 px-3 " +
          (clear ? "" : "bg-[#1b1422]/95")
        }
      >
        <button
          ref={close}
          type="button"
          aria-label={back}
          onClick={onClose}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
        >
          <Icon name="left" size={22} />
        </button>
        <h1 className="text-[17px] font-bold">{title}</h1>
      </header>
      <div className="flex flex-col gap-5 px-4 pb-[calc(var(--dock)+16px)] pt-3">
        {children}
      </div>
    </section>
  );
}
export function Group({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-[13px] font-semibold text-[#C9BFD0]">
        {name}
      </h2>
      <div className="divide-y divide-white/[.07] overflow-hidden rounded-2xl border border-white/10 bg-white/[.06]">
        {children}
      </div>
    </section>
  );
}
const row = "flex min-h-[52px] w-full items-center gap-3 px-4 text-left";
export function Toggle({
  text,
  on,
  onChange,
}: {
  text: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={row}
      onClick={() => onChange(!on)}
    >
      <span className="flex-1 text-[15px] font-semibold">{text}</span>
      <span
        aria-hidden
        className={
          "flex h-7 w-12 items-center rounded-full p-[3px] transition-colors " +
          (on ? "bg-[var(--key)]" : "bg-white/20")
        }
      >
        <span
          className={
            "h-[22px] w-[22px] rounded-full bg-[#fff] transition-transform " +
            (on ? "translate-x-5" : "")
          }
        />
      </span>
    </button>
  );
}
export function Volume({
  text,
  on,
  onToggle,
  value,
  onChange,
}: {
  text: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <Toggle text={text} on={on} onChange={onToggle} />
      {on && (
        <div className="flex items-center gap-3 px-4 pb-2 text-[#C9BFD0]">
          <input
            type="range"
            aria-label={text + " 음량"}
            min={5}
            max={100}
            step={5}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            style={{ "--fill": value + "%" } as CSSProperties}
            className="mood-volume h-8 flex-1"
          />
          <span className="w-8 text-right text-[13px]">{value}</span>
        </div>
      )}
    </div>
  );
}
export function Pick<T extends string>({
  text,
  value,
  onChange,
  options,
  wide,
}: {
  text: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly (readonly [T, string])[];
  wide?: boolean;
}) {
  return (
    <div className={wide ? "px-4 pb-3.5" : row + " justify-between"}>
      {!wide && <span className="text-[15px] font-semibold">{text}</span>}
      <div
        role="group"
        aria-label={text}
        className="flex rounded-full bg-black/35 p-1"
      >
        {options.map(([v, name]) => (
          <button
            key={v}
            type="button"
            aria-pressed={v === value}
            onClick={() => onChange(v)}
            className={
              "h-9 min-w-14 rounded-full px-3 text-[14px] " +
              (wide ? "flex-1 " : "") +
              (v === value
                ? "bg-white/20 font-bold text-white"
                : "text-[#C9BFD0]")
            }
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
export function Choose({
  text,
  value,
  onChange,
  options,
}: {
  text: string;
  value: string | number;
  onChange: (value: string) => void;
  options: [value: string | number, text: string][];
}) {
  const id = useId();
  return (
    <div className={row + " relative"}>
      <label htmlFor={id} className="shrink-0 text-[15px] font-semibold">
        {text}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-[52px] min-w-0 flex-1 appearance-none truncate bg-transparent pr-7 text-right text-[14px] text-[#DDD4E2] [&>option]:bg-[#1b1422]"
      >
        {options.map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-4">
        <Icon name="down" size={16} />
      </span>
    </div>
  );
}
