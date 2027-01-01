"use client";
import Link from "next/link";
import { useState } from "react";
import { call, explain } from "../../../lib/browser";
import { ago } from "../../session";
import { Dialog, Icon, Pic, useToast } from "../../studio/ui";
import { State } from "../cards";
import { byWork, useReader, type Play } from "../frame";
export function Shelf({ wanted }: { wanted?: string }) {
  const { library, libraryError, reloadLibrary } = useReader();
  const toast = useToast();
  const [chosen, choose] = useState(wanted);
  const [gone, setGone] = useState<Play | null>(null);
  const [busy, setBusy] = useState(false);
  if (!library) return <State error={libraryError} retry={reloadLibrary} />;
  const works = byWork(library.sessions);
  const work = works.find((w) => w.work_id === chosen) ?? works[0];
  if (!work)
    return (
      <State>
        <h1 className="text-[20px] font-bold text-[#18181B]">
          보관함이 비어 있어요
        </h1>
        플레이한 이야기가 여기에 모여요.
        <Link
          href="/"
          className="flex h-11 items-center rounded-full bg-[#C42C6B] px-5 font-semibold text-white"
        >
          이야기 고르기
        </Link>
      </State>
    );
  const rounds = library.sessions.filter((s) => s.work_id === work.work_id);
  const now = rounds[0];
  const fresh = work.open && (
    <Link
      href={"/start/" + work.work_id}
      className="flex h-10 items-center gap-1 rounded-xl border border-[#E4E4E7] px-4 text-[13px] font-semibold hover:bg-[#F8F8FA]"
    >
      새 회차 시작
    </Link>
  );
  const note = (s: Play) =>
    s.start + " · " + s.turns + "턴 · " + ago(s.played_at);
  return (
    <div className="lg:flex lg:min-h-[calc(100dvh-60px)]">
      <section className="lg:w-[330px] lg:shrink-0 lg:border-r lg:border-[#E4E4E7] lg:p-5">
        <div className="flex h-14 items-center justify-between px-4 lg:h-12 lg:px-1">
          <h1 className="text-[20px] font-bold">보관함</h1>
          <Link
            href="/search?shelf=bookmarked"
            className="flex h-11 items-center gap-1 text-[13px] text-[#71717A]"
          >
            찜한 작품
            <Icon name="right" size={14} />
          </Link>
        </div>
        <div className="st-strip flex gap-2.5 overflow-x-auto px-4 pb-3 pt-1 lg:flex-col lg:gap-1 lg:px-0">
          {works.map((w) => {
            const on = w === work;
            return (
              <button
                key={w.work_id}
                type="button"
                aria-pressed={on}
                aria-label={w.title}
                onClick={() => choose(w.work_id)}
                className={
                  "relative shrink-0 rounded-[13px] text-left lg:flex lg:items-center lg:gap-3 lg:p-2 " +
                  (on
                    ? "max-lg:ring-2 max-lg:ring-[#DC397D] lg:bg-[#F4F4F5]"
                    : "lg:hover:bg-[#F8F8FA]")
                }
              >
                <Pic
                  id={w.cover}
                  alt=""
                  className="h-[84px] w-[84px] rounded-xl lg:h-14 lg:w-14"
                />
                {on && (
                  <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#DC397D] text-white lg:hidden">
                    <Icon name="check" size={14} />
                  </span>
                )}
                <span className="min-w-0 max-lg:hidden">
                  <b className="block truncate">{w.title}</b>
                  <span className="text-[13px] text-[#71717A]">
                    {
                      library.sessions.filter((s) => s.work_id === w.work_id)
                        .length
                    }
                    회차 · {ago(w.played_at)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <section className="flex min-w-0 flex-1 flex-col gap-4 px-4 lg:p-6">
        <Link
          href={"/play/" + now.id}
          className="group relative block aspect-square overflow-hidden rounded-[14px] bg-[#18181B] text-white sm:aspect-[2/1] lg:aspect-auto lg:h-[280px]"
        >
          <Pic
            id={now.last?.background ?? now.cover}
            alt=""
            position="50% 35%"
            className="absolute! inset-0 h-full w-full bg-[#18181B]!"
          />
          <span className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(10,8,14,0)_35%,rgba(10,8,14,.9)_85%)]" />
          <span className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-4">
            <span className="min-w-0">
              <span className="block text-[13px]">
                {now.title} · {now.round}회차
              </span>
              <b className="line-clamp-2 text-[20px] leading-[1.4] lg:text-[22px]">
                {now.last ? "‘" + now.last.text + "’" : now.start}
              </b>
            </span>
            <span className="flex h-11 shrink-0 items-center rounded-full bg-white px-5 text-[14px] font-bold text-[#18181B] group-hover:bg-[#F4F4F5]">
              이어 읽기
            </span>
          </span>
        </Link>
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-bold">내 회차 {rounds.length}</h2>
          {fresh}
        </div>
        <ul className="flex flex-col gap-1 pb-6 lg:grid lg:grid-cols-3 lg:gap-4">
          {rounds.map((s) => (
            <li
              key={s.id}
              className="flex items-center rounded-xl lg:flex-wrap"
            >
              <Link
                href={"/play/" + s.id}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1.5 hover:text-[#C42C6B] lg:basis-full lg:flex-col lg:items-stretch lg:gap-2"
              >
                <Pic
                  id={s.last?.portrait ?? s.last?.background ?? s.cover}
                  alt=""
                  className="h-14 w-14 rounded-[10px] lg:aspect-[3/2] lg:h-auto lg:w-full lg:rounded-xl"
                />
                <span className="min-w-0 flex-1">
                  <b className="block truncate">{s.round}회차</b>
                  <span className="text-[13px] text-[#71717A]">{note(s)}</span>
                </span>
              </Link>
              <button
                type="button"
                aria-label={s.round + "회차 지우기"}
                onClick={() => setGone(s)}
                className="flex h-11 w-11 items-center justify-center text-[#71717A] hover:text-[#18181B]"
              >
                <Icon name="trash" />
              </button>
            </li>
          ))}
        </ul>
        {!work.open && (
          <p className="pb-6 text-[13px] text-[#71717A]">
            공개를 멈춘 작품이라 새 회차는 시작할 수 없어요. 읽던 회차는 그대로
            이어 읽을 수 있어요.
          </p>
        )}
      </section>
      {gone && (
        <Dialog
          title={gone.round + "회차를 지울까요?"}
          onClose={() => setGone(null)}
        >
          <p>
            {gone.title}의 대화 {gone.turns}턴과 기억이 모두 사라져요. 되돌릴 수
            없어요.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className="h-11 flex-1 rounded-full border border-[#E4E4E7] font-semibold"
              onClick={() => setGone(null)}
            >
              그대로 두기
            </button>
            <button
              type="button"
              disabled={busy}
              className="h-11 flex-1 rounded-full bg-[#C42C6B] font-semibold text-white disabled:opacity-50"
              onClick={async () => {
                setBusy(true);
                try {
                  await call("chats", "DELETE", { chatId: gone.id });
                  setGone(null);
                  reloadLibrary();
                } catch (e) {
                  toast(explain(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              지우기
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
