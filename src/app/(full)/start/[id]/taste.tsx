"use client";
import { useRouter } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { confirmPolicy } from "../../../../lib/browser";
import { keep, kept } from "../../../../lib/resume";
import type { Frame } from "../../../../lib/script";
import { toneOf } from "../../../../lib/tone";
import { State } from "../../../(reader)/cards";
import { light } from "../../../mood";
import { sizes, useLoad, usePref, type Size } from "../../../session";
import { Icon } from "../../../studio/ui";
import { Book, today, type Chat, type Meter, type Shown } from "../../../talk";

type Prologue = {
  title: string;
  tone: string | null;
  scene: string;
  frames: Frame[];
  choices: string[];
  stats: Meter[];
  judged?: boolean;
  world?: NonNullable<Chat["progress"]>["world"];
};
const none: never[] = [];
// The prologue, read before there is an account. The first answer takes one,
// and the story goes on from there.
export function Taste({ id, start }: { id: string; start: number }) {
  const router = useRouter();
  const { data, error, reload } = useLoad<Prologue>(
    "works/prologue?id=" + id + "&start=" + start,
  );
  const [size] = usePref<Size>("size", "normal");
  const [auto] = usePref<"on" | "off">("auto", "on");
  const [pace] = usePref<string>("pace", "1");
  const [song, setSong] = usePref<"on" | "off">("music", "on");
  const [sound, setSound] = usePref<"on" | "off">("sound", "on");
  // Someone who turns back from signing up is where they left.
  const [spot, setAt] = useState(() => (kept(id) ? Infinity : 0));
  const [text, setText] = useState(() => kept(id)?.text ?? "");
  const [frames, setFrames] = useState<{ of: Prologue; list: Shown[] }>();
  if (!data) return <State error={error} retry={reload} />;
  if (frames?.of !== data)
    setFrames({ of: data, list: data.frames.map((f) => ({ ...f, turn: -1 })) });
  const list = frames?.of === data ? frames.list : none;
  const loud = song === "on" || sound === "on";
  const join = (answer: { choice?: number; text?: string }) => {
    keep({ id, ...answer });
    confirmPolicy("/start/" + id + "?now=1&resume=1&start=" + start);
  };
  return (
    <main
      className="night @container fixed inset-0 bg-white"
      style={
        {
          ...light(toneOf(id, data.tone)),
          "--say": sizes[size] ?? 1,
        } as CSSProperties
      }
    >
      <Book
        frames={list}
        pos={Math.min(spot, Math.max(0, list.length - 1))}
        setAt={setAt}
        auto={auto === "on"}
        pace={Number(pace)}
        busy={false}
        title={data.title}
        sub={data.scene}
        {...today({
          progress: { ended: false, world: data.world },
          reader: { turns: none },
        })}
        meters={data.stats}
        choices={data.choices}
        judged={data.judged}
        gains={none}
        text={text}
        setText={setText}
        sendText={() => {
          if (text.trim()) join({ text: text.trim() });
        }}
        price={0}
        onChoice={(choice) => join({ choice })}
        onStop={() => {}}
        onExit={() => router.push("/")}
        exitLabel="홈으로"
        tools={
          <button
            type="button"
            aria-label={loud ? "소리 끄기" : "소리 켜기"}
            onClick={() => {
              setSong(loud ? "off" : "on");
              setSound(loud ? "off" : "on");
            }}
            className={
              "mood-glass flex h-11 w-11 items-center justify-center rounded-full " +
              (loud ? "" : "text-white/40!")
            }
          >
            <Icon name="sound" size={21} />
          </button>
        }
      />
    </main>
  );
}
