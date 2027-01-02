"use client";
import { useEffect, type CSSProperties } from "react";
import { catalog, models, type Model } from "../../../../lib/models";
import { Coin } from "../../../coin";
import { Flip, useFlip } from "../../../flip";
import { ModelIcon } from "../../../model-icon";
import { Plate } from "../../../mood";
import { useLoad } from "../../../session";
import { Icon } from "../../../studio/ui";
import type { Chat } from "../../../talk";

// The two colours of each symbol, what the model is good at, and the genres
// it suits.
const looks: Record<
  Model,
  { from: string; to: string; fit: string[]; genre: string }
> = {
  veil: {
    from: "#65CFE9",
    to: "#6551DA",
    fit: ["기억", "말투", "일상"],
    genre: "일상물, 현대 로맨스",
  },
  reve: {
    from: "#B989FA",
    to: "#6243D9",
    fit: ["감정", "관계", "오래"],
    genre: "순애물, 성장 로맨스",
  },
  vice: {
    from: "#FF8262",
    to: "#C22585",
    fit: ["끌림", "직진", "열기"],
    genre: "성인 로맨스, 앙숙 로맨스",
  },
  lune: {
    from: "#30D7BC",
    to: "#2072C7",
    fit: ["모험", "전투", "선택"],
    genre: "모험 판타지, 전투물",
  },
  rose: {
    from: "#FF9E87",
    to: "#EC3996",
    fit: ["설렘", "다정함", "약속"],
    genre: "로맨틱 코미디, 달달한 로맨스",
  },
  rouge: {
    from: "#FF565F",
    to: "#B00853",
    fit: ["둘만의밤", "솔직함"],
    genre: "성인 로맨스, 비밀 연애",
  },
  eclat: {
    from: "#FFBD3E",
    to: "#F14456",
    fit: ["심리", "긴장감", "매력"],
    genre: "로맨스판타지, 심리극",
  },
};
const names = (id: Model) => catalog[id].name.split(" ");

// One model fills the screen. The row at the foot holds all models with their
// prices, and turns to the one that is pressed.
export function Models({
  chat,
  pick,
}: {
  chat: Chat;
  pick: (id: string) => void;
}) {
  const wallet = useLoad<{ ember: number; flare: number }>("wallet").data;
  const list = models.options.map((id) => ({
    id,
    price: chat.prices.find((p) => p.id === id)?.price ?? 0,
  }));
  const flip = useFlip();
  const { box } = flip;
  const using = Math.max(
    0,
    list.findIndex((m) => m.id === chat.model),
  );
  // Opens on the model in use, without turning through the others.
  useEffect(() => {
    const b = box.current;
    b?.scrollTo({ left: using * b.clientWidth, behavior: "instant" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box]);
  const seen = list[flip.at] ?? list[0];
  const on = flip.at === using;
  const left =
    wallet && seen.price
      ? Math.floor((wallet.ember + wallet.flare) / seen.price)
      : null;
  return (
    <div className="relative -mx-4 -mb-[calc(var(--dock)+16px)] -mt-3 flex h-[calc(var(--tall)-60px)] flex-col overflow-hidden bg-[#0B0811] pb-(--dock)">
      {list.map(({ id }, i) => (
        <span
          key={id}
          aria-hidden
          style={
            { "--a": looks[id].from, "--b": looks[id].to } as CSSProperties
          }
          className={
            "model-air absolute inset-0 transition-opacity duration-500 motion-reduce:transition-none " +
            (i === flip.at ? "" : "opacity-0")
          }
        />
      ))}
      <Flip flip={flip} label="대화 모델" className="relative min-h-0 flex-1">
        {list.map(({ id }) => {
          const [latin, korean] = names(id);
          const { from, to, fit, genre } = looks[id];
          return (
            <div
              key={id}
              style={{ "--a": from, "--b": to } as CSSProperties}
              className="flex min-h-full flex-col items-center justify-center px-7 py-3 text-center"
            >
              <span className="model-symbol relative block">
                <ModelIcon id={id} name={latin} size={132} />
              </span>
              <h2 className="mt-[calc(var(--tall)*.03)]">
                <span className="model-name block text-[36px] font-extrabold leading-[1.15] tracking-[3px]">
                  {latin}
                </span>
                <span className="mt-0.5 block text-[14px] font-semibold text-white/70">
                  {korean}
                </span>
              </h2>
              <p className="mt-3 max-w-[290px] text-balance break-keep text-[16px] font-medium leading-[1.55]">
                {catalog[id].note.replace(" 그 ", " 그\u00a0")}
              </p>
              <p className="mt-2.5 flex gap-2.5 text-[13px] text-white/75">
                {fit.map((f) => (
                  <span key={f}>
                    <span className="mr-px" style={{ color: from }}>
                      #
                    </span>
                    {f}
                  </span>
                ))}
              </p>
              <p className="mt-2 break-keep text-[14px] text-white/75">
                추천 장르{" "}
                <b className="ml-1 font-semibold text-white">{genre}</b>
              </p>
            </div>
          );
        })}
      </Flip>
      <div className="relative px-5 pb-3">
        <p
          aria-live="polite"
          className="mb-2.5 flex items-center justify-center gap-1.5 text-[14px] text-white/75"
        >
          {seen.price ? (
            <>
              한 턴에
              <b className="flex items-center gap-1 text-[16px] text-white">
                <Coin kind="ember" size={17} />
                {seen.price}
              </b>
              {left !== null && <span>· 지금 {left}턴 할 수 있어요</span>}
            </>
          ) : (
            "지금은 무료로 쓸 수 있어요"
          )}
        </p>
        {on ? (
          <p className="flex min-h-[56px] items-center justify-center gap-2 rounded-[18px] border border-white/20 bg-white/[.07] text-[16px] font-bold">
            <Icon name="check" size={19} />
            지금 쓰고 있어요
          </p>
        ) : (
          <Plate type="button" onClick={() => pick(seen.id)}>
            다음 답부터 {names(seen.id)[1]}로 쓰기
          </Plate>
        )}
        <div
          className="mt-3 grid gap-1"
          style={{
            gridTemplateColumns: "repeat(" + list.length + ", minmax(0,1fr))",
          }}
        >
          {list.map(({ id, price }, i) => (
            <button
              key={id}
              type="button"
              aria-label={catalog[id].name + (i === using ? ", 쓰는 중" : "")}
              aria-current={i === flip.at}
              onClick={() => flip.go(i)}
              className={
                "flex h-[58px] flex-col items-center justify-center gap-1 rounded-2xl border text-[12px] font-semibold transition-opacity " +
                (i === flip.at
                  ? "border-white/25 bg-white/[.12]"
                  : "border-transparent opacity-60")
              }
            >
              <ModelIcon id={id} name={id} size={26} />
              {i === using ? "쓰는 중" : price || "무료"}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
