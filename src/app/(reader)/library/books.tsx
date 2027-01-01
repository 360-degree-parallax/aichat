"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toneOf } from "../../../lib/tone";
import { Flip, Step, useFlip, usePages } from "../../flip";
import { Cover, PlateLink } from "../../mood";
import { ago } from "../../session";
import { Dialog, Icon } from "../../studio/ui";
import type { Play } from "../frame";

function Rounds({
  rounds,
  remove,
  close,
}: {
  rounds: Play[];
  remove: (s: Play) => void;
  close: () => void;
}) {
  const pages = usePages(rounds, 5);
  return (
    <Dialog title="회차" onClose={close}>
      <ul>
        {pages.shown.map((s) => (
          <li key={s.id} className="flex items-center border-t border-white/15">
            <Link href={"/play/" + s.id} className="min-w-0 flex-1 py-2.5">
              <b>{s.round}회차</b>
              <span className="block truncate text-[13px] text-[#71717A]">
                {s.start} · {ago(s.played_at)}
              </span>
            </Link>
            <Link
              href={"/book/" + s.id}
              aria-label={s.round + "회차 수첩"}
              className="flex h-11 w-11 items-center justify-center"
            >
              <Icon name="book" />
            </Link>
            <button
              type="button"
              aria-label={s.round + "회차 지우기"}
              onClick={() => remove(s)}
              className="-mr-3 flex h-11 w-11 items-center justify-center"
            >
              <Icon name="trash" />
            </button>
          </li>
        ))}
      </ul>
      {pages.controls}
      {rounds[0]?.open ? (
        <PlateLink href={"/start/" + rounds[0].work_id}>
          새 회차 시작하기
        </PlateLink>
      ) : (
        <p className="text-[13px] text-[#71717A]">
          공개를 멈춘 작품이라 읽던 회차만 이어 읽을 수 있어요.
        </p>
      )}
    </Dialog>
  );
}
// The library on a phone: one story fills the screen, its rounds open on demand.
export function Books({
  works,
  sessions,
  wanted,
  remove,
}: {
  works: Play[];
  sessions: Play[];
  wanted?: string;
  remove: (s: Play) => void;
}) {
  const flip = useFlip();
  const { box } = flip;
  const [open, setOpen] = useState<string | null>(null);
  const first = useRef(works.findIndex((w) => w.work_id === wanted));
  useEffect(() => {
    const b = box.current!;
    if (first.current > 0) b.scrollLeft = first.current * b.clientWidth;
  }, [box]);
  const rounds = sessions.filter((s) => s.work_id === open);
  return (
    <div className="relative -mb-24 h-(--tall) min-h-[480px] overflow-hidden">
      <Flip flip={flip} label="읽고 있는 이야기" className="absolute inset-0">
        {works.map((w) => (
          <Cover
            key={w.work_id}
            nav
            tone={toneOf(w.work_id, w.tone)}
            image={w.cover}
            over={ago(w.played_at)}
            title={w.title}
            work={w}
            text={w.last?.speaker ? "“" + w.last.text + "”" : w.last?.text}
            href={"/play/" + w.id}
          >
            <PlateLink href={"/play/" + w.id}>이어서 대화하기</PlateLink>
            <button
              type="button"
              className="-mb-4 h-11 px-4 text-[14px] text-[#E4E4E7]"
              onClick={() => setOpen(w.work_id)}
            >
              회차 {sessions.filter((s) => s.work_id === w.work_id).length}개
              보기
            </button>
          </Cover>
        ))}
      </Flip>
      <div className="pointer-events-none absolute inset-x-0 top-0 flex h-14 items-center justify-between pl-5 pr-1">
        <h1 className="font-serif text-[22px] font-bold">보관함</h1>
        <Step flip={flip} count={works.length} />
      </div>
      {open && rounds.length > 0 && (
        <Rounds
          rounds={rounds}
          close={() => setOpen(null)}
          remove={(s) => {
            setOpen(null);
            remove(s);
          }}
        />
      )}
    </div>
  );
}
