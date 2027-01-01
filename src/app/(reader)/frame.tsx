"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import { Session, useLoad } from "../session";
import { Icon, Pic, ToastHost, type Shape } from "../studio/ui";

export type Play = {
  id: string;
  title: string;
  work_id: string;
  start: string;
  cover: string | null;
  nickname: string | null;
  open: boolean | null;
  turns: number;
  round: number;
  played_at: string;
  last: {
    speaker: string | null;
    text: string;
    portrait: string | null;
    background: string | null;
  } | null;
};
export type Library = { sessions: Play[]; met: number; following: string[] };
type Notice = {
  id: string;
  kind: string;
  nickname: string | null;
  actor: string | null;
  work_id: string | null;
  title: string | null;
  created_at: string;
  read_at: string | null;
};
export type Account = {
  id: string;
  profile: { nickname: string; bio: string } | null;
  personas: { id: string; name: string; description: string }[];
  blocks: { target: string; nickname: string | null }[];
  notifications: Notice[];
};
type Shared = {
  library?: Library;
  libraryError?: unknown;
  reloadLibrary: () => void;
  account?: Account;
  accountError?: unknown;
  reloadAccount: () => void;
};
const Context = createContext<Shared>({
  reloadLibrary() {},
  reloadAccount() {},
});
export const useReader = () => useContext(Context);
function Provider({ children }: { children: ReactNode }) {
  const library = useLoad<Library>("library");
  const account = useLoad<Account>("account");
  return (
    <Context.Provider
      value={{
        library: library.data,
        libraryError: library.error,
        reloadLibrary: library.reload,
        account: account.data,
        accountError: account.error,
        reloadAccount: account.reload,
      }}
    >
      {children}
    </Context.Provider>
  );
}
const tabs: [string, string, Shape][] = [
  ["/", "홈", "home"],
  ["/talks", "채팅", "chat"],
  ["/studio", "스튜디오", "pen"],
  ["/library", "보관함", "box"],
  ["/me", "마이", "user"],
];
// The newest round of each work, most recent first.
export const byWork = (sessions: Play[]) =>
  sessions.filter(
    (s, i) => sessions.findIndex((x) => x.work_id === s.work_id) === i,
  );
