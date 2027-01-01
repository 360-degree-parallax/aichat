"use client";
import Link from "next/link";
import { useState } from "react";
import { call, explain } from "../../../lib/browser";
import { Dialog, useToast } from "../../studio/ui";
import { State } from "../cards";
import { byWork, useReader, type Play } from "../frame";
import { Books } from "./books";
export function Shelf({ wanted }: { wanted?: string }) {
  const { library, libraryError, reloadLibrary } = useReader();
  const toast = useToast();
  const [gone, setGone] = useState<Play | null>(null);
  const [busy, setBusy] = useState(false);
  if (!library) return <State error={libraryError} retry={reloadLibrary} />;
  const works = byWork(library.sessions);
  if (!works.length)
    return (
      <State>
        <h1 className="text-[20px] font-bold text-[#18181B]">
          보관함이 비어 있어요
        </h1>
        플레이한 이야기가 여기에 모여요.
        <Link
          href="/"
          className="flex h-11 items-center rounded-full bg-[#C42C6B] px-5 font-semibold text-white"
        >
          이야기 고르기
        </Link>
      </State>
    );
  return (
    <>
      <Books
        works={works}
        sessions={library.sessions}
        wanted={wanted}
        remove={setGone}
      />
      {gone && (
        <Dialog
          title={gone.round + "회차를 지울까요?"}
          onClose={() => setGone(null)}
        >
          <p>
            {gone.title}의 대화 {gone.turns}턴과 기억이 모두 사라져요. 되돌릴 수
            없어요.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className="h-11 flex-1 rounded-full border border-[#E4E4E7] font-semibold"
              onClick={() => setGone(null)}
            >
              그대로 두기
            </button>
            <button
              type="button"
              disabled={busy}
              className="h-11 flex-1 rounded-full bg-[#C42C6B] font-semibold text-white disabled:opacity-50"
              onClick={async () => {
                setBusy(true);
                try {
                  await call("chats", "DELETE", { chatId: gone.id });
                  setGone(null);
                  reloadLibrary();
                } catch (e) {
                  toast(explain(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              지우기
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
