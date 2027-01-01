"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { blocks, lookOf, stage, write, type Block } from "../../../lib/script";
import {
  builtin,
  command,
  effect,
  rest,
  silence,
  type Effect,
} from "../../../lib/cue";
import type { Full } from "../../../lib/upgrade";
import {
  Area,
  Button,
  Chip,
  Count,
  Grip,
  Head,
  Icon,
  Input,
  Label,
  moved,
  Select,
  useSort,
} from "../ui";
import { shownIn, split } from "../../talk";
import { useEditor } from "./editor";
import { EffectDialog, effectNames, fresh } from "./framing";
import { another, Column, Empty } from "./parts";
import { Play } from "./play";

type Row = Omit<Block, "kind"> & {
  kind: "narration" | "dialogue" | "monologue" | "media";
  key: string;
  // A background cue is shown on the line it comes before.
  place?: string;
  song?: string;
  noises?: string[];
  acts?: Effect[];
};
// What the cues of one line amount to.
type Extra = Pick<Row, "place" | "song" | "noises" | "acts">;
const none: Extra = {
  place: undefined,
  song: undefined,
  noises: undefined,
  acts: undefined,
};
const key = () => crypto.randomUUID();
function toRows(text: string): Row[] {
  const rows: Row[] = [];
  let extra: Extra = {};
  for (const b of blocks(text))
    if (b.kind === "background") extra.place = b.text;
    else if (b.kind === "music") extra.song = b.text;
    else if (b.kind === "sound")
      extra.noises = [...(extra.noises ?? []), b.text];
    else if (b.kind === "effect") {
      const e = effect(b.text);
      if (e) extra.acts = [...(extra.acts ?? []), e];
    } else {
      rows.push({ ...(b as Row), key: key(), ...extra });
      extra = {};
    }
  if (Object.keys(extra).length)
    rows.push({
      key: key(),
      kind: "narration",
      speaker: null,
      text: "",
      ...extra,
    });
  return rows;
}
const toText = (rows: Row[]) =>
  rows
    .flatMap((r) => [
      r.place ? "[배경|" + r.place + "]" : "",
      r.song ? "[음악|" + r.song + "]" : "",
      ...(r.noises ?? []).map((n) => "[효과음|" + n + "]"),
      ...(r.acts ?? []).map((e) => "[연출|" + command(e) + "]"),
      r.text.trim() ? write(r) : "",
    ])
    .filter(Boolean)
    .join("\n");
