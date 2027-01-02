"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useImage } from "../../lib/browser";
import { lengthOf } from "../../lib/budget";

const shapes = {
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  check: "M5 12l5 5 9-10",
  right: "M9 5l7 7-7 7",
  left: "M15 5l-7 7 7 7",
  down: "M6 9l6 6 6-6",
  up: "M12 19V5M6 11l6-6 6 6",
  cut: "M4 4h6v6H4zM14 14h6v6h-6zM10 14l-6 6M14 10l6-6",
  play: "M7 5l12 7-12 7z",
  pause: "M8 5v14M16 5v14",
  grip: "M9 6v.01M9 12v.01M9 18v.01M15 6v.01M15 12v.01M15 18v.01",
  pen: "M4 20l1-5L16 4l4 4L9 19zM14 6l4 4",
  folder: "M3 6h6l2 2h10v11H3z",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4",
  bolt: "M13 3L5 14h6l-1 7 8-11h-6z",
  trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
  undo: "M20 5v5h-5M20 10a8 8 0 1 0 0 5",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5M12 8v.01",
  globe:
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c1-5 4-6 8-6s7 1 8 6",
  face: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9 10v.01M15 10v.01M8 14c2 3 6 3 8 0",
  book: "M5 4h14v16H5zM9 4v16",
  flag: "M6 21V4h12l-3 4 3 4H6",
  key: "M8 15a4 4 0 1 0 0-6 4 4 0 0 0 0 6M12 12h9M18 12v3",
  gauge: "M4 18a9 9 0 1 1 16 0M12 15l4-6",
  ai: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z",
  send: "M4 12h15M13 6l6 6-6 6",
  x: "M6 6l12 12M18 6L6 18",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M16 16l5 5",
  side: "M4 5h16v14H4zM14 5v14",
  big: "M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5",
  copy: "M8 8h12v12H8zM16 8V4H4v12h4",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  chat: "M4 5h16v11H11l-4 4v-4H4z",
  // Two speech bubbles, one behind the other.
  link: "M3 4h13v9H9l-3 3v-3H3zM19 9h2v9h-2v3l-3-3h-5v-2",
  box: "M3 5h18v4H3zM5 9v11h14V9M10 13h4",
  planet:
    "M12 7a5.2 5.2 0 1 0 0 10.4A5.2 5.2 0 0 0 12 7zM6.2 10.2c-3 1.1-4.9 2.7-4.6 4.1.5 2.2 5.7 2.7 11.6 1.3s10.2-4.2 9.7-6.3c-.3-1.4-2.7-1.9-5.9-1.6",
  bell: "M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4",
  heart:
    "M12 20C5 15 3 12 3 8.5a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1C21 12 19 15 12 20z",
  mark: "M6 4h12v16l-6-4-6 4z",
  menu: "M4 7h16M4 12h16M4 17h16",
  sound: "M4 10v4h4l5 4V6L8 10zM16 9c2 2 2 4 0 6M18.5 6.5c4 4 4 7 0 11",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2",
  tune: "M4 7h9M19 7h1M4 17h1M11 17h9M16 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M8 20a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  more: "M12 5v.01M12 12v.01M12 19v.01",
  text: "M4 7h16M4 12h16M4 17h10",
  share: "M14 5l6 5-6 5v-3c-5 0-8 1-10 5 0-6 4-9 10-9z",
  lock: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3",
  sword: "M20 4l-1 5-9 9-3-3 9-9zM5 13l6 6M8 16l-4 4",
  shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z",
  run: "M13 4h6v16h-6M4 12h11M8 8l-4 4 4 4",
  flask: "M10 3h4M11 3v6l-5 9a2 2 0 0 0 2 3h8a2 2 0 0 0 2-3l-5-9V3M8 15h8",
  bomb: "M10 21a7 7 0 1 0 0-14 7 7 0 0 0 0 14M14.5 8.5L17 6M17 3v.01M21 7v.01M20 4v.01",
  gem: "M7 4h10l4 5-9 11L3 9zM3 9h18M9 9l3 11 3-11",
  armor: "M8 4l4 2 4-2 5 3-2 5-2-1v9H7v-9l-2 1-2-5z",
  helmet: "M5 13a7 7 0 0 1 14 0v6h-5v-5h-4v5H5zM12 6v8",
  ring: "M12 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12M9 3h6l-3 6z",
  gift: "M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C9 7 7 5.500 8 4s3.500 0 4 3c.500-3 3-4.500 4-3s-1 3-4 3",
  bag: "M6 8h12l2 12H4zM9 8V6a3 3 0 0 1 6 0v2",
  star: "M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.3l1.2-6.3L3 9.6l6.3-.8z",
};
export type Shape = keyof typeof shapes;
export function Icon({
  name,
  size = 16,
  fill,
}: {
  name: Shape;
  size?: number;
  fill?: boolean;
}) {
  return (
    <svg
      aria-hidden
      className="shrink-0"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={name === "grip" || name === "more" ? 2.6 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={shapes[name]} />
    </svg>
  );
}
const looks = {
  plain: "border border-[#E4E4E7] bg-white text-[#18181B] hover:bg-[#F8F8FA]",
  main: "bg-[#C42C6B] text-white hover:bg-[#A82259]",
  soft: "bg-[#FCE7F0] text-[#9D1F54] hover:bg-[#F9D5E4]",
  dark: "bg-[#3F3F46] text-white hover:bg-[#52525B]",
  dashed:
    "border border-dashed border-[#A1A1AA] bg-white text-[#18181B] hover:bg-[#F8F8FA]",
};
type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: Shape;
  look?: keyof typeof looks;
  small?: boolean;
};
export function Button({
  icon,
  look = "plain",
  small,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      className={
        "flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] font-semibold disabled:opacity-50 " +
        (small ? "h-8 px-2.5 text-[13px] " : "h-9 px-3.5 text-[14px] ") +
        looks[look] +
        " " +
        className
      }
      {...rest}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
export function Square({
  icon,
  label,
  size = 32,
  bare,
  className = "",
  ...rest
}: Omit<ButtonProps, "children"> & {
  icon: Shape;
  label: string;
  size?: number;
  bare?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      style={{ width: size, height: size }}
      className={
        "flex shrink-0 items-center justify-center rounded-lg disabled:bg-[#F4F4F5] disabled:text-[#A1A1AA] " +
        (bare
          ? "text-[#71717A] hover:bg-[#F4F4F5] "
          : "border border-[#E4E4E7] bg-white text-[#18181B] hover:bg-[#F8F8FA] ") +
        className
      }
      {...rest}
    >
      <Icon name={icon} />
    </button>
  );
}
export function Files({
  onFiles,
  children,
  multiple,
  label,
  className = "",
  disabled,
  audio,
  gif,
}: {
  onFiles: (files: File[]) => void;
  children: ReactNode;
  multiple?: boolean;
  label?: string;
  className?: string;
  disabled?: boolean;
  audio?: boolean;
  gif?: boolean;
}) {
  return (
    <label
      title={label}
      className={
        "relative has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#C42C6B] has-[:disabled]:opacity-50 " +
        className
      }
    >
      <input
        type="file"
        accept={
          audio
            ? ".mp3,.m4a,.ogg,.wav,audio/mpeg,audio/mp4,audio/ogg,audio/wav"
            : "image/png,image/jpeg,image/webp" + (gif ? ",image/gif" : "")
        }
        aria-label={label}
        multiple={multiple}
        disabled={disabled}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
      {children}
    </label>
  );
}
export const fileLook =
  "flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3.5 text-[14px] font-semibold " +
  looks.plain;
export const fileLookDark =
  "flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3.5 text-[14px] font-semibold " +
  looks.dark;

export function Chip({
  children,
  tone = "gray",
  onRemove,
  removeLabel,
}: {
  children: ReactNode;
  tone?: "gray" | "pink" | "white" | "dark";
  onRemove?: () => void;
  removeLabel?: string;
}) {
  return (
    <span
      className={
        "flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[12px] font-semibold " +
        {
          gray: "bg-[#F4F4F5] text-[#3F3F46]",
          pink: "bg-[#FCE7F0] text-[#9D1F54]",
          white: "bg-white text-[#3F3F46]",
          dark: "bg-[#18181B] text-white",
        }[tone]
      }
    >
      {children}
      {onRemove && (
        <button
          type="button"
          aria-label={removeLabel}
          className="-mr-1 flex h-5 w-5 items-center justify-center rounded text-[#71717A] hover:text-[#18181B]"
          onClick={onRemove}
        >
          <Icon name="x" size={12} />
        </button>
      )}
    </span>
  );
}
export function Head({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h1 className="text-[20px] font-bold leading-[1.4]">{title}</h1>
        {note && <p className="text-[14px] text-[#71717A]">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
const Private = () => <Chip tone="dark">AI만 읽음</Chip>;
export const Shown = () => <Chip>주인공에게 보임</Chip>;
export function Label({
  text,
  required,
  hidden,
  shown,
  note,
  htmlFor,
  children,
}: {
  text: string;
  required?: boolean;
  hidden?: boolean;
  shown?: boolean;
  note?: string;
  htmlFor?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-[22px] flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div className="flex items-center gap-2">
        <label htmlFor={htmlFor} className="text-[14px] font-bold">
          {text}
          {required && (
            <span aria-hidden className="text-[#DC397D]">
              *
            </span>
          )}
        </label>
        {hidden && <Private />}
        {shown && <Shown />}
        {note && <span className="text-[13px] text-[#71717A]">{note}</span>}
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}
export const Count = ({ n, max }: { n: number; max?: number }) => (
  <span
    className={
      "text-[12px] " +
      (max && n > max ? "font-bold text-[#C42C6B]" : "text-[#71717A]")
    }
  >
    {n.toLocaleString()}
    {max ? " / " + max.toLocaleString() : "자"}
  </span>
);
const field =
  "w-full rounded-xl border bg-white px-3.5 text-[14px] text-[#18181B] ";
type Text = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max?: number;
  required?: boolean;
  hidden?: boolean;
  placeholder?: string;
  hint?: string;
  error?: string;
  className?: string;
};
export function Input({
  label,
  value,
  onChange,
  max,
  required,
  hidden,
  placeholder,
  hint,
  className = "",
  onFocus,
  onBlur,
  numeric,
}: Text & {
  onFocus?: () => void;
  onBlur?: () => void;
  numeric?: boolean;
}) {
  const id = useId();
  return (
    <div className={"flex min-w-0 flex-col gap-2 " + className}>
      <Label text={label} required={required} hidden={hidden} htmlFor={id}>
        {max && <Count n={value.length} max={max} />}
      </Label>
      <input
        id={id}
        className={field + "h-11 border-[#E4E4E7]"}
        value={value}
        maxLength={max}
        inputMode={numeric ? "numeric" : undefined}
        placeholder={placeholder}
        onFocus={onFocus}
        onBlur={onBlur}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <p className="text-[13px] text-[#71717A]">{hint}</p>}
    </div>
  );
}
export function Area({
  label,
  value,
  onChange,
  max,
  required,
  hidden,
  placeholder,
  hint,
  error,
  className = "",
  rows = 4,
}: Text & { rows?: number }) {
  const id = useId();
  const n = lengthOf(value);
  return (
    <div className={"flex flex-col gap-2 " + className}>
      <Label text={label} required={required} hidden={hidden} htmlFor={id}>
        <Count n={n} max={max} />
      </Label>
      {hint && <p className="text-[13px] text-[#71717A]">{hint}</p>}
      <textarea
        id={id}
        rows={rows}
        className={
          field +
          "st-scroll max-h-[60vh] py-3 leading-[1.65] " +
          (error || (max && n > max) ? "border-[#DC397D]" : "border-[#E4E4E7]")
        }
        style={{ minHeight: rows * 23 + 26 }}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && <p className="text-[13px] text-[#9D1F54]">{error}</p>}
    </div>
  );
}
// Keeps what is being typed, such as "-" or an empty box, until it is a number.
export function NumberInput({
  label,
  value,
  onChange,
  placeholder,
  className = "",
  bare,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder?: string;
  className?: string;
  bare?: boolean;
}) {
  const [text, setText] = useState<string | null>(null);
  const id = useId();
  const input = (
    <input
      id={id}
      aria-label={bare ? label : undefined}
      inputMode="numeric"
      className={
        bare
          ? "h-10 w-[84px] shrink-0 rounded-[10px] border border-[#E4E4E7] text-center font-bold"
          : field + "h-11 border-[#E4E4E7]"
      }
      placeholder={placeholder}
      value={text ?? value ?? ""}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (!e.target.value.trim()) onChange(null);
        else if (Number.isFinite(n) && Math.abs(n) <= 1_000_000_000)
          onChange(n);
      }}
      onBlur={() => setText(null)}
    />
  );
  return bare ? (
    input
  ) : (
    <div className={"flex min-w-0 flex-1 flex-col gap-2 " + className}>
      <Label text={label} htmlFor={id} />
      {input}
    </div>
  );
}
export function Words({
  label,
  values,
  onChange,
  max = 10,
  required,
  length = 50,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  max?: number;
  required?: boolean;
  length?: number;
}) {
  const [text, setText] = useState("");
  const id = useId();
  const add = (raw: string) => {
    const fresh = raw
      .split(",")
      .map((s) => s.trim().slice(0, length))
      .filter((s, i, all) => s && !values.includes(s) && all.indexOf(s) === i);
    if (fresh.length) onChange([...values, ...fresh].slice(0, max));
    setText("");
  };
  return (
    <div className="flex flex-col gap-2">
      <Label text={label} required={required} htmlFor={id}>
        <Count n={values.length} max={max} />
      </Label>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-[#E4E4E7] px-2.5 py-1.5">
        {values.map((v) => (
          <Chip
            key={v}
            removeLabel={v + " 빼기"}
            onRemove={() => onChange(values.filter((x) => x !== v))}
          >
            {v}
          </Chip>
        ))}
        {values.length < max && (
          <input
            id={id}
            className="h-8 min-w-[110px] flex-1 px-1 text-[13px]"
            placeholder="쓰고 Enter"
            value={text}
            maxLength={length}
            onChange={(e) =>
              e.target.value.includes(",")
                ? add(e.target.value)
                : setText(e.target.value)
            }
            onBlur={() => add(text)}
            onKeyDown={(e) => {
              // Enter also confirms a syllable being composed.
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter") {
                e.preventDefault();
                add(text);
              } else if (e.key === "Backspace" && !text)
                onChange(values.slice(0, -1));
            }}
          />
        )}
      </div>
    </div>
  );
}
export function Select({
  label,
  value,
  onChange,
  options,
  bare,
  className = "",
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  options: [value: string | number, text: string][];
  bare?: boolean;
  className?: string;
}) {
  const id = useId();
  const box = (
    <div className={"relative min-w-0 " + (bare ? className : "")}>
      <select
        id={id}
        aria-label={bare ? label : undefined}
        className={
          "w-full appearance-none truncate border border-[#E4E4E7] bg-white pl-3 pr-8 text-[14px] " +
          (bare ? "h-10 rounded-[10px]" : "h-11 rounded-xl")
        }
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A]">
        <Icon name="down" />
      </span>
    </div>
  );
  return bare ? (
    box
  ) : (
    <div className={"flex min-w-0 flex-1 flex-col gap-2 " + className}>
      <Label text={label} htmlFor={id} />
      {box}
    </div>
  );
}
export function Switch({
  label,
  note,
  on,
  onChange,
  locked,
}: {
  label: string;
  note?: string;
  on: boolean;
  onChange: (on: boolean) => void;
  locked?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3.5">
      <div>
        <div className="font-semibold">{label}</div>
        {note && (
          <div className="text-[12px] leading-[1.5] text-[#71717A]">{note}</div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        disabled={locked}
        onClick={() => onChange(!on)}
        className={
          "flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors " +
          (locked
            ? "justify-end bg-[#E58AAF]"
            : on
              ? "justify-end bg-[#C42C6B]"
              : "justify-start bg-[#A1A1AA]")
        }
      >
        <span className="h-5 w-5 rounded-full bg-[#fff]" />
      </button>
    </div>
  );
}
export function Choice<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: [value: NoInfer<T>, title: string, note: string][];
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex flex-col gap-2 sm:flex-row"
    >
      {options.map(([v, title, note]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={v === value}
          onClick={() => onChange(v)}
          className={
            "min-w-0 flex-1 rounded-xl bg-white px-3.5 py-3 text-left ring-inset " +
            (v === value
              ? "ring-2 ring-[#DC397D]"
              : "ring-1 ring-[#E4E4E7] hover:bg-[#F8F8FA]")
          }
        >
          <div className="font-bold">{title}</div>
          <div className="text-[12px] text-[#71717A]">{note}</div>
        </button>
      ))}
    </div>
  );
}
export function Box({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-[14px] border border-[#E4E4E7] p-4">
      {children}
    </div>
  );
}
export function Pic({
  id,
  alt,
  className = "",
  position = "50% 20%",
  faded,
  size,
}: {
  id?: string | null;
  alt: string;
  className?: string;
  position?: string;
  faded?: boolean;
  // A square of this many pixels.
  size?: number;
}) {
  const url = useImage(id);
  return (
    <span
      className={
        "flex shrink-0 items-center justify-center overflow-hidden bg-[#F4F4F5] text-[#A1A1AA] " +
        className
      }
      style={size ? { width: size, height: size } : undefined}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={alt}
          className={
            "h-full w-full object-cover " + (faded ? "opacity-30" : "")
          }
          style={{ objectPosition: position }}
        />
      ) : (
        !id && !faded && <Icon name="image" size={18} />
      )}
    </span>
  );
}

