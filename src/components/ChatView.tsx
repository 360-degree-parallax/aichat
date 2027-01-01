"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Chat } from "./useChat";

// Story tags are hidden while the answer is still arriving.
const plain = (raw: string) =>
  raw
    .split("\n")
    .filter((line) => !line.startsWith("[선택"))
    .map((line) => line.replace(/^\[(대사|독백)\|([^\]]*)\]/, "$2"))
    .join("\n");

// The plain chat look, used by rooms that are not stories.
export default function ChatView({
  chat: { data, pending, error, send },
  chatId,
}: {
  chat: Chat;
  chatId?: string;
}) {
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const turns = data?.reader?.turns;
  const opening = data?.reader?.opening;
  const lead = data?.room.character_card.split("\n")[0] ?? "";
  const speaker = chatId ? lead : "윤슬";
  useEffect(() => {
    if (turns?.length || pending || data?.messages.length)
      end.current?.scrollIntoView({ block: "nearest" });
  }, [data, pending]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value || pending) return;
    setText("");
    if (!(await send({ text: value }))) setText(value);
  }
  return (
    <div className="play">
      <main className="mx-auto flex h-dvh max-w-2xl flex-col px-5 py-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-5">
          <Link href="/" className="text-xl font-bold tracking-widest">
            LUCID(루시드) · 챗
          </Link>
          <a href="/login">계정</a>
          <small>{data?.mode || "연결 대기"}</small>
        </header>
        <section className="flex-1 overflow-auto py-6" aria-label="챗 대화">
          {!chatId && (
            <>
              <div className="scene">
                <small>EP. 01　/　23:47</small>
                <h1 className="mt-2 text-3xl">마지막 승강장</h1>
              </div>
              <article>
                <small>윤슬 · 역무원</small>
                <p>이 시간에 손님이 오시네요. 오늘은 어디까지 가세요?</p>
              </article>
            </>
          )}
          {opening && (
            <>
              <div className="scene">
                <small>{data!.room.title}</small>
                <h1 className="mt-2 text-3xl">{opening.scenario.title}</h1>
              </div>
              {opening.prologue && (
                <article>
                  <p>{opening.prologue}</p>
                </article>
              )}
              <article>
                <p>{opening.scenario.scene}</p>
              </article>
            </>
          )}
          {turns
            ? turns.flatMap((turn) =>
                ("paragraphs" in turn ? turn.paragraphs : []).map((p) => (
                  <article
                    key={p.id}
                    className={p.kind === "player" ? "user" : "assistant"}
                  >
                    {p.speaker && <small>{p.speaker}</small>}
                    <p>{p.text}</p>
                  </article>
                )),
              )
            : data?.messages.map((m, i) => (
                <article key={i} className={m.role}>
                  <small>{m.role === "user" ? "나" : speaker}</small>
                  <p>{m.content}</p>
                </article>
              ))}
          {pending && (
            <>
              <article className="user">
                <small>나</small>
                <p>{pending.question}</p>
              </article>
              {pending.answer && (
                <article className="assistant">
                  <p aria-live="polite">{plain(pending.answer)}</p>
                </article>
              )}
            </>
          )}
          {!pending && !!data?.reader?.choices.length && (
            <div className="flex flex-col gap-2" aria-label="선택지">
              {data.reader.choices.map((choice, i) => (
                <button
                  key={choice}
                  onClick={() => send({ choice: i })}
                  className="cursor-pointer rounded-xl border border-white/20 px-4 py-3 text-left"
                >
                  {choice}
                </button>
              ))}
            </div>
          )}
          <div ref={end} />
        </section>
        {error && <p role="alert">{error}</p>}
        <form
          className="flex gap-3 rounded-2xl bg-white/10 p-3"
          onSubmit={submit}
        >
          <input
            className="min-w-0 flex-1 px-2"
            aria-label="메시지"
            placeholder={speaker ? speaker + "에게 말 걸기" : "말 걸기"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1500}
          />
          <button
            disabled={!data || !!pending || !text.trim()}
            className="rounded-xl bg-amber-200 px-5 py-3 text-slate-950 disabled:opacity-50"
          >
            {pending ? "응답 중" : "전송"}
          </button>
        </form>
      </main>
    </div>
  );
}
