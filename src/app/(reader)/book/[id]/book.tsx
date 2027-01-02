"use client";
import Link from "next/link";
import { useState } from "react";
import { call, explain } from "../../../../lib/browser";
import { usePages } from "../../../flip";
import { useLoad } from "../../../session";
import { Icon, useToast } from "../../../studio/ui";
import type { Chat } from "../../../talk";
import { State } from "../../cards";
import { Papers } from "./papers";
import { me, People, type Person } from "./people";

function Memory({
  id,
  data,
  put,
}: {
  id: string;
  data: Chat;
  put: (next: Chat) => void;
}) {
  const toast = useToast();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const facts = [...data.memory].reverse().flatMap((m) =>
    m.facts.map((text) => ({
      text,
      note: m.fromTurn + "~" + m.toTurn + "턴",
    })),
  );
  const pages = usePages(facts, 4);
  const pinned = draft ?? data.room.pinned;
  return (
    <div className="st-strip absolute inset-x-0 bottom-[88px] top-[66px] flex flex-col gap-8 overflow-y-auto px-[26px] pb-5 pt-5">
      <section>
        <h2 className="font-serif text-[22px] font-bold">함께 기억하는 일</h2>
        {facts.length ? (
          <ul className="mt-2">
            {pages.shown.map((f, i) => (
              <li key={i} className="border-b border-white/12 py-3.5">
                <span className="block font-serif text-[16px] leading-[1.6]">
                  {f.text}
                </span>
                <span className="text-[13px] text-[#C9BFD0]">{f.note}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[15px] leading-[1.6] text-[#D6C6D8]">
            대화 {data.room.summary_every}번마다 중요한 일을 여기에 정리해요.
          </p>
        )}
        {pages.controls}
      </section>
      <form
        className="flex flex-col gap-3"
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
        <label htmlFor="pinned" className="font-serif text-[22px] font-bold">
          꼭 기억해 줬으면 하는 것
        </label>
        <textarea
          id="pinned"
          rows={3}
          maxLength={4000}
          placeholder="예: 나는 커피를 못 마셔요."
          value={pinned}
          onChange={(e) => setDraft(e.target.value)}
          className="min-h-24 w-full rounded-2xl bg-white/10 px-4 py-3 text-[16px] leading-[1.6] text-white placeholder:text-[#C9BFD0]!"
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
  );
}
// The reader's notebook: the people, the jobs and what is remembered.
export function Book({ id, jobs: first }: { id: string; jobs?: boolean }) {
  const toast = useToast();
  const { data, error, reload, put } = useLoad<Chat>(
    "chat?mode=vn&chatId=" + id,
  );
  const [chosen, choose] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!data) return <State error={error} retry={reload} />;
  const { progress } = data;
  const jobs = progress?.world?.errands;
  const tabs = ["관계", ...(jobs ? ["의뢰"] : []), "기억"];
  const tab = chosen ?? (first && jobs ? "의뢰" : "관계");
  const frames = [
    ...data.reader.openingFrames,
    ...data.reader.turns.flatMap((t) => t.frames),
  ];
  // Only people the reader has met are listed.
  const people = new Map<string, Person>();
  for (const f of frames) {
    if (!f.speaker || f.kind === "player") continue;
    const p = people.get(f.speaker);
    people.set(f.speaker, {
      name: f.speaker,
      portrait:
        progress?.art?.people[f.speaker] ?? f.portrait ?? p?.portrait ?? null,
      said: f.kind === "dialogue" ? f.text : (p?.said ?? ""),
    });
  }
  const list = [...people.values()];
  const stats = data.play.stats.filter((m) => m.visible);
  if (stats.some((m) => !m.who))
    list.push({ name: me, portrait: null, said: "" });
  // Same as the bag: it costs nothing and waits for the next answer.
  async function act(text: string) {
    setBusy(true);
    try {
      await call("chat", "POST", {
        free: true,
        text,
        chatId: id,
        requestId: crypto.randomUUID(),
        expectedHead: data!.room.head,
        expectedPrice: 0,
        revision: progress?.revision ?? 0,
      });
      put(await call<Chat>("chat?mode=vn&chatId=" + id));
    } catch (e) {
      toast(explain(e));
      reload();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="relative -mb-24 h-(--tall) min-h-[520px] overflow-hidden bg-[#0E0B12] text-white">
      {tab === "관계" && (
        <People
          list={list}
          stats={stats}
          ties={progress?.ties}
          place={
            progress?.art?.place ??
            frames.findLast((f) => f.background)?.background
          }
        />
      )}
      {tab === "의뢰" && (
        <Papers
          jobs={jobs ?? []}
          grounds={progress?.grounds}
          busy={busy}
          wait={
            progress?.ended
              ? "끝난 이야기예요."
              : !data.reader.turns.length
                ? "이야기를 한 번 나눈 뒤에 맡을 수 있어요."
                : progress?.world?.challenge?.active
                  ? "전투가 끝난 뒤에 맡을 수 있어요."
                  : undefined
          }
          onDo={act}
        />
      )}
      {tab === "기억" && <Memory id={id} data={data} put={put} />}
      <div className="pointer-events-none absolute inset-x-3 top-2.5 z-10 flex justify-center">
        <Link
          href={"/play/" + id}
          aria-label="이야기로 돌아가기"
          className="book-pill pointer-events-auto absolute left-0 flex h-11 w-11 items-center justify-center rounded-full"
        >
          <Icon name="left" size={20} />
        </Link>
        <nav
          aria-label="수첩"
          className="book-pill pointer-events-auto flex h-11 items-center rounded-full px-1.5"
        >
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              aria-current={t === tab ? "page" : undefined}
              onClick={() => choose(t)}
              className={
                "flex h-11 items-center text-[14px] " +
                (t === tab ? "font-bold" : "text-[#DDD3E2]")
              }
            >
              <span
                className={
                  "rounded-full px-[18px] leading-8 " +
                  (t === tab ? "bg-white/20" : "")
                }
              >
                {t}
              </span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
