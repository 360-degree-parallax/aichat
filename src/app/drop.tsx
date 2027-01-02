"use client";
import { useState } from "react";
import { call, explain } from "../lib/browser";
import { Dialog, useToast } from "./studio/ui";

// Asks once more before a talk and all it remembers is gone.
export function Drop({
  id,
  title,
  turns,
  onClose,
  onDone,
}: {
  id: string;
  title: string;
  turns: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title={title} onClose={onClose}>
      <p>대화 {turns}턴과 기억, LINK 기록이 모두 사라져요. 되돌릴 수 없어요.</p>
      <div className="flex gap-2">
        <button
          type="button"
          className="h-12 flex-1 rounded-[14px] border border-white/20 font-semibold"
          onClick={onClose}
        >
          그대로 두기
        </button>
        <button
          type="button"
          disabled={busy}
          className="h-12 flex-1 rounded-[14px] bg-(image:--fever) font-bold text-white disabled:opacity-40"
          onClick={() => {
            setBusy(true);
            call("chats", "DELETE", { chatId: id }).then(onDone, (e) => {
              setBusy(false);
              toast(explain(e));
            });
          }}
        >
          지우기
        </button>
      </div>
    </Dialog>
  );
}
