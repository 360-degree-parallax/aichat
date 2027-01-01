"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Frame } from "../../../../lib/script";
import { call, explain, Failure } from "../../../../lib/browser";
import type { Account } from "../../../(reader)/frame";
import { State, type Work } from "../../../(reader)/cards";
import { useLoad, usePref } from "../../../session";
import { toneOf } from "../../../../lib/tone";
import { genders, type Gender } from "../../../../lib/taste";
import { Art, light, Plate } from "../../../mood";
import { Icon } from "../../../studio/ui";

type Intro = {
  version: number;
  cast: { name: string; line: string; portrait: string | null }[];
  scenes: { title: string; background: string | null; frames: Frame[] }[];
};
type Tier = keyof NonNullable<Work["tiers"]>;
const limit = 12;
const depths: [Tier, string][] = [
  ["light", "가볍게"],
  ["standard", "기본"],
  ["cinematic", "깊게"],
];
// The character asks first, then the same picture steps back for the answer.
export function Start({ id, start: wanted }: { id: string; start: number }) {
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
  const [step, setStep] = useState(0);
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
    ...(scenes.length > 1 ? ["place"] : []),
    ...(work.tiers ? ["depth"] : []),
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
      router.replace("/play/" + room.id);
    } catch (e) {
      if (e instanceof Failure && e.status === 409) {
        intro.reload();
        setError("작품이 방금 바뀌었어요. 다시 눌러 주세요.");
      } else setError(explain(e));
      setBusy(false);
    }
  };
  const ask =
    "block pb-5 font-[family-name:var(--hand)] text-[32px] leading-[1.25] text-[var(--high)]";
  const box = (on: boolean) =>
    "min-h-12 min-w-0 rounded-xl border px-3 py-2 text-[14px] font-semibold leading-[1.35] " +
    (on ? "border-[#FF5C9A] bg-[#DC397D]/45 text-white" : "border-white/60");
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
      <Art id={work.cover ?? lead?.portrait} dim={asked} />
      <button
        type="button"
        aria-label="뒤로"
        className="absolute left-3 top-3 z-10 flex h-11 w-11 items-center justify-center"
        onClick={() => {
          if (asked) setStep(step - 1);
          else if (history.length > 1) router.back();
          else router.push("/works/" + id);
        }}
      >
        <Icon name="left" size={24} />
      </button>
      {!asked ? (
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
          <div className="mx-auto flex min-h-full max-w-[480px] flex-col justify-end gap-7 px-5 pb-[calc(var(--dock)+4px)] pt-16">
            <h1 className="sr-only">{work.title} 시작하기</h1>
            {now === "name" && (
              <div>
                <label htmlFor="name" className={ask}>
                  뭐라고 부를까요?
                </label>
                <div className="flex items-center border-b border-white">
                  <input
                    id="name"
                    autoFocus
                    autoComplete="off"
                    maxLength={limit}
                    placeholder="이름을 적어 주세요 (12자까지)"
                    value={
                      persona
                        ? (saved.find((p) => p.id === persona)?.name ?? "")
                        : name
                    }
                    onChange={(e) => {
                      setPersona(null);
                      setTyped(e.target.value.replace(/[|[\]{}]/g, ""));
                    }}
                    className="h-12 min-w-0 flex-1 bg-transparent text-[18px] outline-none! placeholder:text-[16px] placeholder:text-[#D4D4D8]!"
                  />
                </div>
              </div>
            )}
            {now === "name" && !persona && (
              <div role="group" aria-labelledby="gender">
                <p id="gender" className="pb-2.5 text-[15px] font-bold">
                  성별
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {genders.map((g) => (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={g === gender}
                      onClick={() => setGender(g)}
                      className={box(g === gender)}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {now === "name" && saved.length > 0 && (
              <div role="group" aria-labelledby="saved">
                <p id="saved" className="pb-2.5 text-[15px] font-bold">
                  저장해 둔 나
                </p>
                <div className="st-strip flex gap-2.5 overflow-x-auto">
                  {saved.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={persona === p.id}
                      onClick={() => setPersona(persona === p.id ? null : p.id)}
                      className={
                        box(persona === p.id) + " max-w-[160px] shrink-0 px-5"
                      }
                    >
                      <span className="block truncate">{p.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {now === "place" && (
              <div role="radiogroup" aria-labelledby="place">
                <p id="place" className={ask}>
                  어디서 만날까요?
                </p>
                <div className="flex flex-col gap-2.5">
                  {scenes.map((s, i) => (
                    <button
                      key={i}
                      type="button"
                      role="radio"
                      aria-checked={i === start}
                      onClick={() => setPlace(i)}
                      className={box(i === start)}
                    >
                      {s.title}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {now === "depth" && work.tiers && (
              <div role="radiogroup" aria-labelledby="depth">
                <p id="depth" className={ask}>
                  얼마나 깊게 쓸까요?
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {depths.map(([v, text]) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={v === tier}
                      onClick={() => setTier(v)}
                      className={box(v === tier)}
                    >
                      {text}
                      <span className="block text-[12px] font-normal">
                        {work.tiers![v].base}크레딧부터
                      </span>
                    </button>
                  ))}
                </div>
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
