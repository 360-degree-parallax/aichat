"use client";
import { FeverBrand } from "../fever";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { auth, codeWanted } from "../../lib/browser";
import { Code } from "./code";
import { Icon, ToastHost, type Shape } from "./ui";

export function useSession() {
  const [state, set] = useState<"loading" | "in" | "out">("loading");
  useEffect(() => {
    const { data } = auth().onAuthStateChange((_, s) => set(s ? "in" : "out"));
    return () => data.subscription.unsubscribe();
  }, []);
  return state;
}
const places: [string, string, Shape][] = [
  ["/studio", "에피소드", "book"],
  ["/studio/characters", "내 캐릭터", "user"],
  ["/studio/guide", "가이드", "info"],
];
export function Shell({
  actions,
  children,
}: {
  actions?: ReactNode;
  children: ReactNode;
}) {
  const path = usePathname();
  const session = useSession();
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    const lock = () => setLocked(true);
    window.addEventListener(codeWanted, lock);
    return () => window.removeEventListener(codeWanted, lock);
  }, []);
  const here =
    places.findLast(([href]) => path.startsWith(href))?.[0] ?? "/studio";
  return (
    <ToastHost>
      <div className="flex h-full flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E4E4E7] pl-4 pr-3 md:pl-5 md:pr-4">
          <Link
            href="/studio"
            className="shrink-0 whitespace-nowrap text-[18px] font-extrabold"
          >
            <FeverBrand after="STUDIO" />
          </Link>
          <div className="flex min-w-0 items-center gap-2">{actions}</div>
        </header>
        <div className="flex min-h-0 flex-1 max-md:flex-col-reverse">
          <nav
            aria-label="스튜디오 메뉴"
            className="flex shrink-0 items-center border-[#E4E4E7] max-md:h-14 max-md:justify-around max-md:border-t md:w-16 md:flex-col md:gap-4 md:border-r md:pt-3.5"
          >
            {places.map(([href, name, icon]) => (
              <Link
                key={href}
                href={href}
                aria-current={here === href ? "page" : undefined}
                className={
                  "flex flex-col items-center gap-1 text-[11px] max-md:gap-0 " +
                  (here === href
                    ? "font-bold text-[#9D1F54]"
                    : "text-[#71717A]")
                }
              >
                <span
                  className={
                    "flex h-9 w-10 items-center justify-center rounded-[10px] max-md:h-7 " +
                    (here === href ? "bg-[#FCE7F0]" : "")
                  }
                >
                  <Icon name={icon} size={20} />
                </span>
                {name}
              </Link>
            ))}
          </nav>
          <div className="flex min-h-0 min-w-0 flex-1">
            {session === "in" && locked ? (
              <Code />
            ) : session === "in" ? (
              children
            ) : (
              <div className="m-auto flex flex-col items-center gap-3 p-6 text-center">
                {session === "loading" ? (
                  <p className="text-[#71717A]">불러오는 중이에요</p>
                ) : (
                  <>
                    <h1 className="text-[20px] font-bold">
                      로그인하면 에피소드를 만들 수 있어요
                    </h1>
                    <Link
                      href="/login"
                      className="flex h-11 items-center rounded-[10px] bg-[#C42C6B] px-5 font-semibold text-white"
                    >
                      로그인하기
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </ToastHost>
  );
}
