"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Place, World } from "../../../../lib/realm";
import { Coin } from "../../../coin";
import { Flip, useFlip } from "../../../flip";
import { PlateLink } from "../../../mood";
import { Icon, Pic } from "../../../studio/ui";
import { State } from "../../cards";
import { useReader } from "../../frame";
import { Buy } from "./buy";
import { seen } from "./seen";
import { useWorld } from "./use";

const Facts = ({ list }: { list: [string, string][] }) => (
  <dl className="mx-auto mb-4 mt-3 flex max-w-[300px] divide-x divide-white/15">
    {list.map(([label, value]) => (
      <div key={label} className="flex-1">
        <dt className="text-[13px] text-[#CBC4D2]">{label}</dt>
        <dd className="text-[17px] font-bold">{value}</dd>
      </div>
    ))}
  </dl>
);
// One page of the world on the whole screen. A closed one gets its colours
// back from the bottom up, a little with every turn.
function Card({
  id,
  place,
  world,
  onBuy,
}: {
  id: string;
  place: Place;
  world: World;
  onBuy: () => void;
}) {
  const { turns, story } = world;
  const left = place.opensAt - turns;
  const [fresh] = useState(
    () => place.opensAt > 0 && !seen(id).includes(place.id),
  );
  // The line stays clear of the title above and of the words below.
  const line = place.open ? 0 : 88 - 74 * (turns / place.opensAt);
  return (
    <div
      className="relative h-full overflow-hidden bg-[#0D0A11]"
      style={{ "--line": line + "%" } as React.CSSProperties}
    >
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[calc(100%-var(--dock)-142px)]"
      >
        <Pic
          id={place.picture}
          alt=""
          position="50% 50%"
          className="absolute! inset-0 bg-[#15121b]! text-transparent! brightness-[.36] grayscale"
        />
        <Pic
          id={place.picture}
          alt=""
          position="50% 50%"
          className="shut-lit absolute! inset-0 bg-transparent! text-transparent!"
        />
        {!place.open && <span className="shut-line absolute inset-x-0" />}
        <span className="absolute inset-x-0 -bottom-px h-[38%] bg-[linear-gradient(to_bottom,transparent,#0D0A11_84%)]" />
      </div>
      <div className="absolute inset-x-5 bottom-[calc(var(--dock)+4px)] text-center">
        <h2 className="truncate text-[26px] font-extrabold leading-[1.3] tracking-[-.5px]">
          {place.name}
        </h2>
        <p className="mt-0.5 truncate text-[16px] text-[#E9E4EE]">
          {!place.open ? (
            <>
              <b className="text-[#FF8FBD]">{left}턴</b> 더 이야기하면 열려요
            </>
          ) : fresh ? (
            "새로 열렸어요"
          ) : (
            place.note || "언제든 들어갈 수 있어요"
          )}
        </p>
        <Facts
          list={
            place.open
              ? [
                  ["이야기", story.round + "회차"],
                  story.day
                    ? ["날짜", "DAY " + story.day]
                    : ["대화", turns + "턴"],
                ]
              : [
                  ["지금", turns + "턴"],
                  ["열리는 때", place.opensAt + "턴"],
                ]
          }
        />
        <div className="flex gap-2.5">
          {place.open ? (
            <PlateLink href={"/world/" + id + "/" + place.id}>
              들어가기
            </PlateLink>
          ) : (
            <>
              <button
                type="button"
                onClick={onBuy}
                className="mood-glass flex h-14 shrink-0 flex-col items-center justify-center rounded-[18px] px-4 leading-[1.35]"
              >
                <span className="text-[13px] text-[#E9E4EE]">바로 열기</span>
                <b className="flex items-center gap-1 text-[16px]">
                  <Coin kind="flare" size={17} />
                  {place.price.toLocaleString("ko")}
                </b>
              </button>
              <PlateLink href={"/play/" + id}>이어서 대화하기</PlateLink>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
export function Home({ id }: { id: string }) {
  const { world, error, reload } = useWorld(id);
  const { reloadLibrary } = useReader();
  const flip = useFlip();
  const [buy, setBuy] = useState<Place | null>(null);
  const places = world?.places;
  const began = useRef(false);
  const { box } = flip;
  useEffect(() => {
    // Coming back from a page lands on its card.
    if (!places || began.current) return;
    began.current = true;
    const i = places.findIndex((p) => "#" + p.id === location.hash);
    if (i > 0 && box.current)
      box.current.scrollLeft = i * box.current.clientWidth;
  }, [places, box]);
  if (!world || !places) return <State error={error} retry={reload} />;
  return (
    <div className="absolute inset-0 h-(--tall) overflow-hidden bg-[#0D0A11] text-white">
      {places.length ? (
        <Flip flip={flip} label="월드" className="h-full">
          {places.map((p) => (
            <Card
              // Opening one early plays its light again.
              key={p.id + p.open}
              id={id}
              place={p}
              world={world}
              onBuy={() => setBuy(p)}
            />
          ))}
        </Flip>
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-4 px-8 text-center">
          <Icon name="planet" size={44} />
          <p className="text-[18px] font-bold">월드를 준비하고 있어요</p>
          <Link
            href={"/play/" + id}
            className="flex h-11 items-center rounded-full border border-white/20 px-5 font-semibold"
          >
            이어서 대화하기
          </Link>
        </div>
      )}
      <header className="absolute inset-x-0 top-0 flex h-16 items-center gap-1 bg-[linear-gradient(to_bottom,rgb(13_10_17/.92)_20%,transparent)] px-2">
        <Link
          href="/world"
          aria-label="월드 목록으로"
          className="flex h-11 w-11 shrink-0 items-center justify-center"
        >
          <Icon name="left" size={24} />
        </Link>
        <h1 className="truncate pr-4 text-[17px] font-bold">
          {world.story.title}
        </h1>
      </header>
      {places.length > 1 && (
        <div className="absolute inset-x-0 bottom-[calc(var(--dock)+190px)] flex justify-center">
          {places.map((p, i) => (
            <button
              key={p.id}
              type="button"
              aria-label={p.name + " 보기"}
              aria-current={i === flip.at || undefined}
              onClick={() => flip.go(i)}
              className="flex h-8 min-w-6 items-center justify-center px-[3px]"
            >
              <span
                className={
                  "h-1.5 rounded-full transition-[width] motion-reduce:transition-none " +
                  (i === flip.at ? "w-5 bg-[#FFFBFD]" : "w-1.5 bg-[#FFFBFD]/45")
                }
              />
            </button>
          ))}
        </div>
      )}
      {buy && (
        <Buy
          id={id}
          place={buy}
          world={world}
          onClose={() => setBuy(null)}
          onDone={() => {
            setBuy(null);
            reload();
            reloadLibrary();
          }}
        />
      )}
    </div>
  );
}
