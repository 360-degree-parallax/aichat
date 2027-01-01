"use client";
import { strengths, type Moment } from "../lib/cue";
import { hush, play } from "./sound";
import { shake } from "./motion";
// A scene set: picture, light, letters, sound and vibration on one clock.
// The next line stops it at once, so it never holds up the reading.
export type Feel = {
  // The reader's own taste on top of the author's strength. 0 shows nothing.
  k: number;
  // The device asks for less motion: only light and letters change.
  calm: boolean;
  volume: number;
  buzz: boolean;
};
type Air = "ember" | "petal" | "dust";
const counts: Record<Air, number> = { ember: 46, petal: 24, dust: 38 };
const paint: Record<Air, string[]> = {
  ember: ["#ff6a2b", "#ffb04a"],
  petal: ["#ffb3cf"],
  dust: ["#ffe9c4"],
};
// Vibrates, or gives a small knock on phones whose browser cannot.
export function buzz(page: Element, pattern: number[], calm = false) {
  if (calm) return;
  if ("vibrate" in navigator) {
    // Browsers ignore it before the first touch, with a warning.
    if (navigator.userActivation?.hasBeenActive ?? true)
      navigator.vibrate(pattern);
    return;
  }
  let at = 0;
  pattern.forEach((ms, i) => {
    if (i % 2 === 0 && ms >= 40)
      page.animate(
        [
          { transform: "none" },
          { transform: "translateY(2px)" },
          { transform: "none" },
        ],
        { duration: 110, delay: at, composite: "add" },
      );
    at += ms;
  });
}
export function moment(root: HTMLElement, set: Moment, feel: Feel) {
  const k = strengths[set.strength] * feel.k;
  const { calm } = feel;
  const shown = k > 0;
  const running: Animation[] = [];
  const held: Element[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  let frame = 0;
  let over = false;
  const layer = (name: string) =>
    root.querySelector<HTMLElement>('[data-fx="' + name + '"]');
  // Looked up when needed, since a picture may still be on its way.
  const picture = () =>
    [...root.querySelectorAll<HTMLElement>("[data-picture]")].at(-1);
  const line = () =>
    [...root.querySelectorAll<HTMLElement>("[data-line]")].at(-1);
  const letters = () => [
    ...(line()?.querySelectorAll<HTMLElement>("[data-letter]") ?? []),
  ];
  const animate = (
    el: Element | null | undefined,
    frames: Keyframe[],
    duration: number,
    more: KeyframeAnimationOptions = {},
  ) => {
    if (!el || !shown || (calm && frames.some((f) => f.transform))) return;
    running.push(
      el.animate(frames, {
        duration,
        easing: "ease-out",
        composite: frames.some((f) => f.opacity !== undefined)
          ? "replace"
          : "add",
        ...more,
      }),
    );
  };
  const hold = (frames: Keyframe[], ms: number, easing = "ease-in-out") => {
    const el = picture();
    if (el) held.push(el);
    animate(el, frames, ms, { fill: "forwards", easing });
  };
  const at = (ms: number, run: () => void) => {
    if (ms) timers.push(setTimeout(run, ms));
    else run();
  };
  const sound = (id: string) => play(id, feel.volume);
  const feelIt = (pattern: number[]) => {
    if (feel.buzz && shown)
      buzz(
        root,
        pattern.map((ms, i) =>
          i % 2 ? ms : Math.round(ms * Math.min(1.4, Math.max(0.5, k))),
        ),
        calm,
      );
  };
  // --- what a set is made of
  const jolt = (power: number, seconds: number, speed: number) => {
    if (shown && !calm)
      running.push(shake(root, { power: power * k, speed, seconds }, true));
  };
  const near = (zoom: number, ms: number, easing?: string) =>
    hold(
      [
        { transform: "scale(1)" },
        { transform: `scale(${1 + (zoom - 1) * Math.min(k, 1.4)})` },
      ],
      ms,
      easing,
    );
  const flash = (peak: number, ms: number) => {
    const veil = layer("veil");
    if (!veil) return;
    veil.style.background = "#fff";
    animate(
      veil,
      [
        { opacity: Math.min(0.95, peak * (0.4 + k * 0.6) * (calm ? 0.4 : 1)) },
        { opacity: 0 },
      ],
      ms,
    );
  };
  const pulse = (color: string, ms: number) => {
    const glow = layer("glow");
    if (!glow) return;
    glow.style.background = `radial-gradient(95% 66% at 50% 47%, transparent 45%, ${color})`;
    const top = Math.min(1, (calm ? 0.5 : 0.8) * k);
    animate(
      glow,
      [
        { opacity: 0 },
        { opacity: top, offset: 0.1 },
        { opacity: top * 0.25, offset: 0.45 },
        { opacity: top, offset: 0.55 },
        { opacity: 0 },
      ],
      ms,
    );
  };
  const tint = (from: string, to: string, ms: number) =>
    hold([{ filter: from }, { filter: to }], ms);
  const slam = () =>
    animate(
      line(),
      [
        { transform: `scale(${1 + 0.7 * k})`, opacity: 0 },
        { transform: "scale(.97)", opacity: 1, offset: 0.6 },
        { transform: "none", opacity: 1 },
      ],
      380,
      { composite: "replace" },
    );
  // Letters come one by one. Until their turn they keep their place, unseen.
  const write = (wait: number, each: number, most: number, soft = false) => {
    const all = letters();
    const step = Math.min(each, most / Math.max(1, all.length));
    all.forEach((el, i) =>
      animate(
        el,
        soft
          ? [
              { opacity: 0, filter: "blur(6px)" },
              { opacity: 1, filter: "blur(0)" },
            ]
          : [{ opacity: 0 }, { opacity: 1 }],
        soft ? 700 : 60,
        { delay: wait + i * step, fill: "backwards" },
      ),
    );
  };
  const shiver = (ms: number) => {
    if (calm) return;
    const size = 1.5 * Math.min(1.6, k);
    letters().forEach((el, i) =>
      animate(
        el,
        Array.from({ length: 15 }, (_, j) => ({
          left: (j % 14 ? Math.sin(i * 3 + j * 5) * size : 0) + "px",
          top: (j % 14 ? Math.cos(i * 5 + j * 4) * size : 0) + "px",
        })),
        ms,
        { composite: "replace", easing: "linear" },
      ),
    );
  };
  const fill = (kind: Air, ms: number) => {
    const canvas = layer("air") as HTMLCanvasElement | null;
    const pen = canvas?.getContext("2d");
    if (!canvas || !pen || !shown || calm) return;
    const w = (canvas.width = canvas.clientWidth);
    const h = (canvas.height = canvas.clientHeight);
    const weak = (navigator.hardwareConcurrency ?? 8) <= 4 ? 0.5 : 1;
    const bits = Array.from(
      { length: Math.round(counts[kind] * Math.min(1.5, k) * weak) },
      () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random(),
        t: Math.random() * 6,
      }),
    );
    let last = performance.now();
    const began = last;
    const draw = (now: number) => {
      pen.clearRect(0, 0, w, h);
      const age = now - began;
      if (over || age > ms) return;
      // The same speed on fast and slow screens.
      const d = Math.min(3, (now - last) / 16.7);
      last = now;
      const seen = Math.max(0, Math.min(1, age / 400, (ms - age) / 600));
      for (const b of bits) {
        b.t += 0.02 * d;
        b.x += Math.sin(b.t) * (kind === "dust" ? 0.25 : 0.8) * d;
        b.y +=
          (kind === "petal"
            ? 0.9 + b.r
            : kind === "ember"
              ? -1 - b.r * 1.6
              : -0.15) * d;
        if (b.y > h + 12) b.y = -10;
        if (b.y < -12) b.y = h + 10;
        pen.globalAlpha = seen * (0.35 + b.r * 0.6);
        pen.fillStyle = paint[kind][Math.floor(b.r * paint[kind].length)];
        pen.beginPath();
        if (kind === "petal")
          pen.ellipse(b.x, b.y, 4 + b.r * 3, 2 + b.r * 1.5, b.t, 0, 7);
        else pen.arc(b.x, b.y, 0.7 + b.r * 1.7, 0, 7);
        pen.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
  };
  // --- the sets
  const sets: Record<Moment["name"], () => void> = {
    폭발() {
      // A held breath first. It gives the blow its weight.
      animate(line(), [{ opacity: 0 }, { opacity: 0 }], 220, {
        fill: "backwards",
      });
      at(220, () => {
        jolt(8, 0.5, 6);
        flash(0.9, 450);
        slam();
        sound("boom");
        feelIt([90, 40, 60, 50, 50, 60, 40]);
      });
      at(700, () => jolt(3.6, 1.2, 6));
      at(450, () => fill("ember", 3600));
    },
    심쿵() {
      near(1.13, 900, "cubic-bezier(.3,0,.2,1)");
      write(250, 55, 1500, true);
      at(500, () => {
        pulse("#e8488d", 1900);
        sound("beat");
        feelIt([35, 190, 50, 675, 35, 190, 50]);
      });
      at(500, () => fill("petal", 3800));
    },
    위협() {
      near(1.17, 3200);
      write(300, 65, 1800);
      sound("dread");
      at(500, () => {
        pulse("#b3101f", 2100);
        feelIt([40, 160, 60, 790, 40, 160, 60]);
      });
      at(1000, () => jolt(1, 1.3, 9));
    },
    "저주 발작"() {
      jolt(1.2, 1.5, 9);
      pulse("#c3122f", 2100);
      sound("beat");
      feelIt([20, 40, 20, 40, 20, 40, 60, 700, 40, 120, 60]);
      at(600, () => {
        const tilt = 3 * Math.min(1.3, k);
        animate(
          picture(),
          [
            { transform: "none", filter: "blur(0)" },
            {
              transform: `scale(1.1) rotate(${-tilt}deg)`,
              filter: `blur(${1.5 * k}px)`,
            },
            {
              transform: `scale(1.13) rotate(${tilt}deg)`,
              filter: `blur(${3 * k}px)`,
            },
            { transform: "none", filter: "blur(0)" },
          ],
          1700,
          { easing: "ease-in-out" },
        );
        shiver(1400);
      });
      at(2300, () => {
        jolt(6, 0.45, 6);
        sound("boom");
        feelIt([80]);
      });
    },
    정적() {
      hush(true);
      tint("grayscale(0) contrast(1)", "grayscale(1) contrast(1.12)", 500);
      at(300, () => near(1.1, 3200));
      write(900, 80, 2200);
    },
    회상() {
      flash(0.6, 900);
      tint(
        "sepia(0) brightness(1) blur(0)",
        `sepia(.7) brightness(1.12) blur(${0.8 * Math.min(1.5, k)}px)`,
        900,
      );
      hold(
        [
          { transform: `scale(${1 + 0.22 * Math.min(1.4, k)})` },
          { transform: "scale(1)" },
        ],
        2800,
      );
      sound("glow");
      write(350, 55, 1600, true);
      fill("dust", 4600);
    },
  };
  sets[set.name]();
  return () => {
    over = true;
    timers.forEach(clearTimeout);
    cancelAnimationFrame(frame);
    const canvas = layer("air") as HTMLCanvasElement | null;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    hush(false);
    if (feel.buzz && "vibrate" in navigator) navigator.vibrate(0);
    // What was held eases back. What was passing just ends.
    const back = [...new Set(held)].map((el) => {
      const { filter, transform } = getComputedStyle(el);
      return { el, filter, transform };
    });
    running.forEach((a) => a.cancel());
    for (const { el, filter, transform } of back)
      if (el.isConnected)
        el.animate(
          [
            { filter, transform },
            { filter: "none", transform: "none" },
          ],
          { duration: 350, easing: "ease-out" },
        );
  };
}
