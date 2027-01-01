"use client";
import Link from "next/link";
import { ink, type Page, type World } from "../../../../lib/realm";
import { usePages } from "../../../flip";
import { PlateLink } from "../../../mood";
import { Realm } from "../../../realm";
import { Icon } from "../../../studio/ui";
import { State } from "../../cards";
import { useWorld } from "./use";

const Back = ({ title }: { title: string }) => (
  <header className="flex h-14 items-center gap-1 px-2">
    <Link
      href="/world"
      aria-label="월드 목록으로"
      className="flex h-11 w-11 shrink-0 items-center justify-center"
    >
      <Icon name="left" size={24} />
    </Link>
    <h1 className="truncate pr-4 text-[18px] font-extrabold">{title}</h1>
  </header>
);
// A door shows the page behind it as it stands now.
function Door({
  page,
  world,
  href,
  big,
}: {
  page: Page;
  world: World;
  href: string;
  big?: boolean;
}) {
  const scale = big ? 0.86 : 0.5;
  return (
    <div
      className={
        "relative overflow-hidden rounded-[20px] border border-white/15 bg-[#1A1620] " +
        (big ? "col-span-2" : "")
      }
    >
      <div
        className={"overflow-hidden " + (big ? "h-[172px]" : "h-[134px]")}
        style={{ background: page.color }}
      >
        <div
          className="pointer-events-none origin-top-left"
          style={{
            scale: String(scale),
            width: 100 / scale + "%",
            // As tall as a phone, so a page lays itself out as it really is.
            height: 640,
          }}
        >
          <Realm
            still
            title={page.name}
            code={page.code}
            data={page.data}
            story={world.story}
            images={world.images}
          />
        </div>
      </div>
      <div className="flex items-center gap-3 px-3.5 py-3">
        {big && (
          <span
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[13px]"
            style={{ background: page.color, color: ink(page.color) }}
          >
            <Icon name={page.icon} size={22} />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[15px]">{page.name}</b>
          <span className="block truncate text-[12px] text-white/60">
            {page.note || "들어가 보기"}
          </span>
        </span>
        {big && <Icon name="right" size={18} />}
      </div>
      <Link
        href={href}
        aria-label={page.name + " 들어가기"}
        className="absolute inset-0 rounded-[20px] outline-offset-[-3px]!"
      />
    </div>
  );
}
export function Home({ id }: { id: string }) {
  const { world, error, reload } = useWorld(id);
  const pages = usePages(world?.pages ?? [], 5);
  if (!world) return <State error={error} retry={reload} />;
  const { story, turns, opensAt } = world;
  if (!world.pages.length) {
    const left = opensAt - turns;
    return (
      <>
        <Back title={story.title} />
        <div className="flex min-h-[calc(var(--tall)-200px)] flex-col items-center justify-center px-8 text-center">
          <span className="text-white/85">
            <Icon name={left > 0 ? "lock" : "planet"} size={42} />
          </span>
          <p className="mt-4 text-balance text-[21px] font-extrabold">
            {left > 0
              ? left + "턴 더 이야기하면 열려요"
              : "월드를 준비하고 있어요"}
          </p>
          {left > 0 && (
            <>
              <span className="mt-5 block h-2 w-full max-w-[260px] overflow-hidden rounded-full bg-white/15">
                <span
                  className="block h-full rounded-full bg-(image:--fever)"
                  style={{ width: (turns / opensAt) * 100 + "%" }}
                />
              </span>
              <p className="mt-2 text-[14px] text-white/65">
                {turns} / {opensAt}턴
              </p>
            </>
          )}
          <div className="mt-8 w-full max-w-[300px]">
            <PlateLink href={"/play/" + id}>이어서 대화하기</PlateLink>
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      <Back title={story.title} />
      <div className="px-5 pb-4">
        <p className="mb-4 flex items-center justify-between text-[14px] text-white/65">
          <span>
            {story.round}회차{story.day ? " · DAY " + story.day : ""} ·{" "}
            {story.player}의 세계
          </span>
          {pages.controls}
        </p>
        <div className="grid grid-cols-2 gap-3">
          {pages.shown.map((p, i) => (
            <Door
              key={p.id}
              big={
                !i ||
                (i === pages.shown.length - 1 && !(pages.shown.length % 2))
              }
              page={p}
              world={world}
              href={"/world/" + id + "/" + p.id}
            />
          ))}
        </div>
      </div>
    </>
  );
}
