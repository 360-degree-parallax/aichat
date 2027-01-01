"use client";
import { GameDesign } from "./game";
import { useState } from "react";
import { plot as schema, type Plot } from "../../../lib/plot";
import type { Condition } from "../../../lib/stats";
import { ImportDialog, place } from "../import";
import { Button, Head, Icon, Square, useToast } from "../ui";
import { useEditor } from "./editor";
import { conditionText, Empty, Main } from "./parts";
type Beat = NonNullable<NonNullable<Plot["world"]>["beats"]>[number];
const clock = (m: number) =>
  String(Math.floor(m / 60)).padStart(2, "0") +
  ":" +
  String(m % 60).padStart(2, "0");
export function Plan() {
  const { d, change } = useEditor();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const p = d.plot;
  const dialog = open && (
    <ImportDialog
      d={d}
      action="이대로 담기"
      onClose={() => setOpen(false)}
      onApply={(r) => {
        change((d) => void place(d, r), "기획서를 담았어요.");
        setOpen(false);
      }}
    />
  );
  if (!p)
    return (
      <>
        <GameDesign />
        <Empty
          title="기획서로 이야기의 뼈대를 세워요"
          note="하루 일과, 장, 사건, 결말을 적은 글을 넣으면 날짜와 상태값에 맞춰 움직이는 이야기가 돼요."
          action="기획서 불러오기"
          onAdd={() => setOpen(true)}
        />
        {dialog}
      </>
    );
  const beats = p.world?.beats ?? [];
  const turns = new Set(
    p.scenes.flatMap((s) => s.next.map((n) => n.requiresBeat)),
  );
  const starts = p.scenes.map(
    (s) =>
      beats.find((b) =>
        p.scenes.some((x) =>
          x.next.some((n) => n.to === s.id && n.requiresBeat === b.id),
        ),
      )?.day ?? 1,
  );
  const events = beats.filter((b) => b.kind !== "ending" && !turns.has(b.id));
  // Events happen in the chapter that is open on their day.
  const home = (b: Beat) => starts.findLastIndex((n) => n <= b.day);
  const endings = beats.filter((b) => b.kind === "ending" && b.day < 100000);
  const need = (b: Beat) => {
    const list = (b.stats ?? []) as Condition[];
    const text = list.length ? conditionText(d, list) : "";
    // One person is named once, however many of their numbers count.
    const who = d.cast.find((c) => text.startsWith(c.name + " · "))?.name;
    return who
      ? who + " " + text.replaceAll(who + " · ", "").replaceAll(" 이상", "↑")
      : text;
  };
  const drop = (b: Beat) => {
    const next = schema.safeParse({
      ...p,
      world: { ...p.world, beats: beats.filter((x) => x !== b) },
    });
    if (!next.success) {
      toast(
        b.kind === "ending"
          ? "결말은 하나 이상 있어야 해요."
          : "다른 사건이 기다리고 있어서 뺄 수 없어요.",
      );
      return;
    }
    change((d) => void (d.plot = next.data), "‘" + b.title + "’ 빼기");
  };
  const slots = p.world?.timetable?.slots ?? [];
  const last = Math.max(...starts, ...beats.map((b) => b.day % 100000));
  return (
    <Main>
      <Head
        title="스토리 설계"
        note={
          last + "일 동안의 이야기예요. 게임 규칙 편집에서 직접 고칠 수 있어요."
        }
      >
        <Button
          icon="trash"
          onClick={() =>
            change((d) => void delete d.plot, "스토리 설계를 지웠어요.")
          }
        >
          지우기
        </Button>
        <Button look="main" icon="plus" onClick={() => setOpen(true)}>
          기획서 불러오기
        </Button>
      </Head>
      <GameDesign />
      {slots.length > 0 && (
        <section>
          <h2 className="mb-2.5 text-[15px] font-bold">하루 일과</h2>
          <ol className="flex overflow-hidden rounded-2xl bg-[#FCE7F0]">
            {slots.map((s, i) => (
              <li
                key={s.title}
                className={
                  "min-w-0 flex-1 px-4 py-3.5 " +
                  (i ? "border-l border-[#F3C3D7]" : "")
                }
              >
                <span className="block text-[20px] font-bold tabular-nums text-[#9D1F54]">
                  {clock(s.minute)}
                </span>
                <span className="block truncate font-semibold">{s.title}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <section>
        <h2 className="mb-3 text-[15px] font-bold">
          흐름{" "}
          <span className="font-normal text-[#71717A]">
            {p.scenes.length}장 · 사건 {events.length}개
          </span>
        </h2>
        <ol>
          {p.scenes.map((s, i) => (
            <li key={s.id} className="flex gap-5">
              <div className="flex w-[72px] shrink-0 flex-col items-end">
                <span className="text-[12px] text-[#71717A]">DAY</span>
                <span className="text-[26px] font-bold leading-none tabular-nums">
                  {starts[i]}
                </span>
              </div>
              <div className="relative min-w-0 flex-1 border-l-2 border-[#F3C3D7] pb-7 pl-5">
                <span
                  aria-hidden
                  className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-2 border-[#DC397D] bg-white"
                />
                <h3 className="text-[17px] font-bold">{s.id}</h3>
                <p className="mt-1 max-w-[680px] whitespace-pre-wrap leading-[1.65] text-[#3F3F46]">
                  {s.goal}
                </p>
                <ul className="mt-3 flex max-w-[680px] flex-col gap-1.5">
                  {events
                    .filter((b) => home(b) === i)
                    // Dated ones first, then those that wait for a condition.
                    .sort(
                      (a, b) =>
                        Number(!!a.stats && a.day === 1) -
                          Number(!!b.stats && b.day === 1) || a.day - b.day,
                    )
                    .map((b) => (
                      <li
                        key={b.id}
                        className="group flex items-start gap-3 rounded-xl bg-[#F8F8FA] py-2.5 pl-3.5 pr-2"
                      >
                        <span className="w-14 shrink-0 pt-px font-bold tabular-nums text-[#C42C6B]">
                          {b.chance < 100
                            ? "가끔"
                            : b.stats && b.day === 1
                              ? "조건"
                              : b.day + "일"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="font-semibold">{b.title}</span>
                          {need(b) && (
                            <span className="ml-2 text-[13px] text-[#9D1F54]">
                              {need(b)}
                            </span>
                          )}
                          {b.cue !== b.title && (
                            <span className="mt-0.5 line-clamp-2 block text-[13px] leading-[1.6] text-[#71717A]">
                              {b.cue}
                            </span>
                          )}
                        </span>
                        <span className="opacity-0 focus-within:opacity-100 group-hover:opacity-100">
                          <Square
                            icon="x"
                            bare
                            size={28}
                            label={b.title + " 빼기"}
                            onClick={() => drop(b)}
                          />
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h2 className="text-[15px] font-bold">결말</h2>
        <p className="mb-3 text-[13px] text-[#71717A]">
          위에서부터 조건을 보고, 처음 맞는 결말로 끝나요.
        </p>
        {endings.length ? (
          <ol className="grid gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
            {endings.map((b, i) => (
              <li
                key={b.id}
                className="group flex flex-col gap-1.5 rounded-2xl border border-[#E4E4E7] p-4"
              >
                <span className="flex items-center gap-2">
                  <span className="text-[12px] font-bold text-[#C42C6B]">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[15px] font-bold">
                    {b.title}
                  </span>
                  <span className="opacity-0 focus-within:opacity-100 group-hover:opacity-100">
                    <Square
                      icon="x"
                      bare
                      size={24}
                      label={b.title + " 빼기"}
                      onClick={() => drop(b)}
                    />
                  </span>
                </span>
                <span className="line-clamp-3 text-[13px] leading-[1.6] text-[#52525B]">
                  {b.cue}
                </span>
                <span className="mt-auto pt-2 text-[13px] font-semibold">
                  <span className="text-[#71717A]">DAY {b.day}</span>
                  <span className={"ml-2 " + (need(b) ? "text-[#9D1F54]" : "")}>
                    {need(b) || "나머지 모두"}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="flex items-center gap-2 text-[#71717A]">
            <Icon name="info" />
            정한 결말이 없어서 이야기가 계속 이어져요.
          </p>
        )}
      </section>
      {dialog}
    </Main>
  );
}
