"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { call } from "../../../lib/browser";
import { useLoad, usePref } from "../../session";
import { Icon, Pic, useToast } from "../../studio/ui";
import { Card, State, type Work } from "../cards";
import type { Topics } from "../home";

const sorts: [string, string][] = [
  ["played", "많이 읽는 순"],
  ["popular", "좋아요 순"],
  ["new", "신작"],
  ["latest", "업데이트 순"],
];
const shelves: Record<string, string> = {
  liked: "좋아한 작품",
  bookmarked: "찜한 작품",
  following: "팔로우한 작가의 작품",
};
const url = (q: Record<string, string>) => "/search?" + new URLSearchParams(q);
function Results({ query }: { query: Record<string, string> }) {
  const toast = useToast();
  const base = { sort: "played", ...query };
  const path = "works?" + new URLSearchParams({ scope: "public", ...base });
  const first = useLoad<{ works: Work[] }>(path);
  const [more, setMore] = useState<Work[]>([]);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const works = [...(first.data?.works ?? []), ...more];
  const title =
    (query.q && "‘" + query.q + "’ 검색 결과") ||
    (query.tag && "#" + query.tag) ||
    (query.place && "‘" + query.place + "’에서 시작하는 이야기") ||
    query.genre ||
    (query.shelf && shelves[query.shelf]) ||
    (query.exclusive && "LUCID 독점") ||
    { new: "신작", latest: "업데이트", popular: "좋아요 순", played: "랭킹" }[
      base.sort
    ];
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-[20px] font-bold">{title}</h1>
      <div className="st-strip flex gap-2 overflow-x-auto">
        {sorts.map(([v, name]) => (
          <Link
            key={v}
            replace
            href={url({ ...query, sort: v })}
            aria-current={base.sort === v ? "true" : undefined}
            className={
              "flex h-9 shrink-0 items-center rounded-full border px-3.5 text-[13px] font-semibold " +
              (base.sort === v
                ? "border-[#18181B] bg-[#18181B] text-white"
                : "border-[#E4E4E7] hover:bg-[#F8F8FA]")
            }
          >
            {name}
          </Link>
        ))}
      </div>
      {!first.data ? (
        <State error={first.error} retry={first.reload} />
      ) : works.length ? (
        <>
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-4 xl:grid-cols-5">
            {works.map((w) => (
              <Card key={w.id} work={w} />
            ))}
          </div>
          {works.length % 30 === 0 && !done && (
            <button
              type="button"
              disabled={busy}
              className="h-11 self-center rounded-full border border-[#E4E4E7] px-6 font-semibold disabled:opacity-50"
              onClick={async () => {
                setBusy(true);
                try {
                  const next = await call<{ works: Work[] }>(
                    path + "&offset=" + works.length,
                  );
                  setDone(next.works.length < 30);
                  // New entries may shift the pages while someone is reading.
                  setMore((m) => [
                    ...m,
                    ...next.works.filter(
                      (w) => !works.some((x) => x.id === w.id),
                    ),
                  ]);
                } catch {
                  toast("더 불러오지 못했어요. 다시 눌러 주세요.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              더 보기
            </button>
          )}
        </>
      ) : (
        <State>
          {query.shelf
            ? "아직 담은 작품이 없어요."
            : "맞는 작품이 없어요. 다른 말로 찾아보세요."}
          <Link
            href="/search"
            className="flex h-11 items-center rounded-full border border-[#E4E4E7] px-5 font-semibold text-[#18181B]"
          >
            둘러보기
          </Link>
        </State>
      )}
    </section>
  );
}
export function Search({ query }: { query: Record<string, string> }) {
  const router = useRouter();
  const [text, setText] = useState(query.q ?? "");
  const [saved, save] = usePref<string>("searches", "[]");
  const topics = useLoad<Topics>("works/topics");
  let recent: string[] = [];
  try {
    recent = JSON.parse(saved);
  } catch {}
  useEffect(() => {
    if (!query.q) return;
    const list = recent.filter((s) => s !== query.q);
    save(JSON.stringify([query.q, ...list].slice(0, 8)));
    // Runs once: a new query mounts this page again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const browsing = !Object.keys(query).length;
  const heading = "text-[16px] font-bold lg:text-[18px]";
  return (
    <div className="flex flex-col gap-6 px-4 py-3 lg:px-9 lg:py-7">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="뒤로"
          className="-ml-2 flex h-11 w-9 items-center justify-center lg:hidden"
          onClick={() =>
            history.length > 1 ? router.back() : router.push("/")
          }
        >
          <Icon name="left" size={22} />
        </button>
        <form
          role="search"
          className="flex h-11 max-w-[570px] flex-1 items-center rounded-xl border border-[#E4E4E7] pl-3.5 pr-1 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#C42C6B]"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(text.trim() ? url({ q: text.trim() }) : "/search");
          }}
        >
          <input
            aria-label="제목, 작가, 태그"
            placeholder="제목, 작가, 태그"
            maxLength={100}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="min-w-0 flex-1 outline-none!"
          />
          <button
            aria-label="검색"
            className="flex h-9 w-9 items-center justify-center text-[#71717A]"
          >
            <Icon name="search" size={20} />
          </button>
        </form>
      </div>
      {!browsing ? (
        <Results query={query} />
      ) : !topics.data ? (
        <State error={topics.error} retry={topics.reload} />
      ) : (
        <>
          {topics.data.places.length > 0 && (
            <section className="flex flex-col gap-3">
              <h1 className={heading}>어디로 갈까요</h1>
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                {topics.data.places.map((p) => (
                  <Link
                    key={p.name}
                    href={url({ place: p.name })}
                    className="group"
                  >
                    <span className="relative block overflow-hidden rounded-xl">
                      <Pic
                        id={p.asset}
                        alt=""
                        className="aspect-square w-full"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0A080E]/90 to-transparent px-3 pb-3 pt-10 text-center font-bold text-white lg:hidden">
                        {p.name}
                      </span>
                    </span>
                    <span className="flex justify-between gap-2 pt-2 max-lg:hidden">
                      <b className="truncate group-hover:text-[#C42C6B]">
                        {p.name}
                      </b>
                      <span className="shrink-0 text-[13px] text-[#71717A]">
                        {p.n}편
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
          <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
            {recent.length > 0 && (
              <section className="flex flex-col gap-3">
                <h2 className={heading}>최근 검색</h2>
                <div className="flex flex-wrap gap-2">
                  {recent.map((s) => (
                    <span
                      key={s}
                      className="flex h-9 max-w-full items-center rounded-full border border-[#E4E4E7] pl-3.5 text-[13px] font-semibold"
                    >
                      <Link href={url({ q: s })} className="truncate">
                        {s}
                      </Link>
                      <button
                        type="button"
                        aria-label={s + " 지우기"}
                        className="flex h-9 w-9 shrink-0 items-center justify-center text-[#71717A]"
                        onClick={() =>
                          save(JSON.stringify(recent.filter((x) => x !== s)))
                        }
                      >
                        <Icon name="x" size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              </section>
            )}
            {topics.data.tags.length > 0 && (
              <section className="flex flex-col gap-1">
                <h2 className={heading}>많이 쓰인 태그</h2>
                <ol className="grid max-w-[520px] grid-cols-2">
                  {topics.data.tags.map((t, i) => (
                    <li key={t.name}>
                      <Link
                        href={url({ tag: t.name })}
                        className="flex h-11 items-center gap-4 hover:text-[#C42C6B]"
                      >
                        <b className="w-3 text-[#C42C6B]">{i + 1}</b>
                        <span className="truncate">{t.name}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
          {!topics.data.places.length && !topics.data.tags.length && (
            <State>아직 둘러볼 작품이 없어요.</State>
          )}
        </>
      )}
    </div>
  );
}
