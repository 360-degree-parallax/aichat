"use client";
import { useEffect, useState } from "react";
import { version } from "../../lib/policy";
import {
  adult,
  Birth,
  dropDetails,
  fine,
  keptDetails,
  Nickname,
  real,
} from "../login/details";
import { Ask, box, main, Mark } from "../login/parts";
import { usePref } from "../session";
import { api, session } from "./api";

const papers = [
  ["terms", "이용약관", "/terms"],
  ["privacy", "개인정보 처리방침", "/privacy"],
] as const;
const tick = "M5 12.500l4.500 4.500L19 7.500";
type Step = "papers" | "details" | "hero";
type Suspended = { suspension?: { reason: string; until: string } };
// What a newcomer answers once: the papers, whatever the sign-up page has not
// asked yet, and the name of the protagonist.
export function Join({ onDone }: { onDone: (result: Suspended) => void }) {
  const [agreed, setAgreed] = useState<string[]>([]);
  const [step, setStep] = useState<Step>("papers");
  const [nickname, setNickname] = useState("");
  const [birth, setBirth] = useState("");
  const [asks, setAsks] = useState<Step[]>(["papers", "details", "hero"]);
  // A guest has no nickname, and a member keeps the one they have.
  const [account, setAccount] = useState<"new" | "guest" | "member">();
  const [taken, setTaken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // What people in a story call the reader. Each story can change it.
  const [hero, setHero] = usePref<string>("name", "");
  useEffect(() => {
    void (async () => {
      const s = await session();
      const kind =
        !s || s.user.is_anonymous
          ? "guest"
          : await api("account").then(
              (a) => (a.profile?.nickname ? "member" : "new"),
              () => "member" as const,
            );
      const kept = keptDetails();
      if (kept) {
        setNickname(kept.nickname);
        setBirth(kept.birth);
        setAsks(["papers", "hero"]);
      }
      setAccount(kind);
    })();
  }, []);
  const all = agreed.length === papers.length;
  const told = adult(birth) && (account !== "new" || fine(nickname));
  const at = asks.indexOf(step);
  const place: [number, number] = [at + 1, asks.length];
  const next = () => setStep(asks[at + 1]);
  const back = () => setStep(asks[at - 1]);
  async function join() {
    setBusy(true);
    setError("");
    try {
      const result = await api("safety", {
        birth: real(birth),
        terms: all,
        privacy: all,
        version,
      });
      if (!result?.suspension && account === "new")
        try {
          await api("account", { kind: "profile", nickname }, "PATCH");
        } catch (e) {
          // Only the nickname is left to change.
          if ((e as { status?: number }).status !== 409) throw e;
          setTaken(true);
          setAsks(["papers", "details", "hero"]);
          setStep("details");
          return;
        }
      dropDetails();
      setHero(hero.trim());
      onDone(result ?? {});
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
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
  if (step === "papers")
    return (
      <Ask
        step={place}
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
            disabled={!all || !account}
            onClick={next}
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
  if (step === "details")
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (told && !taken) next();
        }}
      >
        <Ask
          step={place}
          title={
            account === "new"
              ? "가입 정보를 알려 주세요"
              : "생년월일을 알려 주세요"
          }
          onBack={back}
          foot={
            <button className={main} disabled={!told || taken}>
              다음
            </button>
          }
        >
          <div className="flex flex-col gap-5">
            {account === "new" && (
              <Nickname
                value={nickname}
                taken={taken}
                onChange={(v) => {
                  setTaken(false);
                  setNickname(v);
                }}
              />
            )}
            <Birth value={birth} onChange={setBirth} />
          </div>
        </Ask>
      </form>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (told && all && hero.trim() && !busy) void join();
      }}
    >
      <Ask
        step={place}
        title={
          <>
            이야기 속 주인공 이름을
            <br />
            정해 주세요
          </>
        }
        note="상대가 이 이름으로 불러요. 작품마다 바꿀 수 있어요."
        onBack={back}
        foot={
          <>
            {error && (
              <p
                role="alert"
                className="text-center text-[14px] text-[#FF9DBD]"
              >
                {error}
              </p>
            )}
            <button className={main} disabled={busy || !told || !hero.trim()}>
              시작하기
            </button>
          </>
        }
      >
        <input
          name="hero"
          aria-label="주인공 이름"
          autoComplete="off"
          autoFocus
          maxLength={12}
          placeholder="주인공 이름 (12자까지)"
          value={hero}
          onChange={(e) => setHero(e.target.value.replace(/[|[\]{}]/g, ""))}
          className={box}
        />
        {hero.trim() && (
          <p className="mt-6 text-balance text-center font-serif text-[20px] text-[#FFDBE7]">
            “{hero.trim()}, 기다리고 있었어요.”
          </p>
        )}
      </Ask>
    </form>
  );
}
