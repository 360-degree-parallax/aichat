"use client";
import { createClient } from "@supabase/supabase-js";
import { useEffect, useState, useRef } from "react";
type Message = { role: "user" | "assistant"; content: string };
let client: ReturnType<typeof createClient> | undefined;
async function headers() {
  client ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  const session =
    (await client.auth.getSession()).data.session ??
    (await client.auth.signInAnonymously()).data.session;
  if (!session) throw Error();
  return {
    Authorization: "Bearer " + session.access_token,
    "Content-Type": "application/json",
  };
}
export default function Page() {
  const [mode, setMode] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const r = await fetch("/api/chat", { headers: await headers() });
        if (!r.ok) throw Error();
        const data = await r.json();
        if (current) {
          setMode(data.mode);
          setMessages(data.messages);
        }
      } catch {
        if (current)
          setError(
            "로컬 서버 연결 실패 · npm run local 실행 후 새로고침하세요.",
          );
      }
    }, 0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy || !mode) return;
    setError("");
    setBusy(true);
    setText("");
    const next: Message[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: await headers(),
        body: JSON.stringify({ text, requestId: crypto.randomUUID() }),
      });
      if (!r.ok || !r.body) throw Error(String(r.status));
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let content = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        content += value;
        setMessages([...next, { role: "assistant", content }]);
      }
    } catch (err) {
      setText(text);
      setMessages(messages);
      setError(
        err instanceof Error && err.message === "429"
          ? "진행 중인 요청 또는 하루 100회 제한을 확인하세요."
          : "응답 실패 · 연결과 모델 설정을 확인하세요.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col px-5 py-6">
      <header className="flex items-center justify-between border-b border-white/15 pb-5">
        <strong className="text-xl tracking-widest">LUCID(루시드)</strong>
        <a href="/login">계정</a>
        <small>{mode || "연결 대기"}</small>
      </header>
      <section className="flex-1 overflow-auto py-6" aria-label="대화">
        <div className="scene">
          <small>EP. 01　/　23:47</small>
          <h1 className="mt-2 text-3xl">마지막 승강장</h1>
        </div>
        <article>
          <small>윤슬 · 역무원</small>
          <p>이 시간에 손님이 오시네요. 오늘은 어디까지 가세요?</p>
        </article>
        {messages.map((m, i) => (
          <article key={i} className={m.role}>
            <small>{m.role === "user" ? "나" : "윤슬"}</small>
            <p>{m.content}</p>
          </article>
        ))}
        <div ref={end} />
      </section>
      {error && <p role="alert">{error}</p>}
      <form className="flex gap-3 rounded-2xl bg-white/10 p-3" onSubmit={send}>
        <input
          className="min-w-0 flex-1 px-2"
          aria-label="메시지"
          placeholder="윤슬에게 말 걸기"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
        />
        <button
          disabled={!mode || busy || !text.trim()}
          className="rounded-xl bg-amber-200 px-5 py-3 text-slate-950 disabled:opacity-50"
        >
          {busy ? "응답 중" : "전송"}
        </button>
      </form>
    </main>
  );
}
