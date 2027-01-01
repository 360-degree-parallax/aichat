"use client";
import Link from "next/link";
import { Pic } from "../studio/ui";
import type { Play } from "./frame";
// Tall portraits side by side, each with the last thing that person said.
export function Faces({
  people,
  className = "",
}: {
  people: Play[];
  className?: string;
}) {
  return (
    <div className={"flex gap-px bg-white " + className}>
      {people.map((s) => (
        <Link
          key={s.id}
          href={"/play/" + s.id}
          className="relative min-w-0 max-w-[520px] flex-1 overflow-hidden bg-[#18181B] text-white outline-offset-[-3px]! focus-visible:outline-white!"
        >
          <Pic
            id={s.last!.portrait}
            alt=""
            position="50% 15%"
            className="absolute! inset-0 h-full w-full bg-[#3F3F46]!"
          />
          <span className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(10,8,14,0)_45%,rgba(10,8,14,.92)_85%)]" />
          <span className="absolute inset-x-2.5 bottom-3 lg:inset-x-4 lg:bottom-5">
            <b className="block truncate text-[16px] lg:text-[20px]">
              {s.last!.speaker}
            </b>
            <span className="line-clamp-2 text-[12px] leading-[1.45] lg:text-[13px]">
              {s.last!.text}
            </span>
          </span>
        </Link>
      ))}
    </div>
  );
}
