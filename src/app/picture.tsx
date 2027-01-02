"use client";
import { useEffect, useState } from "react";
// The studio frames a picture exactly as the reader will see it.
// Someone cut out stands lower, so their hair clears the row of buttons.
// It covers the frame but is never cut to it, so moving it brings the rest of
// the picture into view.
export function Picture({
  url,
  face,
  at = face ? 0 : 12,
}: {
  url: string;
  face?: boolean;
  // Which height of a tall picture meets the same height of the frame.
  at?: number;
}) {
  const [size, setSize] = useState<{ url: string; ratio: number }>();
  const ratio = size?.url === url ? size.ratio : 0;
  return (
    <span
      className={
        "absolute inset-0 [container-type:size] " +
        (face ? "top-[50px]! bottom-[-50px]!" : "st-fade")
      }
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt=""
        draggable={false}
        onLoad={(e) => {
          const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
          if (w && h) setSize({ url, ratio: w / h });
        }}
        className={
          "absolute max-w-none " +
          (ratio ? "" : "inset-0 h-full w-full object-cover")
        }
        style={
          ratio
            ? {
                left: "50%",
                top: at + "%",
                width: `max(100cqw, ${ratio * 100}cqh)`,
                aspectRatio: ratio,
                translate: `-50% ${-at}%`,
              }
            : { objectPosition: "50% " + at + "%" }
        }
      />
    </span>
  );
}
// Whether a picture was cut out, so that the place can show around it.
const cut = new Map<string, Promise<boolean>>();
export function useCut(url: string | null) {
  const [state, set] = useState<{ url: string; cut: boolean }>();
  useEffect(() => {
    if (!url) return;
    let on = true;
    let ask = cut.get(url);
    if (!ask) {
      ask = (async () => {
        const img = new window.Image();
        img.src = url;
        await img.decode();
        const box = document.createElement("canvas");
        box.width = box.height = 8;
        const pen = box.getContext("2d")!;
        pen.drawImage(img, 0, 0, 8, 8);
        const { data } = pen.getImageData(0, 0, 8, 1);
        return data[3] < 128 || data[31] < 128;
      })().catch(() => false);
      cut.set(url, ask);
    }
    ask.then((cut) => on && set({ url, cut }));
    return () => {
      on = false;
    };
  }, [url]);
  return state?.url === url ? state?.cut : undefined;
}
