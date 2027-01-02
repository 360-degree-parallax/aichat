"use client";
import { useState } from "react";
import { updates } from "../../lib/updates";
import { usePages } from "../flip";
import { Dialog, Icon } from "../studio/ui";

// One thin line on top of the alerts. It opens what changed, one update at a time.
export function Updates({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const pages = usePages(updates, 1);
  const last = updates[0];
  const now = pages.shown[0];
  if (!last) return null;
  return (
    <>
      <button
        type="button"
        className={
          "mood-glass flex h-11 items-center gap-2.5 rounded-full pl-4 pr-3 text-left text-[13px] text-white " +
          className
        }
        onClick={() => {
          pages.first();
          setOpen(true);
        }}
      >
        <b className="shrink-0 text-[#FFB3D1]">업데이트</b>
        <span className="min-w-0 flex-1 truncate">{last.title}</span>
        <Icon name="right" size={14} />
      </button>
      {open && (
        <Dialog title="업데이트" onClose={() => setOpen(false)}>
          <article className="min-h-[200px]">
            <time dateTime={now.date} className="text-[13px] text-[#71717A]">
              {now.date.replaceAll("-", ".")}
            </time>
            <h3 className="mt-1 text-[20px] font-bold leading-[1.4]">
              {now.title}
            </h3>
            <ul className="mt-4 flex flex-col gap-2.5 text-[15px] leading-[1.6]">
              {now.lines.map((l) => (
                <li key={l} className="flex gap-2.5">
                  <span
                    aria-hidden
                    className="mt-[10px] h-1 w-1 shrink-0 rounded-full bg-[#DC397D]"
                  />
                  {l}
                </li>
              ))}
            </ul>
          </article>
          {pages.controls}
        </Dialog>
      )}
    </>
  );
}
