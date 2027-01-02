"use client";
import Link from "next/link";
import { useState } from "react";
import type { Sns, Talk } from "../../../../lib/sns";
import { Flip, useFlip } from "../../../flip";
import { Pic } from "../../../studio/ui";
import { Home } from "./home";
import { Dots, New, Steps, tint, Top, useSns } from "./social";

const byNews = (sns: Sns) =>
  [...sns.link].sort(
    (a, b) =>
      Number(b.notes.some((n) => !n.seen)) -
      Number(a.notes.some((n) => !n.seen)),
  );
// The last thing said in a talk, by whoever said it.
const last = (t: Talk) => {
  const n = t.notes.at(-1)!;
  return n.seen ? (n.talk.at(-1)?.lines.at(-1) ?? n.lines.at(-1)!) : n.lines[0];
};
const shape = {
  // Alone on the page, or one of two parted by a slanted line.
  whole: "inset-y-0",
  high: "top-0 h-[calc(50%+20px)] [clip-path:polygon(0_0,100%_0,100%_calc(100%-40px),0_100%)]",
  low: "bottom-0 top-[calc(50%-20px)] [clip-path:polygon(0_40px,100%_0,100%_100%,0_100%)]",
};
function One({ id, t, at }: { id: string; t: Talk; at: keyof typeof shape }) {
  const n = t.notes.filter((n) => !n.seen).length;
  return (
    <Link
      href={"/world/" + id + "/link/" + encodeURIComponent(t.name)}
      className={"absolute inset-x-0 overflow-hidden " + shape[at]}
    >
      <span className="sns-drift absolute inset-0">
        <Pic
          id={t.picture}
          alt=""
          position={at === "low" ? "50% 3%" : "50% 5%"}
          className="absolute! inset-0 bg-[#15121b]!"
        />
      </span>
      <span
        className={
          "absolute inset-0 " +
          (at === "high"
            ? "bg-[linear-gradient(to_bottom,transparent_14%,rgb(18_12_28/.86)_66%,#120C1C_88%)]"
            : "bg-[linear-gradient(to_bottom,transparent_8%,rgb(18_12_28/.84)_46%,#120C1C_72%)]")
        }
      />
      <span
        className={
          "sns-rise absolute inset-x-[22px] [text-shadow:0_1px_3px_#120C1C,0_0_14px_#120C1C] " +
          (at === "high" ? "bottom-[50px]" : "bottom-[calc(var(--dock)+28px)]")
        }
      >
        <span className="flex items-center gap-2.5">
          <b
            className="truncate text-[36px] font-extrabold leading-[1.2] tracking-[-.5px]"
            style={{ color: t.color }}
          >
            {t.short}
          </b>
          <New n={n} />
        </span>
        {t.bond && (
          <span className="mt-1 flex items-center gap-3 text-[15px] text-[#E4DDEA]">
            <span className="truncate">{t.bond}</span>
            <Steps t={t} />
          </span>
        )}
        <span
          className={
            "mt-3 block w-fit max-w-full truncate rounded-[16px] rounded-tl-[5px] px-4 [text-shadow:none] py-2.5 text-[16px] leading-[1.35] " +
            (n ? "font-semibold" : "text-[#E4DDEA]")
          }
          style={{ background: tint(t.color) }}
        >
          {last(t)}
        </span>
      </span>
    </Link>
  );
}
// Everyone who has written, two to a page.
function People({ id, sns }: { id: string; sns: Sns }) {
  const flip = useFlip();
  // The order holds while the reader is here.
  const [order] = useState(() => byNews(sns).map((t) => t.name));
  const list = order.flatMap((n) => sns.link.find((t) => t.name === n) ?? []);
  const pairs = Array.from({ length: Math.ceil(list.length / 2) }, (_, i) =>
    list.slice(i * 2, i * 2 + 2),
  );
  const now = pairs[Math.min(flip.at, pairs.length - 1)];
  return (
    <div className="absolute inset-0 h-(--tall) overflow-hidden bg-[#120C1C] text-white">
      {pairs.length ? (
        <Flip flip={flip} label="연락한 사람들" className="h-full">
          {pairs.map(([a, b]) => (
            <div key={a.name} className="relative h-full overflow-hidden">
              <One id={id} t={a} at={b ? "high" : "whole"} />
              {b && (
                <>
                  <One id={id} t={b} at="low" />
                  {/* The line runs from one's colour to the other's. */}
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 top-[calc(50%-20px)] h-10"
                    style={{
                      filter: "drop-shadow(0 0 7px " + a.color + ")",
                    }}
                  >
                    <span
                      className="absolute inset-0 [clip-path:polygon(0_calc(100%-2px),100%_-2px,100%_2px,0_calc(100%+2px))]"
                      style={{
                        background: `linear-gradient(90deg,${a.color},${b.color})`,
                      }}
                    />
                  </span>
                </>
              )}
            </div>
          ))}
        </Flip>
      ) : (
        <p className="flex h-full items-center justify-center text-balance break-keep px-10 text-center text-[17px] leading-[1.6]">
          이야기를 이어가면 처음 만난 사람부터 바로 연락이 와요.
        </p>
      )}
      {now && <Dots n={pairs.length} at={flip.at} colors={now} />}
      <Top back="/world" label="이야기 고르기로" title="링크">
        <span className="text-[15px] font-semibold text-white/85">
          {list.length} / {sns.people}명
        </span>
      </Top>
    </div>
  );
}
export function Door({ id }: { id: string }) {
  const { sns } = useSns();
  return sns ? <People id={id} sns={sns} /> : <Home id={id} />;
}
