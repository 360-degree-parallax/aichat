"use client";
import Link from "next/link";
import { ago } from "../../session";
import { Pic } from "../../studio/ui";
import { State } from "../cards";
import { Faces } from "../faces";
import { useReader } from "../frame";
export default function Talks() {
  const { library, libraryError, reloadLibrary } = useReader();
  if (!library) return <State error={libraryError} retry={reloadLibrary} />;
  const all = library.sessions;
  const top = all
    .filter(
      (s, i) =>
        s.last?.portrait &&
        all.findIndex(
          (x) => x.work_id === s.work_id && x.last?.speaker === s.last?.speaker,
        ) === i,
    )
    .slice(0, 4);
  const rest = all.filter((s) => !top.includes(s));
  if (!all.length)
    return (
      <State>
        <h1 className="text-[20px] font-bold text-[#18181B]">
          아직 나눈 대화가 없어요
        </h1>
        <Link
          href="/"
          className="flex h-11 items-center rounded-full bg-[#C42C6B] px-5 font-semibold text-white"
        >
          이야기 고르기
        </Link>
      </State>
    );
  return (
    <div className="lg:flex lg:h-[calc(100dvh-60px)]">
      <h1 className="sr-only">채팅</h1>
      {top.length > 0 && (
        <Faces
          people={top}
          className="h-[min(520px,62dvh)] lg:h-full lg:min-w-0 lg:flex-[3]"
        />
      )}
      {(rest.length > 0 || !top.length) && (
        <section className="st-scroll flex flex-col p-4 lg:min-w-[300px] lg:flex-1 lg:overflow-y-auto lg:p-6">
          <h2 className="pb-3 text-[18px] font-bold">
            {top.length ? "그 밖의 대화" : "최근 대화"}
          </h2>
          {rest.map((s) => (
            <Link
              key={s.id}
              href={"/play/" + s.id}
              className="flex items-center gap-3 rounded-xl py-2.5 hover:bg-[#F8F8FA]"
            >
              <Pic
                id={s.last?.portrait ?? s.cover}
                alt=""
                className="h-12 w-12 rounded-full"
              />
              <span className="min-w-0 flex-1">
                <b className="block truncate">{s.title}</b>
                <span className="block truncate text-[13px] text-[#71717A]">
                  {s.last?.speaker ? s.last.speaker + ": " : ""}
                  {s.last?.text}
                </span>
              </span>
              <span className="shrink-0 text-[12px] text-[#71717A]">
                {ago(s.played_at)}
              </span>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
