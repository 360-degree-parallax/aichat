"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { call } from "../../../lib/browser";
import { short, useLoad, usePref } from "../../session";
import { Icon, Pic, useToast } from "../../studio/ui";
import { Card, narrow, Shelf, State, type Work } from "../cards";
import type { Topics } from "../home";

const sorts: [string, string][] = [
  ["played", "많이 읽는 순"],
  ["popular", "좋아요 순"],
  ["new", "신작"],
  ["latest", "업데이트 순"],
];
type Query = Record<string, string>;
const shelves: Record<string, string> = {
  liked: "좋아한 작품",
  bookmarked: "찜한 작품",
  following: "팔로우한 작가의 작품",
};
const periods: [string, string][] = [
  ["day", "일간"],
  ["week", "주간"],
  ["month", "월간"],
  ["all", "누적"],
];
const chip = (on: boolean) =>
  "flex h-9 shrink-0 items-center rounded-full border px-3.5 text-[13px] font-semibold " +
  (on
    ? "border-[#18181B] bg-[#18181B] text-white"
    : "border-[#E4E4E7] hover:bg-[#F8F8FA]");
const tab = (on: boolean) =>
  "flex h-10 shrink-0 items-center border-b-2 " +
  (on ? "border-[#C42C6B] font-bold" : "border-transparent text-[#71717A]");
const url = (q: Query) => "/search?" + new URLSearchParams(q);
// The same row as on the home page, so genres stay one tap apart.
function Ways({ query, genres }: { query: Query; genres: string[] }) {
  const now = url(query);
  return (
    <nav
      aria-label="작품 모아 보기"
      className="st-strip -mx-4 flex gap-[18px] overflow-x-auto whitespace-nowrap px-4 text-[16px] lg:-mx-9 lg:gap-6 lg:px-9"
    >
      <Link href="/" className={tab(false)}>
        추천
      </Link>
      {(
        [
          ["랭킹", { sort: "played" }, ranking(query)],
          ["신작", { sort: "new" }],
          ["업데이트", { sort: "latest" }],
          ...genres.map((g) => [g, { genre: g }, query.genre === g]),
        ] as [string, Query, boolean?][]
      ).map(([name, q, here]) => {
        const on = here ?? now === url(q);
        return (
          <Link
            key={name}
            href={url(q)}
            aria-current={on ? "page" : undefined}
            className={tab(on)}
          >
            {name}
          </Link>
        );
      })}
    </nav>
  );
}
const ranking = (q: Query) =>
  q.sort === "played" &&
  Object.keys(q).every((k) => k === "sort" || k === "period");
