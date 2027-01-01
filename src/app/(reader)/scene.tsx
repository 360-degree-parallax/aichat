"use client";
import { Pic } from "../studio/ui";
import type { Play } from "./frame";
export const said = (s: Play) =>
  s.last?.speaker ? "“" + s.last.text + "”" : (s.last?.text ?? s.start);
// Where a talk stopped: the place, and whoever spoke last in front of it.
export function Scene({ talk, side }: { talk: Play; side?: boolean }) {
  const person = talk.last?.portrait;
  return (
    <span aria-hidden className="absolute inset-0 overflow-hidden bg-[#211f26]">
      <Pic
        id={talk.last?.background ?? talk.cover}
        alt=""
        position="50% 30%"
        className={
          "absolute! inset-0 h-full w-full bg-[#211f26]! brightness-75 " +
          // Without a place, the cover stands in. It often has a face on it.
          (person && !talk.last?.background ? "scale-125 blur-xl" : "")
        }
      />
      {person && (
        <Pic
          id={person}
          alt=""
          position="50% 0%"
          className={
            "absolute! inset-y-0 right-0 h-full bg-transparent! " +
            (side
              ? "w-[64%] [mask-image:linear-gradient(to_right,transparent,#000_45%)]"
              : "w-full")
          }
        />
      )}
      <span
        className={
          "absolute inset-0 " +
          (side
            ? "bg-[linear-gradient(to_right,rgb(10_8_14/.94)_22%,rgb(10_8_14/.5)_58%,transparent)]"
            : "bg-[linear-gradient(to_bottom,transparent_42%,rgb(10_8_14/.94)_94%)]")
        }
      />
    </span>
  );
}
