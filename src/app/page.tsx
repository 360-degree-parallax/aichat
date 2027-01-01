"use client";
import { session } from "./safety/api";
import type { Quote, Model } from "../lib/pricing";
import { intervals, defaultInterval } from "../lib/cadence";

import { useEffect, useState, useRef } from "react";
type Message = { role: "user" | "assistant"; content: string };
async function headers() {
  const active = await session();
  if (!active) throw Error();
  return {
    Authorization: "Bearer " + active.access_token,
    "Content-Type": "application/json",
  };
}
export default function Page() {
  const [allowed, allow] = useState(false);
  const [chatId, setChatId] = useState("");
  const [opening, show] = useState<{ title: string; scene: string }>();
  const [picks, setPicks] = useState<
    {
      id: string;
      version: number;
      slot: string;
      title: string;
      intro: string;
    }[]
  >([]);
  useEffect(() => {
    if (!chatId) return;
    headers()
      .then((h) => fetch("/api/featured", { headers: h }))
      .then((r) => r.json())
      .then((d) => setPicks(d.works))
      .catch(() => {});
  }, [chatId]);
  async function play(id: string, version: number) {
    setBusy(true);
    try {
      const r = await fetch("/api/works/play", {
        headers: await headers(),
        method: "POST",
        body: JSON.stringify({ id, version }),
      });
      if (!r.ok) throw Error();
      location.assign("/?chatId=" + (await r.json()).id);
    } catch {
      setError("작품을 시작할 수 없습니다. 새로고침 후 다시 시도하세요.");
      setBusy(false);
    }
  }
  const [interval, setIntervalTurns] = useState<number>(defaultInterval);
  const [pricing, setPricing] = useState<Quote & { trial: boolean }>();
  const [model, setModel] = useState<Model>();
  const [head, setHead] = useState<string | null>(null);
  const [revision, refresh] = useState(0);
  const selected = pricing?.prices.find((p) => p.id === model);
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
        if (!(await session())) {
          location.replace("/safety");
          return;
        }
        const policy = await fetch("/api/safety", { headers: await headers() });
        if (!policy.ok) throw Error();
        const state = await policy.json();
        if (!state.accepted || state.suspension) {
          location.replace("/safety");
          return;
        }
        allow(true);
        const id = new URLSearchParams(location.search).get("chatId");
        const r = await fetch(
          "/api/chat" + (id ? "?chatId=" + encodeURIComponent(id) : ""),
          { headers: await headers() },
        );
        if (!r.ok) throw Error();
        const data = await r.json();
        if (current) {
          setChatId(data.room.id);
          if (data.room.opening)
            show({
              title: data.room.title,
              scene:
                data.room.opening.prologue +
                "\n" +
                data.room.opening.scenario.scene,
            });
          setIntervalTurns(data.room.summary_every);
          setPricing(data);
          setHead(data.room.head);
          setModel((prev) => prev ?? data.model);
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
  }, [revision]);
  useEffect(() => {
    if (!pricing?.summaryPending || busy || !chatId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch("/api/chat?quote=1&chatId=" + chatId, {
          headers: await headers(),
        });
        if (!response.ok) throw Error();
        const next = await response.json();
        if (stopped) return;
        if (next.head !== head) {
          setPricing(undefined);
          refresh((x) => x + 1);
          return;
        }
        if (
          !next.summaryPending ||
          next.unsummarizedTurns !== pricing?.unsummarizedTurns
        ) {
          setPricing(next);
          return;
        }
      } catch {
        /* A failed refresh cannot authorize a different price. */
      }
      if (!stopped) timer = setTimeout(poll, Math.min(30000, (delay *= 2)));
    }
    let delay = 750;
    timer = setTimeout(poll, delay);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [pricing, busy, chatId, head]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);
  async function changeInterval(summaryEvery: number) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/chats", {
        method: "PATCH",
        headers: await headers(),
        body: JSON.stringify({ chatId, summaryEvery }),
      });
      if (!res.ok) throw Error();
      setIntervalTurns(summaryEvery);
      setPricing(undefined);
      refresh((x) => x + 1);
    } catch {
      setError(
        "요약 주기를 저장하지 못했어요. 응답이 끝나면 다시 시도해 주세요.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy || !mode || !selected) return;
    setError("");
    setBusy(true);
    setText("");
    const next: Message[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: await headers(),
        body: JSON.stringify({
          chatId,
          expectedPrice: selected.price,
          model: selected.id,
          expectedHead: head,
          text,
          requestId: crypto.randomUUID(),
        }),
      });
      if (r.status === 503 && r.headers.has("Retry-After"))
        throw Error("overloaded");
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
        err instanceof Error && err.message === "overloaded"
          ? "요청이 몰렸거나 공급자가 일시 중지됐어요. 30초 후 다시 보내 주세요."
          : err instanceof Error && err.message === "402"
            ? "사용 가능한 크레딧이 부족합니다."
            : err instanceof Error && err.message === "409"
              ? "요금이나 방 상태가 바뀌었어요. 새 가격을 확인하고 다시 보내 주세요."
              : err instanceof Error && err.message === "429"
                ? "요청 한도 또는 체험 한도에 도달했어요. 잠시 후 다시 시도하거나 로그인해 주세요."
                : err instanceof Error && err.message === "403"
                  ? "게스트는 Haiku만 이용할 수 있어요. 신규 계정은 Opus 이용이 제한돼요."
                  : err instanceof Error && err.message === "503"
                    ? "지금은 AI 요청을 처리할 수 없어요. 잠시 후 다시 시도해 주세요."
                    : "응답 실패 · 연결과 모델 설정을 확인하세요.",
      );
    } finally {
      setPricing(undefined);
      refresh((x) => x + 1);
      setBusy(false);
    }
  }
  if (!allowed)
    return (
      <main className="p-8">
        {error || "이용 상태 확인 중…"} <a href="/safety">이용 안내</a>
      </main>
    );
  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col px-5 py-6">
      <header className="flex flex-wrap gap-2 items-center justify-between border-b border-white/15 pb-5">
        <strong className="text-xl tracking-widest">LUCID(루시드)</strong>
        <a href="/safety">신고·차단</a>
        <a href="/credits">충전</a>
        <a href="/creator">작가 통계</a>
        <a href="/login">계정</a>
        <small>
          {mode === "Claude" && selected?.id.startsWith("gemini-")
            ? "Google Vertex AI"
            : mode || "연결 대기"}
        </small>
      </header>
      {!opening && picks.length > 0 && (
        <div className="flex shrink-0 gap-2 overflow-x-auto pt-3">
          {picks.map((w) => (
            <button
              disabled={busy}
              key={w.id}
              title={w.intro}
              onClick={() => play(w.id, w.version)}
              className={
                "shrink-0 rounded-xl px-4 py-2 text-sm " +
                (w.slot === "banner" ? "bg-[#DC397D]" : "bg-white/10")
              }
            >
              {w.slot === "banner" ? "PICK" : "추천"} · {w.title} ↗
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-sm">
        <label>
          기억 요약{" "}
          <select
            className="rounded bg-white px-2 py-1 text-slate-900"
            value={interval}
            disabled={busy || !chatId}
            onChange={(e) => changeInterval(Number(e.target.value))}
          >
            {intervals.map((n) => (
              <option key={n} value={n}>
                {n}턴마다
              </option>
            ))}
          </select>
        </label>
        <label>
          모델{" "}
          <select
            className="rounded bg-white px-2 py-1 text-slate-900"
            disabled={busy || !pricing}
            value={model ?? ""}
            onChange={(e) => setModel(e.target.value as Model)}
          >
            {pricing?.prices.map((p) => (
              <option
                disabled={pricing.trial && p.id !== "claude-haiku-5-5"}
                key={p.id}
                value={p.id}
              >
                {p.name} · {p.price}크레딧
              </option>
            ))}
          </select>
        </label>
        {selected && pricing && (
          <small className="w-full">
            {pricing.summaryPending ? "요약 대기 중 · " : ""}미요약{" "}
            {pricing.unsummarizedTurns}턴 · 기본 {selected.base} + 턴당{" "}
            {selected.step} · 최대 {selected.cap} · 요약 완료 시 기본가
            {pricing.trial && " · 게스트 Haiku 최대 3회"}
            {!selected.price && " · 모의 응답 무료"}
          </small>
        )}
        {!pricing && error && (
          <button
            onClick={() => {
              setError("");
              refresh((x) => x + 1);
            }}
          >
            가격 다시 확인
          </button>
        )}
      </div>
      <section className="flex-1 overflow-auto py-6" aria-label="대화">
        {opening ? (
          <div className="scene">
            <a href="/">← 메인</a>
            <h1 className="mt-2 text-3xl">{opening.title}</h1>
            <p className="whitespace-pre-wrap">{opening.scene}</p>
          </div>
        ) : (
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
          disabled={!mode || busy || !selected || !text.trim()}
          className="rounded-xl bg-[#DC397D] px-4 py-3 text-white disabled:bg-slate-700"
        >
          <span aria-live="polite">
            {busy
              ? "대기 · 생성 중"
              : selected
                ? "전송 · " + selected.price + "크레딧"
                : "가격 확인 중"}
          </span>
        </button>
      </form>
    </main>
  );
}
