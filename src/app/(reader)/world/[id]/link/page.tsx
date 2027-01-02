"use client";
import Link from "next/link";
import { useState } from "react";
import { Flip, useFlip } from "../../../../flip";
import { Pic } from "../../../../studio/ui";
import { State } from "../../../cards";
import { byNews, last } from "../door";
import { Dots, New, Top, useSns } from "../social";

// Two people to a screen, each a tall half.
export default function People() {
  const { id, sns } = useSns();
  const flip = useFlip();
  // The order holds while the reader is here.
  const [order] = useState(() => (sns ? byNews(sns).map((t) => t.name) : []));
  if (!sns) return <State>지금은 들어갈 수 없는 곳이에요.</State>;
  const list = order.flatMap((n) => sns.link.find((t) => t.name === n) ?? []);
  const pairs = Array.from({ length: Math.ceil(list.length / 2) }, (_, i) =>
    list.slice(i * 2, i * 2 + 2),
  );
  return (
    <div className="absolute inset-0 h-(--tall) overflow-hidden bg-[#120C1C] text-white">
      {pairs.length ? (
        <Flip flip={flip} label="연락한 사람들" className="h-full">
          {pairs.map((pair) => (
            <div key={pair[0].name} className="flex h-full gap-[3px]">
              {pair.map((t) => (
                <Link
                  key={t.name}
                  href={"/world/" + id + "/link/" + encodeURIComponent(t.name)}
                  className="relative min-w-0 flex-1 overflow-hidden"
                >
                  <span className="absolute inset-x-0 top-0 h-[calc(100%-var(--dock)-144px)]">
                    <Pic
                      id={t.picture}
                      alt=""
                      position="45% 0%"
                      className="absolute! inset-0 bg-[#15121b]!"
                    />
                    <span className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_60%,#120C1C)]" />
                  </span>
                  <span
                    className="absolute inset-x-0 bottom-[calc(var(--dock)+14px)] h-[154px] border-b-[3px] pl-[18px] pr-2.5"
                    style={{ borderColor: t.color }}
                  >
                    <span className="flex items-center gap-2">
                      <b
                        className="truncate text-[24px] font-extrabold tracking-[-.5px]"
                        style={{ color: t.color }}
                      >
                        {t.short}
                      </b>
                      <New n={t.notes.filter((n) => !n.seen).length} />
                    </span>
                    <span
                      className={
                        "mt-1.5 line-clamp-2 break-keep text-[16px] leading-[1.5] " +
                        (t.notes.at(-1)!.seen
                          ? "text-[#E4DDEA]"
                          : "font-semibold")
                      }
                    >
                      {last(t)}
                    </span>
                    {t.bond && (
                      <span className="mt-1.5 block truncate text-[14px] text-[#BDB4C6]">
                        {t.bond}
                      </span>
                    )}
                  </span>
                </Link>
              ))}
            </div>
          ))}
        </Flip>
      ) : (
        <p className="flex h-full items-center justify-center text-balance break-keep px-10 text-center text-[17px] leading-[1.6]">
          이야기에서 만난 사람부터 연락이 와요.
        </p>
      )}
      <Dots n={pairs.length} at={flip.at} />
      <Top back={"/world/" + id} label="LINK와 PULSE 고르기로" title="LINK">
        <span className="text-[15px] font-semibold text-white/85">
          {list.length} / {sns.people}명
        </span>
      </Top>
    </div>
  );
}
