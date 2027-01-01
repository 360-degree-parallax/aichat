"use client";
import Link from "next/link";
import { useState } from "react";
import { useLoad } from "../../../session";
import { Icon, Pic } from "../../../studio/ui";
import type { Chat } from "../../../talk";
import { State } from "../../cards";
// Each answer becomes one piece of news: what I did, and what people said next.
export function News({ id }: { id: string }) {
  const { data, error, reload } = useLoad<Chat>("chat?mode=vn&chatId=" + id);
  const [chosen, choose] = useState<string | null>(null);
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
  const now = all.find((x) => x.id === chosen) ?? all[0];
  const others = all.filter((x) => x !== now);
  return (
    <div className="flex flex-col gap-3 px-4 py-3 lg:px-9 lg:py-7">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center">
          <Link
            href={"/play/" + id}
            aria-label="이야기로 돌아가기"
            className="-ml-3 flex h-11 w-11 items-center justify-center"
          >
            <Icon name="left" size={24} />
          </Link>
          <h1 className="text-[20px] font-bold">소식</h1>
        </div>
        <span className="truncate rounded-md bg-[#FCE7F0] px-2 py-0.5 text-[12px] font-semibold text-[#9D1F54]">
          {data.room.title}
        </span>
      </div>
      {!now ? (
        <State>
          내가 말하거나 행동하면 그 뒤에 생긴 일이 여기에 모여요.
          <Link
            href={"/play/" + id}
            className="flex h-11 items-center rounded-full bg-[#C42C6B] px-5 font-semibold text-white"
          >
            이야기로 가기
          </Link>
        </State>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
          <article className="relative aspect-square overflow-hidden rounded-[14px] bg-[#3F3F46] text-white">
            <Pic
              id={now.image}
              alt=""
              className="absolute! inset-0 h-full w-full bg-[#3F3F46]!"
            />
            <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(10,8,14,0)_40%,rgba(10,8,14,.92)_88%)]" />
            <div className="absolute inset-x-4 bottom-4 flex flex-col gap-2">
              <h2 className="line-clamp-3 text-[20px] font-bold leading-[1.4]">
                {now.title}
              </h2>
              <p className="flex items-start gap-2 text-[14px]">
                <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[12px] font-bold text-[#18181B]">
                  내 선택
                </span>
                <span className="line-clamp-2">{now.mine}</span>
              </p>
            </div>
          </article>
          <div className="flex min-w-0 flex-col gap-5">
            {now.said.length > 0 && (
              <section>
                <h2 className="pb-1 text-[16px] font-bold">이 일로 나온 말</h2>
                {now.said.map((f, i) => (
                  <div key={i} className="flex items-center gap-3 py-2">
                    <Pic
                      id={f.portrait ?? f.background}
                      alt=""
                      className="h-12 w-12 rounded-full"
                    />
                    <div className="min-w-0">
                      <p className="line-clamp-2 font-semibold">“{f.text}”</p>
                      <p className="text-[13px] text-[#71717A]">{f.speaker}</p>
                    </div>
                  </div>
                ))}
              </section>
            )}
            {others.length > 0 && (
              <section className="flex flex-col gap-2.5">
                <h2 className="text-[16px] font-bold">다른 사건</h2>
                <div className="grid grid-cols-3 gap-2.5">
                  {others.slice(0, 30).map((x) => (
                    <button
                      key={x.id}
                      type="button"
                      onClick={() => {
                        choose(x.id);
                        window.scrollTo({ top: 0 });
                      }}
                      className="relative aspect-square overflow-hidden rounded-[10px] bg-[#3F3F46] text-white"
                    >
                      <Pic
                        id={x.image}
                        alt=""
                        className="absolute! inset-0 h-full w-full bg-[#3F3F46]!"
                      />
                      <span className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(10,8,14,0)_30%,rgba(10,8,14,.92))]" />
                      <span className="absolute inset-x-2 bottom-2 line-clamp-2 text-[12px] font-bold leading-[1.4]">
                        {x.mine}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