const names = {
  narration: "나레이션",
  dialogue: "대사",
  monologue: "독백",
  media: "상황",
};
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
        width="md:w-[188px]"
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
          tag:
            index === 0 ? (
              <Chip tone={i === 0 ? "white" : "gray"}>대표</Chip>
            ) : undefined,
        }))}
      />
      <main className="st-scroll min-w-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-5 px-4 pb-10 pt-5 md:px-7">
          <Write
            key={s.id}
            s={s}
            i={i}
            onCue={(frame, auto) =>
              setCue((c) => ({ frame, auto, n: c.n + 1 }))
            }
            onOpen={() => setBig(true)}
          />
        </div>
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
  const source = s.prologue ?? "";
  const [known, setKnown] = useState(source);
  const [rows, setRows] = useState(() => toRows(source));
  const [at, setAt] = useState(0);
  // The draft moved on without this list, by an undo or a renamed character.
  if (source !== known) {
    setKnown(source);
    setRows(toRows(source));
  }
  const put = (next: Row[]) => {
    const text = toText(next);
    setRows(next);
    setKnown(text);
    change((d) => void (d.starts[i].prologue = text));
  };
  const set = (n: number, patch: Partial<Row>) =>
    put(rows.map((r, k) => (k === n ? { ...r, ...patch } : r)));
  const frameOf = (n: number) =>
    Math.max(
      0,
      stage(blocks(toText(rows.slice(0, n + 1))), lookOf(d), null).length - 1,
    );
  const show = (n: number) => {
    setAt(n);
    onCue(frameOf(n), false);
  };
  const sort = useSort((a, b) => {
    put(moved(rows, a, b));
    setAt(b);
  });
  // Focus moves as soon as the new line exists, so no keystroke goes astray.
  const wanted = useRef("");
  useLayoutEffect(() => {
    if (!wanted.current) return;
    document.getElementById("line-" + wanted.current)?.focus();
    wanted.current = "";
  }, [rows]);
  const focus = (k: string) => void (wanted.current = k);
  const insert = (kind: Row["kind"], where = rows.length, from?: Row) => {
    const row: Row = {
      key: key(),
      kind,
      speaker:
        kind === "dialogue" || kind === "monologue"
          ? (from?.speaker ??
            rows.findLast((r) => r.speaker)?.speaker ??
            (d.cast[0]?.name.trim() || "이름 없음"))
          : null,
      text: kind === "media" ? (d.media.items[0]?.name ?? "") : "",
    };
    put([...rows.slice(0, where), row, ...rows.slice(where)]);
    setAt(where);
    if (kind !== "media") focus(row.key);
  };
  const remove = (n: number) => {
    put(rows.filter((_, k) => k !== n));
    setAt(Math.max(0, n - 1));
  };
  const images = lookOf(d);
  const [act, setAct] = useState<number | null>(null);
  const songs = d.sounds.items.filter((s) => s.kind === "music");
  const noises = [
    ...d.sounds.items.filter((s) => s.kind === "effect").map((s) => s.name),
    ...Object.keys(builtin),
  ];
  const row = rows[at];
  const opened = act === null ? undefined : row?.acts?.[act];
  // The page as the reader sees it just before the opened command runs.
  const leaf = opened
    ? split(
        stage(
          blocks(
            toText([
              ...rows.slice(0, at),
              { ...row, acts: row.acts!.slice(0, act!) },
            ]),
          ),
          images,
          null,
        ).map((f) => ({ ...f, turn: -1 })),
        false,
      ).at(-1)
    : undefined;
  return (
    <>
      <Head
        title={s.title || "새 프롤로그"}
        note="플레이를 시작하면 바로 나오는 첫 장면이에요."
      >
        <Button
          icon="play"
          disabled={!source}
          onClick={() => {
            onCue(frameOf(at), true);
            // Without a side panel the scene opens over the editor.
            if (matchMedia("(max-width: 1179px)").matches) onOpen();
          }}
        >
          여기부터 재생
        </Button>
        <Button
          icon="trash"
          aria-label="프롤로그 삭제"
          onClick={() => {
            change((d) => void d.starts.splice(i, 1), "프롤로그를 삭제했어요.");
            select(Math.max(0, i - 1));
          }}
        />
      </Head>
      <Input
        label="제목"
        required
        max={60}
        value={s.title}
        onChange={(v) => change((d) => void (d.starts[i].title = v))}
      />
      <div>
        <Step n={1}>
          <Label text="연출 씬" required shown>
            <span className="text-[12px] text-[#71717A]">
              {rows.filter((r) => r.text.trim()).length}프레임
            </span>
            <Count n={source.length} max={5000} />
          </Label>
          <div className="flex flex-col gap-1 rounded-xl bg-[#F8F8FA] p-2">
            {rows.map((r, n) => {
              const on = n === at;
              const talk = r.kind === "dialogue" || r.kind === "monologue";
              return (
                <div
                  key={r.key}
                  {...sort.row(n)}
                  className={
                    "rounded-[10px] border bg-white " +
                    (on
                      ? "border-[#DC397D] bg-[#FCE7F0]! "
                      : "border-transparent ") +
                    (sort.over === n ? "ring-2 ring-[#DC397D]" : "")
                  }
                  onFocusCapture={() => !on && show(n)}
                  onClick={() => !on && show(n)}
                >
                  <div className="flex items-start gap-2 px-2 py-1">
                    <span className="w-4 shrink-0 pt-1.5 text-center text-[12px] text-[#71717A]">
                      {n + 1}
                    </span>
                    <span
                      className={
                        "w-[92px] shrink-0 truncate pt-1.5 text-[12px] " +
                        (talk ? "font-bold text-[#C42C6B]" : "text-[#52525B]")
                      }
                    >
                      {talk ? r.speaker + " · " : ""}
                      {names[r.kind]}
                    </span>
                    {r.kind === "media" ? (
                      <span className="min-w-0 flex-1 pt-1.5 font-semibold">
                        {r.text}
                      </span>
                    ) : (
                      <textarea
                        id={"line-" + r.key}
                        aria-label={n + 1 + "번째 줄"}
                        rows={1}
                        className={
                          "min-h-8 min-w-0 flex-1 resize-none! rounded-md bg-transparent px-1 py-1 leading-[1.6] " +
                          (r.kind === "dialogue" ? "font-semibold" : "")
                        }
                        placeholder={
                          r.kind === "narration"
                            ? "장면을 적어요"
                            : "말을 적어요"
                        }
                        value={r.text}
                        onChange={(e) => {
                          // A pasted page becomes one line per paragraph.
                          const [first, ...more] = e.target.value
                            .split(/\r?\n/)
                            .filter((t, k) => k === 0 || t.trim());
                          put([
                            ...rows.slice(0, n),
                            { ...r, text: first },
                            ...more.map((text) => ({
                              ...r,
                              key: key(),
                              ...none,
                              text,
                            })),
                            ...rows.slice(n + 1),
                          ]);
                        }}
                        onKeyDown={(e) => {
                          if (e.nativeEvent.isComposing) return;
                          if (e.key === "Enter") {
                            e.preventDefault();
                            insert(r.kind, n + 1, r);
                          } else if (e.key === "Backspace" && !r.text) {
                            e.preventDefault();
                            remove(n);
                            if (n) focus(rows[n - 1].key);
                          }
                        }}
                      />
                    )}
                    {r.place && !on && (
                      <span className="flex max-w-[110px] shrink-0 items-center gap-1 rounded-md bg-[#F4F4F5] px-1.5 py-1 text-[12px] font-semibold">
                        <Icon name="image" size={12} />
                        <span className="truncate">{r.place}</span>
                      </span>
                    )}
                    {!on && (r.song || r.noises?.length) && (
                      <span
                        title={[r.song, ...(r.noises ?? [])]
                          .filter(Boolean)
                          .join(", ")}
                        className="shrink-0 rounded-md bg-[#F4F4F5] p-1.5"
                      >
                        <Icon name="sound" size={12} />
                      </span>
                    )}
                    {!on && !!r.acts?.length && (
                      <span
                        title={r.acts
                          .map((e) => effectNames[e.kind])
                          .join(", ")}
                        className="shrink-0 rounded-md bg-[#F4F4F5] p-1.5"
                      >
                        <Icon name="bolt" size={12} />
                      </span>
                    )}
                    <Grip {...sort.handle(n, rows.length, n + 1 + "번째 줄")} />
                  </div>
                  {on && (
                    <div className="flex flex-wrap items-center gap-1.5 px-2 pb-2 pl-8 text-[13px]">
                      {r.kind === "media" ? (
                        <Select
                          bare
                          className="w-[160px]"
                          label="상황 이미지"
                          value={r.text}
                          onChange={(text) => set(n, { text })}
                          options={d.media.items.map((m) => [m.name, m.name])}
                        />
                      ) : (
                        <Select
                          bare
                          className="w-[104px]"
                          label="종류"
                          value={r.kind}
                          onChange={(v) =>
                            set(n, {
                              kind: v as Row["kind"],
                              speaker:
                                v === "narration"
                                  ? null
                                  : (r.speaker ??
                                    (d.cast[0]?.name.trim() || "이름 없음")),
                            })
                          }
                          options={[
                            ["narration", "나레이션"],
                            ["dialogue", "대사"],
                            ["monologue", "독백"],
                          ]}
                        />
                      )}
                      {talk && (
                        <Select
                          bare
                          className="w-[112px]"
                          label="말하는 캐릭터"
                          value={r.speaker!}
                          onChange={(speaker) => set(n, { speaker })}
                          options={[
                            ...new Set([
                              r.speaker!,
                              ...d.cast
                                .map((c) => c.name.trim())
                                .filter(Boolean),
                            ]),
                          ].map((x) => [x, x])}
                        />
                      )}
                      {talk && d.emotions.length > 0 && (
                        <Select
                          bare
                          className="w-[104px]"
                          label="감정"
                          value={r.mood ?? ""}
                          onChange={(mood) =>
                            set(n, { mood: mood || undefined })
                          }
                          options={[
                            ["", "기본"],
                            ...d.emotions.map((m): [string, string] => [m, m]),
                          ]}
                        />
                      )}
                      {images.places!.length > 0 && (
                        <Select
                          bare
                          className="w-[128px]"
                          label="이 줄부터 쓸 배경"
                          value={r.place ?? ""}
                          onChange={(place) =>
                            set(n, { place: place || undefined })
                          }
                          options={[
                            ["", "배경 그대로"],
                            ...images.places!.map((p): [string, string] => [
                              p.name,
                              p.name,
                            ]),
                          ]}
                        />
                      )}
                      {songs.length > 0 && (
                        <Select
                          bare
                          className="w-[128px]"
                          label="이 줄부터 나올 음악"
                          value={r.song ?? ""}
                          onChange={(song) =>
                            set(n, { song: song || undefined })
                          }
                          options={[
                            ["", "음악 그대로"],
                            [silence, "음악 끄기"],
                            ...songs.map((s): [string, string] => [
                              s.name,
                              s.name,
                            ]),
                          ]}
                        />
                      )}
                      {r.noises?.map((x, k) => (
                        <Chip
                          key={k}
                          tone="white"
                          removeLabel={x + " 빼기"}
                          onRemove={() =>
                            set(n, {
                              noises: r.noises!.filter((_, m) => m !== k),
                            })
                          }
                        >
                          {x}
                        </Chip>
                      ))}
                      <Select
                        bare
                        className="w-[116px]"
                        label="효과음 넣기"
                        value=""
                        onChange={(x) =>
                          x && set(n, { noises: [...(r.noises ?? []), x] })
                        }
                        options={[
                          ["", "+ 효과음"],
                          ...noises.map((x): [string, string] => [x, x]),
                        ]}
                      />
                      {r.acts?.map((e, k) => (
                        <Button
                          key={k}
                          small
                          icon="bolt"
                          onClick={() => setAct(k)}
                        >
                          {effectNames[e.kind]}
                        </Button>
                      ))}
                      <Select
                        bare
                        className="w-[116px]"
                        label="화면 연출 넣기"
                        value=""
                        onChange={(k) => {
                          if (!k) return;
                          set(n, {
                            acts: [
                              ...(r.acts ?? []),
                              fresh[k as Effect["kind"]],
                            ],
                          });
                          setAct(r.acts?.length ?? 0);
                        }}
                        options={[
                          ["", "+ 연출"],
                          ...Object.entries(effectNames),
                        ]}
                      />
                      <Button
                        small
                        icon="trash"
                        className="h-10! rounded-[10px]"
                        aria-label={n + 1 + "번째 줄 삭제"}
                        onClick={() => remove(n)}
                      />
                    </div>
                  )}
                </div>
              );
            })}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {(["narration", "dialogue", "monologue"] as const).map((k) => (
                <Button
                  key={k}
                  icon="plus"
                  small
                  disabled={k !== "narration" && !d.cast.length}
                  onClick={() => insert(k)}
                >
                  {names[k]}
                </Button>
              ))}
              {d.media.items.length > 0 && (
                <Button icon="plus" small onClick={() => insert("media")}>
                  상황
                </Button>
              )}
            </div>
          </div>
        </Step>
        {opened && (
          <EffectDialog
            value={opened}
            id={leaf ? shownIn(leaf.scene) : null}
            face={!!leaf && !leaf.scene.cg && !!leaf.scene.face}
            spot={leaf?.move?.to ?? leaf?.spot ?? rest}
            onChange={(e) =>
              set(at, { acts: row.acts!.map((x, k) => (k === act ? e : x)) })
            }
            onRemove={() => {
              set(at, { acts: row.acts!.filter((_, k) => k !== act) });
              setAct(null);
            }}
            onClose={() => {
              setAct(null);
              onCue(frameOf(at), false);
            }}
          />
        )}
        <Step n={2}>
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
        <Step n={3} last>
          <Label text="선택지">
            <span className="text-[13px] font-semibold text-[#71717A]">
              자동
            </span>
          </Label>
          <p>
            대답이 끝날 때마다 선택지가 2~4개 나와요. 주인공이 직접 쓸 수도
            있어요.
          </p>
        </Step>
      </div>
    </>
  );
}
