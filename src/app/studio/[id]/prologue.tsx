"use client";
import Link from "next/link";
import { useState } from "react";
import { blocks, lookOf, stage } from "../../../lib/script";
import { command, effect, rest, type Effect } from "../../../lib/cue";
import type { Full } from "../../../lib/upgrade";
import {
  Area,
  Button,
  Chip,
  Count,
  Icon,
  Input,
  Label,
  moved,
  Pic,
  Square,
  useToast,
} from "../ui";
import { shownIn, split } from "../../../lib/scene";
import { useEditor } from "./editor";
import { EffectDialog } from "./framing";
import { another, Column, Empty } from "./parts";
import { Play } from "./play";
import { Scene, type Spot } from "./scene";

export function Prologue() {
  const { d, change, item, select } = useEditor();
  const i = Math.min(item, d.starts.length - 1);
  const s = d.starts[i];
  const [cue, setCue] = useState({ frame: 0, auto: false, n: 0 });
  const [big, setBig] = useState(false);
  const add = () => {
    change((d) => {
      const titles = d.starts.map((s) => s.title);
      d.starts.push({
        id: crypto.randomUUID(),
        title: titles.includes("새 프롤로그")
          ? another("새 프롤로그", titles, 60)
          : "새 프롤로그",
        scene: "",
        prologue: "",
      });
    });
    select(d.starts.length);
  };
  if (!s)
    return (
      <Empty
        title="프롤로그를 만들어 주세요"
        note="플레이를 시작하면 바로 나오는 첫 장면이에요. 여러 개를 만들면 주인공이 골라서 시작해요."
        action="새 프롤로그"
        onAdd={add}
      />
    );
  return (
    <>
      <Column
        title="프롤로그"
        width="md:w-[208px]"
        total={d.starts.length}
        max={10}
        selected={i}
        onSelect={select}
        onAdd={add}
        addLabel="새 프롤로그"
        onMove={(a, b) => {
          change((d) => void (d.starts = moved(d.starts, a, b)));
          select(b);
        }}
        items={d.starts.map((s, index) => ({
          key: s.id ?? String(index),
          index,
          title: s.title || "제목 없음",
          pic: (
            <Pic
              id={
                stage(blocks(s.prologue ?? ""), lookOf(d), null)
                  .map((f) => f.media ?? f.background)
                  .find(Boolean) ?? undefined
              }
              alt=""
              className="h-9 w-9 rounded-lg"
            />
          ),
          tag:
            index === 0 ? (
              <Chip tone={i === 0 ? "white" : "gray"}>대표</Chip>
            ) : undefined,
        }))}
      />
      <main className="flex min-w-0 flex-1 flex-col">
        <Write
          key={s.id}
          s={s}
          i={i}
          onCue={(frame, auto) => setCue((c) => ({ frame, auto, n: c.n + 1 }))}
          onOpen={() => setBig(true)}
        />
      </main>
      <Play key={"play" + s.id} start={i} cue={cue} big={big} setBig={setBig} />
    </>
  );
}
function Step({
  n,
  last,
  children,
}: {
  n: number;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3.5">
      <div className="flex w-[26px] shrink-0 flex-col items-center max-sm:hidden">
        <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full border border-[#C9C9CF] text-[13px] font-bold">
          {n}
        </span>
        {!last && <span className="w-px flex-1 bg-[#E4E4E7]" />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 pb-6">{children}</div>
    </div>
  );
}
function Write({
  s,
  i,
  onCue,
  onOpen,
}: {
  s: Full["starts"][number];
  i: number;
  onCue: (frame: number, auto: boolean) => void;
  onOpen: () => void;
}) {
  const { d, change, select } = useEditor();
  const toast = useToast();
  const source = s.prologue ?? "";
  const choices = s.choices ?? [];
  const look = lookOf(d);
  const [upto, setUpto] = useState("");
  const [spot, setSpot] = useState<Spot | null>(null);
  const opened = spot && effect(spot.text);
  const put = (text: string) =>
    change((d) => void (d.starts[i].prologue = text));
  const choose = (list: string[]) =>
    change((d) => void (d.starts[i].choices = list.length ? list : undefined));
  const frameOf = (text: string) =>
    Math.max(0, stage(blocks(text), look, null).length - 1);
  // A scene set is seen on the line it belongs to, which comes after it.
  const ahead =
    spot && opened?.kind === "set"
      ? (/^(?:\s*\{(?:bg|media|fx|music)::[^}]*\})*\s*[^\n]*/.exec(
          source.slice(spot.to),
        )?.[0] ?? "")
      : "";
  // The page as the reader sees it just before the opened command runs.
  const leaf = spot
    ? split(
        stage(blocks(spot.upto + ahead), look, null).map((f) => ({
          ...f,
          turn: -1,
        })),
      ).at(-1)
    : undefined;
  const edit = (e: Effect | null) => {
    if (!spot) return;
    const tag = e ? "{fx::" + command(e) + "}" : "";
    // Without its command the line is empty, so it goes as well.
    const to = spot.to + (!e && source[spot.to] === "\n" ? 1 : 0);
    put(source.slice(0, spot.from) + tag + source.slice(to));
    setSpot(
      e ? { ...spot, to: spot.from + tag.length, text: command(e) } : null,
    );
  };
  return (
    <>
      <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E4E4E7] px-4 md:px-7">
        <h1 className="flex min-w-0 items-center gap-2 text-[16px] font-bold">
          <span className="truncate">{s.title || "새 프롤로그"}</span>
          {i === 0 && <Chip>대표</Chip>}
        </h1>
        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href="/studio/guide#scene"
            target="_blank"
            className="flex h-9 items-center gap-1.5 rounded-[10px] px-2.5 font-semibold hover:bg-[#F4F4F5]"
          >
            <Icon name="info" />
            작성 가이드
          </Link>
          {i > 0 && (
            <Button
              onClick={() => {
                change((d) => void (d.starts = moved(d.starts, i, 0)));
                select(0);
              }}
            >
              대표로 지정
            </Button>
          )}
          <Square
            icon="trash"
            label="프롤로그 삭제"
            size={36}
            onClick={() => {
              change(
                (d) => void d.starts.splice(i, 1),
                "프롤로그를 삭제했어요.",
              );
              select(Math.max(0, i - 1));
            }}
          />
        </div>
      </div>
      <div className="st-scroll flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pb-10 pt-6 md:px-7">
        <div>
          <Step n={1}>
            <Label text="연출 씬" required>
              <span className="text-[12px] text-[#71717A]">
                프레임{" "}
                {
                  source.split("\n").filter((t) => t.replace(/`/g, "").trim())
                    .length
                }{" "}
                · <Count n={source.length} max={5000} />
              </span>
              <Square
                icon="copy"
                label="연출 씬 복사하기"
                bare
                size={28}
                disabled={!source}
                onClick={() =>
                  void navigator.clipboard.writeText(source).then(
                    () => toast("연출 씬을 복사했어요."),
                    () => toast("복사하지 못했어요."),
                  )
                }
              />
            </Label>
            <Scene
              value={source}
              d={d}
              onChange={put}
              onLine={(text) => {
                setUpto(text);
                onCue(frameOf(text), false);
              }}
              onEffect={setSpot}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] text-[#71717A]">
                <kbd className="rounded bg-[#F4F4F5] px-1.5 py-0.5 font-sans font-bold text-[#18181B]">
                  @
                </kbd>{" "}
                캐릭터, 배경, 그림, 소리를 넣어요. 그냥 쓴 글은 나레이션이에요.
              </p>
              <Button
                icon="play"
                small
                disabled={!source}
                onClick={() => {
                  onCue(frameOf(upto), true);
                  // Without a side panel the scene opens over the editor.
                  if (matchMedia("(max-width: 1179px)").matches) onOpen();
                }}
              >
                여기부터 재생
              </Button>
            </div>
          </Step>
          <Step n={2}>
            <Label text="선택지" note="선택">
              <Count n={choices.length} max={3} />
            </Label>
            {choices.map((text, n) => (
              <div key={n} className="flex items-center gap-2">
                <span className="w-4 shrink-0 text-center text-[12px] text-[#71717A]">
                  {n + 1}
                </span>
                <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl bg-[#F4F4F5] px-3.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#C42C6B]">
                  <input
                    aria-label={n + 1 + "번째 선택지"}
                    className="min-w-0 flex-1 bg-transparent outline-none!"
                    maxLength={200}
                    placeholder="주인공이 할 말이나 행동"
                    value={text}
                    onChange={(e) =>
                      choose(
                        choices.map((x, k) => (k === n ? e.target.value : x)),
                      )
                    }
                  />
                  <Count n={text.length} max={200} />
                </div>
                <Square
                  icon="x"
                  bare
                  label={n + 1 + "번째 선택지 빼기"}
                  onClick={() => choose(choices.filter((_, k) => k !== n))}
                />
              </div>
            ))}
            <div className="flex items-center gap-3">
              {choices.length < 3 && (
                <Button
                  icon="plus"
                  small
                  onClick={() => choose([...choices, ""])}
                >
                  선택지
                </Button>
              )}
              <p className="text-[13px] text-[#71717A]">
                연출 씬이 끝나면 나와요. 비워 두면 바로 직접 쓰게 돼요.
              </p>
            </div>
          </Step>
          <Step n={3} last>
            <Area
              label="진행 가이드"
              hidden
              max={3000}
              rows={4}
              placeholder="지금이 언제이고 어떤 상황인지, 이야기를 어디로 끌고 갈지 적어요."
              value={s.scene}
              onChange={(v) => change((d) => void (d.starts[i].scene = v))}
            />
          </Step>
        </div>
        <Input
          label="제목"
          required
          max={60}
          value={s.title}
          onChange={(v) => change((d) => void (d.starts[i].title = v))}
        />
      </div>
      {opened && (
        <EffectDialog
          value={opened}
          id={leaf ? shownIn(leaf.scene) : null}
          face={!!leaf && !leaf.scene.cg && !!leaf.scene.lead}
          spot={leaf?.move?.to ?? leaf?.spot ?? rest}
          onChange={edit}
          onRemove={() => edit(null)}
          onClose={() => {
            setSpot(null);
            onCue(frameOf(upto), false);
          }}
        />
      )}
    </>
  );
}
