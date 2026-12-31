"use client";
import { useCallback, useEffect, useState } from "react";
import { api, errorText, statusOf } from "../lib/client";
import type { Room } from "../lib/rooms";
import type { readStory } from "../lib/story";

// Data and sending for a room. Views only draw what this returns.
export type ChatData = {
  room: Room;
  // "reader" holds the frames, "novel" the same story as paragraphs.
  reader?: ReturnType<typeof readStory>;
  novel?: ReturnType<typeof readStory>;
  messages: { role: "user" | "assistant"; content: string }[];
  mode: string;
};

function message(error: unknown) {
  const status = statusOf(error);
  if (status === 404) return "대화를 찾을 수 없어요.";
  if (status === 409) return "대화가 바뀌었어요. 확인하고 다시 보내 주세요.";
  if (status === 402) return "남은 대화가 없어요.";
  if (status === 429) return "요청이 많아요. 하루 100번까지 보낼 수 있어요.";
  return errorText(error, "답을 받지 못했어요. 다시 해 주세요.");
}

export type Chat = ReturnType<typeof useChat>;
export function useChat(chatId?: string) {
  const [data, setData] = useState<ChatData | null>(null);
  const [pending, setPending] = useState<{
    question: string;
    answer: string;
  } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const query = chatId ? "chatId=" + encodeURIComponent(chatId) + "&" : "";
    const data: ChatData = await (
      await api("chat?" + query + "mode=vn")
    ).json();
    if (data.room.story) {
      const id = "chatId=" + data.room.id;
      data.novel = (
        await (await api("chat?" + id + "&mode=novel")).json()
      ).reader;
    }
    setData(data);
  }, [chatId]);
  useEffect(() => {
    load().catch((err) =>
      setError(statusOf(err) === 400 ? "대화를 찾을 수 없어요." : message(err)),
    );
  }, [load]);

  // Returns the new turn's id, or nothing when the view should keep the input.
  async function send(input: { text: string } | { choice: number }) {
    if (!data || pending) return;
    setError("");
    const question =
      "text" in input ? input.text : data.reader!.choices[input.choice];
    setPending({ question, answer: "" });
    const requestId = crypto.randomUUID();
    try {
      const response = await api("chat", "POST", {
        ...input,
        requestId,
        chatId: data.room.id,
        expectedHead: data.room.head,
      });
      const reader = response
        .body!.pipeThrough(new TextDecoderStream())
        .getReader();
      let answer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += value;
        setPending({ question, answer });
      }
      await load();
      return requestId;
    } catch (err) {
      setError(message(err));
      if (statusOf(err) === 409) await load().catch(() => {});
    } finally {
      setPending(null);
    }
  }
  return { data, pending, error, send };
}
