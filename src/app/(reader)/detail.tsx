"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { call, explain } from "../../lib/browser";
import type { Frame } from "../../lib/script";
import { ago, short, useLoad, usePref } from "../session";
import { Dialog, Icon, Pic, useToast, type Shape } from "../studio/ui";
import { Image } from "../talk";
import { Only, State, writer, type Work } from "./cards";
import { useReader } from "./frame";

type Intro = {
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
function Round({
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
export function Views({
  value,
  onChange,
  dark,
}: {
  value: "vn" | "novel";
  onChange: (v: "vn" | "novel") => void;
  dark?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="읽는 방식"
      className={
        "flex shrink-0 rounded-full p-0.5 text-[13px] font-semibold " +
        (dark ? "bg-[#0A080E]/55 text-white" : "bg-[#F1F1F4]")
      }
    >
      {(
        [
          ["vn", "씬", "image"],
          ["novel", "스토리", "text"],
        ] as const
      ).map(([v, name, icon]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={v === value}
          onClick={() => onChange(v)}
          className={
            "flex h-9 items-center gap-1 rounded-full px-3 " +
            (v === value
              ? dark
                ? "bg-white/25"
                : "bg-white"
              : dark
                ? "text-white/80"
                : "text-[#71717A]")
          }
        >
          <Icon name={icon} size={14} />
          {name}
        </button>
      ))}
    </div>
  );
}
export function Detail({ id, direct }: { id: string; direct?: boolean }) {
  const router = useRouter();
  const list = useLoad<{ works: Work[] }>("works?scope=public&id=" + id);
  const intro = useLoad<Intro>("works/intro?id=" + id);
  const close = () => (direct ? router.push("/") : router.back());
  const work = list.data?.works[0];
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = box.current!;
    const before = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    if (!d.open) d.showModal();
    return () => {
      document.documentElement.style.overflow = before;
    };
  }, []);
  return (
    <dialog
      ref={box}
      aria-label={work?.title ?? "작품 소개"}
      onCancel={(e) => {
        // A dialog opened inside this one closes by itself first.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        close();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && close()}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-white p-0 text-[#18181B] backdrop:bg-[#0A080E]/80 lg:m-auto lg:h-[calc(100dvh-48px)] lg:max-h-[860px] lg:w-[960px] lg:rounded-2xl"
    >
      {work && intro.data ? (
        <Body
          work={work}
          intro={intro.data}
          close={close}
          put={(w) => list.put({ works: [{ ...work, ...w }] })}
        />
      ) : (
        <>
          <div className="absolute right-4 top-3">
            <Round icon="x" label="닫기" onClick={close} />
          </div>
          {list.data && !work ? (
            <State>지금은 볼 수 없는 작품이에요.</State>
          ) : (
            <State
              error={list.error ?? intro.error}
              retry={() => {
                list.reload();
                intro.reload();
              }}
            />
          )}
        </>
      )}
    </dialog>
  );
}
function Body({
  work,
  intro,
  close,
  put,
}: {
  work: Work;
  intro: Intro;
  close: () => void;
  put: (w: Partial<Work>) => void;
}) {
  const toast = useToast();
  const { library } = useReader();
  const [view, setView] = usePref<"vn" | "novel">("view", work.view);
  const [start, setStart] = useState(0);
  const [line, setLine] = useState(0);
  const [pic, setPic] = useState(0);
  const [landed, setLanded] = useState(false);
  const [report, setReport] = useState(false);
  const wallet = useLoad<{ available: number; turnPrice: number }>("wallet");
  const scroll = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const rest = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const scene = intro.scenes[start];
  const frames = scene?.frames ?? [];
  const frame = frames[line];
  const session = library?.sessions.find((s) => s.work_id === work.id);

  // The full picture shrinks into the square card as the page scrolls.
  useLayoutEffect(() => {
    const box = scroll.current!;
    const draw = () => {
      const h = box.clientHeight;
      const w = box.clientWidth;
      const p = Math.min(1, box.scrollTop / h);
      const target = slot.current!.getBoundingClientRect();
      const left = target.left - box.getBoundingClientRect().left;
      const mix = (a: number, b: number) => a + (b - a) * p;
      Object.assign(art.current!.style, {
        left: mix(0, left) + "px",
        top: mix(0, bar.current!.clientHeight) + "px",
        width: mix(w, target.width) + "px",
        height: mix(h, target.height) + "px",
        borderRadius: mix(0, 20) + "px",
      });
      hero.current!.style.opacity = String(Math.max(0, 1 - p * 2.2));
      rest.current!.style.opacity = String(
        Math.min(1, Math.max(0, (p - 0.55) / 0.4)),
      );
      setLanded(p >= 0.999);
    };
    draw();
    box.addEventListener("scroll", draw, { passive: true });
    const size = new ResizeObserver(draw);
    size.observe(box);
    return () => {
      box.removeEventListener("scroll", draw);
      size.disconnect();
    };
  }, []);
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
  const go = (
    <Link
      href={"/start/" + work.id + "?start=" + start}
      className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-[#C42C6B] px-7 text-[16px] font-bold text-white hover:bg-[#A82259]"
    >
      <Icon name="play" size={18} />
      바로 플레이
    </Link>
  );
  const left =
    wallet.data && wallet.data.turnPrice > 0
      ? " · 남은 대화 " +
        Math.floor(wallet.data.available / wallet.data.turnPrice) +
        "번"
      : "";
  const gallery = intro.gallery.length ? intro.gallery : [null];
  return (
    <>
      <div
        ref={art}
        className={
          "absolute overflow-hidden bg-[#0A080E] " + (landed ? "invisible" : "")
        }
      >
        <Pic
          id={frame?.background ?? scene?.background ?? work.cover}
          alt=""
          position="50% 30%"
          className="absolute! inset-0 h-full w-full bg-[#0A080E]!"
        />
        {frame?.media ? (
          <Image
            id={frame.media}
            alt={frame.text}
            className="absolute inset-0 h-full w-full object-contain"
          />
        ) : (
          <Image
            id={frame?.portrait}
            alt=""
            className="absolute bottom-0 left-1/2 h-[84%] w-full -translate-x-1/2 object-cover object-top lg:w-auto lg:max-w-none"
          />
        )}
      </div>
      <div
        ref={scroll}
        className="st-scroll absolute inset-0 overflow-y-auto overflow-x-hidden"
      >
        <div
          ref={hero}
          className={
            "relative h-full text-white " + (landed ? "invisible" : "")
          }
        >
          <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(10,8,14,.6),rgba(10,8,14,0)_130px),linear-gradient(to_bottom,rgba(10,8,14,0)_34%,rgba(10,8,14,.75)_60%,rgba(10,8,14,.97)_80%)]" />
          {view === "novel" && (
            <div className="absolute inset-0 bg-[#0A080E]/80" />
          )}
          {view === "vn" && frames.length > 1 && (
            <button
              type="button"
              aria-label="다음 대사"
              className="absolute inset-0 outline-offset-[-3px]!"
              onClick={() => setLine((line + 1) % frames.length)}
            />
          )}
          {view === "vn" && frames.length > 1 && (
            <div className="absolute inset-x-4 top-3 flex gap-1 lg:inset-x-6">
              {frames.map((_, i) => (
                <span
                  key={i}
                  className={
                    "h-0.5 flex-1 rounded-full " +
                    (i <= line ? "bg-white" : "bg-white/35")
                  }
                />
              ))}
            </div>
          )}
          <div className="absolute inset-x-4 top-6 flex items-center justify-between lg:inset-x-6">
            <div className="flex items-center gap-2">
              <span className="lg:hidden">
                <Round dark icon="left" label="뒤로" onClick={close} />
              </span>
              <Views dark value={view} onChange={setView} />
            </div>
            <div className="flex gap-2">
              <Round dark icon="share" label="공유하기" onClick={share} />
              <span className="max-lg:hidden">
                <Round dark icon="x" label="닫기" onClick={close} />
              </span>
            </div>
          </div>
          <div className="pointer-events-none absolute inset-x-5 bottom-2 top-20 flex flex-col justify-end lg:inset-x-10 lg:bottom-3">
            {view === "vn" ? (
              frame &&
              !frame.media && (
                <div aria-live="polite" className="flex flex-col gap-1.5">
                  {frame.speaker && (
                    <b className="text-[15px] text-[#FCE7F0]">
                      {frame.speaker}
                    </b>
                  )}
                  <p className="text-[20px] font-semibold leading-[1.5] lg:text-[24px]">
                    {frame.kind === "monologue"
                      ? "(" + frame.text + ")"
                      : frame.text}{" "}
                    {frames.length > 1 && (
                      <span aria-hidden className="text-[14px]">
                        ▼
                      </span>
                    )}
                  </p>
                </div>
              )
            ) : (
              <div className="st-scroll pointer-events-auto flex flex-col gap-3 overflow-y-auto text-[17px] leading-[1.8]">
                {frames
                  .filter((f) => !f.media)
                  .map((f, i) => (
                    <p key={i}>
                      {f.speaker && (
                        <b className="block text-[14px] text-[#FCE7F0]">
                          {f.speaker}
                        </b>
                      )}
                      {f.kind === "monologue" ? "(" + f.text + ")" : f.text}
                    </p>
                  ))}
              </div>
            )}
            <div className="my-4 h-px shrink-0 bg-white/20" />
            <div className="flex shrink-0 flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-[26px] font-bold leading-[1.25] lg:text-[32px]">
                    {work.title}
                  </h1>
                  <div className="flex flex-wrap items-center gap-x-2.5 text-[13px] text-[#D4D4D8]">
                    {work.genre}
                    <span className="flex items-center gap-1">
                      <Icon name="chat" size={14} />
                      {short(work.plays)}
                    </span>
                    {writer(work)}
                  </div>
                </div>
                <button
                  type="button"
                  aria-pressed={work.liked}
                  aria-label={"좋아요 " + work.likes}
                  onClick={like}
                  className="pointer-events-auto flex h-11 shrink-0 items-center gap-1.5 lg:hidden"
                >
                  <Icon name="heart" size={24} fill={work.liked} />
                </button>
              </div>
              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={work.liked}
                  onClick={like}
                  className="flex h-[52px] items-center gap-2 rounded-full border border-white/40 px-5 font-semibold max-lg:hidden"
                >
                  <Icon name="heart" size={18} fill={work.liked} />
                  {work.likes.toLocaleString()}
                </button>
                {go}
              </div>
            </div>
            <button
              type="button"
              className="pointer-events-auto mx-auto flex h-10 shrink-0 items-center gap-1 px-4 text-[13px] text-[#D4D4D8]"
              onClick={() =>
                scroll.current!.scrollTo({
                  top: scroll.current!.clientHeight,
                  behavior: matchMedia("(prefers-reduced-motion: reduce)")
                    .matches
                    ? "auto"
                    : "smooth",
                })
              }
            >
              작품 소개
              <Icon name="down" size={14} />
            </button>
          </div>
        </div>
        <div ref={rest} className="relative min-h-full">
          <div
            ref={bar}
            className="sticky top-0 z-10 flex h-14 items-center justify-between bg-white px-4 lg:h-16 lg:px-6"
          >
            <div className="flex items-center gap-2">
              <span className="lg:hidden">
                <Round icon="left" label="뒤로" onClick={close} />
              </span>
              <Views value={view} onChange={setView} />
            </div>
            <div className="flex gap-2">
              <Round
                icon="heart"
                fill={work.liked}
                label={work.liked ? "좋아요 취소" : "좋아요"}
                onClick={like}
              />
              <Round icon="share" label="공유하기" onClick={share} />
              <span className="max-lg:hidden">
                <Round icon="x" label="닫기" onClick={close} />
              </span>
            </div>
          </div>
          <div className="lg:flex lg:items-start lg:gap-6 lg:px-6">
            <div className="flex flex-col lg:w-[360px] lg:shrink-0">
              <div className="px-4 lg:px-0">
                <div
                  ref={slot}
                  className="relative aspect-square w-full overflow-hidden rounded-[20px]"
                >
                  {landed && (
                    <Pic
                      id={gallery[pic]}
                      alt={work.title + " 그림"}
                      className="absolute! inset-0 h-full w-full"
                    />
                  )}
                </div>
              </div>
              <div className="flex flex-col items-center gap-3.5 px-5 pb-7 pt-5 text-center">
                {gallery.length + intro.locked > 1 && (
                  <div className="flex max-w-full items-center gap-1.5 overflow-x-auto p-0.5">
                    {gallery.map((g, i) => (
                      <button
                        key={i}
                        type="button"
                        aria-label={i + 1 + "번째 그림 보기"}
                        aria-pressed={i === pic}
                        onClick={() => setPic(i)}
                        className={
                          "shrink-0 overflow-hidden rounded-lg " +
                          (i === pic
                            ? "h-[52px] w-[52px] ring-2 ring-[#DC397D]"
                            : "h-[42px] w-[42px]")
                        }
                      >
                        <Pic id={g} alt="" className="h-full w-full" />
                      </button>
                    ))}
                    {intro.locked > 0 && (
                      <span
                        role="img"
                        aria-label={
                          "플레이하면 볼 수 있는 그림 " + intro.locked + "장"
                        }
                        title="플레이하면 볼 수 있어요"
                        className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg bg-[#F1F1F4] text-[#71717A]"
                      >
                        <Icon name="lock" />
                      </span>
                    )}
                  </div>
                )}
                <h2 className="text-[30px] font-bold leading-[1.25] lg:text-[34px]">
                  {work.title}
                </h2>
                {(work.exclusive || work.genre) && (
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                    {work.exclusive && <Only />}
                    {work.genre && (
                      <span className="rounded-md border border-[#E4E4E7] px-2.5 py-[3px]">
                        {work.genre}
                      </span>
                    )}
                  </div>
                )}
                {work.intro && (
                  <p className="whitespace-pre-wrap">{work.intro}</p>
                )}
                {work.tags.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-x-2 text-[13px] text-[#71717A]">
                    {work.tags.map((t) => (
                      <Link
                        key={t}
                        href={"/search?tag=" + encodeURIComponent(t)}
                        className="py-1 hover:text-[#C42C6B]"
                      >
                        #{t}
                      </Link>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-center gap-x-4 text-[13px] text-[#71717A]">
                  <Count icon="chat" label="대화" n={work.plays} />
                  <Count icon="heart" label="좋아요" n={work.likes} />
                  {work.rating !== null && (
                    <Count icon="star" label="별점" n={work.rating} />
                  )}
                  <Link
                    href={"/authors/" + work.author}
                    className="py-1 font-semibold hover:text-[#C42C6B]"
                  >
                    {writer(work)}
                  </Link>
                </div>
              </div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2.5 px-3 pb-4 lg:px-0">
              {intro.cast.length > 0 && (
                <section className="flex flex-col gap-3.5 py-2">
                  <Title text="캐릭터 소개" note={intro.cast.length + "명"} />
                  <div className="st-strip -mr-3 flex snap-x gap-2.5 overflow-x-auto pr-3 lg:mr-0 lg:pr-0">
                    {intro.cast.map((c) => (
                      <Person key={c.name} {...c} />
                    ))}
                  </div>
                </section>
              )}
              <section className="rounded-2xl bg-[#F8F8FA] px-5 pb-2 pt-5">
                <Title
                  text="어디서 시작할까요"
                  note={intro.scenes.length + "곳"}
                />
                <div role="radiogroup" aria-label="어디서 시작할까요">
                  {intro.scenes.map((s, i) => (
                    <button
                      key={i}
                      type="button"
                      role="radio"
                      aria-checked={i === start}
                      onClick={() => {
                        setStart(i);
                        setLine(0);
                      }}
                      className="flex w-full items-center gap-3.5 border-[#E4E4E7] py-3 text-left not-first:border-t"
                    >
                      <Pic
                        id={s.background ?? work.cover}
                        alt=""
                        className="h-[72px] w-[72px] rounded-[10px]"
                      />
                      <span className="min-w-0 flex-1">
                        <b className="block text-[16px]">{s.title}</b>
                        {s.place && (
                          <span className="block text-[13px] text-[#71717A]">
                            {s.place}
                          </span>
                        )}
                        <span className="line-clamp-1 text-[13px] text-[#71717A]">
                          {s.frames.find((f) => !f.media)?.text}
                        </span>
                      </span>
                      <span
                        className={
                          "flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full " +
                          (i === start
                            ? "bg-[#DC397D] text-white"
                            : "border border-[#A1A1AA]")
                        }
                      >
                        {i === start && <Icon name="check" size={14} />}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
              <Comments work={work} put={put} />
              <button
                type="button"
                className="h-11 self-center px-4 text-[13px] text-[#71717A] underline"
                onClick={() => setReport(true)}
              >
                이 작품 신고하기
              </button>
            </div>
          </div>
          <div className="sticky bottom-0 z-10 flex flex-col gap-2 border-t border-[#E4E4E7] bg-white px-4 py-3 lg:px-6">
            <div className="text-center text-[12px] text-[#71717A]">
              {session ? (
                <Link
                  href={"/play/" + session.id}
                  className="font-bold text-[#9D1F54]"
                >
                  {session.round}회차 이어 읽기 · {ago(session.played_at)}
                </Link>
              ) : (
                "첫 장면은 무료" + left
              )}
            </div>
            <div className="mx-auto flex w-full items-center gap-2 lg:max-w-[480px]">
              <button
                type="button"
                aria-label={work.bookmarked ? "찜 빼기" : "찜하기"}
                aria-pressed={work.bookmarked}
                onClick={() => void mark("bookmark")}
                className={
                  "flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#F1F1F4] " +
                  (work.bookmarked ? "text-[#DC397D]" : "")
                }
              >
                <Icon name="mark" size={22} fill={work.bookmarked} />
              </button>
              {go}
            </div>
          </div>
        </div>
      </div>
      {report && <Report workId={work.id} onClose={() => setReport(false)} />}
    </>
  );
}
const Count = ({
  icon,
  label,
  n,
}: {
  icon: Shape;
  label: string;
  n: number;
}) => (
  <span className="flex items-center gap-1" title={label}>
    <span className="sr-only">{label}</span>
    <Icon name={icon} />
    {short(n)}
  </span>
);
const Title = ({ text, note }: { text: string; note: ReactNode }) => (
  <div className="flex items-center justify-between gap-3 lg:px-2">
    <h3 className="text-[18px] font-bold">{text}</h3>
    <span className="text-[13px] text-[#71717A]">{note}</span>
  </div>
);
function Person({ name, line, traits, portrait }: Intro["cast"][number]) {
  return (
    <div className="relative aspect-[3/4] w-[264px] shrink-0 snap-start overflow-hidden rounded-2xl bg-[#3F3F46] text-white lg:w-[calc((100%-10px)/2)]">
      <Pic
        id={portrait}
        alt=""
        position="50% 12%"
        className="absolute! inset-0 h-full w-full bg-[#3F3F46]!"
      />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(10,8,14,0)_30%,rgba(10,8,14,.9)_76%)]" />
      <div className="absolute inset-x-4 bottom-4 flex flex-col gap-2">
        <b className="text-[24px] leading-tight">{name}</b>
        {line && <p className="leading-normal">{line}</p>}
        {traits.length > 0 && (
          <div className="flex flex-wrap gap-1.5 text-[12px]">
            {traits.map((t) => (
              <span key={t} className="rounded-md bg-white/20 px-2 py-0.5">
                {t}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
function Comments({
  work,
  put,
}: {
  work: Work;
  put: (w: Partial<Work>) => void;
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
  const shown = all ? posts : posts.slice(0, 3);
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
    <section className="rounded-2xl bg-[#F8F8FA] px-5 pb-3 pt-5">
      <Title
        text={"댓글 " + work.comments}
        note={
          !all && posts.length > 3 ? (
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
              <p className="whitespace-pre-wrap leading-[1.55] text-[#3F3F46]">
                {p.body}
              </p>
            </li>
          ))}
        </ul>
      )}
      {all && posts.length > 0 && posts.length % 30 === 0 && (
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
function Report({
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
