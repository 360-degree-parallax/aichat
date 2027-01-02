"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { short, useLoad } from "../../session";
import { Icon, Pic } from "../../studio/ui";
import { State } from "../cards";

type Found = {
  people: {
    id: string;
    name: string;
    title: string;
    portrait: string | null;
  }[];
  works: { id: string; title: string; genre: string; cover: string | null }[];
  more: boolean;
  writers: {
    id: string;
    nickname: string;
    works: number;
    followers: number;
    cover: string | null;
  }[];
  tags: string[];
};
export const chip =
  "flex h-10 max-w-full items-center rounded-full bg-[#241E2C] px-[15px] text-[15px] font-medium";
export const heading = "text-[18px] font-bold";
// The letters someone typed light up inside what they found.
function Hit({ text, q }: { text: string; q: string }) {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <span className="text-[#FF8FBD]">{text.slice(i, i + q.length)}</span>
      {text.slice(i + q.length)}
    </>
  );
}
function Line({
  href,
  picture,
  round,
  name,
  note,
  onGo,
}: {
  href: string;
  picture: string | null;
  round?: boolean;
  name: ReactNode;
  note: string;
  onGo: () => void;
}) {
  return (
    <li>
      <Link
        href={href}
        onClick={onGo}
        className="flex items-center gap-3.5 py-2.5"
      >
        <Pic
          id={picture}
          alt=""
          position={round ? "50% 0" : "50% 18%"}
          className={
            "w-[52px] " +
            (round ? "h-[52px] rounded-full" : "h-[68px] rounded-[9px]")
          }
        />
        <span className="min-w-0 flex-1">
          <b className="line-clamp-2 break-keep text-[16px]">{name}</b>
          <span className="block truncate text-[14px] text-[#CBC4D2]">
            {note}
          </span>
        </span>
        <span className="text-[#A79FB0]">
          <Icon name="right" size={16} />
        </span>
      </Link>
    </li>
  );
}
const Part = ({
  title,
  none,
  children,
}: {
  title: string;
  none?: string;
  children?: ReactNode;
}) => (
  <section>
    <h2 className={heading + " mb-1.5"}>{title}</h2>
    {none ? (
      <p className="py-2 text-[14px] text-[#CBC4D2]">{none}</p>
    ) : (
      children
    )}
  </section>
);
// Everything that matches, while it is being typed.
export function Everything({ q, onGo }: { q: string; onGo: () => void }) {
  const list = useLoad<Found>("search?q=" + encodeURIComponent(q));
  // The last answer stays until the next one is here, so nothing flickers.
  const [kept, keep] = useState<{ q: string; data: Found }>();
  if (list.data && list.data !== kept?.data) keep({ q, data: list.data });
  const data = list.data ?? (list.error ? undefined : kept?.data);
  if (!data) return <State error={list.error} retry={list.reload} />;
  const { people, works, writers, tags, more } = data;
  const word = q.replace(/^[@#]/, "");
  if (!people.length && !works.length && !writers.length && !tags.length)
    return <State>맞는 결과가 없어요. 다른 말로 찾아보세요.</State>;
  return (
    <div className="flex flex-col gap-6">
      {people.length > 0 && (
        <Part title="인물">
          <ul>
            {people.map((p) => (
              <Line
                key={p.id + p.name}
                href={"/works/" + p.id}
                picture={p.portrait}
                round
                name={<Hit text={p.name} q={word} />}
                note={p.title}
                onGo={onGo}
              />
            ))}
          </ul>
        </Part>
      )}
      <Part title="작품" none={works.length ? "" : "맞는 작품이 없어요"}>
        <ul>
          {works.map((w) => (
            <Line
              key={w.id}
              href={"/works/" + w.id}
              picture={w.cover}
              name={<Hit text={w.title} q={word} />}
              note={w.genre}
              onGo={onGo}
            />
          ))}
        </ul>
        {more && (
          <Link
            href={"/search?" + new URLSearchParams({ q: word, sort: "played" })}
            onClick={onGo}
            className="flex h-11 items-center gap-1 text-[14px] text-[#CBC4D2]"
          >
            작품 모두 보기
            <Icon name="right" size={14} />
          </Link>
        )}
      </Part>
      <Part title="작가" none={writers.length ? "" : "맞는 작가가 없어요"}>
        <ul>
          {writers.map((w) => (
            <Line
              key={w.id}
              href={"/authors/" + w.id}
              picture={w.cover}
              round
              name={<Hit text={w.nickname} q={word} />}
              note={"작품 " + w.works + " · 팔로워 " + short(w.followers)}
              onGo={onGo}
            />
          ))}
        </ul>
      </Part>
      {tags.length > 0 && (
        <Part title="태그">
          <div className="flex flex-wrap gap-2 pt-1">
            {tags.map((t) => (
              <Link
                key={t}
                href={"/search?" + new URLSearchParams({ tag: t })}
                onClick={onGo}
                className={chip}
              >
                <span className="truncate">
                  <Hit text={t} q={word} />
                </span>
              </Link>
            ))}
          </div>
        </Part>
      )}
    </div>
  );
}
