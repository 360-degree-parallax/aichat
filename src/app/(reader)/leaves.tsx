"use client";
import Link from "next/link";
import { useState } from "react";
import { toneOf } from "../../lib/tone";
import { Flip, useFlip } from "../flip";
import { Cover, light, PlateLink } from "../mood";
import { Dialog, Icon, Pic } from "../studio/ui";
import { Image, Still } from "../talk";
import { writer, type Work } from "./cards";
import { useReader } from "./frame";
import { Comments, Report, Round, useActions, type Intro } from "./parts";

type Sheet = "menu" | "pictures" | "comments" | "report" | null;
// A work on a phone: the first scene plays, then each person, then the story.
// Everything else waits behind one button.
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
  const [line, setLine] = useState(0);
  const [pic, setPic] = useState(0);
  const [sheet, setSheet] = useState<Sheet>(null);
  const flip = useFlip();
  const tone = toneOf(work.id, work.tone);
  const scene = intro.scenes[0];
  // A taste of the first scene. The rest waits in the story itself.
  const all = (scene?.frames ?? []).slice(0, 10);
  // A picture stays up while its lines are read.
  const frames = all.some((f) => !f.media) ? all.filter((f) => !f.media) : all;
  const frame = frames[line];
  const picture = all
    .slice(0, all.indexOf(frame) + 1)
    .findLast((f) => f.media && f.background === frame.background);
  const more = line < frames.length - 1;
  const session = library?.sessions.find((s) => s.work_id === work.id);
  const pages = intro.cast.length + 2;
  const row =
    "flex min-h-[52px] w-full items-center gap-3 border-t border-white/15 text-left font-semibold";
  const hide = () => setSheet(null);
  return (
    <div className="night absolute inset-0" style={light(tone)}>
      <Flip
        flip={flip}
        label={work.title + " 소개"}
        className="absolute inset-0"
      >
        <section className="relative h-full overflow-hidden">
          <Pic
            id={frame?.background ?? scene?.background ?? work.cover}
            alt=""
            position="50% 30%"
            className="absolute! inset-0 h-full w-full bg-[#0A080E]!"
          />
          {picture?.media ? (
            <Still id={picture.media} alt={picture.text} />
          ) : (
            <Image
              id={frame?.portrait}
              alt=""
              className="absolute bottom-0 h-[86%] w-full object-cover object-top"
            />
          )}
          <div aria-hidden className="mood-light absolute inset-0" />
          <div aria-hidden className="mood-grain absolute inset-0" />
          <button
            type="button"
            aria-label={more ? "다음 대사" : "인물 소개"}
            className="absolute inset-0 outline-offset-[-3px]!"
            onClick={() => (more ? setLine(line + 1) : flip.go(1))}
          />
          {frame && !frame.media && (
            <div
              aria-live="polite"
              className="pointer-events-none absolute inset-x-5 bottom-[calc(var(--dock)+92px)] text-center font-serif"
            >
              {frame.speaker && (
                <b className="mood-over justify-center">{frame.speaker}</b>
              )}
              <p className="mt-1.5 text-[22px] font-semibold leading-[1.55]">
                {frame.kind === "dialogue"
                  ? "“" + frame.text + "”"
                  : frame.kind === "monologue"
                    ? "(" + frame.text + ")"
                    : frame.text}
              </p>
            </div>
          )}
        </section>
        {intro.cast.map((c) => (
          <Cover
            key={c.name}
            framed
            tone={tone}
            graded={!!c.portrait}
            image={c.portrait ?? work.cover}
            position="50% 10%"
            over={c.traits.slice(0, 2).join(" · ")}
            title={c.name}
            text={c.line}
          >
            <div className="h-[calc(var(--dock)+60px)]" />
          </Cover>
        ))}
        <Cover
          framed
          tone={tone}
          image={work.cover}
          over={work.genre}
          title={work.title}
          text={work.intro}
        >
          <div className="h-[calc(var(--dock)+60px)]" />
        </Cover>
      </Flip>
      <div className="pointer-events-none absolute inset-x-4 top-2.5">
        <div aria-hidden className="flex gap-1">
          {Array.from({ length: pages }, (_, i) => (
            <span
              key={i}
              className={
                "h-0.5 flex-1 rounded-full " +
                (i <= flip.at ? "bg-[#fff]" : "bg-white/35")
              }
            />
          ))}
        </div>
        <div className="pointer-events-auto mt-1 flex justify-between">
          <button
            type="button"
            aria-label="뒤로"
            className="-ml-2 flex h-11 w-11 items-center justify-center"
            onClick={close}
          >
            <Icon name="left" size={24} />
          </button>
          <button
            type="button"
            aria-label="더 보기"
            className="-mr-2 flex h-11 w-11 items-center justify-center"
            onClick={() => setSheet("menu")}
          >
            <Icon name="more" size={22} />
          </button>
        </div>
      </div>
      <div className="absolute inset-x-5 bottom-[calc(var(--dock)+4px)]">
        <PlateLink href={session ? "/play/" + session.id : "/start/" + work.id}>
          {session ? "이어서 대화하기" : "이야기 속으로 들어가기"}
        </PlateLink>
      </div>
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
            {intro.gallery.length > 0 && (
              <button
                type="button"
                className={row}
                onClick={() => setSheet("pictures")}
              >
                <Icon name="image" size={20} />
                그림 {intro.gallery.length}장
              </button>
            )}
            <button
              type="button"
              className={row}
              onClick={() => setSheet("comments")}
            >
              <Icon name="chat" size={20} />
              댓글 {work.comments}
            </button>
            {session && (
              <Link href={"/start/" + work.id} className={row}>
                <Icon name="undo" size={20} />
                처음부터 다시 시작
              </Link>
            )}
            <Link href={"/authors/" + work.author} className={row}>
              <Icon name="user" size={20} />
              {writer(work)}
            </Link>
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
            onClick={() => setPic((pic + 1) % intro.gallery.length)}
          >
            <Image
              id={intro.gallery[pic]}
              alt={work.title + " 그림 " + (pic + 1)}
              className="h-full w-full object-contain"
            />
          </button>
          <div className="pointer-events-none absolute inset-x-4 top-3 flex items-center justify-between">
            <span className="text-[14px] font-semibold">
              {pic + 1} / {intro.gallery.length}
              {intro.locked > 0 && " · 대화하면 " + intro.locked + "장 더"}
            </span>
            <span className="pointer-events-auto">
              <Round dark icon="x" label="닫기" onClick={hide} />
            </span>
          </div>
        </div>
      )}
      {sheet === "comments" && (
        <Dialog title="댓글" onClose={hide}>
          <Comments work={work} put={put} paged />
        </Dialog>
      )}
      {sheet === "report" && <Report workId={work.id} onClose={hide} />}
    </div>
  );
}
