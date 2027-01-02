"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { call } from "../../../lib/browser";
import { useLoad, usePref } from "../../session";
import { Icon, useToast } from "../../studio/ui";
import { Card, narrow, Shelf, State, type Work } from "../cards";
import type { Topics } from "../home";
import { chip as tagChip, Everything, heading } from "./found";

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
      className="st-strip -mx-5 flex gap-[18px] overflow-x-auto whitespace-nowrap px-5 text-[16px]"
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
    <div className="-mx-5 flex flex-col gap-8 pb-4">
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
    (query.exclusive && "FEVER 독점") ||
    (query.rookie && "눈에 띄는 신인 작가") ||
    { rising: "대화가 빠르게 늘고 있어요", foryou: "나를 위한 추천" }[
      base.sort
    ] ||
    { new: "신작", latest: "업데이트", popular: "좋아요 순", played: "랭킹" }[
      base.sort
    ];
  return (
    <section className="flex flex-col gap-4">
      {/* The tab above already says so. */}
      <h1 className={ranks ? "sr-only" : "text-[22px] font-bold"}>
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
          <div className="grid grid-cols-2 gap-x-3 gap-y-6">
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
export function Search() {
  const router = useRouter();
  const query: Query = Object.fromEntries(
    [...useSearchParams()].filter(([, v]) => v),
  );
  const { q = "" } = query;
  const box = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(q);
  // The address follows the box while someone types. When it changes any other
  // way, the box follows the address.
  const [sent, send] = useState(q);
  const [seen, setSeen] = useState(q);
  if (q !== seen) {
    setSeen(q);
    if (q !== sent) {
      send(q);
      setText(q);
    }
  }
  const word = text.trim();
  useEffect(() => {
    if (word === sent) return;
    const timer = setTimeout(() => {
      send(word);
      history.replaceState(null, "", word ? url({ q: word }) : "/search");
    }, 250);
    return () => clearTimeout(timer);
  }, [word, sent]);
  const [saved, save] = usePref<string>("searches", "[]");
  const topics = useLoad<Topics>("works/topics");
  let recent: string[] = [];
  try {
    recent = JSON.parse(saved);
  } catch {}
  const remember = (s: string) =>
    s &&
    save(JSON.stringify([s, ...recent.filter((x) => x !== s)].slice(0, 5)));
  const browsing = !Object.keys(query).length;
  const typing = q && Object.keys(query).length === 1;
  return (
    <div className="flex flex-col gap-[22px] px-5 pt-2.5">
      <div className="-ml-3 -mr-1 flex items-center">
        <button
          type="button"
          aria-label="뒤로"
          className="flex h-11 w-[38px] shrink-0 items-center justify-center"
          onClick={() =>
            history.length > 1 ? router.back() : router.push("/")
          }
        >
          <Icon name="left" size={24} />
        </button>
        <form
          role="search"
          className="flex h-12 min-w-0 flex-1 items-center rounded-[14px] bg-[#1B1622] pl-[15px] pr-1"
          onSubmit={(e) => {
            e.preventDefault();
            remember(word);
            // Puts the keyboard away, so the whole list shows.
            box.current?.blur();
          }}
        >
          <input
            ref={box}
            aria-label="제목, 인물, 작가, 태그"
            placeholder="제목, 인물, 작가, 태그"
            enterKeyHint="search"
            maxLength={100}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[16px] caret-[#E8508F] outline-none! placeholder:text-[#CBC4D2]"
          />
          {text ? (
            <button
              type="button"
              aria-label="지우기"
              className="flex h-11 w-11 items-center justify-center"
              onClick={() => {
                setText("");
                box.current?.focus();
              }}
            >
              <Icon name="x" size={17} />
            </button>
          ) : (
            <button
              aria-label="검색"
              className="flex h-11 w-11 items-center justify-center"
            >
              <Icon name="search" size={22} />
            </button>
          )}
        </form>
      </div>
      {typing ? (
        <Everything q={q} onGo={() => remember(q)} />
      ) : !browsing ? (
        <>
          {!query.shelf && !q && (
            <Ways
              query={query}
              genres={topics.data?.genres.map((g) => g.name) ?? []}
            />
          )}
          {query.genre && Object.keys(query).length === 1 && (
            <GenreShelves genre={query.genre} />
          )}
          <Results key={url(query)} query={query} />
        </>
      ) : !topics.data ? (
        <State error={topics.error} retry={topics.reload} />
      ) : (
        <>
          {recent.length > 0 && (
            <section>
              <div className="mb-1.5 flex items-center justify-between">
                <h1 className={heading}>최근 검색</h1>
                <button
                  type="button"
                  className="-my-2 -mr-2 h-11 px-2 text-[14px] text-[#CBC4D2]"
                  onClick={() => save("[]")}
                >
                  모두 지우기
                </button>
              </div>
              <ul>
                {recent.slice(0, 5).map((s) => (
                  <li
                    key={s}
                    className="flex h-[50px] items-center border-b border-white/[.07] text-[16px]"
                  >
                    <Link
                      replace
                      href={url({ q: s })}
                      onClick={() => remember(s)}
                      className="flex h-full min-w-0 flex-1 items-center gap-[13px]"
                    >
                      <span className="text-[#A79FB0]">
                        <Icon name="clock" size={18} />
                      </span>
                      <span className="truncate">{s}</span>
                    </Link>
                    <button
                      type="button"
                      aria-label={s + " 지우기"}
                      className="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-[#A79FB0]"
                      onClick={() =>
                        save(JSON.stringify(recent.filter((x) => x !== s)))
                      }
                    >
                      <Icon name="x" size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {topics.data.tags.length > 0 ? (
            <section className={recent.length ? "mt-2.5" : ""}>
              <h2 className={heading + " mb-3.5"}>태그로 찾기</h2>
              <div className="flex flex-wrap gap-2">
                {topics.data.tags.map((t) => (
                  <Link
                    key={t.name}
                    href={url({ tag: t.name })}
                    className={tagChip}
                  >
                    <span className="truncate">{t.name}</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : (
            !recent.length && <State>아직 둘러볼 작품이 없어요.</State>
          )}
        </>
      )}
    </div>
  );
}
