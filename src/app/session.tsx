"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { auth, call, confirmPolicy } from "../lib/browser";

// Whether someone is here without an account.
const Visit = createContext(false);
export const useVisitor = () => useContext(Visit);
// What anyone may see. The first answer in a story is what takes an account.
const open = ["/works", "/search", "/authors", "/talks", "/library", "/start"];
export function Session({ children }: { children: ReactNode }) {
  const [state, set] = useState<"loading" | "ready" | "visitor" | "failed">(
    "loading",
  );
  const [attempt, setAttempt] = useState(0);
  const path = usePathname();
  useEffect(() => {
    let on = true;
    (async () => {
      const { data } = await auth().getSession();
      if (on) set(data.session ? "ready" : "visitor");
    })().catch(() => on && set("failed"));
    return () => {
      on = false;
    };
  }, [attempt]);
  if (state === "ready") return children;
  if (state === "visitor")
    return path === "/" ||
      open.some((p) => path === p || path.startsWith(p + "/")) ? (
      <Visit value>{children}</Visit>
    ) : (
      <div className="night flex min-h-[70dvh] flex-col items-center justify-center gap-5 p-6 text-center">
        <p className="font-serif text-[20px] font-semibold">
          가입하면 볼 수 있어요
        </p>
        <div className="flex gap-2">
          <Link
            href="/login"
            className="flex h-12 items-center rounded-full border border-white/35 px-6 font-semibold text-white"
          >
            로그인하기
          </Link>
          <button
            type="button"
            className="h-12 rounded-full bg-(image:--fever) px-6 font-bold text-white"
            onClick={() => confirmPolicy(path)}
          >
            가입하기
          </button>
        </div>
      </div>
    );
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 p-6 text-center">
      {state === "loading" ? (
        <p role="status" className="text-[#71717A]">
          불러오는 중이에요
        </p>
      ) : (
        <>
          <p role="alert">지금은 이야기를 불러올 수 없어요.</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="h-11 rounded-full bg-[#C42C6B] px-5 font-semibold text-white"
              onClick={() => {
                set("loading");
                setAttempt((n) => n + 1);
              }}
            >
              다시 시도
            </button>
            <Link
              href="/login"
              className="flex h-11 items-center rounded-full border border-[#E4E4E7] px-5 font-semibold"
            >
              로그인하기
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
// Loads JSON and keeps the last answer while a new one is on its way.
export function useLoad<T>(path: string | null) {
  const [state, set] = useState<{ path?: string; data?: T; error?: unknown }>(
    {},
  );
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!path) return;
    let on = true;
    call<T>(path).then(
      (data) => on && set({ path, data }),
      (error) => on && set({ path, error }),
    );
    return () => {
      on = false;
    };
  }, [path, n]);
  const current = state.path === path ? state : {};
  return {
    data: current.data as T | undefined,
    error: current.error,
    reload: useCallback(() => setN((n) => n + 1), []),
    put: (data: T) => set({ path: path!, data }),
  };
}
// A choice kept on this device. Private windows may refuse to store it.
const listeners = new Set<() => void>();
export function usePref<T extends string>(name: string, fallback: T) {
  const key = "lucid:" + name;
  const value = useSyncExternalStore(
    (run) => {
      listeners.add(run);
      return () => void listeners.delete(run);
    },
    () => {
      try {
        return localStorage.getItem(key) ?? fallback;
      } catch {
        return fallback;
      }
    },
    () => fallback,
  );
  const save = useCallback(
    (v: T) => {
      try {
        localStorage.setItem(key, v);
      } catch {}
      listeners.forEach((run) => run());
    },
    [key],
  );
  return [value as T, save] as const;
}
export const sizes = { small: 0.88, normal: 1, large: 1.2 };
export type Size = keyof typeof sizes;
export const sizeNames: [Size, string][] = [
  ["small", "작게"],
  ["normal", "보통"],
  ["large", "크게"],
];
export const short = (n: number) =>
  n < 1000
    ? String(n)
    : (n / (n < 1e6 ? 1e3 : 1e6)).toFixed(1).replace(/\.0$/, "") +
      (n < 1e6 ? "K" : "M");
export function ago(time: string) {
  const minutes = (Date.now() - Date.parse(time)) / 60000;
  if (minutes < 1) return "방금";
  if (minutes < 60) return Math.floor(minutes) + "분 전";
  if (minutes < 1440) return Math.floor(minutes / 60) + "시간 전";
  if (minutes < 2880) return "어제";
  if (minutes < 10080) return Math.floor(minutes / 1440) + "일 전";
  return new Date(time).toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
  });
}
