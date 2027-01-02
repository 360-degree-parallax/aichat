"use client";
import Link from "next/link";
import { useState } from "react";
import { Flip, useFlip } from "../../../../flip";
import { Pic } from "../../../../studio/ui";
import { State } from "../../../cards";
import { byNews, last } from "../door";
import { Dots, New, tint, Top, useSns } from "../social";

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
                  <span className="sns-drift absolute inset-x-0 top-0 h-[calc(100%-var(--dock)+20px)]">
                    <Pic
                      id={t.picture}
                      alt=""
                      position="45% 0%"
                      className="absolute! inset-0 bg-[#15121b]!"
                    />
                  </span>
                  <span className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_38%,rgb(18_12_28/.84)_70%,#120C1C_86%)]" />
                  <span
                    className="sns-rise absolute inset-x-0 bottom-[calc(var(--dock)+14px)] border-b-[3px] pb-4 pl-[18px] pr-3"
                    style={{ borderColor: t.color }}
                  >
                    <span
                      className={
                        "block w-fit rounded-[5px] px-3 py-2 text-[16px] leading-[1.45] " +
                        (t.notes.at(-1)!.seen
                          ? "text-[#E4DDEA]"
                          : "font-semibold")
                      }
                      style={{ background: tint(t.color) }}
                    >
                      <span className="line-clamp-3 break-keep">{last(t)}</span>
                    </span>
                    <span className="mt-3 flex items-center gap-2">
                      <b
                        className="truncate text-[27px] font-extrabold leading-[1.25] tracking-[-.5px]"
                        style={{ color: t.color }}
                      >
                        {t.short}
                      </b>
                      <New n={t.notes.filter((n) => !n.seen).length} />
                    </span>
                    <span className="mt-0.5 block h-[21px] truncate text-[14px] leading-[21px] text-[#CFC6D8]">
                      {t.bond}
                    </span>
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
