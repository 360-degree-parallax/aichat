"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { byTaste } from "../../lib/taste";
import { keywords } from "../../lib/logo";
import { toneOf } from "../../lib/tone";
import { FeverBrand, FeverMark } from "../fever";
import { inkOver } from "../ink";
import { light } from "../mood";
import { ago, short, useLoad, usePref } from "../session";
import { Icon, Pic } from "../studio/ui";
import { Title } from "../title";
import { Counts, narrow, Only, Card, State, Thumb, type Work } from "./cards";
import { Bell, byWork, useReader, type Play } from "./frame";
import { said, Scene } from "./scene";

type List = { works: Work[] };
export type Topics = {
  places: { name: string; asset: string; n: number }[];
  tags: { name: string; n: number }[];
  genres: { name: string; n: number }[];
};
type Slide = { key: string; work: Work; poster?: string };
// One picture fills the screen up to the top edge. Its foot fades out, and the
// words stand there.
function Posters({
  slides,
  ink,
  setInk,
}: {
  slides: Slide[];
  ink: string;
  setInk: (ink: string) => void;
}) {
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const look = () =>
    setInk(inkOver(box.current?.children[at]?.querySelector("img")));
  useEffect(look, [at, setInk]);
  const n = slides.length;
  const step = () => {
    const [a, b] = box.current!.children as unknown as HTMLElement[];
    return b ? b.offsetLeft - a.offsetLeft : 1;
  };
  const go = (i: number) =>
    box.current!.scrollTo({
      left: i * step(),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  return (
    <section aria-label="추천 작품" className="relative">
      <div
        ref={box}
        className="st-strip relative flex snap-x snap-mandatory overflow-x-auto"
        onLoadCapture={look}
        onScroll={(e) =>
          setAt(
            Math.min(n - 1, Math.round(e.currentTarget.scrollLeft / step())),
          )
        }
      >
        {slides.map(({ key, work: w, poster }, i) => (
          <Link
            key={key}
            href={"/works/" + w.id}
            aria-label={w.title + " 자세히 보기"}
            tabIndex={i === at ? undefined : -1}
            style={light(toneOf(w.id, w.tone))}
            className="relative block h-[clamp(520px,calc(var(--tall)*.86),800px)] w-full shrink-0 snap-center overflow-hidden text-white outline-offset-[-3px]!"
          >
            {Math.abs(i - at) < 3 && (
              <Pic
                id={poster ?? w.cover}
                alt=""
                // A finished poster has its title near the foot.
                position={poster ? "50% 85%" : "50% 30%"}
                className="h-[calc(100%-165px)] w-full bg-[#0A080E]!"
              />
            )}
            {ink === "#fff" && (
              <span className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/65 to-transparent" />
            )}
            <span
              className={
                "home-foot absolute inset-x-0 bottom-0 " +
                (poster ? "h-[260px] [--solid:95px]" : "h-[58%]")
              }
            />
            <span className="absolute inset-x-0 bottom-0 flex flex-col items-center px-5 pb-10 text-center">
              {!poster && (
                <span className="mb-4 flex w-full flex-col">
                  <Title bare work={w} />
                </span>
              )}
              {w.exclusive && (
                <span className="mb-2.5 flex">
                  <Only />
                </span>
              )}
              <span className="mb-1.5 flex max-w-full gap-2 overflow-hidden whitespace-nowrap text-[12px] font-medium text-[#E7DDF0]">
                {keywords(w.tags, w.genre).map((k) => (
                  <span key={k}>
                    <span className="mr-px text-[#FF8CBC]">#</span>
                    {k}
                  </span>
                ))}
              </span>
              <b className="line-clamp-3 break-keep text-[19px] leading-[1.4] tracking-[-.3px]">
                {/* A new line in the editor's words stands a little apart. */}
                {(w.pitch || opening(w.intro)).split(/\n+/).map((l, k) => (
                  <span
                    key={k}
                    className={"block text-balance " + (k ? "mt-1.5" : "")}
                  >
                    {l}
                  </span>
                ))}
              </b>
            </span>
          </Link>
        ))}
      </div>
      {n > 1 && (
        <div className="absolute inset-x-0 bottom-0 flex justify-center">
          {slides.map(({ key }, i) => (
            <button
              key={key}
              type="button"
              aria-label={i + 1 + "번째 그림"}
              aria-current={i === at}
              className="flex h-9 items-center px-[3.5px]"
              onClick={() => go(i)}
            >
              <span
                className={
                  "h-[7px] rounded-full transition-all duration-300 motion-reduce:transition-none " +
                  (i === at ? "w-[26px] bg-[#FFF]" : "w-[7px] bg-[#FFF]/35")
                }
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
// The first sentence, for a work without a line of its own.
const opening = (intro: string) =>
  intro.trim().match(/^[^\n]+?[.!?…]+(?=\s|$)/)?.[0] ??
  intro.trim().split("\n")[0];
// Every part of home asks something, and the cards answer it.
function Ask({
  about,
  title,
  href,
  children,
}: {
  about: string;
  title: string;
  href?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3.5">
      <div className="flex items-end justify-between gap-3 px-4">
        <div className="min-w-0">
          <p className="text-[13px] text-white/60">{about}</p>
          <h2 className="mt-0.5 break-keep text-[20px] font-bold leading-[1.35] tracking-[-.4px]">
            {title}
          </h2>
        </div>
        {href && (
          <Link
            href={href}
            aria-label={about + " 더보기"}
            className="-mb-2 flex h-11 shrink-0 items-center gap-0.5 text-[13px] text-white/65"
          >
            더보기
            <Icon name="right" size={14} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
// Hidden words in the cards would widen the page without "relative".
const strip =
  "st-strip relative flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1";
const Big = ({ work: w }: { work: Work }) => (
  <Link
    href={"/works/" + w.id}
    className="flex w-[240px] shrink-0 snap-start flex-col rounded-xl"
  >
    <Thumb work={w} />
    <b className="mt-2.5 truncate text-[17px]">{w.title}</b>
    <span className="mb-1.5 mt-0.5 line-clamp-2 break-keep text-[13px] leading-[1.5] text-white/65">
      {w.intro}
    </span>
    <Counts likes={w.likes} plays={w.plays} />
  </Link>
);
const Resume = ({ talk: s, wide }: { talk: Play; wide: boolean }) => (
  <Link
    href={"/play/" + s.id}
    className={
      "relative block h-[136px] shrink-0 snap-start overflow-hidden rounded-[20px] border border-white/12 " +
      (wide ? "w-full" : "w-[86%]")
    }
  >
    <Scene talk={s} side />
    <span className="absolute inset-y-0 left-[18px] flex w-[62%] flex-col justify-center">
      <b className="line-clamp-2 break-keep text-[16px] leading-[1.35]">
        {s.title}
      </b>
      <span className="mt-1 truncate text-[13px] text-white/75">{said(s)}</span>
      <span className="mt-2 text-[12px] text-white/60">
        {s.round}회차 · {s.turns}턴 · {ago(s.played_at)}
      </span>
    </span>
  </Link>
);
// With fewer works than this, one shelf already shows them all.
const many = 6;
export function Home() {
  const [taste] = usePref<string>("taste", "");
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
  const fresh = useLoad<List>("works?scope=public&sort=new");
  const mine = useLoad<List>("works?scope=public&sort=foryou");
  const topics = useLoad<Topics>("works/topics");
  const { library, account } = useReader();
  const [ink, setInk] = useState("#fff");
  const ready =
    featured.error || picked.error || (ids && (!ids.length || picked.data));
  if (!top.data || !ready)
    return <State error={top.error} retry={top.reload} />;
  const works = top.data.works;
  if (!works.length)
    return (
      <State>
        <FeverMark size={44} />
        <h1 className="text-[20px] font-bold text-[#18181B]">
          아직 공개된 이야기가 없어요
        </h1>
        {account?.studio ? (
          <Link
            href="/studio"
            className="flex h-11 items-center rounded-full bg-[#C42C6B] px-5 font-semibold text-white"
          >
            첫 이야기 만들기
          </Link>
        ) : (
          "공개된 작품이 아직 없어요."
        )}
      </State>
    );
  // Works chosen by the operators come first, in their order.
  const from = (slot: string) =>
    (slots ?? [])
      .filter((s) => s.slot === slot)
      .flatMap((s) => picked.data?.works.find((w) => w.id === s.id) ?? []);
  const chosen = from("banner");
  const banner = [
    ...chosen,
    ...byTaste(works, taste).filter((w) => !chosen.some((c) => c.id === w.id)),
  ].slice(0, 8);
  // A single work shows every finished poster it has.
  const slides: Slide[] =
    banner.length === 1 && banner[0].posters?.length
      ? banner[0].posters.map((id) => ({
          key: id,
          work: banner[0],
          poster: id,
        }))
      : banner.map((w) => ({ key: w.id, work: w, poster: w.posters?.[0] }));
  const talks = byWork(library?.sessions ?? []);
  const row = (about: string, title: string, works?: Work[], href?: string) =>
    !!works?.length && (
      <Ask about={about} title={title} href={href}>
        <div className={strip}>
          {byTaste(works, taste)
            .slice(0, 12)
            .map((w) => (
              <Card key={w.id} work={w} className={narrow} />
            ))}
        </div>
      </Ask>
    );
  // The first poster is already on top, so it is not repeated below.
  const others = (played.data?.works ?? []).filter(
    (w) => w.id !== banner[0].id,
  );
  const words = (topics.data?.tags ?? []).slice(0, 10);
  const world = talks.find((s) => s.worlds > 0);
  return (
    <div className="relative pb-8 text-white">
      <header
        style={{ color: ink }}
        className="absolute inset-x-0 top-0 z-10 flex h-14 items-center justify-between pl-4 pr-2"
      >
        <h1 className="text-[20px] font-extrabold tracking-[.5px]">
          <FeverBrand plain />
        </h1>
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
      </header>
      <Posters slides={slides} ink={ink} setInk={setInk} />
      <div className="mt-8 flex flex-col gap-9">
        {talks.length > 0 && (
          <Ask about="이어서 읽기" title="이어 읽기" href="/talks">
            <div className={strip}>
              {talks.slice(0, 5).map((s) => (
                <Resume key={s.id} talk={s} wide={talks.length === 1} />
              ))}
            </div>
          </Ask>
        )}
        {works.length >= many && others.length > 1 && (
          <Ask
            about="다른 이야기"
            title="다음 이야기"
            href="/search?sort=played"
          >
            <div className={strip}>
              {others.slice(0, 10).map((w) => (
                <Big key={w.id} work={w} />
              ))}
            </div>
          </Ask>
        )}
        {row("FEVER가 고른 이야기", "오늘 밤엔 뭘 읽을까?", from("pick"))}
        <Ask about="월드" title="대화가 쌓이면 어디로 갈 수 있을까?">
          <Link
            href="/world"
            className="relative mx-4 block h-[168px] overflow-hidden rounded-[20px] border border-white/12"
          >
            <Pic
              id={world?.cover ?? works[0].cover}
              alt=""
              position="50% 6%"
              className="absolute! inset-y-0 right-0 h-full w-[62%] bg-[#0A080E]!"
            />
            <span className="absolute inset-0 bg-[linear-gradient(to_right,#0A080E_38%,rgb(10_8_14/.15))]" />
            <span className="absolute inset-y-0 left-5 flex w-[64%] flex-col justify-center">
              <span className="text-[#FFB3D1]">
                <Icon name="planet" size={30} />
              </span>
              <b className="mt-2 break-keep text-[18px] leading-[1.35]">
                이야기를 시작하면 첫 월드가 바로 열려요
              </b>
              <span className="mt-1.5 flex items-center gap-1 text-[13px] text-white/75">
                월드 보러 가기
                <Icon name="right" size={13} />
              </span>
            </span>
          </Link>
        </Ask>
        {works.length >= many && (
          <>
            {row(
              "신작",
              "방금 올라온 신작",
              fresh.data?.works,
              "/search?sort=new",
            )}
            {row(
              "나를 위한 추천",
              "취향별 추천",
              mine.data?.works,
              "/search?sort=foryou",
            )}
          </>
        )}
        {works.length > 2 && words.length > 2 && (
          <Ask about="키워드" title="키워드로 찾기">
            <ul className="flex flex-wrap gap-2 px-4">
              {words.map((t) => (
                <li key={t.name}>
                  <Link
                    href={"/search?tag=" + encodeURIComponent(t.name)}
                    className="mood-glass flex h-11 items-center rounded-full px-4 text-[14px] font-semibold"
                  >
                    {t.name}
                  </Link>
                </li>
              ))}
            </ul>
          </Ask>
        )}
      </div>
    </div>
  );
}