function GenreShelves({ genre }: { genre: string }) {
  const path = "works?scope=public&genre=" + encodeURIComponent(genre);
  const hot = useLoad<{ works: Work[] }>(path + "&sort=played");
  const fresh = useLoad<{ works: Work[] }>(path + "&sort=new");
  // With only a few works the full list below already says it all.
  if ((hot.data?.works.length ?? 0) < 6) return null;
  return (
    <div className="-mx-4 flex flex-col gap-8 pb-4 lg:-mx-9">
      {(
        [
          ["이번 주 인기 " + genre, hot.data?.works],
          [genre + " 신작", fresh.data?.works],
        ] as const
      ).map(
        ([title, works]) =>
          !!works?.length && (
            <Shelf key={title} title={title}>
              {works.slice(0, 10).map((w) => (
                <Card key={w.id} work={w} className={narrow} />
              ))}
            </Shelf>
          ),
      )}
    </div>
  );
}
type Writer = {
  id: string;
  nickname: string;
  bio: string;
  works: number;
  followers: number;
  cover: string | null;
};
function Writers({ q }: { q: string }) {
  const list = useLoad<{ writers: Writer[] }>(
    "writers?q=" + encodeURIComponent(q),
  );
  if (!list.data) return <State error={list.error} retry={list.reload} />;
  if (!list.data.writers.length) return <State>맞는 작가가 없어요.</State>;
  return (
    <ul className="grid gap-x-8 lg:grid-cols-2">
      {list.data.writers.map((w) => (
        <li key={w.id} className="border-b border-[#F4F4F5]">
          <Link
            href={"/authors/" + w.id}
            className="flex items-center gap-3 py-3 hover:bg-[#F8F8FA]"
          >
            <Pic
              id={w.cover}
              alt=""
              className="h-14 w-14 shrink-0 rounded-full"
            />
            <span className="min-w-0">
              <b className="block truncate">@{w.nickname}</b>
              <span className="block text-[13px] text-[#71717A]">
                작품 {w.works} · 팔로워 {short(w.followers)}
              </span>
              {w.bio && (
                <span className="block truncate text-[13px]">{w.bio}</span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
function Tags({ q }: { q: string }) {
  const list = useLoad<Topics>("works/topics?q=" + encodeURIComponent(q));
  if (!list.data) return <State error={list.error} retry={list.reload} />;
  if (!list.data.tags.length) return <State>맞는 태그가 없어요.</State>;
  return (
    <ul className="grid gap-x-8 lg:grid-cols-2">
      {list.data.tags.map((t) => (
        <li key={t.name} className="border-b border-[#F4F4F5]">
          <Link
            href={url({ tag: t.name })}
            className="flex h-12 items-center justify-between hover:text-[#C42C6B]"
          >
            <b>#{t.name}</b>
            <span className="text-[13px] text-[#71717A]">{t.n}편</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
function Found({ query }: { query: Query }) {
  const { tab: kind = "works", ...rest } = query;
  return (
    <div className="flex flex-col gap-5">
      <nav
        aria-label="검색 종류"
        className="flex gap-6 border-b border-[#E4E4E7]"
      >
        {[
          ["works", "작품"],
          ["writers", "작가"],
          ["tags", "태그"],
        ].map(([v, name]) => (
          <Link
            key={v}
            replace
            href={url(v === "works" ? { q: rest.q } : { q: rest.q, tab: v })}
            aria-current={kind === v ? "page" : undefined}
            className={tab(kind === v)}
          >
            {name}
          </Link>
        ))}
      </nav>
      {kind === "writers" ? (
        <Writers q={rest.q} />
      ) : kind === "tags" ? (
        <Tags q={rest.q} />
      ) : (
        <Results query={rest} />
      )}
    </div>
  );
}
function Results({ query }: { query: Query }) {
  const toast = useToast();
  const base = { sort: "played", ...query };
  const path = "works?" + new URLSearchParams({ scope: "public", ...base });
  const first = useLoad<{ works: Work[]; total: number }>(path);
  const ranks = ranking(query);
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
    (query.rookie && "눈에 띄는 신인 작가") ||
    { rising: "대화가 빠르게 늘고 있어요", foryou: "나를 위한 추천" }[
      base.sort
    ] ||
    { new: "신작", latest: "업데이트", popular: "좋아요 순", played: "랭킹" }[
      base.sort
    ];
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-[20px] font-bold">
        {title}
        {!!first.data?.total && !ranks && (
          <span className="ml-2 text-[#71717A]">{first.data.total}</span>
        )}
      </h1>
      <div className="st-strip flex gap-2 overflow-x-auto">
        {(ranks ? periods : sorts).map(([v, name]) => {
          const on = (ranks ? (query.period ?? "week") : base.sort) === v;
          return (
            <Link
              key={v}
              replace
              href={url({ ...query, [ranks ? "period" : "sort"]: v })}
              aria-current={on ? "true" : undefined}
              className={chip(on)}
            >
              {name}
            </Link>
          );
        })}
      </div>
      {!first.data ? (
        <State error={first.error} retry={first.reload} />
      ) : works.length ? (
        <>
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-4 xl:grid-cols-5">
            {works.map((w, i) => (
              <Card key={w.id} work={w} place={ranks ? i + 1 : undefined} />
            ))}
          </div>
          {works.length < first.data.total && !done && (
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
export function Search({ query }: { query: Query }) {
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
        query.q ? (
          <Found query={query} />
        ) : (
          <>
            {!query.shelf && (
              <Ways
                query={query}
                genres={topics.data?.genres.map((g) => g.name) ?? []}
              />
            )}
            {query.genre && Object.keys(query).length === 1 && (
              <GenreShelves genre={query.genre} />
            )}
            <Results query={query} />
          </>
        )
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
