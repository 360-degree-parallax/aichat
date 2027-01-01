"use client";
import { useState, type ReactNode } from "react";
import { box } from "./parts";

// Eight digits, written as 2000.01.31.
const dotted = (text: string) => {
  const n = text.replace(/\D/g, "").slice(0, 8);
  return [n.slice(0, 4), n.slice(4, 6), n.slice(6)].filter(Boolean).join(".");
};
// "2000-01-31", or nothing when there is no such day.
export const real = (text: string) => {
  const day = text.replaceAll(".", "-");
  const at = new Date(day + "T00:00:00Z");
  return /^\d{4}-\d\d-\d\d$/.test(day) &&
    day >= "1900" &&
    !isNaN(+at) &&
    at.toISOString().startsWith(day)
    ? day
    : "";
};
const old = (birth: string) => {
  const today = new Date(Date.now() + 32400000).toISOString().slice(0, 10);
  return birth <= String(Number(today.slice(0, 4)) - 19) + today.slice(4);
};

export type Details = { nickname: string; birth: string };
export const fine = (nickname: string) =>
  /^[\p{L}\p{N}_-]{2,24}$/u.test(nickname);
export const adult = (text: string) => !!real(text) && old(real(text));
// What someone typed before opening the mail, so it is asked once. It stays on
// this device for a day at most and is removed when they have joined.
const slot = "fever.join";
export function keepDetails(d: Details) {
  try {
    localStorage.setItem(slot, JSON.stringify({ ...d, at: Date.now() }));
  } catch {}
}
export function keptDetails(): Details | null {
  try {
    const d = JSON.parse(localStorage.getItem(slot) ?? "null");
    if (d && fine(d.nickname) && adult(d.birth) && Date.now() - d.at < 86400000)
      return { nickname: d.nickname, birth: d.birth };
    localStorage.removeItem(slot);
  } catch {}
  return null;
}
export function dropDetails() {
  try {
    localStorage.removeItem(slot);
  } catch {}
}
export const Field = ({
  label,
  note,
  error,
  children,
}: {
  label: string;
  note?: string;
  error?: string | false;
  children: ReactNode;
}) => (
  <div>
    <p className="mb-2 px-1 text-[14px] font-semibold">{label}</p>
    {children}
    {error ? (
      <p role="alert" className="mt-2 px-1 text-[13px] text-[#FF9DBD]">
        {error}
      </p>
    ) : (
      note && <p className="mt-2 px-1 text-[13px] text-white/70">{note}</p>
    )}
  </div>
);
export const Pick = <T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: T | "";
  onChange: (value: T) => void;
}) => (
  <div role="group" aria-label={label} className="grid grid-cols-3 gap-2">
    {options.map((o) => (
      <button
        key={o}
        type="button"
        aria-pressed={o === value}
        onClick={() => onChange(o)}
        className={
          "h-13 rounded-2xl border text-[15px] font-semibold " +
          (o === value
            ? "border-[#FF5C9A] bg-[#DC397D]/30 text-white"
            : "border-white/25 bg-white/10 text-white/85")
        }
      >
        {o}
      </button>
    ))}
  </div>
);
export const strong = (password: string) =>
  password.length >= 8 && new TextEncoder().encode(password).length <= 72;
export const Email = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (text: string) => void;
}) => (
  <Field label="이메일">
    <input
      name="email"
      aria-label="이메일"
      placeholder="이메일 주소 입력"
      type="email"
      autoComplete="username"
      autoFocus
      required
      value={value}
      onChange={(e) => onChange(e.target.value.trim())}
      className={box}
    />
  </Field>
);
// Shown on demand instead of being typed twice.
export function Password({
  value,
  onChange,
  fresh,
}: {
  value: string;
  onChange: (text: string) => void;
  fresh?: boolean;
}) {
  const [seen, setSeen] = useState(false);
  return (
    <Field label="비밀번호">
      <div className="relative">
        <input
          name="password"
          aria-label="비밀번호"
          placeholder={fresh ? "8자 이상" : "비밀번호 입력"}
          type={seen ? "text" : "password"}
          autoComplete={fresh ? "new-password" : "current-password"}
          autoCapitalize="none"
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={box + " pr-20!"}
        />
        <button
          type="button"
          aria-pressed={seen}
          aria-label="비밀번호 보기"
          className="absolute inset-y-0 right-1 px-4 text-[14px] text-white/75"
          onClick={() => setSeen(!seen)}
        >
          {seen ? "숨기기" : "보기"}
        </button>
      </div>
    </Field>
  );
}
export const Nickname = ({
  value,
  onChange,
  taken,
}: {
  value: string;
  onChange: (text: string) => void;
  taken?: boolean;
}) => (
  <Field
    label="닉네임"
    note="피버에서 쓰는 내 이름이에요."
    error={
      taken
        ? "이미 누가 쓰는 닉네임이에요. 다른 걸로 적어 주세요."
        : value.length > 1 &&
          !fine(value) &&
          "한글, 영문, 숫자, _, -만 쓸 수 있어요."
    }
  >
    <input
      name="nickname"
      aria-label="닉네임"
      autoComplete="nickname"
      maxLength={24}
      placeholder="2~24자"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={box}
    />
  </Field>
);
export const Birth = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (text: string) => void;
}) => (
  <Field
    label="생년월일"
    note="만 19세 이상인지 확인할 때만 쓰고 서버에 저장하지 않아요."
    error={
      value.length === 10 &&
      !adult(value) &&
      (real(value)
        ? "만 19세 이상만 이용할 수 있어요."
        : "날짜를 다시 확인해 주세요.")
    }
  >
    <input
      name="birth"
      aria-label="생년월일 8자리"
      inputMode="numeric"
      autoComplete="bday"
      placeholder="2000.01.31"
      value={value}
      onChange={(e) => onChange(dotted(e.target.value))}
      className={box + " tabular-nums"}
    />
  </Field>
);
