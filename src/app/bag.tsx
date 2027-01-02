"use client";
import { useEffect, useId, useRef, useState } from "react";
import type { Agenda } from "./day";
import type { Scenery } from "../lib/scenery";
import { Backdrop, Face } from "./backdrop";
import { Sheet } from "./(full)/play/[id]/options";
import { Icon, type Shape } from "./studio/ui";

export type Bag = NonNullable<Agenda["inventory"]>;
type Deal = NonNullable<Bag["deals"]>[number];
type Good = NonNullable<Bag["goods"]>[number];

const shapes: Record<string, Shape> = {
  회복약: "flask",
  "공격 도구": "bomb",
  성장약: "gem",
  무기: "sword",
  방패: "shield",
  갑옷: "armor",
  투구: "helmet",
  장신구: "ring",
  선물: "gift",
  "중요한 물건": "key",
};
// The same steps the story is told, so words and number never disagree.
const liked = (n: number) =>
  n >= 5
    ? "아주 좋아했어요"
    : n > 0
      ? "좋아했어요"
      : n < 0
        ? "싫어했어요"
        : "덤덤했어요";
const won = (bag: Bag, n: number) =>
  bag.currency + " " + n.toLocaleString("ko");
const Art = ({ kind, big }: { kind?: string; big?: boolean }) => (
  <span
    aria-hidden
    className={
      "bag-art flex shrink-0 items-center justify-center " +
      (big ? "h-[92px] w-[92px] rounded-[26px]" : "h-14 w-14 rounded-[16px]")
    }
  >
    <Icon name={shapes[kind ?? ""] ?? "box"} size={big ? 42 : 26} />
  </span>
);

