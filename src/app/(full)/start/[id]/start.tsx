"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call, explain, Failure } from "../../../../lib/browser";
import type { Account } from "../../../(reader)/frame";
import { State, type Work } from "../../../(reader)/cards";
import { useLoad, usePref } from "../../../session";
import { Icon, Pic } from "../../../studio/ui";

type Intro = {
  version: number;
  cast: { name: string; portrait: string | null }[];
  scenes: { title: string; background: string | null }[];
};
const limit = 12;
export function Start({ id, start: wanted }: { id: string; start: number }) {
  const router = useRouter();
  const list = useLoad<{ works: Work[] }>("works?scope=public&id=" + id);
  const intro = useLoad<Intro>("works/intro?id=" + id);
  const account = useLoad<Account>("account");
  const [last, setLast] = usePref<string>("name", "");
  const [typed, setTyped] = useState<string | null>(null);
  const [persona, setPersona] = useState<string | null>(null);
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
  const start = Math.min(wanted, intro.data.scenes.length - 1);
  const scene = intro.data.scenes[start];
  const lead = intro.data.cast[0];
  const begin = async () => {
    setBusy(true);
    setError("");
    try {
      const room = await call<{ id: string }>("works/play", "POST", {
        id,
        version: intro.data!.version,
        start,
        ...(persona ? { personaId: persona } : { name: name.trim() }),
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
  const chip = (on: boolean) =>
    "h-10 max-w-full truncate rounded-full border px-3.5 text-[13px] font-semibold " +
    (on
      ? "border-white bg-white text-[#18181B]"
      : "border-white/50 bg-[#17151F]");
  return (
    <form
      className="fixed inset-0 overflow-y-auto bg-[#0C0A14] text-white"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && (persona || name.trim())) void begin();
      }}
    >
      <Pic
        id={scene?.background ?? lead?.portrait ?? work.cover}
        alt=""
        className="fixed! inset-0 h-full w-full bg-[#0C0A14]!"
      />
      <div className="fixed inset-0 bg-[#0C0A14]/65" />
      <button
        type="button"
        aria-label="뒤로"
        className="absolute left-3 top-3 z-10 flex h-11 w-11 items-center justify-center"
        onClick={() =>
          history.length > 1 ? router.back() : router.push("/works/" + id)
        }
      >
        <Icon name="left" size={24} />
      </button>
      <div className="relative mx-auto flex min-h-full max-w-[760px] flex-col items-center justify-center gap-5 px-4 pb-24 pt-16 md:flex-row md:gap-12 md:pb-16">
        <div className="w-[310px] shrink-0 rounded-[32px] bg-[#17151F] p-2.5 shadow-[0_0_0_1px_#C9C9C9,0_16px_40px_rgba(0,0,0,.18)]">
          <div className="relative aspect-square overflow-hidden rounded-3xl max-md:aspect-[4/3]">
            <Pic
              id={work.cover}
              alt=""
              className="h-full w-full bg-[#27272A]!"
            />
            <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,0)_38%,rgba(0,0,0,.8))]" />
            <div className="absolute inset-x-3.5 bottom-3">
              <div className="text-[13px] text-[#E4E4E7]">{scene?.title}</div>
              <b className="text-[20px]">{work.title}</b>
            </div>
          </div>
          <div className="flex flex-col gap-3 p-2.5 pt-3.5">
            <div className="border-b border-white/50 pb-1">
              <div className="flex justify-between text-[12px] text-[#CFCFCF]">
                <label htmlFor="name">이름</label>
                {!persona && (
                  <span>
                    {name.length} / {limit}
                  </span>
                )}
              </div>
              <input
                id="name"
                autoComplete="off"
                maxLength={limit}
                placeholder="이야기에서 쓸 이름"
                value={
                  persona
                    ? (account.data?.personas.find((p) => p.id === persona)
                        ?.name ?? "")
                    : name
                }
                onChange={(e) => {
                  setPersona(null);
                  setTyped(e.target.value.replace(/[|[\]{}]/g, ""));
                }}
                className="h-10 w-full text-[20px] font-bold outline-none! placeholder:text-[16px] placeholder:font-normal placeholder:text-[#CFCFCF]!"
              />
            </div>
            {!!account.data?.personas.length && (
              <div
                aria-label="저장한 나"
                role="group"
                className="flex max-h-24 flex-wrap gap-2 overflow-y-auto"
              >
                {account.data.personas.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={persona === p.id}
                    onClick={() => setPersona(persona === p.id ? null : p.id)}
                    className={chip(persona === p.id)}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="w-full max-w-[310px] text-center md:text-left">
          <p className="text-[13px] text-[#D4D4D8]">{lead?.name}</p>
          <h1 className="text-[18px] font-semibold md:text-[22px]">
            나를 뭐라고 부르면 될까요?
          </h1>
          {error && (
            <p role="alert" className="mt-2 text-[14px] text-[#FBCFE0]">
              {error}
            </p>
          )}
          <div className="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:bg-gradient-to-t max-md:from-[#0C0A14] max-md:to-transparent max-md:p-4 md:mt-5">
            <button
              disabled={busy || !(persona || name.trim())}
              className="h-[50px] w-full rounded-full bg-white text-[16px] font-bold text-[#18181B] disabled:bg-[#D4D4D8] disabled:text-[#52525B]"
            >
              {busy ? "여는 중이에요" : "이름 알려 주기"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
