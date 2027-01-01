"use client";
import { useState, type ReactNode } from "react";
import { call, explain } from "../../lib/browser";
import type { Frame } from "../../lib/script";
import { usePages } from "../flip";
import { ago, useLoad } from "../session";
import { Dialog, Icon, useToast, type Shape } from "../studio/ui";
import type { Work } from "./cards";

export type Intro = {
  version: number;
  cast: {
    name: string;
    line: string;
    traits: string[];
    portrait: string | null;
  }[];
  scenes: {
    title: string;
    place: string | null;
    background: string | null;
    frames: Frame[];
  }[];
  gallery: string[];
  locked: number;
};
type Post = {
  id: string;
  author: string;
  nickname: string | null;
  body: string;
  rating: number | null;
  created_at: string;
  mine: boolean;
  writer: boolean;
};
export function Round({
  icon,
  label,
  onClick,
  fill,
  dark,
}: {
  icon: Shape;
  label: string;
  onClick: () => void;
  fill?: boolean;
  dark?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-full " +
        (dark ? "bg-[#0A080E]/55 text-white" : "bg-[#F1F1F4]") +
        (fill ? " text-[#DC397D]" : "")
      }
    >
      <Icon name={icon} size={20} fill={fill} />
    </button>
  );
}
// Liking, saving and sharing work the same way on every layout.
export function useActions(work: Work, put: (w: Partial<Work>) => void) {
  const toast = useToast();
  const mark = async (kind: "like" | "bookmark") => {
    const key = kind === "like" ? "liked" : "bookmarked";
    const on = !work[key];
    const change = (on: boolean) =>
      put({
        [key]: on,
        ...(kind === "like"
          ? { likes: work.likes + (on === work.liked ? 0 : on ? 1 : -1) }
          : {}),
      });
    change(on);
    try {
      await call("social", on ? "POST" : "DELETE", { kind, workId: work.id });
    } catch (e) {
      put({ [key]: !on, likes: work.likes });
      toast(explain(e));
    }
  };
  const like = () =>
    work.mine ? toast("내 작품에는 누를 수 없어요.") : void mark("like");
  const share = async () => {
    const url = location.origin + "/works/" + work.id;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches)
        await navigator.share({ title: work.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("주소를 복사했어요.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        toast("주소를 복사하지 못했어요.");
    }
  };
  return { mark, like, share };
}
const Title = ({ text, note }: { text: string; note: ReactNode }) => (
  <div className="flex items-center justify-between gap-3">
    <h2 className="text-[17px] font-bold">{text}</h2>
    <span className="text-[13px] text-[#71717A]">{note}</span>
  </div>
);
export function Comments({
  work,
  put,
  paged,
}: {
  work: Work;
  put: (w: Partial<Work>) => void;
  // Turn through the comments instead of growing the page.
  paged?: boolean;
}) {
  const toast = useToast();
  const [sort, setSort] = useState("new");
  const path = "social?workId=" + work.id + "&sort=" + sort;
  const first = useLoad<{ feedback: Post[] }>(path);
  const [more, setMore] = useState<Post[]>([]);
  const [all, setAll] = useState(false);
  const [text, setText] = useState("");
  const [rating, setRating] = useState(0);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<string | null>(null);
  const posts = [...(first.data?.feedback ?? []), ...more];
  const pages = usePages(posts, 3);
  const shown = paged ? pages.shown : all ? posts : posts.slice(0, 3);
  const run = async (job: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await job();
    } catch (e) {
      toast(explain(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={paged ? "" : "rounded-2xl bg-[#F8F8FA] px-5 pb-3 pt-5"}>
      <Title
        text={"댓글 " + work.comments}
        note={
          !paged && !all && posts.length > 3 ? (
            <button type="button" onClick={() => setAll(true)}>
              더보기
            </button>
          ) : null
        }
      />
      <form
        className="mt-3 flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const body = text.trim();
          if (!body) return;
          void run(async () => {
            await call("social", "POST", {
              workId: work.id,
              body,
              ...(rating ? { kind: "review", rating } : { kind: "comment" }),
            });
            // A second review replaces the first, so the count may not grow.
            const old = rating && posts.some((p) => p.mine && p.rating);
            put({ comments: work.comments + (old ? 0 : 1) });
            setText("");
            setRating(0);
            setMore([]);
            first.reload();
          });
        }}
      >
        <textarea
          aria-label="댓글 쓰기"
          placeholder="댓글을 남겨 주세요"
          rows={1}
          maxLength={1000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="max-h-40 min-h-11 w-full resize-none! rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5"
        />
        {text.trim() && (
          <div className="flex items-center justify-between">
            {work.mine ? (
              <span />
            ) : (
              <div role="radiogroup" aria-label="별점, 안 골라도 돼요">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={rating === n}
                    aria-label={n + "점"}
                    onClick={() => setRating(rating === n ? 0 : n)}
                    className={
                      "p-1.5 " +
                      (n <= rating ? "text-[#DC397D]" : "text-[#71717A]")
                    }
                  >
                    <Icon name="star" size={20} fill={n <= rating} />
                  </button>
                ))}
              </div>
            )}
            <button
              disabled={busy}
              className="h-10 rounded-full bg-[#C42C6B] px-5 font-semibold text-white disabled:opacity-50"
            >
              올리기
            </button>
          </div>
        )}
      </form>
      {posts.length > 1 && (
        <div role="group" aria-label="댓글 정렬" className="mt-2 flex gap-4">
          {[
            ["new", "최신순"],
            ["old", "오래된순"],
            ["rating", "별점 높은순"],
          ].map(([v, name]) => (
            <button
              key={v}
              type="button"
              aria-pressed={sort === v}
              disabled={busy}
              className={
                "h-9 text-[13px] " +
                (sort === v ? "font-bold" : "text-[#71717A]")
              }
              onClick={() => {
                setSort(v);
                pages.first();
                setMore([]);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {!first.data ? (
        <p className="py-4 text-[13px] text-[#71717A]">
          {first.error ? explain(first.error) : "불러오는 중이에요"}
        </p>
      ) : !posts.length ? (
        <p className="py-4 text-[13px] text-[#71717A]">
          첫 댓글을 남겨 보세요.
        </p>
      ) : (
        <ul>
          {shown.map((p) => (
            <li key={p.id} className="border-[#E4E4E7] py-3 not-first:border-t">
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="flex min-w-0 items-center gap-1.5">
                  <b className="truncate">
                    {p.nickname ??
                      (p.writer ? "이름 없는 작가" : "이름 없는 독자")}
                  </b>
                  {p.writer && (
                    <span className="shrink-0 rounded bg-[#FCE7F0] px-1.5 py-0.5 text-[11px] font-bold text-[#9D1F54]">
                      작가
                    </span>
                  )}
                  {p.rating && (
                    <span
                      aria-label={"별점 " + p.rating + "점"}
                      className="text-[#C42C6B]"
                    >
                      {"★".repeat(p.rating)}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-2 text-[#71717A]">
                  {ago(p.created_at)}
                  <button
                    type="button"
                    className="py-1 underline"
                    disabled={busy}
                    onClick={() =>
                      p.mine
                        ? void run(async () => {
                            await call("social", "DELETE", {
                              kind: "feedback",
                              id: p.id,
                            });
                            put({ comments: work.comments - 1 });
                            setMore([]);
                            first.reload();
                          })
                        : setReport(p.id)
                    }
                  >
                    {p.mine ? "지우기" : "신고"}
                  </button>
                </span>
              </div>
              <p
                className={
                  "whitespace-pre-wrap leading-[1.55] text-[#3F3F46] " +
                  (paged ? "max-h-24 overflow-y-auto" : "")
                }
              >
                {p.body}
              </p>
            </li>
          ))}
        </ul>
      )}
      {paged && pages.controls}
      {(all || (paged && !pages.more)) &&
        posts.length > 0 &&
        posts.length % 30 === 0 && (
          <button
            type="button"
            disabled={busy}
            className="h-11 w-full text-[13px] text-[#71717A]"
            onClick={() =>
              void run(async () => {
                const next = await call<{ feedback: Post[] }>(
                  path + "&offset=" + posts.length,
                );
                setMore((m) => [
                  ...m,
                  ...next.feedback.filter(
                    (p) => !posts.some((x) => x.id === p.id),
                  ),
                ]);
                if (!next.feedback.length) toast("모두 봤어요.");
              })
            }
          >
            댓글 더 보기
          </button>
        )}
      {report && (
        <Report
          workId={work.id}
          feedbackId={report}
          onClose={() => setReport(null)}
        />
      )}
    </section>
  );
}
export function Report({
  workId,
  feedbackId,
  onClose,
}: {
  workId: string;
  feedbackId?: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title="신고하기" onClose={onClose}>
      <form
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await call("social", "POST", {
              kind: "report",
              workId,
              reason: reason.trim(),
              ...(feedbackId ? { feedbackId } : {}),
            });
            toast("신고를 받았어요. 확인한 뒤 알림으로 알려 드릴게요.");
            onClose();
          } catch (e) {
            toast(explain(e));
            setBusy(false);
          }
        }}
      >
        <label htmlFor="reason">어떤 점이 문제인가요?</label>
        <textarea
          id="reason"
          rows={4}
          maxLength={500}
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full rounded-xl border border-[#E4E4E7] p-3.5"
        />
        <button
          disabled={busy || !reason.trim()}
          className="h-11 rounded-full bg-[#C42C6B] font-semibold text-white disabled:opacity-50"
        >
          신고 보내기
        </button>
      </form>
    </Dialog>
  );
}
