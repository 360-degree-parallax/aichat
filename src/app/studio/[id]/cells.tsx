"use client";
import { useState } from "react";
import type { Full } from "../../../lib/upgrade";
import { Button, Dialog, Files, Icon, Input, Pic, useToast } from "../ui";
import { useEditor } from "./editor";
import { FramingDialog } from "./framing";
export const imageOf = (c: Full["cast"][number], mood: string | null) =>
  mood === null
    ? c.visuals?.portrait
    : c.visuals?.expressions.find((e) => e.mood === mood)?.assetId;
export function setImage(
  d: Full,
  castId: string,
  mood: string | null,
  id: string | undefined,
) {
  const c = d.cast.find((c) => c.id === castId);
  if (!c) return;
  const v = (c.visuals ??= { expressions: [] });
  if (mood === null) v.portrait = id;
  else
    v.expressions = [
      ...v.expressions.filter((e) => e.mood !== mood),
      ...(id ? [{ mood, assetId: id }] : []),
    ];
}
export function Cell({
  cast,
  mood,
  className = "",
}: {
  cast: Full["cast"][number];
  mood: string | null;
  className?: string;
}) {
  const { change, upload } = useEditor();
  const [framing, setFraming] = useState(false);
  const id = imageOf(cast, mood);
  const name = (cast.name || "캐릭터") + " " + (mood ?? "기본");
  return (
    <div className={"group relative " + className}>
      <Files
        label={name + (id ? " 이미지 바꾸기" : " 이미지 넣기")}
        className={
          "block h-full w-full overflow-hidden rounded-xl " +
          (id
            ? ""
            : "outline-dashed outline-1 -outline-offset-1 outline-[#A1A1AA]")
        }
        onFiles={async ([file]) => {
          const next = await upload(
            file,
            mood === null ? "portrait" : "expression",
            name,
          );
          if (next) change((d) => setImage(d, cast.id, mood, next));
        }}
      >
        <Pic
          id={id ?? cast.visuals?.portrait}
          alt={name}
          faded={!id}
          className="h-full w-full"
        />
        {!id && (
          <span className="absolute inset-0 flex items-center justify-center">
            <Icon name="plus" size={20} />
          </span>
        )}
      </Files>
      {id && (
        <button
          type="button"
          aria-label={name + " 위치와 움직임"}
          title="위치와 움직임"
          className="absolute left-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-lg bg-[#18181B]/75 text-white opacity-0 focus:opacity-100 group-hover:opacity-100 max-md:opacity-100"
          onClick={() => setFraming(true)}
        >
          <Icon name="tune" size={14} />
        </button>
      )}
      {framing && id && (
        <FramingDialog
          id={id}
          face
          title={name}
          onClose={() => setFraming(false)}
        />
      )}
      {id && (
        <button
          type="button"
          aria-label={name + " 이미지 빼기"}
          title="이미지 빼기"
          className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-lg bg-[#18181B]/75 text-white opacity-0 focus:opacity-100 group-hover:opacity-100 max-md:opacity-100"
          onClick={() =>
            change(
              (d) => setImage(d, cast.id, mood, undefined),
              "이미지를 뺐어요.",
            )
          }
        >
          <Icon name="x" size={14} />
        </button>
      )}
    </div>
  );
}
export function AddMood({ onClose }: { onClose: () => void }) {
  const { d, change } = useEditor();
  const [name, setName] = useState("");
  const mood = name.trim();
  const taken = mood === "기본" || d.emotions.includes(mood);
  const suggestions = ["기쁨", "다정함", "긴장", "화남", "슬픔", "당황"].filter(
    (m) => !d.emotions.includes(m),
  );
  const add = (mood: string) => {
    change((d) => void d.emotions.push(mood));
    onClose();
  };
  return (
    <Dialog title="감정 추가" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (mood && !taken) add(mood);
        }}
      >
        <Input
          label="감정이나 행동 이름"
          value={name}
          max={40}
          onChange={(v) => setName(v.replace(/[|\[\]]/g, ""))}
          hint={taken ? "이미 있는 이름이에요." : undefined}
        />
        <div className="flex flex-wrap gap-2">
          {suggestions.map((m) => (
            <Button key={m} small onClick={() => add(m)}>
              {m}
            </Button>
          ))}
        </div>
        <Button look="main" type="submit" disabled={!mood || taken}>
          추가
        </Button>
      </form>
    </Dialog>
  );
}
// Files named "재하_긴장.png" go straight to their cells.
export function useBulk() {
  const { d, change, upload } = useEditor();
  const toast = useToast();
  return async (files: File[]) => {
    const lost: string[] = [];
    let n = 0;
    for (const file of files) {
      const stem = file.name
        .normalize("NFC")
        .replace(/\.[^.]+$/, "")
        .trim();
      const i = stem.indexOf("_");
      const [who, what] =
        i < 0 ? [stem, "기본"] : [stem.slice(0, i), stem.slice(i + 1)];
      const cast = d.cast.find((c) => c.name.trim() === who.trim());
      const mood = what.trim().replace(/[|\[\]]/g, "");
      const place = d.backgrounds.find((b) => b.name.trim() === stem);
      if ((!cast && !place) || (cast && (!mood || mood.length > 40))) {
        lost.push(file.name);
        continue;
      }
      const base = mood === "기본";
      const id = await upload(
        file,
        place ? "background" : base ? "portrait" : "expression",
        stem,
      );
      if (!id) continue;
      n++;
      change((d) => {
        if (place && !cast) {
          const b = d.backgrounds.find((b) => b.name === place.name);
          if (b) b.assetId = id;
          return;
        }
        if (!base && !d.emotions.includes(mood)) {
          if (d.emotions.length >= 19) return;
          d.emotions.push(mood);
        }
        setImage(d, cast!.id, base ? null : mood, id);
      });
    }
    toast(
      (n ? n + "장을 넣었어요. " : "") +
        (lost.length
          ? "이름을 찾지 못한 파일: " +
            lost.slice(0, 3).join(", ") +
            (lost.length > 3 ? " 외 " + (lost.length - 3) + "개" : "") +
            ". ‘재하_긴장’처럼 지어 주세요."
          : ""),
    );
  };
}
