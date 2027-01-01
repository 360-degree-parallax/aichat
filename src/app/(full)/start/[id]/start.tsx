"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Frame } from "../../../../lib/script";
import { call, explain, Failure } from "../../../../lib/browser";
import type { Account } from "../../../(reader)/frame";
import { State, type Work } from "../../../(reader)/cards";
import { useLoad, usePref, useVisitor } from "../../../session";
import { toneOf } from "../../../../lib/tone";
import { genders, type Gender } from "../../../../lib/taste";
import { Art, light, Plate } from "../../../mood";
import { Icon, Pic } from "../../../studio/ui";
import { Taste } from "./taste";

type Intro = {
  version: number;
  cast: { name: string; line: string; portrait: string | null }[];
  scenes: { title: string; background: string | null; frames: Frame[] }[];
};
type Tier = keyof NonNullable<Work["tiers"]>;
const limit = 12;
const depths: [Tier, string, string][] = [
  ["light", "가볍게", "짧은 대답으로 빠르게 오가요"],
  ["standard", "기본", "대사와 장면이 알맞게 이어져요"],
  ["cinematic", "깊게", "장면과 마음을 길고 자세히 써요"],
];
// The character asks first, then the same picture steps back for the answer.
function Once({ run }: { run: () => void }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    run();
  }, [run]);
  return null;
}
type Entering = {
  id: string;
  start: number;
  direct?: boolean;
  // Back from signing up, with an answer already given.
  resume?: boolean;
};
export function Entry(p: Entering) {
  return useVisitor() ? <Taste id={p.id} start={p.start} /> : <Start {...p} />;
}
// Coming from home, a reader whose name is known goes straight to the prologue.
// Anyone else only gives a name first.
function Start({ id, start: wanted, direct, resume }: Entering) {
  const router = useRouter();
  const list = useLoad<{ works: Work[] }>("works?scope=public&id=" + id);
  const intro = useLoad<Intro>("works/intro?id=" + id);
  const account = useLoad<Account>("account");
  const [last, setLast] = usePref<string>("name", "");
  const [gender, setGender] = usePref<Gender | "">("gender", "");
  const [typed, setTyped] = useState<string | null>(null);
  const [persona, setPersona] = useState<string | null>(null);
  const [place, setPlace] = useState<number | null>(null);
  const [tier, setTier] = useState<Tier>("standard");
  const [step, setStep] = useState(direct ? 1 : 0);
  const [known] = useState(() => !!direct && !!last.trim());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const work = list.data?.works[0];
  const name = typed ?? last;
  if (!work || !intro.data)
    return list.data && !work ? (
      <State>지금은 시작할 수 없는 작품이에요.</State>
    ) : (
      <State
        error={list.error ?? intro.error}
        retry={() => {
          list.reload();
          intro.reload();
        }}
      />
    );
  const { scenes, cast } = intro.data;
  const start = Math.min(place ?? wanted, scenes.length - 1);
  // The first thing anyone says in the chosen scene is the greeting.
  const hello = scenes[start]?.frames.find((f) => f.kind === "dialogue");
  const lead = cast.find((c) => c.name === hello?.speaker) ?? cast[0];
  const saved = account.data?.personas ?? [];
  const ready = !busy && !!(persona || name.trim());
  const steps = [
    "ask",
    "name",
    ...(scenes.length > 1 && !direct ? ["place"] : []),
    ...(work.tiers && !direct ? ["depth"] : []),
  ];
  const now = steps[step];
  const asked = step > 0;
  const begin = async () => {
    setBusy(true);
    setError("");
    try {
      const room = await call<{ id: string }>("works/play", "POST", {
        id,
        version: intro.data!.version,
        start,
        ...(work.tiers ? { tier } : {}),
        ...(persona
          ? { personaId: persona }
          : { name: name.trim(), ...(gender ? { gender } : {}) }),
      });
      if (!persona) setLast(name.trim());
      router.replace("/play/" + room.id + (resume ? "?resume=1" : ""));
    } catch (e) {
      if (e instanceof Failure && e.status === 409) {
        intro.reload();
        setError("작품이 방금 바뀌었어요. 다시 눌러 주세요.");
      } else setError(explain(e));
      setBusy(false);
    }
  };
  // A choice on a work's own pages takes the work's light.
  const box = (on: boolean) =>
    "border transition-colors " +
    (on
      ? "border-[var(--high)] bg-[color-mix(in_srgb,var(--key)_58%,transparent)] text-white"
      : "border-white/20 bg-black/35 text-white/85");
  const question = {
    name: "뭐라고 부를까요?",
    place: "어디서 만날까요?",
    depth: "얼마나 깊게 쓸까요?",
  }[now];
  return (
    <form
      className="night fixed inset-0 mx-auto max-w-[520px] overflow-hidden"
      style={light(toneOf(work.id, work.tone))}
      onSubmit={(e) => {
        e.preventDefault();
        if (asked && !ready) return;
        if (step < steps.length - 1) setStep(step + 1);
        else void begin();
      }}
    >
      <Art id={work.cover ?? lead?.portrait} />
      {known && <Once run={() => void begin()} />}
      <button
        type="button"
        aria-label="뒤로"
        className="absolute left-3 top-4 z-10 flex h-11 w-11 items-center justify-center"
        onClick={() => {
          if (step > (direct ? 1 : 0)) setStep(step - 1);
          else if (history.length > 1) router.back();
          else router.push("/works/" + id);
        }}
      >
        <Icon name="left" size={24} />
      </button>
      {known && !error ? (
        <p
          role="status"
          className="absolute inset-x-5 bottom-[calc(var(--dock)+28px)] text-center font-serif text-[18px]"
        >
          이야기를 여는 중이에요
        </p>
      ) : !asked ? (
        <div className="st-fade absolute inset-x-5 bottom-[calc(var(--dock)+4px)] mx-auto flex max-w-[480px] flex-col items-center gap-7 text-center">
          <div>
            <p className="mood-over justify-center">
              {hello?.speaker ?? lead?.name}
            </p>
            <h1 className="mt-1 text-balance font-serif text-[23px] font-semibold leading-[1.6]">
              {hello ? "“" + hello.text + "”" : work.intro || work.title}
            </h1>
          </div>
          <Plate>내 이름은…</Plate>
        </div>
      ) : (
        <div className="st-fade st-strip absolute inset-0 overflow-y-auto">
          <div
            aria-hidden
            className="pointer-events-none fixed inset-0 mx-auto max-w-[520px] bg-[linear-gradient(to_bottom,rgb(0_0_0/.45),transparent_14%,transparent_26%,color-mix(in_srgb,var(--deep)_88%,transparent)_52%,var(--deep)_76%)]"
          />
          {steps.length > 2 && (
            <div className="absolute inset-x-4 top-2.5 flex gap-1">
              {steps.slice(1).map((name, i) => (
                <span
                  key={name}
                  className={
                    "h-0.5 flex-1 rounded-full " +
                    (i < step ? "bg-[#fff]" : "bg-white/35")
                  }
                />
              ))}
            </div>
          )}
          <div className="relative mx-auto flex min-h-full max-w-[480px] flex-col justify-end gap-5 px-5 pb-[calc(var(--dock)+4px)] pt-24">
            <h1 className="sr-only">{work.title} 시작하기</h1>
            <div className="text-center">
              <p className="mood-over justify-center">{lead?.name}</p>
              <p
                id="question"
                className="mood-title mx-auto w-fit text-[38px] leading-[1.15]"
              >
                {question}
              </p>
            </div>
            {now === "name" && (
              <div className="mood-glass rounded-[22px] px-5 pb-5 pt-3">
                <input
                  id="name"
                  aria-labelledby="question"
                  autoFocus
                  autoComplete="off"
                  maxLength={limit}
                  placeholder="이름을 적어 주세요"
                  value={
                    persona
                      ? (saved.find((p) => p.id === persona)?.name ?? "")
                      : name
                  }
                  onChange={(e) => {
                    setPersona(null);
                    setTyped(e.target.value.replace(/[|[\]{}]/g, ""));
                  }}
                  className="h-[68px] w-full bg-transparent text-center font-[family-name:var(--hand)] text-[32px] text-[var(--high)] caret-white outline-none! placeholder:text-[22px] placeholder:text-white/55!"
                />
                <div
                  aria-hidden
                  className="flex items-center gap-2.5 text-[var(--high)]"
                >
                  <span className="h-px flex-1 bg-[linear-gradient(to_right,transparent,var(--high))]" />
                  <span className="h-1.5 w-1.5 rotate-45 bg-[var(--high)]" />
                  <span className="h-px flex-1 bg-[linear-gradient(to_left,transparent,var(--high))]" />
                </div>
                {!persona && (
                  <div
                    role="group"
                    aria-label="성별"
                    className="mt-5 grid grid-cols-3 gap-2"
                  >
                    {genders.map((g) => (
                      <button
                        key={g}
                        type="button"
                        aria-pressed={g === gender}
                        onClick={() => setGender(g)}
                        className={
                          box(g === gender) +
                          " h-12 rounded-full text-[15px] font-semibold"
                        }
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                )}
                {saved.length > 0 && (
                  <div
                    role="group"
                    aria-label="저장해 둔 나"
                    className="st-strip -mx-5 mt-4 flex items-center gap-2 overflow-x-auto px-5"
                  >
                    <span className="shrink-0 text-[13px] text-white/75">
                      저장해 둔 나
                    </span>
                    {saved.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={persona === p.id}
                        onClick={() =>
                          setPersona(persona === p.id ? null : p.id)
                        }
                        className={
                          box(persona === p.id) +
                          " h-11 max-w-[150px] shrink-0 truncate rounded-full px-4 text-[14px] font-semibold"
                        }
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {now === "place" && (
              <div
                role="radiogroup"
                aria-labelledby="question"
                className="flex flex-col gap-2.5"
              >
                {scenes.map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={i === start}
                    onClick={() => setPlace(i)}
                    className={
                      "relative flex h-[88px] items-end overflow-hidden rounded-[18px] border px-4 pb-3 text-left " +
                      (i === start
                        ? "border-[var(--high)] shadow-[0_0_22px_color-mix(in_srgb,var(--key)_65%,transparent)]"
                        : "border-white/20 opacity-75")
                    }
                  >
                    <Pic
                      id={s.background ?? work.cover}
                      alt=""
                      position="50% 40%"
                      className="absolute! inset-0 h-full w-full bg-[var(--deep)]!"
                    />
                    <span className="absolute inset-0 bg-[linear-gradient(to_top,rgb(0_0_0/.82),transparent)]" />
                    <b className="relative min-w-0 flex-1 truncate font-serif text-[18px]">
                      {s.title}
                    </b>
                    {i === start && (
                      <span className="relative flex h-6 w-6 items-center justify-center rounded-full bg-[var(--key)]">
                        <Icon name="check" size={14} />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
            {now === "depth" && work.tiers && (
              <div
                role="radiogroup"
                aria-labelledby="question"
                className="flex flex-col gap-2.5"
              >
                {depths.map(([v, text, note]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={v === tier}
                    onClick={() => setTier(v)}
                    className={
                      box(v === tier) +
                      " flex min-h-[72px] items-center justify-between gap-3 rounded-[18px] px-5 text-left"
                    }
                  >
                    <span>
                      <b className="block font-serif text-[18px]">{text}</b>
                      <span className="text-[13px]">{note}</span>
                    </span>
                    <span className="shrink-0 text-[13px] font-semibold">
                      {work.tiers![v].base}크레딧~
                    </span>
                  </button>
                ))}
              </div>
            )}
            {error && (
              <p role="alert" className="text-[14px] text-[#FBCFE0]">
                {error}
              </p>
            )}
            <Plate disabled={!ready}>
              {busy
                ? "여는 중이에요"
                : step < steps.length - 1
                  ? "다음"
                  : "이야기 시작하기"}
            </Plate>
          </div>
        </div>
      )}
    </form>
  );
}
