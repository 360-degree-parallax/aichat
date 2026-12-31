"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorText, statusOf } from "../lib/client";
import type { Card } from "../lib/card";
import { count, position } from "../lib/format";
import Icon from "./Icon";
import Comments from "./Comments";
import { Picture } from "./images";

const shade =
  "absolute inset-0 bg-[linear-gradient(to_bottom,rgba(10,8,14,0)_34%,rgba(10,8,14,.72)_58%,rgba(10,8,14,.96)_78%)] md:bg-[linear-gradient(to_bottom,rgba(10,8,14,0)_35%,rgba(10,8,14,.8)_70%,#17171B_96%)]";
const topShade =
  "absolute inset-x-0 top-0 h-[130px] bg-[linear-gradient(to_bottom,rgba(10,8,14,.55),rgba(10,8,14,0))]";

function Art({
  work,
  id,
  at,
  alt = "",
}: {
  work: Card;
  id: string | null;
  at?: string;
  alt?: string;
}) {
  return id ? (
    <Picture
      id={id}
      alt={alt}
      draggable={false}
      className="absolute inset-0 size-full object-cover"
      style={{ objectPosition: position(work, id, at) }}
    />
  ) : (
    <span className="absolute inset-0 bg-[linear-gradient(160deg,#3F3F46,#17171B)]" />
  );
}

function Toggle({
  view,
  set,
  dark,
}: {
  view: "art" | "text";
  set: (view: "art" | "text") => void;
  dark?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label="보기 방식"
      className={
        "flex flex-none rounded-full p-0.5 text-[13px] font-semibold " +
        (dark ? "bg-[rgba(10,8,14,.55)] text-white" : "bg-[#F1F1F4]")
      }
    >
      {(["art", "text"] as const).map((v) => (
        <button
          key={v}
          aria-pressed={view === v}
          onClick={() => set(v)}
          className={
            "flex h-8 cursor-pointer items-center gap-1 rounded-full px-3 " +
            (view === v
              ? dark
                ? "bg-white/[.22]"
                : "bg-white"
              : dark
                ? "text-white/70"
                : "text-[#71717A]")
          }
        >
          <Icon name={v} size={15} />
          {v === "art" ? "그림" : "글"}
        </button>
      ))}
    </div>
  );
}

