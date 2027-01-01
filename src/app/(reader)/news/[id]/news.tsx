"use client";
import Link from "next/link";
import { Flip, useFlip } from "../../../flip";
import { useLoad } from "../../../session";
import { Icon, Pic } from "../../../studio/ui";
import type { Chat } from "../../../talk";
import { State } from "../../cards";
// Each answer becomes one piece of news: what I did, and what people said next.
export function News({ id }: { id: string }) {
  const { data, error, reload } = useLoad<Chat>("chat?mode=vn&chatId=" + id);
  const flip = useFlip();
  if (!data) return <State error={error} retry={reload} />;
  const all = data.reader.turns
    .map((t) => {
      const [mine, ...rest] = t.frames;
      const said = rest.filter((f) => f.kind === "dialogue");
      const title =
        rest.find((f) => f.kind === "narration") ?? said[0] ?? rest[0];
      return {
        id: t.turnId,
        mine: mine?.text ?? "",
        title: title?.text ?? "",
        said: said.filter((f) => f !== title),
        image:
          rest.find((f) => f.media)?.media ??
          rest.findLast((f) => f.portrait)?.portrait ??
          rest.at(-1)?.background ??
          null,
      };
    })
    .reverse();
  if (all.length)
    return (
      <div className="relative -mb-24 h-(--tall) min-h-[480px] overflow-hidden bg-[#0A080E] text-white">
        <Flip flip={flip} label="소식" className="absolute inset-0">
          {all.map((x, i) => (
            <article key={x.id} className="relative h-full">
              {Math.abs(i - flip.at) < 3 && (
                <Pic
                  id={x.image}
                  alt=""
                  position="50% 15%"
                  className="absolute! inset-0 h-full w-full bg-[#27272A]!"
                />
              )}
              <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(10,8,14,.6),rgba(10,8,14,0)_120px),linear-gradient(to_bottom,rgba(10,8,14,0)_25%,rgba(10,8,14,.85)_60%,#0A080E)]" />
              <div className="absolute inset-x-5 bottom-[104px] flex flex-col gap-4">
                <p className="text-[14px]">
                  <span className="block text-[13px] text-[#D4D4D8]">
                    내 선택
                  </span>
                  <span className="line-clamp-2">{x.mine}</span>
                </p>
                <h2 className="line-clamp-4 font-serif text-[24px] font-bold leading-[1.45]">
                  {x.title}
                </h2>
                {x.said.slice(0, 2).map((f, n) => (
                  <p key={n} className="border-t border-white/25 pt-3">
                    <b className="block text-[13px] text-[#FCE7F0]">
                      {f.speaker}
                    </b>
                    <span className="line-clamp-2">“{f.text}”</span>
                  </p>
                ))}
              </div>
            </article>
          ))}
        </Flip>
        <div className="absolute inset-x-1 top-0 flex h-14 items-center justify-between pr-4">
          <div className="flex items-center">
            <Link
              href={"/play/" + id}
              aria-label="이야기로 돌아가기"
              className="flex h-11 w-11 items-center justify-center"
            >
              <Icon name="left" size={24} />
            </Link>
            <h1 className="font-serif text-[22px] font-bold">소식</h1>
          </div>
          <span aria-live="polite" className="text-[13px] font-semibold">
            {flip.at + 1} / {all.length}
          </span>
        </div>
      </div>
    );
  return (
    <State>
      내가 말하거나 행동하면 그 뒤에 생긴 일이 여기에 모여요.
      <Link
        href={"/play/" + id}
        className="flex h-11 items-center rounded-full bg-[#C42C6B] px-5 font-semibold text-white"
      >
        이야기로 가기
      </Link>
    </State>
  );
}
