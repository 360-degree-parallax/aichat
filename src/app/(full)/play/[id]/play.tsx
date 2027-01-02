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
import { keep, kept, type Answer } from "../../../../lib/resume";
import { toneOf } from "../../../../lib/tone";
import { light } from "../../../mood";
import { State } from "../../../(reader)/cards";
import { sizeNames, sizes, usePref, type Size } from "../../../session";
import { Icon } from "../../../studio/ui";
import { split } from "../../../../lib/scene";
import { Book, Lines, read, today, useTalk } from "../../../talk";
import { History, Media, Menu, Models, type Page } from "./menu";
import { Choose, Group, Pick, Sheet, Toggle, Volume } from "./options";

type Flag = "on" | "off";
type Pace = "0.5" | "1" | "1.5" | "2";
const paces = [
  ["0.5", "×0.5"],
  ["1", "×1.0"],
  ["1.5", "×1.5"],
  ["2", "×2.0"],
] as const;
const fonts = [
  ["serif", "명조"],
  ["sans", "고딕"],
] as const;

const none: never[] = [];
const motionNames = [
  ["off", "끔"],
  ["soft", "약하게"],
  ["on", "보통"],
] as const;
export function Talk({ id }: { id: string }) {
  const router = useRouter();
  const [model, setModel] = usePref<string>("model:" + id, "");
  const [size, setSize] = usePref<Size>("size", "normal");
  const [auto, setAuto] = usePref<Flag>("auto", "off");
  const [pace, setPace] = usePref<Pace>("pace", "1");
  const [announce, setAnnounce] = usePref<Flag | "">("announce", "");
  const [font, setFont] = usePref<"serif" | "sans">("font", "serif");
  const [song, setSong] = usePref<Flag>("music", "on");
  const [songLevel, setSongLevel] = usePref<string>("musicVolume", "60");
  const [sound, setSound] = usePref<Flag>("sound", "on");
  const [soundLevel, setSoundLevel] = usePref<string>("soundVolume", "70");
  const [motion, setMotion] = usePref<Flag | "soft">("motion", "on");
  const [vibration, setVibration] = usePref<Flag>("vibration", "on");
  // The menu, or one of the pages opened from it.
  const [page, setPage] = useState<Page | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setPage(null);
    requestAnimationFrame(() => opener.current?.focus());
  }, []);
  // The story waits while earlier lines are being read.
  const [looking, setLooking] = useState(false);
  const opened = useRef(false);
  const [failed, setFailed] = useState<unknown>(null);
  const talk = useTalk({
    opening: none,
    model: model || undefined,
    onStart: () => setPage(null),
    pace: auto === "on" && !page && !looking ? Number(pace) : 0,
    announce: announce ? announce === "on" : undefined,
  });
  const { chat, setChat, setRoom, setAt, busy, tell } = talk;
  // The answer given before signing up goes out once, as soon as there is a room.
  const [answer, setAnswer] = useState<Answer | null>(null);
  const { send } = talk;
  useEffect(() => {
    if (!answer || !chat || busy) return;
    const text = answer.text ?? chat.reader.choices[answer.choice ?? -1];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAnswer(null);
    if (text) void send({ text });
  }, [answer, chat, busy, send]);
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
      if (!opened.current && location.search.includes("resume=1")) {
        const given = kept(next.room.opening.workId);
        keep(null);
        history.replaceState(history.state, "", location.pathname);
        if (given && !next.reader.turns.length) {
          setAt(Infinity);
          setAnswer(given);
        }
      }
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
    if (!page) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (page === "menu") close();
      else setPage("menu");
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [page, close]);
  if (!chat)
    return (
      <State error={failed} retry={load}>
        불러오는 중이에요
      </State>
    );
  const { opening } = chat.room;
  const leaves = split(talk.frames);
  const leaf = Math.max(
    0,
    leaves.findLastIndex((l) => l.from <= talk.pos),
  );
  // Only pictures the reader has reached, each once.
  const media = [
    ...new Map(
      talk.frames
        .slice(0, chat.reader.turns.length ? undefined : talk.pos + 1)
        .flatMap((f, at) => (f.media ? [[f.media, at] as const] : []))
        .reverse(),
    ),
  ].reverse();
  const turns = chat.reader.turns.length;
  const time = chat.play.stats.find((m) => m.type === "time")?.value;
  const shared = {
    frames: talk.frames,
    pos: talk.pos,
    setAt,
    onLook: setLooking,
    busy,
    title: chat.room.title,
    sub: time ? String(time) : opening.scenario.title,
    ...today(chat),
    ...(chat.progress?.world?.errands && !chat.progress.ended
      ? {
          jobs: {
            list: chat.progress.world.errands,
            href: "/book/" + id + "?open=jobs",
          },
        }
      : {}),
    onPass: (text: string, free?: true) => void talk.send({ text, free }),
    meters: chat.play.stats,
    choices: busy ? [] : chat.reader.choices,
    gains: talk.gains,
    notes: talk.notes,
    text: talk.text,
    setText: talk.setText,
    sendText: () => {
      if (talk.text.trim()) void talk.send({ text: talk.text.trim() });
    },
    price: chat.turnPrice,
    // The author's own choices are not stored with a turn, so their words are sent.
    onChoice: (i: number) =>
      void talk.send(turns ? { choice: i } : { text: chat.reader.choices[i] }),
    onStop: () => talk.abort.current?.abort(),
    onExit: () => router.push("/talks"),
    exitLabel: "스토리로",
    empty: "",
    finish:
      chat.progress?.ended && !busy ? (
        <div className="flex flex-col gap-3">
          <p className="font-serif text-[20px] font-bold">
            {chat.progress.story?.ending ? (
              <>
                <span className="block text-[13px] font-semibold tracking-[.2em] text-[var(--high)]">
                  ENDING
                </span>
                {chat.progress.story.ending}
              </>
            ) : (
              "이 이야기는 여기서 끝나요"
            )}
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
              className="flex h-[52px] flex-1 items-center justify-center rounded-xl bg-(image:--fever) font-bold text-white"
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
          ref={opener}
          aria-label="메뉴 열기"
          aria-haspopup="dialog"
          onClick={() => setPage("menu")}
          className="mood-glass flex h-11 w-11 items-center justify-center rounded-full"
        >
          <Icon name="menu" size={21} />
        </button>
      </>
    ),
  };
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
          ...(font === "sans"
            ? {
                "--font-serif":
                  '"Noto Sans KR Variable", "Noto Sans KR", sans-serif',
              }
            : {}),
        } as CSSProperties
      }
    >
      <div className="contents" inert={!!page}>
        <Book {...shared} />
      </div>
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
      {page === "menu" && (
        <Menu
          id={id}
          chat={chat}
          leaves={leaves}
          at={leaf}
          go={(n) => setAt(leaves[n].from)}
          open={setPage}
          onClose={close}
          media={media.length}
          busy={busy}
          onAgain={() => void talk.send({ regenerate: true })}
          onBack={talk.back}
        />
      )}
      {page === "past" && (
        <Sheet title="지난 대화" onClose={() => setPage("menu")}>
          <Lines frames={talk.frames.slice(0, talk.pos + 1)} />
        </Sheet>
      )}
      {page === "media" && (
        <Sheet title="미디어" onClose={() => setPage("menu")}>
          <Media
            list={media}
            go={(n) => {
              setAt(n);
              close();
            }}
          />
        </Sheet>
      )}
      {page === "history" && (
        <Sheet title="상태 히스토리" onClose={() => setPage("menu")}>
          <History play={chat.play} />
        </Sheet>
      )}
      {page === "model" && (
        <Sheet title="AI 모델 선택" onClose={() => setPage("menu")}>
          <Models chat={chat} pick={setModel} />
        </Sheet>
      )}
      {page === "settings" && (
        <Sheet title="플레이 설정" onClose={() => setPage("menu")}>
          <Group name="플레이 내용">
            <Choose
              text="기억 정리"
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
          </Group>
          <Group name="플레이 환경">
            <div>
              <Toggle
                text="자동 진행"
                on={auto === "on"}
                onChange={(on) => setAuto(on ? "on" : "off")}
              />
              {auto === "on" && (
                <Pick
                  wide
                  text="자동 진행 속도"
                  value={pace}
                  onChange={setPace}
                  options={paces}
                />
              )}
            </div>
            <Toggle
              text="상태값 변화 표시"
              on={announce ? announce === "on" : chat.play.announce}
              onChange={(on) => setAnnounce(on ? "on" : "off")}
            />
            <Volume
              text="배경 음악"
              on={song === "on"}
              onToggle={(on) => setSong(on ? "on" : "off")}
              value={songLevel}
              onChange={setSongLevel}
            />
            <Volume
              text="효과음"
              on={sound === "on"}
              onToggle={(on) => setSound(on ? "on" : "off")}
              value={soundLevel}
              onChange={setSoundLevel}
            />
            <Pick
              text="화면 연출"
              value={motion}
              onChange={setMotion}
              options={motionNames}
            />
            <Toggle
              text="진동"
              on={vibration === "on"}
              onChange={(on) => setVibration(on ? "on" : "off")}
            />
            <Pick text="글꼴" value={font} onChange={setFont} options={fonts} />
            <Pick
              text="글자 크기"
              value={size}
              onChange={setSize}
              options={sizeNames}
            />
          </Group>
          <p
            className="px-1 font-serif leading-[1.85] text-[#DDD4E2]"
            style={{ fontSize: "calc(17px * var(--say))" }}
          >
            글은 이렇게 보여요.
          </p>
        </Sheet>
      )}
    </main>
  );
}
