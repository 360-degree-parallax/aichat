"use client";
import type { Lettering } from "../../lib/logo";
import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";
import { Phone } from "../phone";
import { Session, useLoad, useVisitor } from "../session";
import { Icon, ToastHost } from "../studio/ui";

export type Play = {
  id: string;
  title: string;
  work_id: string;
  start: string;
  cover: string | null;
  posters?: string[];
  logo?: string | null;
  lettering?: Lettering | null;
  tags?: string[];
  genre?: string;
  tone?: string | null;
  nickname: string | null;
  open: boolean | null;
  // How many places the world of this work has. None until an author opens one.
  worlds: number;
  // How many of them this talk has open, and the turn that opens the next.
  opened: number;
  next: number | null;
  // Whether its people are on LINK and PULSE.
  sns: boolean;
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
export type Library = {
  sessions: Play[];
  met: number;
  following: string[];
};
export type Notice = {
  id: string;
  kind: string;
  nickname: string | null;
  actor: string | null;
  work_id: string | null;
  title: string | null;
  cover: string | null;
  // The words and the stars, while the reader keeps them up.
  body: string | null;
  rating: number | null;
  created_at: string;
  read_at: string | null;
};
export type Account = {
  id: string;
  studio: boolean;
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
// Someone without an account has nothing of their own yet.
const nothing: Library = { sessions: [], met: 0, following: [] };
function Provider({ children }: { children: ReactNode }) {
  const visitor = useVisitor();
  const library = useLoad<Library>(visitor ? null : "library");
  const account = useLoad<Account>(visitor ? null : "account");
  return (
    <Context.Provider
      value={{
        library: visitor ? nothing : library.data,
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
// The newest round of each work, most recent first.
export const byWork = (sessions: Play[]) =>
  sessions.filter(
    (s, i) => sessions.findIndex((x) => x.work_id === s.work_id) === i,
  );
export function Bell() {
  const { account } = useReader();
  const n = account?.notifications.filter((x) => !x.read_at).length ?? 0;
  return (
    <Link
      href="/notices"
      aria-label={n ? "알림, 안 읽은 알림 " + n + "개" : "알림"}
      className="relative flex h-10 w-10 items-center justify-center"
    >
      <Icon name="bell" size={22} />
      {n > 0 && (
        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#DC397D]" />
      )}
    </Link>
  );
}
export function Frame({ children }: { children: ReactNode }) {
  return (
    <Phone>
      <ToastHost>
        <Session>
          <Provider>
            <main className="night min-h-(--tall) min-w-0 pb-24">
              {children}
            </main>
          </Provider>
        </Session>
      </ToastHost>
    </Phone>
  );
}
