"use client";
import { useEffect, useRef, useState } from "react";
import { assetUrl } from "../lib/browser";
import type { Story } from "../lib/realm";

let runtime: Promise<string> | undefined;
const load = () =>
  (runtime ??= fetch("/world.js").then(
    (r) => {
      if (!r.ok) throw Error("runtime");
      return r.text();
    },
    (e) => {
      runtime = undefined;
      throw e;
    },
  ));
// An author's page in its closed frame. It is handed what it may know and can
// only ask for the few things answered here.
export function Realm({
  title,
  code,
  data,
  story,
  images,
  still,
  onSave,
  onBack,
  onError,
  onReady,
}: {
  title: string;
  code: string;
  data: unknown;
  story: Story;
  images: Record<string, string>;
  // A small picture of the page, which nobody can press.
  still?: boolean;
  onSave?: (data: unknown) => void;
  onBack?: () => void;
  onError?: (text: string, fatal: boolean) => void;
  onReady?: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const now = { code, data, story, images, still };
  const given = useRef({ ...now, onSave, onBack, onError, onReady });
  useEffect(() => {
    given.current = { ...now, onSave, onBack, onError, onReady };
  });
  useEffect(() => {
    let on = true;
    const post = (message: object) =>
      // The frame has no origin to name. Only this window holds it.
      on && frame.current?.contentWindow?.postMessage(message, "*");
    const hear = async (e: MessageEvent) => {
      const g = given.current;
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const m = e.data ?? {};
      if (m.type === "waiting") {
        const { code, data, story, still } = g;
        load().then(
          (runtime) =>
            post({ type: "open", runtime, code, data, story, still }),
          () => g.onError?.("불러오지 못했어요.", true),
        );
      } else if (m.type === "image" && typeof m.name === "string") {
        const id = Object.hasOwn(g.images, m.name) && g.images[m.name];
        const blob = id
          ? await assetUrl(id)
              .then((url) => fetch(url))
              .then((r) => r.blob())
              .catch(() => null)
          : null;
        post({ type: "image", name: m.name, blob });
      } else if (m.type === "save" && !g.still) g.onSave?.(m.data);
      else if (m.type === "back" && !g.still) g.onBack?.();
      else if (m.type === "error")
        g.onError?.(String(m.text).slice(0, 300), !!m.fatal);
      else if (m.type === "ready") g.onReady?.();
    };
    addEventListener("message", hear);
    return () => {
      on = false;
      removeEventListener("message", hear);
    };
  }, []);
  return (
    <iframe
      key={code}
      ref={frame}
      src="/frame.html"
      title={title}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      inert={still}
      tabIndex={still ? -1 : undefined}
      aria-hidden={still}
      className="block h-full w-full border-0"
    />
  );
}
