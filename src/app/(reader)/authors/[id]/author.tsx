"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call, explain, Failure } from "../../../../lib/browser";
import { ago, short, useLoad } from "../../../session";
import { Dialog, Pic, useToast } from "../../../studio/ui";
import { Card, State, writer, type Work } from "../../cards";
import { useReader } from "../../frame";
type News = {
  id: string;
  version: number;
  summary: string;
  created_at: string;
  title: string;
  cover: string | null;
  first: boolean;
};
export function Author({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const { library, reloadLibrary, account, reloadAccount } = useReader();
  const person = useLoad<{ nickname: string; bio: string }>("account?id=" + id);
  const list = useLoad<{ works: Work[]; total: number }>(
    "works?scope=public&sort=new&author=" + id,
  );
  const about = useLoad<{ followers: number; news: News[] }>(
    "writers?id=" + id,
  );
  const [news, setNews] = useState(false);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!list.data) return <State error={list.error} retry={list.reload} />;
  // Writers may publish before they pick a name.
  const unnamed =
    person.error instanceof Failure && person.error.status === 404;
  const works = list.data.works;
  if (unnamed && !works.length)
    return <State>지금은 볼 수 없는 작가예요.</State>;
  const on = !!library?.following.includes(id);
  const mine = account?.id === id;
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
    <div className="flex flex-col gap-6 px-4 py-5 lg:px-9 lg:py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[24px] font-bold">
            {person.data?.nickname ??
              (works[0] ? writer(works[0]) : "이름 없는 작가")}
          </h1>
          <p className="text-[14px] text-[#71717A]">
            작품 {short(list.data.total)}
            {about.data && " · 팔로워 " + short(about.data.followers)}
          </p>
          {person.data?.bio && (
            <p className="whitespace-pre-wrap text-[#3F3F46]">
              {person.data.bio}
            </p>
          )}
        </div>
        {account && !mine && (
          <div className="flex gap-2">
            {(on || works.length > 0) && (
              <button
                type="button"
                aria-pressed={on}
                disabled={busy}
                className={
                  "h-11 rounded-full px-5 font-semibold disabled:opacity-50 " +
                  (on
                    ? "border border-[#E4E4E7]"
                    : "bg-[#C42C6B] text-white hover:bg-[#A82259]")
                }
                onClick={() =>
                  void run(async () => {
                    await call("social", on ? "DELETE" : "POST", {
                      kind: "follow",
                      author: id,
                    });
                    reloadLibrary();
                    about.reload();
                  })
                }
              >
                {on ? "팔로우 중" : "팔로우"}
              </button>
            )}
            <button
              type="button"
              className="h-11 rounded-full border border-[#E4E4E7] px-5 font-semibold"
              onClick={() => setAsk(true)}
            >
              차단
            </button>
          </div>
        )}
      </div>
      <div
        role="group"
        aria-label="작가 페이지"
        className="flex gap-6 border-b border-[#E4E4E7] text-[16px]"
      >
        {[false, true].map((v) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={news === v}
            className={
              "h-11 border-b-2 " +
              (news === v
                ? "border-[#C42C6B] font-bold"
                : "border-transparent text-[#71717A]")
            }
            onClick={() => setNews(v)}
          >
            {v ? "소식" : "작품"}
          </button>
        ))}
      </div>
      {news ? (
        !about.data ? (
          <State error={about.error} retry={about.reload} />
        ) : !about.data.news.length ? (
          <State>아직 소식이 없어요.</State>
        ) : (
          <ul className="max-w-[720px]">
            {about.data.news.map((n) => (
              <li
                key={n.id + n.version}
                className="border-b border-[#F4F4F5] last:border-0"
              >
                <Link
                  href={"/works/" + n.id}
                  className="flex gap-3.5 py-4 hover:bg-[#F8F8FA]"
                >
                  <Pic
                    id={n.cover}
                    alt=""
                    className="h-16 w-16 shrink-0 rounded-xl"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-3 text-[13px] text-[#71717A]">
                      <span className="truncate">
                        {n.title} · {n.first ? "새 작품" : "업데이트"}
                      </span>
                      <span className="shrink-0">{ago(n.created_at)}</span>
                    </span>
                    <span className="block whitespace-pre-wrap break-words">
                      {n.summary}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : works.length ? (
        <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-4 xl:grid-cols-5">
          {works.map((w) => (
            <Card key={w.id} work={w} />
          ))}
        </div>
      ) : (
        <State>공개한 작품이 없어요.</State>
      )}
      {ask && (
        <Dialog title="이 작가를 차단할까요?" onClose={() => setAsk(false)}>
          <p>
            서로의 작품과 댓글이 보이지 않고 팔로우도 풀려요. 마이에서 언제든 풀
            수 있어요.
          </p>
          <button
            type="button"
            disabled={busy}
            className="h-11 rounded-full bg-[#C42C6B] font-semibold text-white disabled:opacity-50"
            onClick={() =>
              void run(async () => {
                await call("account", "PATCH", { kind: "block", id });
                reloadAccount();
                reloadLibrary();
                toast("차단했어요.");
                router.push("/");
              })
            }
          >
            차단하기
          </button>
        </Dialog>
      )}
    </div>
  );
}
