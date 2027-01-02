"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { catalog, publicModel } from "../../../../lib/models";
import { ModelIcon } from "../../../model-icon";
import { Coin, Price } from "../../../coin";
import { Drop } from "../../../drop";
import { useLoad } from "../../../session";
import { Icon, type Shape } from "../../../studio/ui";
import { Image, show, type Chat, type Meter } from "../../../talk";

export type Page = "menu" | "past" | "media" | "history" | "model" | "settings";
const row =
  "flex h-[46px] w-full shrink-0 items-center gap-3.5 px-5 text-left text-[15px] font-semibold disabled:opacity-40";
function Row({
  icon,
  text,
  side,
  href,
  ...rest
}: {
  icon: Shape;
  text: string;
  side?: ReactNode;
  href?: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const inside = (
    <>
      <Icon name={icon} size={20} />
      <span className="shrink-0">{text}</span>
      <span className="ml-auto min-w-0 truncate text-[13px] font-normal text-[#C9BFD0]">
        {side}
      </span>
      <span className="text-white/45">
        <Icon name="right" size={15} />
      </span>
    </>
  );
  return href ? (
    <Link href={href} className={row}>
      {inside}
    </Link>
  ) : (
    <button type="button" className={row} {...rest}>
      {inside}
    </button>
  );
}
export function Menu({
  id,
  chat,
  leaves,
  at,
  go,
  open,
  onClose,
  media,
  busy,
  onAgain,
  onBack,
}: {
  id: string;
  chat: Chat;
  leaves: unknown[];
  at: number;
  go: (leaf: number) => void;
  open: (page: Page) => void;
  onClose: () => void;
  media: number;
  busy: boolean;
  onAgain: () => void;
  onBack: () => void;
}) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => box.current?.focus(), []);
  const router = useRouter();
  const [drop, setDrop] = useState(false);
  const wallet = useLoad<{ ember: number; flare: number }>("wallet").data;
  const { opening } = chat.room;
  const turns = chat.reader.turns.length;
  return (
    <>
      <button
        type="button"
        aria-label="메뉴 닫기"
        className="st-fade absolute inset-0 z-20 cursor-default! bg-black/45"
        onClick={onClose}
      />
      <section
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="메뉴"
        className="mood-drawer st-strip absolute inset-y-0 right-0 z-20 flex w-[78%] max-w-[330px] flex-col overflow-y-auto pb-[calc(var(--dock)+4px)] outline-none!"
      >
        <header className="px-5 pb-3 pt-6">
          <h2 className="truncate text-[17px] font-bold">{chat.room.title}</h2>
          <p className="mt-0.5 truncate text-[12px] text-[#C9BFD0]">
            {chat.progress?.ended ? "끝난 이야기" : "진행 중"} ·{" "}
            {opening.scenario.title}
          </p>
        </header>
        <Row icon="user" text="수첩" href={"/book/" + id} />
        <Row icon="flag" text="소식" href={"/news/" + id} />
        <Row icon="planet" text="월드" href={"/world/" + id} />
        <Row
          icon="image"
          text="미디어"
          side={media}
          onClick={() => open("media")}
        />
        <Row icon="clock" text="상태 기록" onClick={() => open("history")} />
        <Row icon="text" text="지난 대화" onClick={() => open("past")} />
        <Row
          icon="ai"
          text="대화 모델"
          side={chat.prices.find((p) => p.id === chat.model)?.name}
          onClick={() => open("model")}
        />
        <Row
          icon="star"
          text="지갑"
          side={
            wallet && (
              <span className="flex items-center gap-1">
                <Coin kind="ember" size={15} />
                {wallet.ember.toLocaleString("ko")}
                <span className="w-1" />
                <Coin kind="flare" size={15} />
                {wallet.flare.toLocaleString("ko")}
              </span>
            )
          }
          href="/me"
        />
        <Row icon="tune" text="플레이 설정" onClick={() => open("settings")} />
        <div className="mx-5 my-2 border-t border-white/10" />
        <Row
          icon="pen"
          text="대답 다시 쓰기"
          side={
            chat.regeneratePrice ? (
              <Price n={chat.regeneratePrice} />
            ) : undefined
          }
          disabled={!turns || busy || chat.regeneratePrice === null}
          onClick={onAgain}
        />
        <Row
          icon="undo"
          text="마지막 말 되돌리기"
          disabled={!turns || busy}
          onClick={onBack}
        />
        <Row icon="info" text="작품 소개" href={"/works/" + opening.workId} />
        <Row
          icon="trash"
          text="이 이야기 지우기"
          disabled={busy}
          onClick={() => setDrop(true)}
        />
        <div className="px-5 pt-4">
          <p className="text-[13px] text-[#C9BFD0]">
            <b className="text-white">{at + 1}</b> / {leaves.length}
          </p>
          <div className="mt-1 flex items-center gap-3">
            <button
              type="button"
              onClick={() => go(0)}
              className="h-9 shrink-0 rounded-full bg-white/10 px-3 text-[12px] font-semibold"
            >
              처음으로
            </button>
            <input
              type="range"
              aria-label="읽는 위치"
              aria-valuetext={at + 1 + "번째 줄"}
              min={0}
              max={leaves.length - 1}
              value={at}
              onChange={(e) => go(Number(e.target.value))}
              className="mood-ruler h-9 min-w-0 flex-1"
            />
          </div>
        </div>
        <Link
          href="/talks"
          className="mx-auto mt-auto flex min-h-11 items-center px-5 pt-2 text-[13px] text-[#C9BFD0]"
        >
          이야기 나가기
        </Link>
      </section>
      {drop && (
        <Drop
          id={id}
          title="이 이야기를 지울까요?"
          turns={turns}
          onClose={() => setDrop(false)}
          onDone={() => router.replace("/talks")}
        />
      )}
    </>
  );
}
const empty = "py-16 text-center text-[14px] text-[#C9BFD0]";
export function Media({
  list,
  go,
}: {
  list: [id: string, at: number][];
  go: (at: number) => void;
}) {
  const [big, setBig] = useState<number | null>(null);
  if (!list.length)
    return <p className={empty}>이야기에서 만난 그림이 여기에 모여요.</p>;
  const now = big === null ? null : list[big];
  return now ? (
    <div className="flex flex-col gap-4">
      <button type="button" aria-label="목록으로" onClick={() => setBig(null)}>
        <Image
          id={now[0]}
          alt={big! + 1 + "번째 그림"}
          className="max-h-[calc(var(--tall)-260px)] w-full rounded-2xl object-contain"
        />
      </button>
      <button
        type="button"
        onClick={() => go(now[1])}
        className="h-[52px] rounded-2xl bg-white/[.12] font-semibold"
      >
        이 장면으로 가기
      </button>
    </div>
  ) : (
    <ul className="grid grid-cols-3 gap-2">
      {list.map(([id], i) => (
        <li key={id}>
          <button
            type="button"
            aria-label={i + 1 + "번째 그림 크게 보기"}
            onClick={() => setBig(i)}
            className="block aspect-3/4 w-full overflow-hidden rounded-xl bg-white/10"
          >
            <Image id={id} alt="" className="h-full w-full object-cover" />
          </button>
        </li>
      ))}
    </ul>
  );
}
export function History({ play }: { play: Chat["play"] }) {
  const meters = new Map<string, Meter>(play.stats.map((m) => [m.id, m]));
  if (!play.history.length)
    return <p className={empty}>상태값이 바뀌면 여기에 차례로 남아요.</p>;
  return (
    <ol className="flex flex-col gap-2.5">
      {[...play.history].reverse().map(({ turn, moves }) => (
        <li
          key={turn}
          className="rounded-2xl border border-white/10 bg-white/[.06] px-4 py-3"
        >
          <p className="mb-1 text-[12px] text-[#C9BFD0]">{turn}번째 대화</p>
          {moves.map((c) => {
            const m = meters.get(c.id)!;
            const by =
              m.type === "number" ? Number(c.to) - Number(c.from ?? 0) : null;
            return (
              <div key={c.id} className="flex items-center gap-2 py-1">
                <span className="mr-auto text-[15px] font-semibold">
                  {m.name}
                </span>
                <span className="text-[13px] text-[#C9BFD0]">
                  {show(m, c.from)} → {show(m, c.to)}
                </span>
                {by !== null && (
                  <b
                    className={
                      "w-14 text-right text-[17px] " +
                      (by > 0 ? "text-[var(--high)]" : "text-[#A9B7C4]")
                    }
                  >
                    {(by > 0 ? "+" : "−") + Math.abs(by).toLocaleString("ko")}
                  </b>
                )}
              </div>
            );
          })}
        </li>
      ))}
    </ol>
  );
}
export function Models({
  chat,
  pick,
}: {
  chat: Chat;
  pick: (id: string) => void;
}) {
  return (
    <div role="group" aria-label="AI 모델" className="flex flex-col gap-2.5">
      {chat.prices
        .toSorted((a, b) => a.price - b.price)
        .map((p) => {
          const on = p.id === chat.model;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              onClick={() => pick(p.id)}
              className={
                "flex min-h-[64px] items-center gap-3 rounded-2xl border px-4 py-3 text-left " +
                (on
                  ? "border-[var(--high)] bg-white/[.12]"
                  : "border-white/10 bg-white/[.06]")
              }
            >
              <ModelIcon id={p.id} name={p.name} />
              <span className="flex-1">
                <b className="block text-[16px] font-semibold">{p.name}</b>
                {catalog[publicModel(p.id)].note && (
                  <span className="mt-0.5 block text-pretty break-keep text-[13px] leading-[1.45] text-[#C9BFD0]">
                    {catalog[publicModel(p.id)].note}
                  </span>
                )}
              </span>
              <span className="text-[13px] text-[#C9BFD0]">
                {p.price ? <Price n={p.price} /> : "무료"}
              </span>
              <span className={on ? "text-[var(--high)]" : "invisible"}>
                <Icon name="check" size={20} />
              </span>
            </button>
          );
        })}
      <p className="px-1 text-[13px] text-[#C9BFD0]">다음 답부터 적용돼요.</p>
    </div>
  );
}