function Side() {
  const { library } = useReader();
  const works = byWork(library?.sessions ?? []);
  const row =
    "flex h-9 items-center justify-between text-[14px] text-[#3F3F46] hover:text-[#C42C6B]";
  return (
    <aside className="st-scroll sticky top-[60px] hidden h-[calc(100dvh-60px)] w-60 shrink-0 flex-col overflow-y-auto bg-[#F8F8FA] p-4 lg:flex">
      <h2 className="pb-1 text-[14px] font-bold">보관함</h2>
      <Link href="/library" className={row}>
        읽는 중
        <span className="text-[13px] text-[#71717A]">{works.length}</span>
      </Link>
      <Link href="/search?shelf=bookmarked" className={row}>
        찜한 작품
      </Link>
      <Link href="/search?shelf=following" className={row}>
        팔로우한 작가
      </Link>
      <div className="my-3 border-t border-[#E4E4E7]" />
      <Link
        href="/talks"
        className="flex items-center justify-between pb-2 text-[14px] font-bold hover:text-[#C42C6B]"
      >
        최근 채팅
        <Icon name="right" size={14} />
      </Link>
      {works.slice(0, 8).map((s) => (
        <Link
          key={s.id}
          href={"/play/" + s.id}
          className="flex items-center gap-3 rounded-[10px] py-1.5 hover:bg-[#F1F1F4]"
        >
          <Pic id={s.cover} alt="" className="h-10 w-10 rounded-[10px]" />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{s.title}</span>
            <span className="block truncate text-[13px] text-[#71717A]">
              {s.last?.text}
            </span>
          </span>
        </Link>
      ))}
      {library && !works.length && (
        <p className="text-[13px] text-[#71717A]">
          플레이한 이야기가 여기에 모여요.
        </p>
      )}
    </aside>
  );
}
function Bell({ light }: { light?: boolean }) {
  const { account } = useReader();
  const n = account?.notifications.filter((x) => !x.read_at).length ?? 0;
  return (
    <Link
      href="/notices"
      aria-label={n ? "알림, 안 읽은 알림 " + n + "개" : "알림"}
      className={
        "relative flex h-10 w-10 items-center justify-center " +
        (light ? "text-white" : "")
      }
    >
      <Icon name="bell" size={22} />
      {n > 0 && (
        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#DC397D]" />
      )}
    </Link>
  );
}
function Chrome({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { library } = useReader();
  // A work opens over the home page, so the home tab stays marked.
  const here = path.startsWith("/works") ? "/" : path;
  const story = here === "/" || here.startsWith("/search");
  const link = (on: boolean) =>
    "flex h-full items-center text-[15px] " +
    (on
      ? "font-bold shadow-[inset_0_-2px_0_#DC397D]"
      : "text-[#71717A] hover:text-[#18181B]");
  return (
    <>
      <header className="sticky top-0 z-20 hidden h-[60px] items-center gap-7 border-b border-[#E4E4E7] bg-white px-6 lg:flex">
        <Link
          href="/"
          className="text-[22px] font-extrabold tracking-[.5px] text-[#DC397D]"
        >
          LUCID
        </Link>
        <nav aria-label="주 메뉴" className="flex h-full gap-7">
          <Link href="/" className={link(story)}>
            스토리
          </Link>
          <Link href="/search?sort=new" className={link(false)}>
            신작
          </Link>
          <Link href="/studio" className={link(false)}>
            스튜디오
          </Link>
        </nav>
        <span className="flex-1" />
        {!here.startsWith("/search") && (
          <form
            role="search"
            className="flex h-10 w-[300px] items-center rounded-lg border border-[#E4E4E7] pl-3.5 pr-1"
            onSubmit={(e) => {
              e.preventDefault();
              const q = String(new FormData(e.currentTarget).get("q")).trim();
              router.push("/search" + (q ? "?q=" + encodeURIComponent(q) : ""));
            }}
          >
            <input
              name="q"
              maxLength={100}
              aria-label="작품, 작가, 태그 검색"
              placeholder="작품, 작가, 태그 검색"
              className="min-w-0 flex-1 text-[14px] outline-none!"
            />
            <button
              aria-label="검색"
              className="flex h-8 w-8 items-center justify-center text-[#71717A]"
            >
              <Icon name="search" size={18} />
            </button>
          </form>
        )}
        <div className="flex items-center gap-2">
          <Bell />
          <Link href="/me" aria-label="내 정보">
            {library?.sessions[0]?.cover ? (
              <Pic
                id={library.sessions[0].cover}
                alt=""
                className="h-8 w-8 rounded-full"
              />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F4F4F5] text-[#71717A]">
                <Icon name="user" size={18} />
              </span>
            )}
          </Link>
        </div>
      </header>
      <div className="flex">
        <Side />
        <main className="min-w-0 flex-1 max-lg:pb-20">{children}</main>
      </div>
      <nav
        aria-label="아래 메뉴"
        className="fixed inset-x-0 bottom-0 z-20 flex h-16 justify-around border-t border-[#E4E4E7] bg-white lg:hidden"
      >
        {tabs.map(([href, name, icon]) => {
          const on = href === "/" ? story : here.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={on ? "page" : undefined}
              className={
                "flex min-w-14 flex-col items-center justify-center gap-1 text-[11px] " +
                (on ? "font-bold text-[#C42C6B]" : "text-[#71717A]")
              }
            >
              <Icon name={icon} size={22} />
              {name}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
export { Bell };
export function Frame({ children }: { children: ReactNode }) {
  return (
    <ToastHost>
      <Session>
        <Provider>
          <Chrome>{children}</Chrome>
        </Provider>
      </Session>
    </ToastHost>
  );
}
