"use client";
import { useState } from "react";
import { version } from "../../lib/policy";
import { Ask, box, main, Mark } from "../login/parts";

const papers = [
  ["terms", "이용약관", "/terms"],
  ["privacy", "개인정보 처리방침", "/privacy"],
] as const;
const tick = "M5 12.500l4.500 4.500L19 7.500";
// Eight digits, written as 2000.01.31.
const dotted = (text: string) => {
  const n = text.replace(/\D/g, "").slice(0, 8);
  return [n.slice(0, 4), n.slice(4, 6), n.slice(6)].filter(Boolean).join(".");
};
// "2000-01-31", or nothing when there is no such day.
const real = (text: string) => {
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
export type Answer = {
  birth: string;
  terms: boolean;
  privacy: boolean;
  version: typeof version;
};
// What a newcomer confirms once: the papers first, then the age.
export function Join({
  busy,
  error,
  onDone,
}: {
  busy: boolean;
  error: string;
  onDone: (answer: Answer) => void;
}) {
  const [agreed, setAgreed] = useState<string[]>([]);
  const [step, setStep] = useState(1);
  const [text, setText] = useState("");
  const all = agreed.length === papers.length;
  const birth = real(text);
  const wrong =
    text.length === 10 &&
    (!birth
      ? "날짜를 다시 확인해 주세요."
      : !old(birth)
        ? "만 19세 이상만 이용할 수 있어요."
        : "");
  const Check = ({ on }: { on: boolean }) => (
    <span
      className={
        "flex size-7 shrink-0 items-center justify-center rounded-full " +
        (on ? "bg-[#DC397D] text-white" : "bg-white/15 text-white/50")
      }
    >
      <Mark size={17} d={tick} />
    </span>
  );
  if (step === 1)
    return (
      <Ask
        step={[1, 2]}
        title={
          <>
            반가워요!
            <br />
            먼저 약관을 확인해 주세요
          </>
        }
        foot={
          <button
            type="button"
            className={main}
            disabled={!all}
            onClick={() => setStep(2)}
          >
            다음
          </button>
        }
      >
        <button
          type="button"
          role="checkbox"
          aria-checked={all}
          className="flex h-16 w-full items-center gap-3 rounded-2xl border border-white/25 bg-white/10 px-4 text-[17px] font-bold"
          onClick={() => setAgreed(all ? [] : papers.map(([id]) => id))}
        >
          <Check on={all} />
          전체 동의
        </button>
        <ul className="mt-3">
          {papers.map(([id, name, href]) => {
            const on = agreed.includes(id);
            return (
              <li key={id} className="flex items-center">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  className="flex h-14 flex-1 items-center gap-3 px-4 text-left text-[15px]"
                  onClick={() =>
                    setAgreed(
                      on ? agreed.filter((x) => x !== id) : [...agreed, id],
                    )
                  }
                >
                  <Check on={on} />
                  [필수] {name}
                </button>
                <a
                  href={href}
                  target="_blank"
                  aria-label={name + " 보기"}
                  className="flex h-14 items-center px-3 text-[14px] text-white/75 underline underline-offset-4"
                >
                  보기
                </a>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 rounded-2xl bg-white/5 p-4 text-[13px] leading-[1.7] text-white/75">
          대화와 설정은 답을 만들고 기억을 이어 가려고 저장해요. AI가 답할 때
          대화와 관련 설정이 Anthropic으로 전송돼요. 실명, 연락처, 민감한 정보는
          쓰지 말아 주세요.
        </p>
      </Ask>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (birth && old(birth))
          onDone({ birth, terms: true, privacy: true, version });
      }}
    >
      <Ask
        step={[2, 2]}
        title="생년월일을 알려 주세요"
        note="만 19세 이상인지 확인할 때만 쓰고 저장하지 않아요."
        onBack={() => setStep(1)}
        foot={
          <button
            className={main}
            disabled={busy || !birth || !old(birth) || !all}
          >
            시작하기
          </button>
        }
      >
        <input
          name="birth"
          aria-label="생년월일 8자리"
          aria-invalid={!!wrong}
          inputMode="numeric"
          autoComplete="bday"
          autoFocus
          placeholder="2000.01.31"
          value={text}
          onChange={(e) => setText(dotted(e.target.value))}
          className={box + " tabular-nums tracking-wider"}
        />
        {(wrong || error) && (
          <p role="alert" className="mt-3 px-1 text-[14px] text-[#FF9DBD]">
            {wrong || error}
          </p>
        )}
      </Ask>
    </form>
  );
}
