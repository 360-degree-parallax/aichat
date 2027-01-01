"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { call, explain } from "../../../../lib/browser";
import { intervals } from "../../../../lib/cadence";
import { toneOf } from "../../../../lib/tone";
import { light } from "../../../mood";
import { State } from "../../../(reader)/cards";
import { sizeNames, sizes, usePref, type Size } from "../../../session";
import { Icon, Select, Square, type Shape } from "../../../studio/ui";
import { Book, Lines, read, useTalk } from "../../../talk";

const none: never[] = [];
export function Talk({ id }: { id: string }) {
  const router = useRouter();
  const [model, setModel] = usePref<string>("model", "");
  const [size, setSize] = usePref<Size>("size", "normal");
  const [menu, setMenu] = useState(false);
  const [past, setPast] = useState(false);
  const opened = useRef(false);
  const [failed, setFailed] = useState<unknown>(null);
  const talk = useTalk({
    opening: none,
    model: model || undefined,
    onStart: () => setMenu(false),
  });
  const { chat, setChat, setRoom, setAt, busy, tell } = talk;
  // Changing the model only changes prices. The place in the story stays.
  const load = useCallback(async () => {
    setFailed(null);
    try {
      const next = await read(id, model || undefined);
      setRoom({ id });
      setChat(next);
      // A room opens on the first page of its newest turn.
      if (!opened.current)
        setAt(
          next.reader.turns.length
            ? next.reader.openingFrames.length +
                next.reader.turns
                  .slice(0, -1)
                  .reduce((n, t) => n + t.frames.length, 0)
            : 0,
        );
      opened.current = true;
    } catch (e) {
      setFailed(e);
    }
  }, [id, model, setRoom, setChat, setAt]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  useEffect(() => {
    if (!menu && !past) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(false);
      setPast(false);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [menu, past]);
  if (!chat)
    return (
      <State error={failed} retry={load}>
        불러오는 중이에요
      </State>
    );
  const { opening } = chat.room;
  const turns = chat.reader.turns.length;
  const time = chat.play.stats.find((m) => m.type === "time")?.value;
  const shared = {
    frames: talk.frames,
    pos: talk.pos,
    setAt,
    busy,
    title: chat.room.title,
    sub: time ? String(time) : opening.scenario.title,
    meters: chat.play.stats,
    choices: !busy && turns ? chat.reader.choices : [],
    gains: talk.gains,
    text: talk.text,
    setText: talk.setText,
    sendText: () => {
      if (talk.text.trim()) void talk.send({ text: talk.text.trim() });
    },
    price: chat.turnPrice,
    onChoice: (choice: number) => void talk.send({ choice }),
    onStop: () => talk.abort.current?.abort(),
    onExit: () => router.push("/library?work=" + opening.workId),
    exitLabel: "보관함으로",
    empty: "",
    finish:
      chat.progress?.ended && !busy ? (
        <div className="flex flex-col gap-3">
          <p className="font-serif text-[20px] font-bold">
            이 이야기는 여기서 끝나요
          </p>
          <div className="flex gap-2">
            <Link
              href={"/works/" + opening.workId}
              className="flex h-[52px] items-center rounded-xl border border-white/50 px-4 font-semibold"
            >
              작품 소개
            </Link>
            <Link
              href={"/start/" + opening.workId}
              className="flex h-[52px] flex-1 items-center justify-center rounded-xl bg-[#C42C6B] font-bold text-white"
            >
              다른 결말 보러 가기
            </Link>
          </div>
        </div>
      ) : undefined,
    tools: (
      <>
        <button
          type="button"
          aria-label="더 보기"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
          className={"flex h-10 w-10 items-center justify-center rounded-full"}
        >
          <Icon name="more" size={18} />
        </button>
      </>
    ),
  };
  const item =
    "flex h-11 w-full items-center gap-3 rounded-lg px-3 text-left font-semibold hover:bg-[#F8F8FA] disabled:opacity-50";
  const link = (href: string, icon: Shape, text: string) => (
    <Link href={href} className={item}>
      <Icon name={icon} size={18} />
      {text}
    </Link>
  );
  const change = async (job: () => Promise<unknown>) => {
    try {
      await job();
      await load();
    } catch (e) {
      tell(e);
    }
  };
  return (
    <main
      className="night @container fixed inset-0 bg-white"
      style={
        {
          ...light(toneOf(opening.workId, opening.tone)),
          "--say": sizes[size] ?? 1,
        } as CSSProperties
      }
    >
      <Book {...shared} />
      {!!(talk.error || failed) && (
        <div
          role="alert"
          className="absolute inset-x-3 top-[72px] z-10 mx-auto flex w-fit max-w-[460px] items-center gap-3 rounded-xl bg-[#0A080E]/90 px-3.5 py-2.5 text-[14px] font-semibold text-white"
        >
          {talk.error || explain(failed)}
          {chat.trial && (
            <Link href="/login" className="shrink-0 font-bold text-[#FBCFE0]">
              로그인
            </Link>
          )}
          <button
            type="button"
            className="shrink-0 font-bold text-[#FBCFE0]"
            onClick={() => {
              talk.setError("");
              setFailed(null);
            }}
          >
            닫기
          </button>
        </div>
      )}
      {menu && (
        <>
          <button
            type="button"
            aria-label="메뉴 닫기"
            className="absolute inset-0 z-20 cursor-default!"
            onClick={() => setMenu(false)}
          />
          <section
            aria-label="더 보기"
            className="st-fade st-scroll absolute right-4 top-[62px] z-30 flex max-h-[calc(100%-80px-var(--dock))] w-[280px] flex-col overflow-y-auto rounded-2xl bg-white p-2 text-[#18181B] shadow-[0_8px_30px_rgba(0,0,0,.3)] @3xl:right-6"
          >
            <div className="flex flex-col gap-2 px-3 pb-3 pt-2">
              <b className="truncate">{chat.room.title}</b>
            </div>
            <button
              type="button"
              className={item}
              onClick={() => {
                setMenu(false);
                setPast(true);
              }}
            >
              <Icon name="text" size={18} />
              지난 대화
            </button>
            <button
              type="button"
              aria-pressed={talk.auto}
              className={item}
              onClick={() => {
                talk.setAuto(!talk.auto);
                setMenu(false);
              }}
            >
              <Icon name={talk.auto ? "pause" : "play"} size={18} />
              {talk.auto ? "자동 넘김 멈추기" : "자동으로 넘기기"}
            </button>
            {link("/book/" + id, "book", "수첩")}
            {link("/news/" + id, "flag", "소식")}
            {link("/works/" + opening.workId, "info", "작품 소개")}
            <div className="my-2 border-t border-[#E4E4E7]" />
            <button
              type="button"
              className={item}
              disabled={!turns || busy || chat.regeneratePrice === null}
              onClick={() => void talk.send({ regenerate: true })}
            >
              <Icon name="pen" size={18} />
              <span className="flex-1">대답 다시 쓰기</span>
              {!!chat.regeneratePrice && (
                <span className="text-[12px] font-normal text-[#71717A]">
                  {chat.regeneratePrice}크레딧
                </span>
              )}
            </button>
            <button
              type="button"
              className={item}
              disabled={!turns || busy}
              onClick={talk.back}
            >
              <Icon name="undo" size={18} />
              마지막 말 되돌리기
            </button>
            <div className="my-2 border-t border-[#E4E4E7]" />
            <div className="flex flex-col gap-3 px-3 pb-3 pt-1">
              {!chat.tier && (
                <Select
                  label="AI 모델"
                  value={chat.model}
                  onChange={setModel}
                  options={chat.prices
                    .filter((p) => !chat.trial || p.id === chat.model)
                    .map((p) => [
                      p.id,
                      p.name + (p.price ? " · " + p.price + "크레딧" : ""),
                    ])}
                />
              )}
              <Select
                label="기억 정리"
                value={chat.room.summary_every}
                onChange={(v) =>
                  void change(() =>
                    call("chats", "PATCH", {
                      chatId: id,
                      summaryEvery: Number(v),
                    }),
                  )
                }
                options={intervals.map((n) => [n, "대화 " + n + "번마다"])}
              />
              <Select
                label="글자 크기"
                value={size}
                onChange={(v) => setSize(v as Size)}
                options={sizeNames}
              />
            </div>
          </section>
        </>
      )}
      {past && (
        <div className="st-scroll absolute inset-0 z-20 overflow-y-auto bg-white">
          <div className="sticky top-0 flex h-14 items-center justify-between bg-white pl-4 pr-3">
            <b>지난 대화</b>
            <Square
              icon="x"
              label="닫기"
              bare
              size={40}
              onClick={() => setPast(false)}
            />
          </div>
          <div className="mx-auto max-w-[640px] px-4 pb-[calc(var(--dock)+32px)]">
            <Lines frames={talk.frames.slice(0, talk.pos + 1)} />
          </div>
        </div>
      )}
    </main>
  );
}
