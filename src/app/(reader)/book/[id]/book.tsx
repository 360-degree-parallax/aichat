"use client";
import Link from "next/link";
import { toneOf } from "../../../../lib/tone";
import { light } from "../../../mood";
import { useState } from "react";
import { call, explain } from "../../../../lib/browser";
import { Names, usePages } from "../../../flip";
import { useLoad } from "../../../session";
import { Icon, Pic, useToast } from "../../../studio/ui";
import type { Chat, Meter } from "../../../talk";
import { State } from "../../cards";
type Person = { name: string; portrait: string | null; said: string };
const me = "나";
function Bar({ meter: m, lead }: { meter: Meter; lead: boolean }) {
  const share =
    m.type === "number" && m.min !== null && m.max !== null
      ? (Number(m.value ?? m.min) - m.min) / (m.max - m.min)
      : null;
  return (
    <div className={share === null ? "col-span-2" : ""}>
      <div className="flex justify-between gap-3 text-[13px]">
        <span className="text-[#71717A]">{m.name}</span>
        <b>{m.value === null ? "–" : m.value + m.unit}</b>
      </div>
      {share !== null && (
        <div aria-hidden className="mt-1.5 flex gap-0.5">
          {Array.from({ length: 10 }, (_, i) => (
            <span
              key={i}
              className={
                "h-1 flex-1 " +
                (i < Math.round(share * 10)
                  ? lead
                    ? "bg-[#DC397D]"
                    : "bg-[#18181B]"
                  : "bg-[#E4E4E7]")
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
export function Book({ id }: { id: string }) {
  const toast = useToast();
  const { data, error, reload, put } = useLoad<Chat>(
    "chat?mode=vn&chatId=" + id,
  );
  const [chosen, choose] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [part, setPart] = useState(0);
  const facts = [...(data?.memory ?? [])].reverse().flatMap((m) =>
    m.facts.map((text) => ({
      text,
      note: m.fromTurn + "~" + m.toTurn + "턴",
    })),
  );
  const pages = usePages(facts, 5);
  if (!data) return <State error={error} retry={reload} />;
  // Only people the reader has met are listed.
  const people = new Map<string, Person>();
  for (const f of [
    ...data.reader.openingFrames,
    ...data.reader.turns.flatMap((t) => t.frames),
  ]) {
    if (!f.speaker || f.kind === "player") continue;
    const p = people.get(f.speaker);
    people.set(f.speaker, {
      name: f.speaker,
      portrait:
        (f.mood ? p?.portrait : null) ?? f.portrait ?? p?.portrait ?? null,
      said: f.kind === "dialogue" ? f.text : (p?.said ?? ""),
    });
  }
  const list = [...people.values()];
  const stats = data.play.stats.filter((m) => m.visible);
  if (stats.some((m) => !m.who))
    list.push({ name: me, portrait: null, said: "" });
  const person = list.find((p) => p.name === chosen) ?? list[0];
  const shown = stats.filter((m) =>
    person?.name === me ? !m.who : m.who === person?.name,
  );
  const pinned = draft ?? data.room.pinned;
  const back = (
    <Link
      href={"/play/" + id}
      aria-label="이야기로 돌아가기"
      className="flex h-11 w-11 items-center justify-center"
    >
      <Icon name="left" size={24} />
    </Link>
  );
  return (
    <div
      style={light(toneOf(data.room.opening.workId, data.room.opening.tone))}
      className="flex flex-col"
    >
      <div className="mood-graded relative h-[calc(var(--tall)*0.46)] overflow-hidden text-white">
        <Pic
          id={person?.portrait ?? data.reader.openingFrames.at(-1)?.background}
          alt=""
          position="50% 8%"
          className="h-full w-full bg-[#3F3F46]! bg-transparent! mix-blend-multiply"
        />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_45%,color-mix(in_srgb,var(--deep)_70%,transparent)_75%,#0A080E)]" />
        <div className="absolute left-1 top-1">{back}</div>
        <div className="absolute inset-x-4 bottom-3.5">
          <h1 className="mood-title w-fit text-[46px]">
            {person?.name ?? data.room.title}
          </h1>
          {person?.said && (
            <p className="line-clamp-2 text-[14px]">“{person.said}”</p>
          )}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-5 px-4 py-4">
        <div className="flex items-center justify-between gap-4">
          {list.length > 1 && (
            <div
              role="radiogroup"
              aria-label="사람 고르기"
              className="flex gap-3 overflow-x-auto p-1"
            >
              {list.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  role="radio"
                  aria-checked={p === person}
                  aria-label={p.name}
                  title={p.name}
                  onClick={() => choose(p.name)}
                  className={
                    "h-12 w-12 shrink-0 overflow-hidden rounded-full " +
                    (p === person
                      ? "ring-2 ring-[var(--high)] ring-offset-2"
                      : "")
                  }
                >
                  {p.portrait ? (
                    <Pic id={p.portrait} alt="" className="h-full w-full" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-[#F4F4F5] text-[14px] font-bold text-[#3F3F46]">
                      {Array.from(p.name)[0]}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="border-b border-[#E4E4E7]">
          <Names names={["상태", "기억", "부탁"]} at={part} go={setPart} />
        </div>
        {!shown.length && part === 0 && (
          <p className="text-[14px] text-[#71717A]">
            아직 보여 드릴 상태가 없어요.
          </p>
        )}
        {part === 0 && shown.length > 0 && (
          <div
            className={
              "grid grid-cols-2 gap-x-5 gap-y-4 " + (part === 0 ? "" : "hidden")
            }
          >
            {shown.map((m, i) => (
              <Bar
                key={m.id}
                meter={m}
                lead={m.lead || (i === 0 && !shown.some((x) => x.lead))}
              />
            ))}
          </div>
        )}
        <section className={part === 1 ? "" : "hidden"}>
          <h2 className="pb-1 text-[17px] font-bold">함께 기억하는 일</h2>
          {facts.length ? (
            <ul>
              {pages.shown.map((f, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between gap-4 border-b border-[#F4F4F5] py-3"
                >
                  <b className="font-semibold">{f.text}</b>
                  <span className="shrink-0 text-[12px] text-[#71717A]">
                    {f.note}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-2 text-[14px] text-[#71717A]">
              대화 {data.room.summary_every}번마다 중요한 일을 여기에 정리해요.
            </p>
          )}
          {pages.controls}
        </section>
        <form
          className={"flex flex-col gap-2 pb-6 " + (part === 2 ? "" : "hidden")}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await call("chats", "PATCH", { chatId: id, pinned });
              put({ ...data, room: { ...data.room, pinned: pinned.trim() } });
              setDraft(null);
              toast("저장했어요. 다음 대답부터 기억해요.");
            } catch (e) {
              toast(explain(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label htmlFor="pinned" className="text-[17px] font-bold">
            꼭 기억해 줬으면 하는 것
          </label>
          <textarea
            id="pinned"
            rows={3}
            maxLength={4000}
            placeholder="예: 나는 커피를 못 마셔요."
            value={pinned}
            onChange={(e) => setDraft(e.target.value)}
            className="min-h-24 w-full rounded-xl border border-[#E4E4E7] px-3.5 py-3"
          />
          {draft !== null && draft !== data.room.pinned && (
            <button
              disabled={busy}
              className="h-11 self-end rounded-full bg-[#C42C6B] px-6 font-semibold text-white disabled:opacity-50"
            >
              저장하기
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
