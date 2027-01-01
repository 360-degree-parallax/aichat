"use client";
import Link from "next/link";
import { useState } from "react";
import { aims } from "../../lib/taste";
import { keywords } from "../../lib/logo";
import { toneOf } from "../../lib/tone";
import { light, Plate, PlateLink } from "../mood";
import { short, useLoad } from "../session";
import { Dialog, Icon, Pic, type Shape } from "../studio/ui";
import { Image } from "../talk";
import { Title } from "../title";
import { Only, writer, type Work } from "./cards";
import { Again } from "./again";
import { useReader } from "./frame";
import { Comments, Report, Round, useActions, type Intro } from "./parts";

type Sheet = "again" | "menu" | "pictures" | "report" | null;
const day = (time: string) =>
  new Date(time).toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
const card = "mood-glass rounded-[20px] px-5 py-5";
const heading = "text-[18px] font-bold";
const chip = "rounded-full border border-white/25 bg-black/30 px-3 py-1";
// What a reader sees before the first line, in one page that scrolls down: the
// work, its people, the facts, the writer, the comments. Starting stays in
// reach all the way.
export function Leaves({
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
  const { library } = useReader();
  const { mark, like, share } = useActions(work, put);
  const about = useLoad<{ followers: number }>("writers?id=" + work.author);
  const [pic, setPic] = useState(0);
  // Past the picture, the bar on top takes the title.
  const [past, setPast] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const tone = toneOf(work.id, work.tone);
  const session = library?.sessions.find((s) => s.work_id === work.id);
  // The title stands below, so pictures without one drawn in come first.
  const plain = intro.gallery.filter((id) => !work.posters?.includes(id));
  const pictures = [
    ...plain,
    ...intro.gallery.filter((id) => !plain.includes(id)),
  ];
  // Five fit in a row. The last place counts the rest.
  const few = pictures.length > 5 ? pictures.slice(0, 4) : pictures;
  const words = keywords(work.tags, work.genre);
  const more = work.tags.filter((t) => !words.includes(t));
  const aim = work.tags.find((t) => (aims as readonly string[]).includes(t));
  const row =
    "flex min-h-[52px] w-full items-center gap-3 border-t border-white/15 text-left font-semibold";
  const fresh = "/start/" + work.id + (intro.scenes.length > 1 ? "" : "?now=1");
  const hide = () => setSheet(null);
  const counts: [Shape, string, number][] = [
    ["chat", "대화량", work.plays],
    ["heart", "좋아요", work.likes],
    ["text", "댓글", work.comments],
  ];
  const facts: [string, string][] = [
    ["장르", [work.genre, aim].filter(Boolean).join(" · ")],
    ["등장인물", intro.cast.length + "명"],
    [
      "시작 장면",
      intro.scenes.length > 1
        ? intro.scenes.length + "곳 중에서 골라요"
        : (intro.scenes[0]?.title ?? ""),
    ],
    [
      "그림",
      pictures.length +
        "장" +
        (intro.locked ? " · 읽으면서 " + intro.locked + "장 더" : ""),
    ],
    ["처음 나온 날", day(work.first_at)],
    ["최근 업데이트", day(work.created_at)],
  ];
  return (
    <div className="night absolute inset-0" style={light(tone)}>
      <div
        className="st-strip absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain bg-[var(--deep)] pb-[calc(var(--dock)+100px)]"
        onScroll={(e) => {
          if (e.target === e.currentTarget)
            setPast(e.currentTarget.scrollTop > 260);
        }}
      >
        <section>
          <button
            type="button"
            aria-label="그림 크게 보기"
            disabled={!pictures.length}
            onClick={() => setSheet("pictures")}
            className="relative block h-[calc(var(--tall)*.48)] min-h-[260px] w-full overflow-hidden outline-offset-[-3px]!"
          >
            <Pic
              id={pictures[pic] ?? work.cover}
              alt=""
              position="50% 20%"
              className="h-full w-full bg-[var(--deep)]!"
            />
            <span className="absolute inset-0 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--deep)_80%,transparent),transparent_26%,transparent_52%,var(--deep)_99%)]" />
          </button>
          <div className="relative -mt-16 flex flex-col items-center px-5 text-center">
            {pictures.length > 1 && (
              <div className="mb-4 flex gap-1.5">
                {few.map((id, i) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={"그림 " + (i + 1)}
                    aria-pressed={i === pic}
                    onClick={() => setPic(i)}
                    className={
                      "h-12 w-12 overflow-hidden rounded-[11px] border transition " +
                      (i === pic
                        ? "border-white shadow-[0_0_14px_color-mix(in_srgb,var(--key)_80%,transparent)]"
                        : "border-white/25 brightness-50")
                    }
                  >
                    <Pic
                      id={id}
                      alt=""
                      className="h-full w-full bg-[var(--deep)]!"
                    />
                  </button>
                ))}
                {few.length < pictures.length && (
                  <button
                    type="button"
                    aria-label={"그림 " + pictures.length + "장 모두 보기"}
                    onClick={() => setSheet("pictures")}
                    className="mood-glass h-12 w-12 rounded-[11px] text-[13px] font-bold"
                  >
                    +{pictures.length - few.length}
                  </button>
                )}
              </div>
            )}
            {work.posters?.length ? (
              <h1 className="text-balance text-[25px] font-extrabold leading-[1.3] tracking-[-.5px]">
                {work.title}
              </h1>
            ) : (
              <Title bare as="h1" work={work} />
            )}
            <Link
              href={"/authors/" + work.author}
              className="flex min-h-11 items-center gap-1 text-[14px] text-white/75"
            >
              글<b className="text-white">{writer(work)}</b>
              <Icon name="right" size={12} />
            </Link>
            <dl className="mb-4 mt-1 flex w-full max-w-[340px] divide-x divide-white/15">
              {counts.map(([icon, name, n]) => (
                <div key={name} className="flex-1">
                  <dt className="text-[12px] text-white/65">{name}</dt>
                  <dd className="mt-0.5 flex items-center justify-center gap-1.5 text-[17px] font-bold">
                    <Icon name={icon} size={15} />
                    {short(n)}
                  </dd>
                </div>
              ))}
            </dl>
            <ul
              aria-label="키워드"
              className="flex flex-wrap justify-center gap-1.5 text-[13px] font-semibold"
            >
              {work.exclusive && (
                <li className="flex items-center">
                  <Only />
                </li>
              )}
              {words.map((w) => (
                <li key={w} className={chip}>
                  {w}
                </li>
              ))}
            </ul>
            {work.intro && (
              <p className="mt-3.5 text-balance break-keep text-[15px] leading-[1.6] text-white/90">
                {work.intro}
              </p>
            )}
            {more.length > 0 && (
              <p className="mt-1.5 text-[13px] text-white/60">
                {more.map((t) => "#" + t).join(" ")}
              </p>
            )}
          </div>
        </section>
        {intro.cast.length > 0 && (
          <section className="mt-10">
            <h2 className={heading + " px-5"}>
              등장인물{" "}
              <span className="text-white/55">{intro.cast.length}</span>
            </h2>
            <ul className="st-strip mt-3.5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5">
              {intro.cast.map((c) => (
                <li
                  key={c.name}
                  className="w-[200px] shrink-0 snap-start overflow-hidden rounded-[18px] border border-white/15 bg-white/5"
                >
                  <span className="relative block h-[236px] overflow-hidden bg-[#211f26]">
                    <Pic
                      id={c.portrait ?? work.cover}
                      alt=""
                      position="50% 0%"
                      className="h-full w-full bg-transparent!"
                    />
                  </span>
                  <span className="block px-4 pb-4 pt-3.5">
                    <b className="block truncate text-[16px]">{c.name}</b>
                    {c.traits.length > 0 && (
                      <span className="mt-0.5 block truncate text-[13px] text-[var(--high)]">
                        {c.traits.slice(0, 3).join(" · ")}
                      </span>
                    )}
                    {c.line && (
                      <span className="mt-1.5 line-clamp-3 break-keep text-[13px] leading-[1.55] text-white/75">
                        {c.line}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="mt-10 flex flex-col gap-3 px-4">
          <section className={card}>
            <h2 className={heading}>이야기 정보</h2>
            <dl className="mt-2.5 text-[14px]">
              {facts
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex gap-4 py-[7px]">
                    <dt className="w-[86px] shrink-0 text-white/60">{k}</dt>
                    <dd className="min-w-0 flex-1 break-keep text-right font-semibold">
                      {v}
                    </dd>
                  </div>
                ))}
            </dl>
            {work.summary && (
              <p className="mt-2 border-t border-white/12 pt-3 text-[13px] leading-[1.55] text-white/75">
                {work.summary}
              </p>
            )}
          </section>
          <Link
            href={"/authors/" + work.author}
            className={card + " flex items-center gap-3.5"}
          >
            <span
              aria-hidden
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[image:var(--fever)] text-[19px] font-extrabold"
            >
              {(work.nickname ?? "?")[0]}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] text-white/60">쓴 사람</span>
              <b className="block truncate text-[16px]">{writer(work)}</b>
              {about.data && (
                <span className="text-[13px] text-white/70">
                  팔로워 {short(about.data.followers)}명
                </span>
              )}
            </span>
            <Icon name="right" size={18} />
          </Link>
          <Comments work={work} put={put} />
        </div>
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[calc(var(--dock)+100px)] bg-[linear-gradient(to_bottom,transparent,var(--deep)_42px)]"
      />
      <div
        className={
          "absolute inset-x-0 top-0 flex h-14 items-center justify-between px-2 transition-colors " +
          (past ? "border-b border-white/10 bg-[var(--deep)]" : "")
        }
      >
        <button
          type="button"
          aria-label="뒤로"
          className="flex h-11 w-11 shrink-0 items-center justify-center"
          onClick={close}
        >
          <Icon name="left" size={24} />
        </button>
        {past && (
          <span aria-hidden className="st-fade truncate text-[15px] font-bold">
            {work.title}
          </span>
        )}
        <button
          type="button"
          aria-label="더 보기"
          className="flex h-11 w-11 shrink-0 items-center justify-center"
          onClick={() => setSheet("menu")}
        >
          <Icon name="more" size={22} />
        </button>
      </div>
      <div className="absolute inset-x-5 bottom-[calc(var(--dock)+4px)] flex gap-2.5">
        <button
          type="button"
          aria-label="좋아요"
          aria-pressed={work.liked}
          onClick={like}
          className={
            "mood-glass flex h-14 w-14 shrink-0 items-center justify-center rounded-[18px] " +
            (work.liked ? "text-[#FF7FB2]" : "")
          }
        >
          <Icon name="heart" size={24} fill={work.liked} />
        </button>
        {session ? (
          <Plate type="button" onClick={() => setSheet("again")}>
            이야기 시작하기
          </Plate>
        ) : (
          <PlateLink href={fresh}>이야기 시작하기</PlateLink>
        )}
      </div>
      {sheet === "again" && session && (
        <Again talk={session} fresh={fresh} onClose={hide} />
      )}
      {sheet === "menu" && (
        <Dialog title={work.title} onClose={hide}>
          <div>
            <button type="button" className={row} onClick={like}>
              <Icon name="heart" fill={work.liked} size={20} />
              {work.liked ? "좋아요 취소" : "좋아요"}
            </button>
            <button
              type="button"
              className={row}
              onClick={() => void mark("bookmark")}
            >
              <Icon name="mark" fill={work.bookmarked} size={20} />
              {work.bookmarked ? "찜 빼기" : "찜하기"}
            </button>
            <button type="button" className={row} onClick={() => void share()}>
              <Icon name="share" size={20} />
              공유하기
            </button>
            {pictures.length > 0 && (
              <button
                type="button"
                className={row}
                onClick={() => setSheet("pictures")}
              >
                <Icon name="image" size={20} />
                그림 {pictures.length}장
              </button>
            )}
            <button
              type="button"
              className={row}
              onClick={() => setSheet("report")}
            >
              <Icon name="flag" size={20} />
              신고하기
            </button>
          </div>
        </Dialog>
      )}
      {sheet === "pictures" && (
        <div className="absolute inset-0 z-10 bg-[#0A080E]">
          <button
            type="button"
            aria-label="다음 그림"
            className="absolute inset-0 flex items-center justify-center"
            onClick={() => setPic((pic + 1) % pictures.length)}
          >
            <Image
              id={pictures[pic]}
              alt={work.title + " 그림 " + (pic + 1)}
              className="h-full w-full object-contain"
            />
          </button>
          <div className="pointer-events-none absolute inset-x-4 top-3 flex items-center justify-between">
            <span className="text-[14px] font-semibold">
              {pic + 1} / {pictures.length}
              {intro.locked > 0 && " · 대화하면 " + intro.locked + "장 더"}
            </span>
            <span className="pointer-events-auto">
              <Round dark icon="x" label="닫기" onClick={hide} />
            </span>
          </div>
        </div>
      )}
      {sheet === "report" && <Report workId={work.id} onClose={hide} />}
    </div>
  );
}
