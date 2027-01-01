"use client";
import { useEffect, useState } from "react";
import { explain, Failure, uploadAudio } from "../../../lib/browser";
import type { Full } from "../../../lib/upgrade";
import { music, play } from "../../sound";
import {
  Button,
  Chip,
  Dialog,
  Files,
  fileLook,
  Head,
  Input,
  Select,
  Square,
  useToast,
} from "../ui";
import { useEditor } from "./editor";
import { another, Main } from "./parts";
type Item = Full["sounds"]["items"][number];
const kinds = { music: "배경 음악", effect: "효과음" };
// Every line of every prologue that names this sound.
function rename(d: Full, from: string, to: string | null) {
  for (const s of d.starts)
    s.prologue = (s.prologue ?? "")
      .split("\n")
      .flatMap((line) => {
        const cue = /^\[(음악|효과음)\|(.+)\]$/.exec(line.trim());
        if (cue?.[2] !== from) return [line];
        return to ? ["[" + cue[1] + "|" + to + "]"] : [];
      })
      .join("\n");
}
export function Sounds() {
  const { d, change } = useEditor();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const { items, main } = d.sounds;
  useEffect(() => () => music(null, 0), []);
  const hear = (s: Item) => {
    const sound = { id: s.assetId, volume: s.volume };
    if (s.kind === "effect") return play(sound, 100);
    const stop = playing === s.assetId;
    music(stop ? null : sound, 100);
    setPlaying(stop ? null : s.assetId);
  };
  async function add(kind: Item["kind"], files: File[]) {
    setBusy(true);
    const names = items.map((s) => s.name);
    for (const file of files.slice(0, 60 - items.length)) {
      const base =
        Array.from(file.name.replace(/\.[^.]+$/, "").replace(/[|\[\]]/g, ""))
          .slice(0, 34)
          .join("")
          .trim() || kinds[kind];
      const name = names.includes(base) ? another(base, names) : base;
      try {
        const assetId = await uploadAudio(file, name);
        names.push(name);
        change((d) => {
          d.sounds.items.push({
            assetId,
            name,
            kind,
            volume: 80,
            use: "scene",
            when: "",
          });
          // The first song plays through the whole work until told otherwise.
          if (kind === "music") d.sounds.main ??= assetId;
        });
      } catch (e) {
        toast(
          file.name +
            ": " +
            (e instanceof Failure || !(e instanceof Error)
              ? explain(e)
              : e.message),
        );
      }
    }
    setBusy(false);
  }
  const edited = items.find((s) => s.assetId === open);
  return (
    <Main>
      <Head
        title="소리"
        note="MP3, M4A, OGG, WAV를 4MB까지 올려요. 쓸 권리가 있는 소리만 올려 주세요."
      />
      {(["music", "effect"] as const).map((kind) => {
        const list = items.filter((s) => s.kind === kind);
        return (
          <section key={kind} className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-bold">{kinds[kind]}</h2>
              <Files
                audio
                multiple
                label={kinds[kind] + " 올리기"}
                className={fileLook}
                disabled={busy || items.length >= 60}
                onFiles={(files) => void add(kind, files)}
              >
                {busy ? "올리는 중" : "올리기"}
              </Files>
            </div>
            {kind === "music" && list.length > 0 && (
              <Select
                label="작품 기본 음악"
                value={main ?? ""}
                onChange={(v) =>
                  change((d) => void (d.sounds.main = v || undefined))
                }
                options={[
                  ["", "없음"],
                  ...list.map((s): [string, string] => [s.assetId, s.name]),
                ]}
              />
            )}
            {list.length ? (
              <ul className="flex flex-col divide-y divide-[#E4E4E7] rounded-xl border border-[#E4E4E7]">
                {list.map((s) => (
                  <li key={s.assetId} className="flex items-center gap-3 p-2.5">
                    <Square
                      icon={playing === s.assetId ? "pause" : "play"}
                      label={s.name + " 듣기"}
                      onClick={() => hear(s)}
                    />
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate text-left font-semibold"
                      onClick={() => setOpen(s.assetId)}
                    >
                      {s.name}
                    </button>
                    {s.assetId === main && <Chip tone="pink">기본</Chip>}
                    {s.use === "ai" && <Chip>AI 사용</Chip>}
                    <span className="text-[13px] text-[#71717A]">
                      음량 {s.volume}
                    </span>
                    <Square
                      icon="pen"
                      label={s.name + " 고치기"}
                      onClick={() => setOpen(s.assetId)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl bg-[#F8F8FA] px-4 py-6 text-center text-[#71717A]">
                {kind === "music"
                  ? "음악을 올리면 작품 전체나 배경마다 깔 수 있어요."
                  : "연출 씬의 줄마다 붙일 수 있어요. 심장 소리, 문 두드리는 소리, 천둥, 종소리는 올리지 않아도 쓸 수 있어요."}
              </p>
            )}
          </section>
        );
      })}
      {edited && (
        <EditSound
          key={edited.assetId}
          s={edited}
          onHear={() => hear(edited)}
          onClose={() => setOpen(null)}
        />
      )}
    </Main>
  );
}
function EditSound({
  s,
  onHear,
  onClose,
}: {
  s: Item;
  onHear: () => void;
  onClose: () => void;
}) {
  const { d, change } = useEditor();
  const [name, setName] = useState(s.name);
  const to = name.trim();
  const taken =
    to === "없음" ||
    d.sounds.items.some((x) => x.assetId !== s.assetId && x.name === to);
  const set = (patch: Partial<Item>) =>
    change(
      (d) =>
        void Object.assign(
          d.sounds.items.find((x) => x.assetId === s.assetId)!,
          patch,
        ),
    );
  const close = () => {
    if (to && !taken && to !== s.name)
      change((d) => {
        d.sounds.items.find((x) => x.assetId === s.assetId)!.name = to;
        rename(d, s.name, to);
      });
    onClose();
  };
  return (
    <Dialog title={kinds[s.kind]} onClose={close}>
      <Input
        label="이름"
        required
        max={40}
        value={name}
        onChange={(v) => setName(v.replace(/[|\[\]]/g, ""))}
        hint={taken ? "쓸 수 없는 이름이에요." : undefined}
      />
      <label className="flex flex-col gap-2 font-bold">
        음량 {s.volume}
        <input
          type="range"
          className="accent-[#C42C6B]"
          min={0}
          max={100}
          step={5}
          value={s.volume}
          onChange={(e) => set({ volume: Number(e.target.value) })}
        />
      </label>
      <Select
        label="사용 설정"
        value={s.use}
        onChange={(v) => set({ use: v as Item["use"] })}
        options={[
          ["scene", "연출 씬과 배경에서만"],
          ["ai", "AI가 대화 중에도 사용"],
        ]}
      />
      {s.use === "ai" && (
        <Input
          label="언제 나올까요"
          max={200}
          placeholder="긴장이 높아질 때"
          value={s.when}
          onChange={(when) => set({ when })}
        />
      )}
      <div className="flex justify-between">
        <Button
          icon="trash"
          onClick={() => {
            onClose();
            music(null, 0);
            change((d) => {
              d.sounds.items = d.sounds.items.filter(
                (x) => x.assetId !== s.assetId,
              );
              if (d.sounds.main === s.assetId) d.sounds.main = undefined;
              for (const b of d.backgrounds)
                if (b.music === s.assetId) b.music = undefined;
              rename(d, s.name, null);
            }, "소리를 삭제했어요.");
          }}
        >
          삭제
        </Button>
        <div className="flex gap-2">
          <Button icon="play" onClick={onHear}>
            듣기
          </Button>
          <Button look="main" onClick={close}>
            완료
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
