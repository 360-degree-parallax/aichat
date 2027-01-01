"use client";
import { useState } from "react";
import { lockup, logoNames, logoOf } from "../../../lib/logo";
import { toneOf } from "../../../lib/tone";
import { light } from "../../mood";
import { looks, Title } from "../../title";
import { Button, Files, Icon, Label, Pic, useToast } from "../ui";
import { useEditor } from "./editor";

const wide = 1.6;
// A logo is laid over the picture, so it has to be see-through and wide. The
// empty margin is cut off, which keeps every logo the same size on a card.
async function trim(file: File) {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw Error("PNG나 WebP 이미지로 올려 주세요.");
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 2000 / Math.max(image.width, image.height));
  const w = (canvas.width = Math.max(1, Math.round(image.width * scale)));
  const h = (canvas.height = Math.max(1, Math.round(image.height * scale)));
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.drawImage(image, 0, 0, w, h);
  const { data } = pen.getImageData(0, 0, w, h);
  let [left, top, right, bottom, clear] = [w, h, -1, -1, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 12) {
        clear++;
        continue;
      }
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  if (clear < w * h * 0.05)
    throw Error("배경이 투명한 PNG로 올려 주세요. 지금은 네모난 그림이에요.");
  if (right < 0) throw Error("빈 이미지예요. 다른 파일을 올려 주세요.");
  const cw = right - left + 1;
  const ch = bottom - top + 1;
  if (cw / ch < wide)
    throw Error("가로로 긴 로고를 올려 주세요. 가로 3, 세로 1쯤이 좋아요.");
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  out.getContext("2d")!.drawImage(canvas, left, top, cw, ch, 0, 0, cw, ch);
  const blob = await new Promise<Blob | null>((r) =>
    out.toBlob(r, "image/png"),
  );
  return new File([blob!], "logo.png", { type: "image/png" });
}
export function Logo() {
  const { d, work, change, upload } = useEditor();
  const toast = useToast();
  const tone = light(toneOf(work.id, d.tone));
  const style = logoOf(d.lettering?.style);
  const words = d.title.trim().split(/\s+/).filter(Boolean);
  const large = lockup(d.title, d.lettering?.accent).find((l) => l.large)!.text;
  // Where the large phrase sits among the words of the title.
  const size = large ? large.split(" ").length : 0;
  const from = words.findIndex((_, i) =>
    large.split(" ").every((w, n) => words[i + n] === w),
  );
  const pick = (i: number) => {
    const grow = i === from - 1 || i === from + size;
    const a = grow ? Math.min(i, from) : i;
    const b = grow ? Math.max(i, from + size - 1) : i;
    change(
      (d) =>
        void (d.lettering = { style, accent: words.slice(a, b + 1).join(" ") }),
    );
  };
  return (
    <div className="flex flex-col gap-3">
      <Label text="작품 로고" />
      <p className="-mt-2 text-[13px] text-[#71717A]">
        표지 위 제목 자리에 올라가요. 직접 만든 로고가 없으면 글자 로고를 골라
        주세요.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Files
          label={d.logo ? "로고 바꾸기" : "로고 올리기"}
          className="flex aspect-[3/1] w-[300px] items-center justify-center overflow-hidden rounded-[14px] border border-dashed border-[#A1A1AA]"
          onFiles={async ([file]) => {
            const ready = await trim(file).catch((e: Error) => {
              toast(e.message);
              return null;
            });
            if (!ready) return;
            const id = await upload(
              ready,
              "cover",
              (d.title || "작품") + " 로고",
            );
            if (id) change((d) => void (d.logo = id));
          }}
        >
          {d.logo ? (
            <Pic
              id={d.logo}
              alt="작품 로고"
              className="h-full w-full bg-transparent! p-4 [&_img]:object-contain"
            />
          ) : (
            <span className="flex flex-col items-center gap-1 text-[13px] font-semibold">
              <Icon name="plus" size={18} />
              로고 올리기
              <span className="font-normal text-[#71717A]">
                가로 1200 × 세로 400, 투명 PNG
              </span>
            </span>
          )}
        </Files>
        {d.logo && (
          <Button
            look="plain"
            onClick={() => change((d) => void (d.logo = undefined))}
          >
            글자 로고로 되돌리기
          </Button>
        )}
      </div>
      {!d.logo && !!words.length && (
        <>
          <div
            role="radiogroup"
            aria-label="글자 로고"
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
          >
            {logoNames.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={n === style}
                aria-label={looks[n].name}
                style={tone}
                onClick={() =>
                  change(
                    (d) => void (d.lettering = { ...d.lettering, style: n }),
                  )
                }
                className={
                  "relative flex h-[124px] flex-col items-center justify-center overflow-hidden rounded-[14px] px-3 pb-6 pt-3 ring-inset " +
                  (n === style
                    ? "ring-2 ring-[#FF5C9A]"
                    : "ring-1 ring-white/20")
                }
              >
                <span
                  aria-hidden
                  className="absolute inset-0 -z-10 bg-[radial-gradient(90%_120%_at_50%_110%,color-mix(in_srgb,var(--key)_45%,transparent),var(--deep))]"
                />
                <span className="flex h-full w-full items-center [&_svg]:max-h-[78px]">
                  <Title
                    bare
                    as="div"
                    work={{
                      title: d.title,
                      lettering: { ...d.lettering, style: n },
                    }}
                  />
                </span>
                <span className="absolute inset-x-0 bottom-2 text-center text-[12px] font-semibold">
                  {looks[n].name}
                </span>
              </button>
            ))}
          </div>
          {words.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] text-[#71717A]">크게 쓸 말</span>
              {words.map((w, i) => {
                const on = i >= from && i < from + size;
                return (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={on}
                    onClick={() => pick(i)}
                    className={
                      "h-9 rounded-full px-4 font-semibold " +
                      (on
                        ? "bg-[#18181B] text-white"
                        : "border border-[#E4E4E7] hover:bg-[#F8F8FA]")
                    }
                  >
                    {w}
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
