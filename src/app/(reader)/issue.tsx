"use client";
import { FeverBrand } from "../fever";
import { toneOf } from "../../lib/tone";
import { Flip, Step, useFlip } from "../flip";
import { Cover, PlateLink } from "../mood";
import type { Work } from "./cards";
import { useReader } from "./frame";
import { Updates } from "./updates";

// A small catalog: one person fills the screen, and a swipe brings the next.
export function Issue({ works }: { works: Work[] }) {
  const flip = useFlip();
  const { library } = useReader();
  return (
    <div className="relative -mb-24 h-(--tall) [--lead:104px] min-h-[480px] overflow-hidden bg-[#0A080E] text-white">
      <Flip
        flip={flip}
        label="지금 만날 수 있는 사람"
        className="absolute inset-0"
      >
        {works.map((w) => {
          const mine = library?.sessions.find((s) => s.work_id === w.id);
          const name = w.lead.name ?? w.title;
          const spoken = mine?.last?.speaker ? mine.last.text : "";
          return (
            <Cover
              key={w.id}
              nav
              tone={toneOf(w.id, w.tone)}
              image={w.cover}
              over={name}
              title={w.title}
              work={w}
              text={spoken ? "“" + spoken + "”" : w.intro || w.lead.line}
              href={"/works/" + w.id}
            >
              <PlateLink href={"/works/" + w.id}>
                {mine || w.posters?.length
                  ? "이야기 보러 가기"
                  : "지금 " + name.split(" ")[0] + " 만나기"}
              </PlateLink>
            </Cover>
          );
        })}
      </Flip>
      <div className="pointer-events-none absolute inset-x-0 top-0 flex h-14 items-center justify-between pl-5 pr-1">
        <h1 className="text-[20px] font-extrabold tracking-[.5px]">
          <FeverBrand />
        </h1>
        <Step flip={flip} count={works.length} />
      </div>
      <Updates className="absolute inset-x-4 top-14" />
    </div>
  );
}
