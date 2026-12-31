"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, errorText } from "../lib/client";
import type { Card } from "../lib/card";
import { lastLine, position } from "../lib/format";
import Banner from "./Banner";
import Shelf from "./Shelf";
import Icon from "./Icon";
import { Picture } from "./images";

type Chat = {
  id: string;
  title: string;
  opening: {
    workId: string;
    preview: boolean;
    scenario: { title: string };
  } | null;
  last: string | null;
};
const soon = "준비 중인 메뉴예요";

export default function Home({ behind = false }: { behind?: boolean }) {
  const path = usePathname();
  const [works, setWorks] = useState<Card[] | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const catalog = await (await api("works?scope=public")).json();
      setWorks(catalog.works);
      setError("");
      const mine = await (await api("chats")).json();
      setChats(mine.chats);
    } catch (err) {
      setError(errorText(err, "작품을 불러오지 못했어요."));
    }
  }, []);
  // Reload on return, so counts and recent chats stay current.
  useEffect(() => {
    if (path === "/" || behind) void load();
  }, [path, behind, load]);

  const all = works ?? [];
  const popular = all
    .filter((w) => w.plays > 0)
    .sort((a, b) => b.plays - a.plays)
    .slice(0, 10);
  const banner = all.filter((w) => w.cover).slice(0, 8);
  const shelf = (name: string) => all.filter((w) => w.shelves.includes(name));
  const talking = [...popular, ...all].find(
    (w) => w.cast.filter((c) => c.image && c.line).length >= 3,
  );
  const saved = all.filter((w) => w.bookmarked).slice(0, 6);
  const recent = chats
    .filter((c) => c.opening && !c.opening.preview)
    .slice(0, 6);

  return (
    <div className="min-h-dvh pb-16 md:pb-0">
      <header className="hidden h-[60px] items-center gap-7 border-b border-[#E4E4E7] px-6 md:flex">
        <Link
          href="/"
          className="text-[22px] font-extrabold tracking-[.5px] text-[#DC397D]"
        >
          LUCID
        </Link>
        <nav
          aria-label="주 메뉴"
          className="flex text-[15px] whitespace-nowrap"
        >
          <Link
            href="/"
            aria-current="page"
            className="flex h-[60px] items-center font-bold shadow-[inset_0_-2px_0_#DC397D]"
          >
            스토리
          </Link>
          {["신작", "스튜디오"].map((name) => (
            <span
              key={name}
              aria-disabled="true"
              title={soon}
              className="ml-7 flex h-[60px] items-center text-[#71717A]"
            >
              {name}
            </span>
          ))}
        </nav>
        <div className="flex-1" />
        <label className="flex h-10 w-[300px] min-w-0 items-center justify-between rounded-lg border border-[#E4E4E7] px-3.5 text-sm text-[#71717A]">
          <input
            disabled
            aria-label="검색"
            title={soon}
            placeholder="작품, 작가, 태그 검색"
            className="min-w-0 flex-1"
          />
          <Icon name="search" size={18} />
        </label>
        <button disabled aria-label="알림" title={soon}>
          <Icon name="bell" size={22} />
        </button>
        <a
          href="/login"
          aria-label="계정"
          className="flex size-8 flex-none items-center justify-center rounded-full bg-[#F1F1F4] text-[#71717A]"
        >
          <Icon name="user" size={18} />
        </a>
      </header>

      <div className="flex items-stretch">
        {(recent.length > 0 || saved.length > 0) && (
          <aside className="hidden w-[272px] flex-none bg-[#F8F8FA] p-4 lg:block">
            {recent.length > 0 && (
              <h2 className="text-sm font-bold">최근 채팅</h2>
            )}
            <ul className="mt-3.5 flex flex-col gap-3.5">
              {recent.map((chat) => {
                const work = all.find((w) => w.id === chat.opening!.workId);
                return (
                  <li key={chat.id}>
                    <Link
                      href={"/play/" + chat.id}
                      className="flex items-center gap-3 rounded-[10px]"
                    >
                      <span className="size-10 flex-none overflow-hidden rounded-[10px] bg-[#E4E4E7]">
                        {work?.cover && (
                          <Picture
                            id={work.cover}
                            alt=""
                            className="size-full object-cover"
                            style={{
                              objectPosition: position(work, work.cover),
                            }}
                          />
                        )}
                      </span>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate text-[15px] font-semibold">
                          {chat.title}
                        </span>
                        <span className="truncate text-[13px] text-[#71717A]">
                          {lastLine(chat.last) || chat.opening!.scenario.title}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            {saved.length > 0 && (
              <>
                <h2 className="mt-7 text-sm font-bold first:mt-0">보관함</h2>
                <ul className="mt-3.5 flex flex-col gap-3.5">
                  {saved.map((work) => (
                    <li key={work.id}>
                      <Link
                        href={"/works/" + work.id}
                        scroll={false}
                        className="flex items-center gap-3 rounded-[10px]"
                      >
                        <span className="size-10 flex-none overflow-hidden rounded-[10px] bg-[#E4E4E7]">
                          {work.cover && (
                            <Picture
                              id={work.cover}
                              className="size-full object-cover"
                              style={{
                                objectPosition: position(work, work.cover),
                              }}
                            />
                          )}
                        </span>
                        <span className="truncate text-[15px] font-semibold">
                          {work.title}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </aside>
        )}

        <main className="min-w-0 flex-1">
          <h1 className="sr-only">LUCID 스토리</h1>
          {error && (
            <div role="alert" className="p-6 text-center">
              <p>{error}</p>
              <button
                onClick={load}
                className="mt-3 cursor-pointer rounded-full bg-[#C42C6B] px-5 py-2 font-bold text-white"
              >
                다시 불러오기
              </button>
            </div>
          )}
          {!works && !error && (
            <p role="status" className="p-10 text-center text-[#71717A]">
              불러오는 중…
            </p>
          )}
          {works && !works.length && (
            <p className="p-10 text-center text-[#71717A]">
              아직 공개된 작품이 없어요.
            </p>
          )}
          <Banner
            works={banner}
            genres={[...new Set(all.map((w) => w.genre).filter(Boolean))]}
            active={!behind && path === "/"}
          />
          <div className="flex flex-col gap-[30px] py-[30px] md:gap-[34px] md:py-6">
            <Shelf title="지금 가장 많이 읽는 이야기" works={popular} ranked />
            <Shelf
              title="LUCID에서만, 독점 신작"
              works={all.filter((w) => w.lucidOnly)}
              exclusive
            />
            {talking && (
              <section
                aria-label="답을 기다리는 사람"
                className="flex flex-col gap-3 px-4 md:px-9"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-bold md:text-xl">
                    답을 기다리는 사람
                  </h2>
                  <Link
                    href={"/works/" + talking.id}
                    scroll={false}
                    className="flex min-w-0 items-center gap-0.5 rounded-lg text-[13px] text-[#71717A] md:h-[30px] md:border md:border-[#E4E4E7] md:px-3 md:font-medium md:text-[#18181B]"
                  >
                    <span className="truncate">{talking.title}</span>
                    <span className="md:hidden">
                      <Icon name="next" size={14} />
                    </span>
                  </Link>
                </div>
                <ul className="flex h-[230px] gap-0.5 overflow-hidden rounded-[14px]">
                  {talking.cast
                    .filter((c) => c.image && c.line)
                    .slice(0, 4)
                    .map((c) => (
                      <li key={c.name} className="min-w-0 flex-1">
                        <Link
                          href={"/works/" + talking.id}
                          scroll={false}
                          className="on-dark relative block h-full overflow-hidden border-b-4 border-[#18181B] bg-[#111] text-white -outline-offset-4"
                        >
                          <Picture
                            id={c.image!}
                            alt=""
                            className="absolute inset-0 size-full object-cover"
                            style={{
                              objectPosition: position(
                                talking,
                                c.image,
                                "50% 12%",
                              ),
                            }}
                          />
                          <span className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,0)_42%,rgba(12,10,20,.72)_72%,rgba(12,10,20,.95)_100%)]" />
                          <span className="absolute right-2 bottom-3 left-2.5 flex flex-col gap-0.5">
                            <span className="text-[17px] font-bold md:text-[19px]">
                              {c.name}
                            </span>
                            <span className="text-xs leading-[1.35] text-[#D9D9D9]">
                              {c.line}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                </ul>
              </section>
            )}
            <Shelf title="처음이라면 이 이야기부터" works={shelf("starter")} />
            <Shelf title="새벽에 읽기 좋은 이야기" works={shelf("dawn")} />
          </div>
        </main>
      </div>

      <nav
        aria-label="하단 메뉴"
        className="fixed inset-x-0 bottom-0 z-10 flex h-16 items-center border-t border-[#E4E4E7] bg-white px-1 text-[11px] md:hidden"
      >
        <Link
          href="/"
          aria-current="page"
          className="flex flex-1 flex-col items-center gap-[3px] font-bold text-[#C42C6B]"
        >
          <Icon name="home" size={22} />홈
        </Link>
        {(
          [
            ["chat", "채팅"],
            ["pen", "스튜디오"],
            ["box", "보관함"],
          ] as const
        ).map(([icon, name]) => (
          <button
            key={name}
            disabled
            title={soon}
            className="flex flex-1 flex-col items-center gap-[3px] text-[#71717A]"
          >
            <Icon name={icon} size={22} />
            {name}
          </button>
        ))}
        <a
          href="/login"
          className="flex flex-1 flex-col items-center gap-[3px] text-[#71717A]"
        >
          <Icon name="user" size={22} />
          마이
        </a>
      </nav>
    </div>
  );
}
