"use client";
import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { call, Failure } from "../lib/browser";

type Status = {
  balance: number;
  turns: number;
  history: { question: string; answer: string }[];
};
declare global {
  interface Window {
    initializeAndOpenPlayer?: (
      options: Record<string, unknown>,
    ) => Promise<unknown> | void;
  }
}
export function AdTalk({
  chatId,
  close,
}: {
  chatId: string;
  close: () => void;
}) {
  const [data, set] = useState<Status>(),
    [busy, wait] = useState(false),
    [note, say] = useState(""),
    [text, edit] = useState(""),
    [load, prepare] = useState(false),
    [ready, loaded] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const api = (action: string, extra = {}) =>
    call("chat/ad", "POST", { chatId, action, ...extra });
  async function refresh() {
    const status: Status = await api("status");
    set(status);
    return status;
  }
  useEffect(() => {
    dialog.current?.show();
    refresh().catch(() =>
      say("인증된 계정에서 이용할 수 있어요. 잠시 후 다시 확인해 주세요."),
    );
  }, [chatId]);
  useEffect(() => {
    end.current?.scrollIntoView();
  }, [data]);
  async function run(task: () => Promise<void>) {
    if (busy) return;
    wait(true);
    say("");
    try {
      await task();
    } catch (e) {
      say(
        e instanceof Failure && e.status === 413
          ? "메시지를 조금 줄여 주세요."
          : "처리하지 못했어요. 잔여 대화권을 확인해 주세요.",
      );
      await refresh().catch(() => {});
    } finally {
      wait(false);
    }
  }
  async function watch() {
    if (typeof window.initializeAndOpenPlayer !== "function")
      throw Error("SDK unavailable");
    const { key, offer } = await api("offer", { expected: data.turns });
    const complete = await new Promise<boolean>((resolve, reject) => {
      const timer = setTimeout(() => resolve(false), 180000);
      const finish = (ok: boolean) => {
        clearTimeout(timer);
        resolve(ok);
      };
      Promise.resolve(
        window.initializeAndOpenPlayer!({
          apiKey: key,
          userId: offer,
          injectionElementId: "applixir-ad-container",
          adStatusCallbackFn: ({ type }: { type: string }) => {
            if (type === "complete") finish(true);
            else if (
              ["skipped", "manuallyEnded", "consentDeclined", "error"].includes(
                type,
              )
            )
              finish(false);
          },
          adErrorCallbackFn: () => finish(false),
        }),
      ).catch(reject);
    });
    if (!complete) {
      say("시청 완료를 확인하지 못했어요.");
      await refresh();
      return;
    }
    say("대화권 지급을 확인하고 있어요.");
    for (let i = 0; i < 6 && dialog.current; i++) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      if ((await refresh()).balance > data.balance) {
        say("대화권을 받았어요.");
        return;
      }
    }
    say("지급 확인이 늦어지고 있어요. 잠시 후 새로고침해 주세요.");
  }
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      className="fixed inset-0 z-[100] m-auto w-full max-w-md rounded-2xl bg-[#211827] p-5 text-white backdrop:bg-black/75"
    >
      <header className="flex justify-between">
        <strong>광고 대화 · {data?.balance ?? "–"}회 남음</strong>
        <button onClick={close}>닫기</button>
      </header>
      <p className="my-3 text-sm text-white/70">
        최근 장면을 바탕으로 짧게 대화해요. 본편 진행과 엠버·플레어 잔액은
        그대로예요.
      </p>
      <section className="max-h-[40dvh] overflow-y-auto whitespace-pre-wrap break-words">
        {data?.history.map((m, i) => (
          <div key={i}>
            <p className="my-2 text-right text-pink-200">{m.question}</p>
            <p>{m.answer}</p>
          </div>
        ))}
        <div ref={end} />
      </section>
      <form
        className="my-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim() || !data?.balance) return;
          run(async () => {
            await api("send", { text, id: crypto.randomUUID() });
            edit("");
            await refresh();
          });
        }}
      >
        <input
          aria-label="광고 대화 입력"
          className="min-w-0 flex-1 rounded-lg bg-white/10 p-2"
          maxLength={240}
          placeholder="짧게 말해 보세요"
          value={text}
          disabled={busy}
          onChange={(e) => edit(e.target.value)}
        />
        <button
          disabled={!data?.balance || busy || !text.trim()}
          className="disabled:opacity-40"
        >
          보내기 · 1회
        </button>
      </form>
      <div id="applixir-ad-container" />
      {load && (
        <Script
          src="https://cdn.applixir.com/applixir.app.v6.1.0.js"
          onReady={() => loaded(true)}
          onError={() => {
            prepare(false);
            say("광고를 불러오지 못했어요.");
          }}
        />
      )}
      {data?.turns > 0 ? (
        <button
          className="w-full rounded-full bg-gradient-to-r from-[#DC397D] to-[#9B3BD6] p-3 disabled:opacity-50"
          disabled={busy || (load && !ready)}
          onClick={() => (ready ? run(watch) : prepare(true))}
        >
          {ready ? "광고 시청 시작" : load ? "광고 준비 중" : "광고 준비"} ·
          완료 시 {data.turns}회 받기
        </button>
      ) : (
        data && <p>지금은 받을 수 있는 광고가 없어요.</p>
      )}
      <p role="status" className="my-2 text-sm">
        {note || (busy ? "처리 중…" : "")}
      </p>
      <button
        disabled={busy}
        onClick={() =>
          run(async () => {
            await refresh();
          })
        }
      >
        새로고침
      </button>
    </dialog>
  );
}
