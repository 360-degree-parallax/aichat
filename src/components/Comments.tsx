"use client";
import { useCallback, useEffect, useState } from "react";
import { api, errorText } from "../lib/client";

type Post = {
  id: string;
  nickname: string | null;
  body: string;
  rating: number | null;
  created_at: string;
  mine: boolean;
};

function when(value: string) {
  const day = (d: Date) => new Date(d).setHours(0, 0, 0, 0);
  const days = Math.round((day(new Date()) - day(new Date(value))) / 86400000);
  return days <= 0 ? "오늘" : days === 1 ? "어제" : days + "일 전";
}

// Reader comments and reviews of a work, newest first.
export default function Comments({
  workId,
  count,
}: {
  workId: string;
  count: number;
}) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [total, setTotal] = useState(count);
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(
    async (offset: number) => {
      try {
        const query = "social?workId=" + workId + "&offset=" + offset;
        const { feedback } = await (await api(query)).json();
        setMore(feedback.length === 30);
        setPosts((all) =>
          offset ? [...all, ...(feedback as Post[])] : feedback,
        );
      } catch (err) {
        setError(errorText(err, "댓글을 불러오지 못했어요."));
      }
    },
    [workId],
  );
  useEffect(() => {
    void load(0);
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setError("");
    try {
      await api("social", "POST", { kind: "comment", workId, body });
      setText("");
      setTotal((n) => n + 1);
      await load(0);
    } catch (err) {
      setError(errorText(err, "댓글을 남기지 못했어요."));
    }
    setBusy(false);
  }
  async function remove(id: string) {
    setError("");
    try {
      await api("social", "DELETE", { kind: "feedback", id });
      setTotal((n) => n - 1);
      await load(0);
    } catch (err) {
      setError(errorText(err, "지우지 못했어요."));
    }
  }

  const shown = open ? posts : posts.slice(0, 2);
  return (
    <section
      aria-label="댓글"
      className="flex flex-col gap-1 rounded-2xl bg-[#F8F8FA] px-5 pt-5 pb-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold">댓글 {total}</h3>
        {(posts.length > shown.length || (open && more)) && (
          <button
            onClick={() => (open ? load(posts.length) : setOpen(true))}
            className="cursor-pointer text-[13px] text-[#71717A]"
          >
            더보기
          </button>
        )}
      </div>
      <ul>
        {shown.map((p) => (
          <li
            key={p.id}
            className="flex flex-col gap-0.5 border-[#E4E4E7] py-3 [&+li]:border-t"
          >
            <div className="flex items-center justify-between gap-3 text-[13px]">
              <span className="font-semibold">
                {p.nickname ?? "익명"}
                {p.rating !== null && (
                  <span className="font-normal text-[#71717A]">
                    {" "}
                    · 별점 {p.rating}
                  </span>
                )}
              </span>
              <span className="flex gap-2 text-[#71717A]">
                {when(p.created_at)}
                {p.mine && (
                  <button
                    onClick={() => remove(p.id)}
                    className="cursor-pointer underline"
                  >
                    삭제
                  </button>
                )}
              </span>
            </div>
            <p className="leading-[1.55] break-words whitespace-pre-line text-[#3F3F46]">
              {p.body}
            </p>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="flex gap-2 pt-1">
        <input
          aria-label="댓글 쓰기"
          placeholder="댓글 쓰기"
          value={text}
          maxLength={1000}
          onChange={(e) => setText(e.target.value)}
          className="h-11 min-w-0 flex-1 rounded-full border border-[#E4E4E7] bg-white px-4"
        />
        <button
          disabled={busy || !text.trim()}
          className="h-11 flex-none cursor-pointer rounded-full bg-[#C42C6B] px-4 text-sm font-bold text-white disabled:opacity-50"
        >
          등록
        </button>
      </form>
      {error && (
        <p role="alert" className="pt-1 text-[13px]">
          {error}
        </p>
      )}
    </section>
  );
}
