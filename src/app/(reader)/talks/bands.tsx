"use client";
import Link from "next/link";
import { toneOf } from "../../../lib/tone";
import { light } from "../../mood";
import { usePages } from "../../flip";
import { useLoad } from "../../session";
import { Pic } from "../../studio/ui";
import { State, type Work } from "../cards";
import { byWork, type Play } from "../frame";

// Everyone at once. The bands share the height, so a small cast fills the screen.
export function Bands({ sessions }: { sessions: Play[] }) {
  const all = useLoad<{ works: Work[] }>("works?scope=public&sort=trending");
  const talked = byWork(sessions);
  const fresh = (all.data?.works ?? [])
    .filter((w) => !talked.some((s) => s.work_id === w.id))
    .slice(0, 6);
  const people = [
    ...talked.map((s) => ({
      key: s.id,
      tone: toneOf(s.work_id, s.tone),
      href: "/play/" + s.id,
      image: s.last?.portrait ?? s.cover,
      name:
        s.last?.speaker ??
        all.data?.works.find((w) => w.id === s.work_id)?.lead.name ??
        s.title,
      text: s.last?.text ?? s.start,
    })),
    ...fresh.map((w) => ({
      key: w.id,
      tone: toneOf(w.id, w.tone),
      href: "/works/" + w.id,
      image: w.lead.portrait ?? w.cover,
      name: w.lead.name ?? w.title,
      text: w.lead.line || w.intro,
    })),
  ];
  const pages = usePages(people, 5);
  if (!people.length)
    return (
      <State error={all.error} retry={all.reload}>
        {all.data ? "아직 만날 수 있는 사람이 없어요." : undefined}
      </State>
    );
  return (
    <div className="flex -mb-24 h-(--tall) min-h-[480px] flex-col pb-[92px]">
      <div className="flex h-14 shrink-0 items-center justify-between px-5">
        <h1 className="font-serif text-[24px] font-bold">챗</h1>
        {pages.controls}
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        {pages.shown.map((p) => (
          <Link
            key={p.key}
            style={light(p.tone)}
            href={p.href}
            className="relative min-h-0 flex-1 overflow-hidden outline-offset-[-3px]! focus-visible:outline-white!"
          >
            <span className="mood-graded absolute inset-0" />
            <Pic
              id={p.image}
              alt=""
              position="50% 18%"
              className="absolute! inset-y-0 right-0 h-full w-[72%] bg-transparent! mix-blend-multiply"
            />
            <span className="absolute inset-0 bg-[linear-gradient(to_right,var(--deep)_28%,color-mix(in_srgb,var(--key)_34%,transparent)_62%,transparent_92%)]" />
            <span className="absolute inset-y-0 left-5 flex w-[64%] flex-col justify-center gap-1">
              <b className="mood-title truncate self-start text-[32px]">
                {p.name}
              </b>
              <span className="truncate text-[14px] text-[#D4D4D8]">
                {p.text}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