// Drag with a mouse, or focus the handle and press the arrow keys.
export function useSort(move: (from: number, to: number) => void) {
  const from = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const end = () => {
    from.current = null;
    setOver(null);
  };
  return {
    over,
    row: (i: number) => ({
      onDragOver: (e: React.DragEvent) => {
        if (from.current === null) return;
        e.preventDefault();
        setOver(i);
      },
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        if (from.current !== null && from.current !== i) move(from.current, i);
        end();
      },
    }),
    handle: (i: number, n: number, label: string) => ({
      draggable: true,
      "aria-label": label + " 순서 바꾸기, 위아래 화살표 키",
      title: "끌어서 순서 바꾸기",
      onDragStart: (e: React.DragEvent) => {
        from.current = i;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(i));
      },
      onDragEnd: end,
      onKeyDown: (e: React.KeyboardEvent) => {
        const to = {
          ArrowUp: i - 1,
          ArrowLeft: i - 1,
          ArrowDown: i + 1,
          ArrowRight: i + 1,
        }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        if (to >= 0 && to < n) move(i, to);
      },
    }),
  };
}
export const moved = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};
export function Grip(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className="flex h-7 w-6 shrink-0 cursor-grab items-center justify-center rounded text-[#71717A] hover:text-[#18181B]"
      {...props}
    >
      <Icon name="grip" />
    </button>
  );
}

