"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { short, useLoad } from "../session";
import { Icon, Pic } from "../studio/ui";
import {
  Card,
  narrow,
  Only,
  ranked,
  Shelf,
  State,
  writer,
  type Work,
} from "./cards";
import { Bell, byWork, useReader } from "./frame";
import { Faces } from "./faces";

type List = { works: Work[] };
export type Topics = {
  places: { name: string; asset: string; n: number }[];
  tags: { name: string; n: number }[];
  genres: { name: string; n: number }[];
};
const Facts = ({ work: w }: { work: Work }) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] lg:text-[15px]">
    <span className="flex items-center gap-1">
      <Icon name="chat" size={16} />
      {short(w.plays)}
    </span>
    <span className="rounded bg-white/20 px-2 py-0.5">{writer(w)}</span>
    {w.tags.slice(0, 5).map((t) => (
      <span key={t} className="text-[#E4E4E7]">
        #{t}
      </span>
    ))}
  </div>
);
function Banner({ works, genres }: { works: Work[]; genres: string[] }) {
  const [at, setAt] = useState(0);
  const [on, setOn] = useState(
    () => !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const n = works.length;
  const now = at % n;
  useEffect(() => {
    if (!on || n < 2) return;
    const t = setTimeout(() => setAt((at + 1) % n), 6000);
    return () => clearTimeout(t);
  }, [on, at, n]);
  const start = useRef(0);
  const move = (way: number) => setAt((at + n + way) % n);
  const two = (n: number) => String(n).padStart(2, "0");
  const control = "flex h-9 w-9 items-center justify-center";
  const controls = n > 1 && (
    <div className="flex items-center text-[13px] font-semibold">
      <span className="mr-1">
        {two(now + 1)}
        <span className="opacity-70"> / {two(n)}</span>
      </span>
      <button
        type="button"
        aria-label="이전 작품"
        className={control}
        onClick={() => move(-1)}
      >
        <Icon name="left" size={18} />
      </button>
      <button
        type="button"
        aria-label="다음 작품"
        className={control}
        onClick={() => move(1)}
      >
        <Icon name="right" size={18} />
      </button>
      <button
        type="button"
        aria-label={on ? "자동 넘김 멈추기" : "자동으로 넘기기"}
        className={control}
        onClick={() => setOn(!on)}
      >
        <Icon name={on ? "pause" : "play"} />
      </button>
    </div>
  );
  const w = works[now];
  const fill = "st-fade absolute! inset-0 h-full w-full bg-[#0A080E]!";
  return (
    <section aria-label="추천 작품" className="overflow-hidden">
      <div className="lg:pt-3.5">
        <div className="flex h-14 items-center justify-between pl-4 pr-2 lg:hidden">
          <div className="flex gap-3.5 text-[21px] font-bold">
            <h1>작품</h1>
            <Link href="/search?sort=new" className="text-[#71717A]">
              신작
            </Link>
          </div>
          <div className="flex">
            <Link
              href="/search"
              aria-label="검색"
              className="flex h-10 w-10 items-center justify-center"
            >
              <Icon name="search" size={22} />
            </Link>
            <Bell />
          </div>
        </div>
        <nav
          aria-label="작품 모아 보기"
          className="st-strip flex gap-[18px] overflow-x-auto whitespace-nowrap px-4 text-[16px] lg:gap-6 lg:px-9"
        >
          <span
            aria-current="page"
            className="flex h-10 items-center border-b-2 border-[#18181B] font-bold"
          >
            추천
          </span>
          {[
            ["랭킹", "sort=played"],
            ["신작", "sort=new"],
            ["업데이트", "sort=latest"],
            ...genres.map((g) => [g, "genre=" + encodeURIComponent(g)]),
          ].map(([name, q]) => (
            <Link
              key={q}
              href={"/search?" + q}
              className="flex h-10 items-center text-[#71717A] hover:text-[#18181B]"
            >
              {name}
            </Link>
          ))}
        </nav>
      </div>
      <div className="relative mx-9 mt-5 h-[520px] overflow-hidden rounded-[24px] bg-[#0A080E] text-white max-lg:hidden">
        <div className="absolute inset-0 scale-125 blur-[48px] brightness-[.55]">
          <Pic key={w.id} id={w.cover} alt="" className={fill} />
        </div>
        <div className="absolute inset-y-0 right-0 w-[62%] [mask-image:linear-gradient(to_right,transparent,#000_42%)]">
          <Pic
            key={w.id}
            id={w.cover}
            alt=""
            position="50% 12%"
            className={fill}
          />
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(10,8,14,.55),rgba(10,8,14,0)_60%)]" />
        <div className="absolute inset-y-0 left-12 flex w-[44%] flex-col items-start justify-center gap-3.5">
          {w.exclusive && <Only />}
          <h2 className="line-clamp-2 text-[60px] font-bold leading-[1.15] tracking-[-1.5px]">
            {w.title}
          </h2>
          <p className="line-clamp-2 text-[18px]">{w.intro}</p>
          <Facts work={w} />
        </div>
        <Link
          href={"/works/" + w.id}
          aria-label={w.title + " 자세히 보기"}
          className="absolute inset-0 rounded-[24px] outline-offset-[-4px]! focus-visible:outline-white!"
        />
        <div className="absolute bottom-6 left-12">{controls}</div>
      </div>
      <div
        className="relative mx-auto mt-3 aspect-[3/4] w-[min(78%,340px)] lg:hidden"
        onTouchStart={(e) => {
          start.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          const far = e.changedTouches[0].clientX - start.current;
          if (n > 1 && Math.abs(far) > 40) move(far < 0 ? 1 : -1);
        }}
      >
        {works.map((w, i) => {
          // Where this poster stands: 0 is the middle, -1 and 1 peek in.
          const half = Math.floor(n / 2);
          const d = ((i - now + n + half) % n) - half;
          if (Math.abs(d) > 2) return null;
          return (
            <div
              key={w.id}
              className={
                "absolute inset-0 overflow-hidden rounded-[20px] bg-[#0A080E] text-white transition-transform duration-500 motion-reduce:transition-none " +
                (d ? "" : "z-10")
              }
              style={{
                transform: `translateX(calc(${d} * (100% + 2px))) scale(${d ? 0.93 : 1})`,
              }}
            >
              <Pic
                id={w.cover}
                alt=""
                className="h-full w-full bg-[#0A080E]!"
              />
              {d ? (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={w.title + " 보기"}
                  className="absolute inset-0 cursor-pointer"
                  onClick={() => setAt(i)}
                />
              ) : (
                <>
                  <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(10,8,14,0)_42%,rgba(10,8,14,.72)_70%,rgba(10,8,14,.94))]" />
                  {w.exclusive && (
                    <span className="absolute left-3.5 top-3.5 flex">
                      <Only />
                    </span>
                  )}
                  <div className="absolute inset-x-5 bottom-5 flex flex-col gap-2">
                    <h2 className="line-clamp-2 text-[30px] font-bold leading-[1.2] tracking-[-.5px]">
                      {w.title}
                    </h2>
                    <p className="line-clamp-2 text-[15px]">{w.intro}</p>
                    <Facts work={w} />
                  </div>
                  <Link
                    href={"/works/" + w.id}
                    aria-label={w.title + " 자세히 보기"}
                    className="absolute inset-0 rounded-[20px] outline-offset-[-4px]! focus-visible:outline-white!"
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-center lg:hidden">{controls}</div>
    </section>
  );
}
export function Home() {
  const top = useLoad<List>("works?scope=public&sort=trending");
  const featured = useLoad<{
    works: { id: string; slot: string; chosen: boolean }[];
  }>("featured");
  const slots = featured.data?.works.filter((w) => w.chosen);
  const ids = slots?.map((w) => w.id);
  const picked = useLoad<List>(
    ids?.length ? "works?scope=public&ids=" + ids.join(",") : null,
  );
  const played = useLoad<List>("works?scope=public&sort=played");
  const only = useLoad<List>("works?scope=public&sort=new&exclusive=1");
  const mine = useLoad<List>("works?scope=public&sort=foryou");
  const rising = useLoad<List>("works?scope=public&sort=rising");
  const rookies = useLoad<List>("works?scope=public&sort=played&rookie=1");
  const loved = useLoad<List>("works?scope=public&sort=popular");
  const topics = useLoad<Topics>("works/topics");
  const { library } = useReader();
  const waiting = byWork(library?.sessions ?? []).filter(
    (s) => s.last?.portrait,
  );
  const ready =
    featured.error || picked.error || (ids && (!ids.length || picked.data));
  if (!top.data || !ready)
    return <State error={top.error} retry={top.reload} />;
  const works = top.data.works;
  if (!works.length)
    return (
      <State>
        <h1 className="text-[20px] font-bold text-[#18181B]">
          아직 공개된 이야기가 없어요
        </h1>
        <Link
          href="/studio"
          className="flex h-11 items-center rounded-full bg-[#C42C6B] px-5 font-semibold text-white"
        >
          첫 이야기 만들기
        </Link>
      </State>
    );
  // Works chosen by the operators come first, in their order.
  const from = (slot: string) =>
    (slots ?? [])
      .filter((s) => s.slot === slot)
      .flatMap((s) => picked.data?.works.find((w) => w.id === s.id) ?? []);
  const chosen = from("banner");
  const row = (title: string, works?: Work[], href?: string) =>
    !!works?.length && (
      <Shelf title={title} href={href}>
        {works.slice(0, 15).map((w) => (
          <Card key={w.id} work={w} className={narrow} />
        ))}
      </Shelf>
    );
  const banner = [
    ...chosen,
    ...works.filter((w) => !chosen.some((c) => c.id === w.id)),
  ].slice(0, 8);
  return (
    <div className="flex flex-col gap-8 pb-10 lg:gap-9">
      <Banner
        works={banner}
        genres={topics.data?.genres.map((g) => g.name) ?? []}
      />
      {!!played.data?.works.length && (
        <Shelf title="지금 가장 많이 읽는 이야기" href="/search?sort=played">
          {played.data.works.slice(0, 10).map((w, i) => (
            <Card key={w.id} work={w} rank={i + 1} className={ranked} />
          ))}
        </Shelf>
      )}
      {row(
        "LUCID에서만, 독점 신작",
        only.data?.works,
        "/search?sort=new&exclusive=1",
      )}
      {row("LUCID가 고른 이야기", from("pick"))}
      {waiting.length > 0 && (
        <section className="flex flex-col gap-3 px-4 lg:px-9">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-bold lg:text-[20px]">
              답을 기다리는 사람
            </h2>
            <Link
              href="/talks"
              className="flex h-11 items-center gap-0.5 text-[13px] text-[#71717A]"
            >
              모두 보기
              <Icon name="right" size={14} />
            </Link>
          </div>
          <Faces
            people={waiting.slice(0, 4)}
            className="h-[240px] overflow-hidden rounded-[14px] lg:h-[300px]"
          />
        </section>
      )}
      {row("나를 위한 추천", mine.data?.works, "/search?sort=foryou")}
      {row(
        "대화가 빠르게 늘고 있어요",
        rising.data?.works,
        "/search?sort=rising",
      )}
      {row(
        "눈에 띄는 신인 작가",
        rookies.data?.works,
        "/search?sort=played&rookie=1",
      )}
      {row(
        "처음이라면 이 이야기부터",
        loved.data?.works,
        "/search?sort=popular",
      )}
      <Link
        href="/studio"
        className="mx-4 flex items-center justify-between rounded-[14px] bg-[#FCE7F0] px-5 py-5 text-[#9D1F54] lg:mx-9"
      >
        <span>
          <b className="block text-[16px]">한 줄이면 첫 장면이 열려요</b>
          <span className="text-[14px]">스튜디오에서 바로 만들어 보세요</span>
        </span>
        <Icon name="right" size={20} />
      </Link>
    </div>
  );
}