// Detail window. "direct" means the address was opened on its own.
export default function Detail({
  id,
  direct,
}: {
  id: string;
  direct?: boolean;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const morph = useRef<HTMLDivElement>(null);
  const [work, setWork] = useState<Card | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<"art" | "text">("art");
  const [line, setLine] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [start, setStart] = useState(0);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const close = () => (direct ? router.push("/") : router.back());

  const load = useCallback(async () => {
    try {
      const data = await (await api("works?scope=public&id=" + id)).json();
      const found: Card | undefined = data.works[0];
      setWork(found ?? null);
      setError(found ? "" : "지금은 볼 수 없는 작품이에요.");
      if (found) setStart((s) => (s < found.starts.length ? s : 0));
    } catch (err) {
      setError(
        statusOf(err) === 400
          ? "지금은 볼 수 없는 작품이에요."
          : errorText(err, "작품을 불러오지 못했어요."),
      );
    }
  }, [id]);
  useEffect(() => {
    void load();
    api("wallet")
      .then((r) => r.json())
      .then((w) => {
        if (w.turnPrice > 0) setLeft(Math.floor(w.available / w.turnPrice));
      })
      .catch(() => {});
  }, [load]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const element = dialog.current!;
    if (!element.open) element.showModal();
    element.focus();
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  // While scrolling, the full-screen image shrinks into the square card.
  const settle = useCallback(() => {
    const box = scroller.current,
      full = scene.current,
      from = art.current,
      to = card.current,
      layer = morph.current;
    if (!box || !full || !from || !to || !layer) return;
    const height = full.offsetHeight;
    const p = Math.min(1, Math.max(0, box.scrollTop / height));
    const moving =
      view === "art" &&
      p > 0.001 &&
      p < 0.999 &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches;
    layer.style.display = moving ? "block" : "none";
    from.style.visibility = to.style.visibility = moving ? "hidden" : "";
    full.style.background = moving ? "transparent" : "";
    full.style.setProperty(
      "--fade",
      String(moving ? Math.max(0, 1 - p * 2) : 1),
    );
    if (!moving) return;
    const frame = box.getBoundingClientRect();
    const target = to.getBoundingClientRect();
    const mix = (a: number, b: number) => a + (b - a) * p + "px";
    Object.assign(layer.style, {
      left: mix(0, target.left - frame.left),
      top: mix(0, target.top - frame.top + box.scrollTop - height),
      width: mix(frame.width, target.width),
      height: mix(height, target.height),
      borderRadius: mix(0, 20),
    });
    layer.style.setProperty("--shade", String(1 - p));
    layer.style.setProperty("--card", String(p));
  }, [view]);
  useEffect(() => {
    settle();
    addEventListener("resize", settle);
    return () => removeEventListener("resize", settle);
  }, [settle, work]);

  async function mark(kind: "like" | "bookmark") {
    if (!work) return;
    const on = kind === "like" ? work.liked : work.bookmarked;
    setNotice("");
    try {
      await api("social", on ? "DELETE" : "POST", { workId: id, kind });
      setWork(
        (w) =>
          w &&
          (kind === "like"
            ? { ...w, liked: !on, likes: w.likes + (on ? -1 : 1) }
            : { ...w, bookmarked: !on }),
      );
    } catch (err) {
      setNotice(
        statusOf(err) === 403
          ? "내 작품에는 좋아요를 누를 수 없어요."
          : errorText(err, "바꾸지 못했어요."),
      );
    }
  }
  const like = () => mark("like");
  async function share() {
    const url = location.origin + "/works/" + id;
    try {
      await navigator.clipboard.writeText(url);
      setNotice("링크를 복사했어요.");
    } catch {
      setNotice("이 주소를 복사해 주세요. " + url);
    }
  }
  async function play() {
    if (!work || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const chat = await (
        await api("works/play", "POST", {
          id,
          version: work.version,
          start,
        })
      ).json();
      router.push("/play/" + chat.id);
    } catch (err) {
      const status = statusOf(err);
      if (status === 409) await load();
      setNotice(
        status === 409
          ? "작품이 새로 바뀌었어요. 확인하고 다시 눌러 주세요."
          : status === 404
            ? "지금은 볼 수 없는 작품이에요."
            : errorText(err, "시작하지 못했어요. 다시 해 주세요."),
      );
      setBusy(false);
    }
  }

  const lines = work
    ? work.teaser.length
      ? work.teaser
      : [{ speaker: "", text: work.tagline || work.intro, asset: null }]
    : [];
  const at = Math.min(line, Math.max(0, lines.length - 1));
  const current = lines[at];
  const sceneImage = current?.asset ?? work?.cover ?? null;
  const images = work
    ? [...new Set([work.cover, ...work.gallery].filter(Boolean) as string[])]
    : [];
  const cardImage = picked ?? work?.cover ?? null;
  const darkButton =
    "flex size-9 flex-none cursor-pointer items-center justify-center rounded-full bg-[rgba(10,8,14,.55)] md:size-10";
  const lightButton =
    "flex size-10 flex-none cursor-pointer items-center justify-center rounded-full bg-[#F1F1F4]";

  const playButton = (className: string) => (
    <button
      onClick={play}
      disabled={busy}
      className={
        "flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[#C42C6B] text-base font-bold text-white disabled:opacity-60 " +
        className
      }
    >
      <Icon name="play" size={17} />
      {busy ? "여는 중…" : "바로 플레이"}
    </button>
  );
  const heart = (size: number) => (
    <Icon
      name="heart"
      size={size}
      fill={work?.liked ? "currentColor" : "none"}
    />
  );

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-label={work?.title ?? "작품 상세"}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-white p-0 text-[#18181B] outline-none backdrop:bg-[rgba(10,8,14,.78)] md:m-auto md:h-[calc(100dvh-48px)] md:w-[min(960px,calc(100vw-48px))] md:rounded-2xl"
    >
      {!work ? (
        <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
          <p role={error ? "alert" : "status"}>{error || "불러오는 중…"}</p>
          <button
            onClick={close}
            className="cursor-pointer rounded-full border border-[#E4E4E7] px-5 py-2"
          >
            닫기
          </button>
        </div>
      ) : (
        <>
          <div
            ref={scroller}
            onScroll={settle}
            className="h-full snap-y snap-proximity overflow-x-hidden overflow-y-auto overscroll-contain"
          >
            <section
              ref={scene}
              aria-label="미리보기"
              className="on-dark relative h-full snap-start overflow-hidden bg-[#17171B] text-white"
            >
              <div ref={art} className="absolute inset-0">
                {view === "art" && (
                  <>
                    <Art work={work} id={sceneImage} />
                    <div className={topShade} />
                    <div className={shade} />
                  </>
                )}
              </div>
              {view === "art" && lines.length > 1 && (
                <button
                  className="absolute inset-0 cursor-pointer -outline-offset-4"
                  aria-label="다음 대사"
                  onClick={() => setLine(Math.min(at + 1, lines.length - 1))}
                />
              )}

              <div className="relative z-20 flex flex-col gap-3 px-4 pt-3 opacity-[var(--fade,1)] md:gap-3.5 md:px-6 md:pt-[18px]">
                {view === "art" && lines.length > 1 && (
                  <div
                    role="progressbar"
                    aria-label="미리보기 진행"
                    aria-valuemin={1}
                    aria-valuemax={lines.length}
                    aria-valuenow={at + 1}
                    className="flex gap-1"
                  >
                    {lines.map((_, i) => (
                      <span
                        key={i}
                        className={
                          "h-0.5 flex-1 rounded-full " +
                          (i <= at ? "bg-white" : "bg-white/30")
                        }
                      />
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={close}
                      aria-label="뒤로"
                      className="cursor-pointer md:hidden"
                    >
                      <Icon name="back" />
                    </button>
                    <Toggle view={view} set={setView} dark />
                  </div>
                  <button
                    onClick={close}
                    aria-label="닫기"
                    className={darkButton + " max-md:invisible"}
                  >
                    <Icon name="close" size={19} />
                  </button>
                </div>
              </div>

              {view === "text" && (
                <div className="absolute inset-x-5 top-20 bottom-[210px] z-20 overflow-y-auto md:inset-x-10 md:bottom-[180px]">
                  <div className="flex flex-col gap-5 py-4">
                    {lines.map((l, i) => (
                      <p key={i} className="text-lg whitespace-pre-line">
                        {l.speaker && (
                          <span className="block text-[15px] font-bold text-[#FCE7F0]">
                            {l.speaker}
                          </span>
                        )}
                        {l.text}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              <div className="pointer-events-none absolute inset-x-5 bottom-3.5 z-20 flex flex-col opacity-[var(--fade,1)] md:inset-x-10 md:bottom-4">
                {view === "art" && current && (
                  <div aria-live="polite" className="flex flex-col gap-1.5">
                    {current.speaker && (
                      <p className="text-[15px] font-bold text-[#FCE7F0]">
                        {current.speaker}
                      </p>
                    )}
                    <p className="text-xl leading-normal font-semibold whitespace-pre-line md:text-[26px]">
                      {current.text}
                      {at < lines.length - 1 && (
                        <span aria-hidden="true" className="text-sm">
                          {" "}
                          ▼
                        </span>
                      )}
                    </p>
                  </div>
                )}
                <div className="mt-[22px] mb-[18px] h-px bg-white/[.18] md:mt-6 md:mb-5" />
                <div className="flex items-end justify-between gap-4">
                  <div className="flex min-w-0 flex-col gap-1 md:gap-1.5">
                    <h2 className="text-[26px] leading-tight font-bold md:text-[34px]">
                      {work.title}
                    </h2>
                    <p className="flex flex-wrap items-center gap-2.5 text-[13px] text-[#D4D4D8] md:text-sm">
                      {work.genre}
                      <span className="flex items-center gap-1">
                        <Icon name="chat" size={15} />
                        <span className="sr-only">플레이</span>
                        {count(work.plays)}
                      </span>
                      {work.nickname && <span>@{work.nickname}</span>}
                    </p>
                  </div>
                  <div className="pointer-events-auto flex flex-none items-center gap-2">
                    <button
                      onClick={like}
                      aria-pressed={work.liked}
                      aria-label={"좋아요 " + work.likes + "개"}
                      className="flex cursor-pointer items-center justify-center gap-1.5 rounded-full pb-1 text-sm font-semibold md:h-11 md:border md:border-[#4A4A52] md:px-4 md:pb-0"
                    >
                      <span className="md:hidden">{heart(24)}</span>
                      <span className="hidden md:block">{heart(17)}</span>
                      <span className="hidden md:inline">
                        {work.likes.toLocaleString("ko-KR")}
                      </span>
                    </button>
                    {playButton("hidden h-12 px-[26px] md:flex")}
                  </div>
                </div>
                <div className="pointer-events-auto flex flex-col items-center">
                  {playButton("mt-4 h-[52px] w-full md:hidden")}
                  <button
                    onClick={() =>
                      scroller.current?.scrollTo({
                        top: scene.current!.offsetHeight,
                        behavior: matchMedia("(prefers-reduced-motion: reduce)")
                          .matches
                          ? "auto"
                          : "smooth",
                      })
                    }
                    className="flex cursor-pointer items-center gap-1 pt-3 text-[13px] text-[#D4D4D8] md:pt-4"
                  >
                    작품 소개
                    <Icon name="down" size={16} />
                  </button>
                  {notice && (
                    <p role="alert" className="pt-1 text-[13px]">
                      {notice}
                    </p>
                  )}
                </div>
              </div>
            </section>

            <section
              aria-label="작품 소개"
              className="flex min-h-full snap-start flex-col bg-white"
            >
              <div className="sticky top-0 z-[5] flex h-14 flex-none items-center justify-between bg-white px-4 md:h-16 md:px-6">
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={close}
                    aria-label="뒤로"
                    className="cursor-pointer md:hidden"
                  >
                    <Icon name="back" />
                  </button>
                  <Toggle view={view} set={setView} />
                </div>
                <div className="hidden gap-2 md:flex">
                  <button
                    onClick={like}
                    aria-pressed={work.liked}
                    aria-label={"좋아요 " + work.likes + "개"}
                    className={
                      lightButton + (work.liked ? " text-[#DC397D]" : "")
                    }
                  >
                    {heart(19)}
                  </button>
                  <button
                    onClick={close}
                    aria-label="닫기"
                    className={lightButton}
                  >
                    <Icon name="close" size={19} />
                  </button>
                </div>
              </div>

              <div className="flex flex-1 flex-col md:flex-row md:items-start md:gap-6 md:px-6 md:pb-6">
                <div className="flex-none md:sticky md:top-16 md:w-[40%] md:max-w-[360px]">
                  <div className="px-4 md:px-0">
                    <div
                      ref={card}
                      className="relative aspect-square overflow-hidden rounded-[20px]"
                    >
                      {view === "art" ? (
                        <Art
                          work={work}
                          id={cardImage}
                          alt={work.title + " 그림"}
                        />
                      ) : (
                        <div
                          tabIndex={0}
                          className="absolute inset-0 overflow-y-auto bg-[#F8F8FA] p-5"
                        >
                          {work.intro && <p className="mb-4">{work.intro}</p>}
                          {work.teaser.map((l, i) => (
                            <p key={i} className="mb-3 whitespace-pre-line">
                              {l.speaker && <b>{l.speaker} </b>}
                              {l.text}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-3.5 px-5 pt-[18px] pb-7 text-center md:px-0 md:pt-[22px] md:pb-0">
                    {images.length > 1 && (
                      <div className="flex items-center justify-center gap-1.5">
                        {images.map((image, i) => (
                          <button
                            key={image}
                            aria-label={"그림 " + (i + 1)}
                            aria-pressed={cardImage === image}
                            onClick={() => {
                              setPicked(image);
                              setView("art");
                            }}
                            className={
                              "relative flex-none cursor-pointer overflow-hidden rounded-lg " +
                              (cardImage === image
                                ? "size-[52px] shadow-[0_0_0_2px_#DC397D]"
                                : "size-[42px]")
                            }
                          >
                            <Art work={work} id={image} at="50% 12%" />
                          </button>
                        ))}
                      </div>
                    )}
                    <h2 className="text-[30px] leading-tight font-bold md:text-[34px]">
                      {work.title}
                    </h2>
                    <ul className="flex justify-center gap-1.5 text-[13px] font-semibold">
                      {work.lucidOnly && (
                        <li className="rounded-md bg-[#DC397D] px-2.5 py-1 font-bold text-white">
                          LUCID ONLY
                        </li>
                      )}
                      {[work.genre, work.ageRating]
                        .filter(Boolean)
                        .map((badge) => (
                          <li
                            key={badge}
                            className="rounded-md border border-[#E4E4E7] px-2.5 py-1"
                          >
                            {badge}
                          </li>
                        ))}
                    </ul>
                    <div className="flex flex-col gap-1">
                      <p>{work.tagline || work.intro}</p>
                      <p className="text-[13px] text-[#71717A]">
                        {work.tags.map((t) => "#" + t).join(" ")}
                      </p>
                    </div>
                    <div className="flex items-center justify-center gap-4 text-[13px] text-[#71717A]">
                      <span className="flex items-center gap-1">
                        <Icon name="chat" size={15} />
                        <span className="sr-only">플레이</span>
                        {count(work.plays)}
                      </span>
                      <button
                        onClick={like}
                        aria-pressed={work.liked}
                        aria-label={"좋아요 " + work.likes + "개"}
                        className={
                          "flex cursor-pointer items-center gap-1 " +
                          (work.liked ? "text-[#DC397D]" : "")
                        }
                      >
                        {heart(15)}
                        {work.likes.toLocaleString("ko-KR")}
                      </button>
                      <button
                        onClick={share}
                        className="flex cursor-pointer items-center gap-1"
                      >
                        <Icon name="share" size={15} />
                        공유
                      </button>
                      {work.nickname && <span>@{work.nickname}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex min-w-0 flex-col gap-2.5 px-3 pb-4 md:flex-1 md:px-0 md:pb-0">
                  {work.cast.length > 0 && (
                    <div className="flex flex-col gap-3.5 py-2">
                      <div className="flex items-center justify-between px-2">
                        <h3 className="text-lg font-bold">캐릭터 소개</h3>
                        <span className="text-[13px] text-[#71717A]">
                          {work.cast.length}명
                        </span>
                      </div>
                      <ul
                        tabIndex={0}
                        aria-label="캐릭터"
                        className="-mr-3 flex snap-x scroll-px-0 gap-2.5 overflow-x-auto [scrollbar-width:none] md:mr-0 lg:grid lg:grid-cols-2"
                      >
                        {work.cast.map((c) => (
                          <li
                            key={c.name}
                            className="relative aspect-[3/4] w-[264px] flex-none snap-start overflow-hidden rounded-2xl text-white md:w-[220px] lg:w-auto"
                          >
                            <Art work={work} id={c.image} at="50% 12%" />
                            <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(10,8,14,0)_30%,rgba(10,8,14,.9)_72%)]" />
                            <div className="absolute inset-x-4 bottom-[18px] flex flex-col gap-2">
                              <p className="flex items-baseline gap-2">
                                <span className="text-2xl font-bold">
                                  {c.name}
                                </span>
                                <span className="text-[13px] text-[#D4D4D8]">
                                  {[c.age && c.age + "세", c.job]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              </p>
                              {c.line && (
                                <p className="leading-normal">{c.line}</p>
                              )}
                              <ul className="flex flex-wrap gap-1.5">
                                {c.traits.map((t) => (
                                  <li
                                    key={t}
                                    className="rounded-md bg-white/[.16] px-2 py-0.5 text-xs"
                                  >
                                    {t}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <fieldset className="rounded-2xl bg-[#F8F8FA] px-5 pt-5 pb-2">
                    <legend className="sr-only">어디서 시작할까요</legend>
                    <div className="mb-2 flex items-center justify-between">
                      <h3 aria-hidden="true" className="text-lg font-bold">
                        어디서 시작할까요
                      </h3>
                      <span className="text-[13px] text-[#71717A]">
                        {work.starts.length}곳
                      </span>
                    </div>
                    {work.startCards.map((s, i) => (
                      <label
                        key={s.title}
                        className="flex cursor-pointer items-center gap-3.5 border-[#E4E4E7] py-3 [&+label]:border-t"
                      >
                        <span className="relative size-[72px] flex-none overflow-hidden rounded-[10px]">
                          <Art work={work} id={s.image ?? work.cover} />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="text-base font-bold">{s.title}</span>
                          <span className="text-[13px] text-[#71717A]">
                            {[s.when, s.where].filter(Boolean).join(" · ")}
                          </span>
                          <span className="text-[13px] text-[#71717A]">
                            {s.role}
                          </span>
                        </span>
                        <input
                          type="radio"
                          name="start"
                          checked={start === i}
                          onChange={() => setStart(i)}
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className="flex size-[22px] flex-none items-center justify-center rounded-full border border-[#D4D4D8] text-transparent peer-checked:border-[#DC397D] peer-checked:bg-[#DC397D] peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#C42C6B]"
                        >
                          <Icon name="check" size={14} stroke={3} />
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  <Comments workId={id} count={work.comments} />
                </div>
              </div>

              <div className="sticky bottom-0 z-[5] flex flex-col gap-2 border-t border-[#E4E4E7] bg-white px-4 py-3 md:mr-6 md:ml-[calc(min(40%,360px)+48px)]">
                {notice && (
                  <p role="alert" className="text-center text-[13px]">
                    {notice}
                  </p>
                )}
                {left !== null && (
                  <p className="text-center text-xs text-[#71717A]">
                    남은 대화 {left}번
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => mark("bookmark")}
                    aria-pressed={work.bookmarked}
                    aria-label="보관함에 담기"
                    className={
                      "flex size-[52px] flex-none cursor-pointer items-center justify-center rounded-full bg-[#F1F1F4] " +
                      (work.bookmarked ? "text-[#DC397D]" : "")
                    }
                  >
                    <Icon
                      name="bookmark"
                      size={22}
                      fill={work.bookmarked ? "currentColor" : "none"}
                    />
                  </button>
                  {playButton("h-[52px] flex-1")}
                </div>
              </div>
            </section>
          </div>

          <div
            ref={morph}
            aria-hidden="true"
            className="pointer-events-none absolute z-10 hidden overflow-hidden"
          >
            <Art work={work} id={sceneImage} />
            <span className="absolute inset-0 opacity-[var(--card,0)]">
              <Art work={work} id={cardImage} />
            </span>
            <span className="absolute inset-0 opacity-[var(--shade,1)]">
              <span className={topShade} />
              <span className={shade} />
            </span>
          </div>
        </>
      )}
    </dialog>
  );
}
