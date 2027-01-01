"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useLoad } from "../session";
import { State, type Work } from "./cards";
import { Leaves } from "./leaves";
import { Round, type Intro } from "./parts";

export function Detail({ id, direct }: { id: string; direct?: boolean }) {
  const router = useRouter();
  const list = useLoad<{ works: Work[] }>("works?scope=public&id=" + id);
  const intro = useLoad<Intro>("works/intro?id=" + id);
  const close = () => (direct ? router.push("/") : router.back());
  const work = list.data?.works[0];
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const d = box.current!;
    const page = document.documentElement;
    const before = page.style.overflow;
    const below = [...d.parentElement!.children].filter(
      (e) => e !== d && !e.hasAttribute("inert"),
    );
    page.style.overflow = "hidden";
    below.forEach((e) => e.setAttribute("inert", ""));
    d.focus();
    return () => {
      page.style.overflow = before;
      below.forEach((e) => e.removeAttribute("inert"));
    };
  }, []);
  return (
    <div
      ref={box}
      role="dialog"
      tabIndex={-1}
      aria-label={work?.title ?? "작품 소개"}
      onKeyDown={(e) => {
        // A dialog opened inside this one closes by itself first.
        if (e.key === "Escape" && !e.currentTarget.querySelector("dialog"))
          close();
      }}
      className="fixed inset-0 z-10 overflow-hidden bg-[#0A080E] text-white outline-none!"
    >
      {work && intro.data ? (
        <Leaves
          work={work}
          intro={intro.data}
          close={close}
          put={(w) => list.put({ works: [{ ...work, ...w }] })}
        />
      ) : (
        <>
          <div className="absolute right-4 top-3">
            <Round icon="x" label="닫기" onClick={close} />
          </div>
          {list.data && !work ? (
            <State>지금은 볼 수 없는 작품이에요.</State>
          ) : (
            <State
              error={list.error ?? intro.error}
              retry={() => {
                list.reload();
                intro.reload();
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