export function Dialog({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      className={
        "m-auto max-h-[90dvh] w-[calc(100%-32px)] overflow-hidden rounded-[18px] bg-white p-0 text-[#18181B] backdrop:bg-black/40 " +
        (wide ? "max-w-[720px]" : "max-w-[480px]")
      }
    >
      <div className="st-scroll flex max-h-[90dvh] flex-col gap-4 overflow-auto p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-bold">{title}</h2>
          <Square icon="x" label="닫기" bare onClick={onClose} />
        </div>
        {children}
      </div>
    </dialog>
  );
}

type Note = { id: number; text: string; undo?: () => void };
const Toasts = createContext<(text: string, undo?: () => void) => void>(
  () => {},
);
export const useToast = () => useContext(Toasts);
export function ToastHost({ children }: { children: ReactNode }) {
  const [note, setNote] = useState<Note | null>(null);
  const show = useCallback(
    (text: string, undo?: () => void) =>
      setNote({ id: Date.now() + Math.random(), text, undo }),
    [],
  );
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.undo ? 8000 : 5000);
    return () => clearTimeout(t);
  }, [note]);
  // Shown again each time, so a message also lands above an open dialog.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current?.matches(":popover-open")) box.current.hidePopover();
    if (note) box.current?.showPopover();
  }, [note]);
  return (
    <Toasts.Provider value={show}>
      {children}
      <div
        ref={box}
        popover="manual"
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-6 top-auto m-0 w-auto justify-center overflow-visible bg-transparent p-0 open:flex max-lg:bottom-20"
      >
        {note && (
          <div
            key={note.id}
            className="st-fade pointer-events-auto flex max-w-[560px] items-center gap-4 rounded-xl bg-[#18181B] px-4 py-3 text-[14px] text-white"
          >
            {note.text}
            {note.undo && (
              <button
                type="button"
                className="shrink-0 font-bold text-[#FBCFE0]"
                onClick={() => {
                  note.undo!();
                  setNote(null);
                }}
              >
                되돌리기
              </button>
            )}
          </div>
        )}
      </div>
    </Toasts.Provider>
  );
}