// What the reader carries, and what the people here sell, under the lines.
export function BagPanel({
  bag,
  art,
  busy,
  onDo,
  onNotes,
  onClose,
}: {
  bag: Bag;
  art?: Scenery;
  busy: boolean;
  onDo: (deal: Deal) => void;
  onNotes: (from: HTMLElement) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLElement>(null);
  const rail = useRef<HTMLUListElement>(null);
  const name = useId();
  const [shop, setShop] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  // The row that is open in a shop, and the present that was asked about once.
  const [open, setOpen] = useState("");
  const [sure, setSure] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  // A receipt is written only when something really changed hands.
  const state = JSON.stringify([bag.balance, bag.items]);
  const waiting = useRef("");
  useEffect(() => {
    if (!waiting.current) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNote(waiting.current);
    waiting.current = "";
  }, [state]);
  const sellers = [...new Set(bag.offers.map((o) => o.actor))];
  const seller = shop && sellers.includes(shop) ? shop : null;
  const good = (id: string): Good | undefined =>
    bag.goods?.find((g) => g.id === id);
  const index = Math.min(at, bag.items.length - 1);
  const held = bag.items[index];
  const deals = (held && bag.deals?.filter((d) => d.item === held.item)) ?? [];
  const run = (d: Deal, said: string) => {
    setNote("");
    setSure("");
    waiting.current = d.free ? said : "";
    onDo(d);
  };
  const turn = (to: string | null) => {
    setShop(to);
    setNote("");
    setSure("");
    setOpen("");
  };
  const show = (i: number) => {
    const el = rail.current?.children[i] as HTMLElement | undefined;
    if (!el) return;
    rail.current!.scrollTo({
      left: el.offsetLeft - (rail.current!.clientWidth - el.clientWidth) / 2,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };
  const row = (
    key: string,
    text: string,
    under: string,
    act: () => void,
    off = false,
    main = false,
    who?: string,
  ) => (
    <button
      key={key}
      type="button"
      disabled={busy || off}
      onClick={act}
      className={
        "mood-choice tall flex items-center justify-between gap-4 font-serif text-[calc(16px*var(--say,1))] " +
        (who ? "faced " : "") +
        (main ? "mood-main" : "disabled:opacity-40")
      }
    >
      <span className="flex min-w-0 items-center gap-3 [overflow-wrap:anywhere]">
        {who && <Face id={art?.people[who]} size={38} />}
        {text}
      </span>
      {under && (
        <span className="shrink-0 font-sans text-[13px] font-normal opacity-90">
          {under}
        </span>
      )}
    </button>
  );
  const offer = (d: Deal, first: boolean) => {
    const price = bag.offers.find(
      (o) => o.actor === d.actor && o.item === d.item,
    );
    if (d.op === "equip")
      return row(
        d.op,
        "착용하기",
        "",
        () => run(d, d.item + " 착용했어요"),
        !d.able,
        first,
      );
    if (d.op === "unequip")
      return row(d.op, "벗기", "", () => run(d, d.item + " 벗었어요"), !d.able);
    if (d.op === "grow")
      return row(d.op, "사용하기", "", () => run(d, ""), !d.able, first);
    if (d.op === "sell")
      return row(
        "sell" + d.actor,
        d.actor + "에게 팔기",
        d.able ? won(bag, price?.sell ?? 0) : "지금은 안 사요",
        () =>
          run(d, d.item + " 팔고 " + won(bag, price?.sell ?? 0) + " 받았어요"),
        !d.able,
        false,
        d.actor,
      );
    if (d.op !== "gift") return null;
    const given = good(d.item)?.given.find((g) => g.actor === d.actor);
    const key = d.item + d.actor;
    const ask = sure === key;
    return row(
      "gift" + d.actor,
      ask ? "그래도 한 번 더 주기" : d.actor + "에게 주기",
      given ? (ask ? "마음은 그대로예요" : liked(given.affinity)) : "",
      () => (given && !ask ? setSure(key) : run(d, "")),
      !d.able,
      first,
      d.actor,
    );
  };
  const tab = (to: string | null, text: string) => (
    <button
      key={text}
      type="button"
      aria-pressed={seller === to}
      onClick={() => turn(to)}
      className={
        "min-h-11 shrink-0 border-b-2 font-serif text-[15px] " +
        (seller === to
          ? "border-(--pink) font-bold text-white"
          : "border-transparent text-white/65")
      }
    >
      {text}
    </button>
  );
  const info = held && good(held.item);
  return (
    <section
      ref={box}
      tabIndex={-1}
      aria-labelledby={name}
      className="mood-rise st-strip relative flex max-h-[86%] shrink-0 flex-col overflow-y-auto outline-none!"
    >
      {seller && art?.people[seller] && (
        <Backdrop
          key={seller}
          id={art.place}
          who={art.people[seller]}
          className="top-0 h-[270px]"
        />
      )}
      <div
        className={
          "relative mt-auto px-6 pb-1 " +
          (seller && art?.people[seller] ? "pt-[168px]" : "pt-4")
        }
      >
        <div className="flex items-end justify-between gap-4">
          <h2
            id={name}
            className="min-w-0 truncate font-serif text-[26px] font-bold leading-[1.3] tracking-[-.02em] [text-shadow:0_2px_14px_rgb(0_0_0/.65)]"
          >
            {seller ?? "가방"}
          </h2>
          <span className="shrink-0 pb-1 text-[13px] tabular-nums text-white/85 [text-shadow:0_1px_8px_#000,0_0_3px_#000]">
            {bag.currency}{" "}
            <b className="text-[16px] text-[#FFE0AD]">
              {bag.balance.toLocaleString("ko")}
            </b>
          </span>
        </div>
        {sellers.length > 0 && (
          <div className="st-strip -mx-6 mt-1 flex gap-5 overflow-x-auto px-6">
            {tab(null, "가방")}
            {sellers.map((s) => tab(s, s + "의 물건"))}
          </div>
        )}
        <p
          role="status"
          className="text-center font-serif text-[14.5px] leading-[1.7] text-[var(--high)] [&:not(:empty)]:py-2"
        >
          {note}
        </p>
        {seller ? (
          <ul className="mt-2">
            {bag.offers
              .filter((o) => o.actor === seller)
              .map((o) => {
                const g = good(o.item);
                const d = bag.deals?.find(
                  (d) =>
                    d.op === "buy" && d.actor === seller && d.item === o.item,
                );
                const poor = bag.balance < o.buy;
                const why = !o.available
                  ? "다 팔렸어요"
                  : poor
                    ? bag.currency + " 부족"
                    : "";
                const on = open === o.item;
                const own = bag.items.find((i) => i.item === o.item)?.count;
                return (
                  <li key={o.item} className="border-t border-white/[.11]">
                    <button
                      type="button"
                      aria-expanded={on}
                      onClick={() => setOpen(on ? "" : o.item)}
                      className="flex min-h-[78px] w-full items-center gap-4 py-2.5 text-left"
                    >
                      <Art kind={g?.kind} />
                      <span className="min-w-0 flex-1">
                        <b className="block font-serif text-[16px] font-semibold leading-[1.4] [overflow-wrap:anywhere]">
                          {o.item}
                        </b>
                        <span className="block text-[13px] leading-[1.5] text-[#FFB3D2]">
                          {[g?.note || g?.kind, own && own + "개 있어요"]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-[14px] tabular-nums text-[#FFE0AD]">
                        {o.buy.toLocaleString("ko")}
                        {why && (
                          <span className="block text-[12px] text-white/65">
                            {why}
                          </span>
                        )}
                      </span>
                    </button>
                    {on && (
                      <div className="mood-rise flex items-end gap-4 pb-3.5 pl-[72px]">
                        <p className="min-w-0 flex-1 font-serif text-[14.5px] leading-[1.65] text-[#EADCEC]">
                          {g?.about}
                        </p>
                        <button
                          type="button"
                          disabled={busy || !d?.able}
                          aria-label={o.item + " 사기"}
                          onClick={() =>
                            d && run(d, o.item + " 가방에 넣었어요")
                          }
                          className="h-11 shrink-0 rounded-full bg-(image:--fever) px-5 text-[15px] font-bold disabled:opacity-40"
                        >
                          사기
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
          </ul>
        ) : held ? (
          <>
            <ul
              ref={rail}
              aria-label="가방 속 물건"
              className="st-strip relative -mx-6 mt-2 flex snap-x snap-mandatory overflow-x-auto px-[calc(50%-70px)]"
              onScroll={(e) => {
                const el = e.currentTarget;
                const i = Math.round(el.scrollLeft / 140);
                if (i === at || i < 0 || i >= bag.items.length) return;
                setAt(i);
                setSure("");
                setNote("");
              }}
            >
              {bag.items.map((x, i) => (
                <li key={x.item} className="w-[140px] shrink-0 snap-center">
                  <button
                    type="button"
                    aria-current={i === index || undefined}
                    onClick={() => show(i)}
                    className={
                      "flex w-full flex-col items-center gap-2 px-1.5 pb-1 pt-2 text-center transition-opacity duration-300 " +
                      (i === index ? "" : "opacity-40")
                    }
                  >
                    <Art kind={good(x.item)?.kind} big />
                    <b className="font-serif text-[16px] font-semibold leading-[1.4] [word-break:keep-all]">
                      {x.item}
                      {x.count > 1 && (
                        <span className="ml-1.5 font-sans text-[13px] font-normal text-[#D6C6D8]">
                          {x.count}개
                        </span>
                      )}
                    </b>
                  </button>
                </li>
              ))}
            </ul>
            <div className="mx-auto flex min-h-[76px] max-w-[300px] flex-col gap-1 text-center">
              <p className="text-[13px] leading-[1.6] text-[#FFB3D2]">
                {[
                  held.equipped && "착용 중",
                  info?.note || info?.kind,
                  (info?.kind === "회복약" || info?.kind === "공격 도구") &&
                    "전투 중에 써요",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {info?.about && (
                <p className="font-serif text-[14.5px] leading-[1.65] text-[#EADCEC] [word-break:keep-all]">
                  {info.about}
                </p>
              )}
            </div>
            <div
              aria-hidden
              className="my-2.5 flex flex-wrap justify-center gap-[7px] empty:hidden"
            >
              {bag.items.length > 1 &&
                bag.items.map((x, i) => (
                  <i
                    key={x.item}
                    className={
                      "h-[5px] rounded-full transition-[width] duration-300 " +
                      (i === index ? "w-4 bg-[#fff]" : "w-[5px] bg-[#fff]/35")
                    }
                  />
                ))}
            </div>
            <div className="flex flex-col">
              {deals
                .toSorted((a, b) => +(b.op === "gift") - +(a.op === "gift"))
                .map((d, i) => offer(d, i === 0 && d.op !== "sell"))}
            </div>
          </>
        ) : (
          <p className="py-8 text-center font-serif text-[15px] text-white/80">
            가방이 비었어요.
          </p>
        )}
        <div className="flex gap-5">
          {bag.goods?.some((g) => g.kind === "선물" || g.given.length) && (
            <button
              type="button"
              className="mood-choice tall font-serif text-[15px]"
              onClick={(e) => onNotes(e.currentTarget)}
            >
              선물 수첩
            </button>
          )}
          <button
            type="button"
            className="mood-choice tall font-serif text-[15px]"
            onClick={onClose}
          >
            이야기로
          </button>
        </div>
      </div>
    </section>
  );
}

// Who was given what, and how they took it. Nothing is told before a present.
export function GiftNotes({
  bag,
  art,
  onClose,
}: {
  bag: Bag;
  art?: Scenery;
  onClose: () => void;
}) {
  const goods = bag.goods ?? [];
  const people = [
    ...new Set([
      ...goods.flatMap((g) => g.given.map((x) => x.actor)),
      ...(bag.deals ?? []).flatMap((d) =>
        d.op === "gift" && d.actor ? [d.actor] : [],
      ),
    ]),
  ];
  return (
    <Sheet title="선물 수첩" back="가방으로 돌아가기" onClose={onClose}>
      {!people.length && (
        <p className="px-1 font-serif text-[15px] leading-[1.8] text-white/80">
          아직 선물을 건넨 사람이 없어요.
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {people.map((who) => {
          const given = goods.flatMap((g) => {
            const x = g.given.find((x) => x.actor === who);
            return x ? [{ ...g, affinity: x.affinity }] : [];
          });
          return (
            <li key={who} className="mood-card flex flex-col gap-3 p-[18px]">
              <div className="flex items-center gap-3.5">
                <Face id={art?.people[who]} size={60} />
                <h2 className="min-w-0 font-serif text-[18px] font-bold">
                  {who}
                </h2>
              </div>
              {given.length ? (
                given
                  .toSorted((a, b) => b.affinity - a.affinity)
                  .map((g) => (
                    <div key={g.id} className="flex items-center gap-4">
                      <Art kind={g.kind} />
                      <span className="min-w-0 flex-1">
                        <b className="block font-serif text-[16px] font-semibold [overflow-wrap:anywhere]">
                          {g.id}
                        </b>
                        <span
                          className={
                            "text-[13px] " +
                            (g.affinity > 0
                              ? "text-[#FFB3D2]"
                              : "text-[#D6C6D8]")
                          }
                        >
                          {liked(g.affinity)}
                        </span>
                      </span>
                    </div>
                  ))
              ) : (
                <p className="font-serif text-[14.5px] leading-[1.7] text-[#D6C6D8]">
                  무엇을 좋아할까요? 하나 건네 보면 알 수 있어요.
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
