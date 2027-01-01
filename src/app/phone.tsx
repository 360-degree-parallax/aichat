"use client";
import { usePathname } from "next/navigation";
import { Nav } from "./nav";
import { useEffect, useRef, type ReactNode } from "react";

// Readers get one layout. On a wider screen the phone simply stands in the middle.
export function Phone({
  children,
  bare,
}: {
  children: ReactNode;
  // Without the menu, while the page needs an answer first.
  bare?: boolean;
}) {
  const path = usePathname();
  const page = useRef<HTMLDivElement>(null);
  const before = useRef(path);
  useEffect(() => {
    const over = (p: string) => p.startsWith("/works/");
    // A work opens over the page below, which keeps its place.
    if (!over(path) && !over(before.current)) page.current?.scrollTo(0, 0);
    before.current = path;
  }, [path]);
  return (
    <div className="phone">
      <div ref={page} className="phone-page">
        {children}
      </div>
      {path !== "/login" && !bare && <Nav />}
    </div>
  );
}
