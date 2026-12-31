"use client";
import Link from "next/link";
import { useChat } from "./useChat";
import ChatView from "./ChatView";
import VisualNovel from "./VisualNovel";

// Story rooms play as a visual novel; other rooms keep the plain chat.
export default function Play({ chatId }: { chatId?: string }) {
  const chat = useChat(chatId);
  if (chat.data?.room.story) return <VisualNovel chat={chat} />;
  if (chat.data || !chatId) return <ChatView chat={chat} chatId={chatId} />;
  return (
    <main className="on-dark flex h-dvh flex-col items-center justify-center gap-4 bg-[#0A0814] p-6 text-center text-white">
      <p role={chat.error ? "alert" : "status"}>
        {chat.error || "불러오는 중…"}
      </p>
      <Link href="/" className="rounded-full border border-white/40 px-5 py-3">
        홈으로
      </Link>
    </main>
  );
}
