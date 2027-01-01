"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type Shape } from "./studio/ui";

// Each tab also marks the pages that are reached from it.
const tabs: [string, string, Shape, string[]][] = [
  ["/", "홈", "home", ["/works", "/search", "/start", "/authors"]],
  ["/talks", "스토리", "chat", ["/play", "/book", "/news"]],
  ["/world", "월드", "planet", []],
  [
    "/me",
    "마이",
    "user",
    ["/notices", "/creator", "/credits", "/safety", "/terms", "/privacy"],
  ],
];
export function Nav() {
  const path = usePathname();
  return (
    <nav
      aria-label="아래 메뉴"
      className="mood-glass fixed inset-x-5 bottom-4 z-20 flex h-[64px] items-center justify-around rounded-full px-1.5 text-white"
    >
      {tabs.map(([href, name, icon, more]) => {
        const on =
          path === href ||
          [...more, ...(href === "/" ? [] : [href])].some(
            (p) => path === p || path.startsWith(p + "/"),
          );
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={
              "flex min-w-14 flex-col items-center justify-center gap-1 text-[11px] " +
              (on ? "font-bold text-white" : "text-white/80")
            }
          >
            <Icon name={icon} size={22} fill={on && icon !== "planet"} />
            {name}
          </Link>
        );
      })}
    </nav>
  );
}
