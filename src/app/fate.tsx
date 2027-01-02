"use client";
import { useEffect, useRef, type CSSProperties } from "react";
import { outcomes, type Fate } from "../lib/fate";
import { useImage } from "../lib/browser";
import { buzz } from "./moment";
import { play } from "./sound";
// Three cards come up, one is lifted, and how it turns tells how it went.
// It waits face down for as long as the server needs to decide.
export type Draw = { said: string; fate?: Fate | null };
const tones = {
  success: ["#ff9ccb", "#ff6ba6"],
  near: ["#c9a6f0", "#b98cf5"],
  failure: ["#7d6f86", "#8a3350"],
};
const spring = "cubic-bezier(.2,1.35,.4,1)";
const at = (x: number, y: number, turn: number, size = 1) =>
  `translate3d(${x}px,${y}px,0) rotate(${turn}deg) scale(${size})`;
const Back = () => (
  <svg viewBox="0 0 184 276" fill="none" stroke="#d9a7e0" aria-hidden>
    <rect x="9" y="9" width="166" height="258" rx="9" opacity=".6" />
    <rect x="14" y="14" width="156" height="248" rx="6" opacity=".3" />
    <g transform="translate(92 138)">
      {Array.from({ length: 12 }, (_, i) => (
        <ellipse
          key={i}
          rx="13"
          ry="50"
          cy="-34"
          transform={`rotate(${i * 30})`}
          opacity={i % 2 ? 0.35 : 0.75}
        />
      ))}
      <circle r="15" fill="#1b1028" />
      <path
        d="M0-9 2.6-2.6 9 0 2.6 2.6 0 9-2.6 2.6-9 0-2.6-2.6Z"
        fill="#ffd3ee"
        stroke="none"
      />
    </g>
    <path d="M92 26l5 9-5 9-5-9zM92 232l5 9-5 9-5-9z" opacity=".8" />
  </svg>
);
export function FateCard({
  draw,
  picture,
  volume,
  shaken,
  still,
  onDone,
}: {
  draw: Draw;
  picture?: string | null;
  volume: number;
  shaken: boolean;
  still: boolean;
  onDone: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const url = useImage(picture);
  const { fate } = draw;
  // When the lifted card is ready to be turned.
  const ready = useRef(0);
  const last = useRef({ volume, shaken, still, onDone });
  useEffect(() => {
    last.current = { volume, shaken, still, onDone };
  });
  // A tap before the answer is known still counts.
  const eager = useRef(false);
  const hurry = useRef(() => void (eager.current = true));
  const calm = () =>
    last.current.still ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  const part = (name: string) =>
    root.current!.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
  useEffect(() => {
    const cards = [0, 1, 2].map((i) => part("card" + i));
    const run = (
      el: Element,
      frames: Keyframe[],
      delay: number,
      duration: number,
      easing = "ease-out",
      fill: FillMode = "forwards",
    ) => el.animate(frames, { delay, duration, easing, fill });
    run(part("dim"), [{ opacity: 0 }, { opacity: 1 }], 0, 420);
    run(part("said"), [{ opacity: 0 }, { opacity: 1 }], 260, 420);
    if (calm()) {
      run(cards[1], [{ opacity: 0 }, { opacity: 1 }], 0, 300);
      ready.current = performance.now() + 500;
      return;
    }
    cards.forEach((card, i) => {
      const s = i - 1;
      run(
        card,
        [
          { opacity: 0, transform: at(0, 420, s * -30, 0.7) },
          { opacity: 1, offset: 0.25 },
          { opacity: 1, transform: at(s * 88, Math.abs(s) * 16, s * 11) },
        ],
        120 + i * 85,
        560,
        spring,
      );
      if (!s) {
        run(
          card,
          [
            { transform: at(0, 0, 0) },
            { transform: at(0, -14, 0, 0.96) },
            { transform: at(0, 0, 0) },
          ],
          900,
          420,
          "ease-in-out",
        );
        run(
          card,
          [{ transform: at(0, 0, 0) }, { transform: at(0, -16, 0, 1.1) }],
          1340,
          330,
        );
        run(card, [{ zIndex: 3 }, { zIndex: 3 }], 1340, 1);
        // It trembles until it may be turned.
        card.animate(
          [0, -1.2, 1.4, -1.5, 1.2, 0].map((x) => ({
            transform: at(x, 0, x * 0.4),
          })),
          {
            delay: 1690,
            duration: 420,
            iterations: Infinity,
            composite: "add",
          },
        );
        return;
      }
      run(
        card,
        [
          { transform: at(s * 88, 16, s * 11) },
          { transform: at(0, s * 34, 0, 1 + s * 0.07) },
          { transform: at(-s * 88, 16, -s * 11) },
        ],
        880,
        440,
        "ease-in-out",
      );
      run(
        card,
        [
          { transform: at(-s * 88, 16, -s * 11), opacity: 1 },
          { transform: at(-s * 104, 40, -s * 15, 0.9), opacity: 0.3 },
        ],
        1340,
        360,
      );
    });
    run(
      part("halo"),
      [
        { opacity: 0, transform: "scale(.4)" },
        { opacity: 0.5, transform: "scale(.72)" },
      ],
      1420,
      580,
      "ease-in",
    );
    const sounds = [120, 900].map((ms) =>
      setTimeout(() => play("deal", last.current.volume), ms),
    );
    ready.current = performance.now() + 2000;
    return () => {
      sounds.forEach(clearTimeout);
      root.current?.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    };
  }, []);
  // No card after all: the answer failed, or the choice had nothing to weigh.
  useEffect(() => {
    if (fate === null) last.current.onDone();
  }, [fate]);
  useEffect(() => {
    if (!fate) return;
    const { result } = fate;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let turned = false,
      leaving = false;
    const go = (
      name: string | Element,
      frames: Keyframe[],
      delay: number,
      duration: number,
      easing = "ease-out",
    ) =>
      (typeof name === "string" ? part(name) : name).animate(frames, {
        delay,
        duration,
        easing,
        fill: "forwards",
      });
    const leave = () => {
      if (leaving) return;
      leaving = true;
      const fall = result === "failure" && !calm();
      go(
        "card1",
        [
          { opacity: 1 },
          {
            opacity: 0,
            transform: fall ? at(26, 430, 26, 0.9) : at(0, 190, 0, 0.42),
          },
        ],
        0,
        fall ? 560 : 460,
        "cubic-bezier(.6,0,.9,.5)",
      );
      for (const n of ["card0", "card2", "halo", "said"])
        go(n, [{ opacity: 0 }], 0, 300);
      go("dim", [{ opacity: 0 }], 120, 460);
      timers.push(setTimeout(() => last.current.onDone(), 600));
    };
    const show = () => {
      turned = true;
      const { volume, shaken } = last.current;
      const hum = (pattern: number[]) =>
        shaken && buzz(root.current!, pattern, calm());
      const turn = "rotateY(180deg)";
      if (calm()) {
        go("face", [{ transform: turn }], 0, 1);
        play(result === "failure" ? "down" : "up", volume);
        timers.push(setTimeout(leave, 1600));
        return;
      }
      // The tremble stops as it turns.
      for (const a of part("card1").getAnimations())
        if (a.effect!.getTiming().iterations === Infinity) a.cancel();
      const later = (ms: number, job: () => void) =>
        timers.push(setTimeout(job, ms));
      play("flip", volume);
      if (result === "success") {
        go(
          "face",
          [
            { transform: "rotateY(0)" },
            { transform: "rotateY(198deg)", offset: 0.72 },
            { transform: turn },
          ],
          0,
          620,
          "cubic-bezier(.5,0,.1,1)",
        );
        go(
          "flash",
          [{ opacity: 0 }, { opacity: 0.45 }, { opacity: 0 }],
          210,
          420,
        );
        go(
          "halo",
          [
            { opacity: 1, transform: "scale(1.3)", offset: 0.3 },
            { opacity: 0.5, transform: "scale(1)" },
          ],
          220,
          1000,
        );
        go(
          "rays",
          [
            { opacity: 0, transform: "rotate(0) scale(.5)" },
            { opacity: 0.9, offset: 0.25 },
            { opacity: 0, transform: "rotate(34deg) scale(1.15)" },
          ],
          220,
          1500,
        );
        go(
          "card1",
          [
            { transform: at(0, -20, 0, 1.2), offset: 0.35 },
            { transform: at(0, -10, 0, 1.08) },
          ],
          230,
          620,
          spring,
        );
        [...part("sparks").children].forEach((e, i) => {
          const far = 150 + (i % 5) * 34;
          const x = Math.cos(i * 2.4) * far,
            y = Math.sin(i * 2.4) * far + 50;
          go(
            e,
            [
              { opacity: 1, transform: "none" },
              { opacity: 1, offset: 0.5 },
              { opacity: 0, transform: `translate(${x}px,${y}px) scale(.3)` },
            ],
            250,
            900 + (i % 4) * 160,
            "cubic-bezier(.1,.8,.3,1)",
          );
        });
        go("dim", [{ opacity: 0.72 }], 260, 700);
        later(240, () => {
          play("up", volume);
          hum([18, 40, 30]);
        });
      } else if (result === "near") {
        // It stops halfway, almost falls back, and just makes it.
        go(
          "face",
          [
            { transform: "rotateY(0)", easing: "ease-out" },
            {
              transform: "rotateY(82deg)",
              offset: 0.3,
              easing: "ease-in-out",
            },
            {
              transform: "rotateY(66deg)",
              offset: 0.58,
              easing: "cubic-bezier(.6,0,.2,1)",
            },
            { transform: turn },
          ],
          0,
          1180,
          "linear",
        );
        go(
          "halo",
          [
            { opacity: 0.2, transform: "scale(.6)", offset: 0.55 },
            { opacity: 0.75, transform: "scale(1)", offset: 0.85 },
            { opacity: 0.35, transform: "scale(.9)" },
          ],
          0,
          1400,
        );
        go("card1", [{ transform: at(0, -12, -3.5, 1.08) }], 1000, 420, spring);
        [...part("sparks").children].slice(0, 7).forEach((e, i) =>
          go(
            e,
            [
              { opacity: 1, transform: `translate(${(i - 3) * 24}px,-120px)` },
              {
                opacity: 0,
                transform: `translate(${(i - 3) * 30}px,${60 + (i % 3) * 40}px)`,
              },
            ],
            1000 + i * 60,
            1100,
            "ease-in",
          ),
        );
        later(1000, () => {
          play("pick", volume);
          hum([14]);
        });
      } else {
        // It drops over, cracks, and goes cold.
        go(
          "face",
          [{ transform: "rotateY(0)" }, { transform: turn }],
          0,
          360,
          "cubic-bezier(.7,0,1,.7)",
        );
        go("halo", [{ opacity: 0 }], 0, 260);
        root.current!.animate(
          [0, -9, 8, -6, 4, -2, 0].map((x) => ({
            transform: `translate(${x}px,${Math.abs(x) / 2}px)`,
          })),
          { delay: 350, duration: 330 },
        );
        go("crack", [{ opacity: 1 }, { opacity: 1 }], 350, 1);
        go(
          part("crack").firstElementChild!,
          [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
          350,
          240,
        );
        go(
          "front",
          [
            { filter: "grayscale(0) brightness(1)" },
            { filter: "grayscale(1) brightness(.72)" },
          ],
          420,
          620,
        );
        go(
          "card1",
          [
            { transform: at(0, 2, 2, 1.02), offset: 0.3 },
            { transform: at(0, 8, 7) },
          ],
          350,
          900,
          "cubic-bezier(.3,.7,.3,1)",
        );
        later(350, () => {
          play("crack", volume);
          hum([70]);
        });
      }
      later(result === "near" ? 2450 : 2000, leave);
    };
    const wait = setTimeout(
      show,
      Math.max(0, ready.current - performance.now()),
    );
    timers.push(wait);
    // A tap turns it now, and a second one goes on with the story.
    hurry.current = () => {
      if (turned) return leave();
      clearTimeout(wait);
      for (const a of root.current!.getAnimations({ subtree: true }))
        if (a.effect!.getTiming().iterations !== Infinity) a.finish();
      show();
    };
    if (eager.current) hurry.current();
    return () => timers.forEach(clearTimeout);
  }, [fate]);
  const [edge, spark] = tones[fate?.result ?? "near"];
  return (
    <div
      ref={root}
      className="fate"
      style={{ "--edge": edge, "--spark": spark } as CSSProperties}
      onClick={(e) => {
        e.stopPropagation();
        hurry.current();
      }}
    >
      <div data-part="dim" className="fate-dim" />
      <div className="fate-deck">
        <div data-part="rays" className="fate-rays" />
        <div data-part="halo" className="fate-halo" />
        {[0, 1, 2].map((i) => (
          <div key={i} data-part={"card" + i} className="fate-card">
            <div data-part={i === 1 ? "face" : undefined} className="fate-body">
              <div className="fate-side fate-back">
                <Back />
              </div>
              {i === 1 && (
                <div data-part="front" className="fate-side fate-front">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {url && <img src={url} alt="" />}
                  {fate && (
                    <div>
                      <b>{outcomes[fate.result]}</b>
                      <small>
                        {fate.ability} +{fate.gain}
                      </small>
                    </div>
                  )}
                  <svg
                    data-part="crack"
                    viewBox="0 0 184 276"
                    fill="none"
                    stroke="#f3dbe4"
                    strokeWidth="1.6"
                    aria-hidden
                  >
                    <path
                      pathLength={1}
                      strokeDasharray={1}
                      strokeDashoffset={1}
                      d="M118 0 102 44 124 78 88 120 106 158 70 204 84 236 62 276M102 44 60 62M124 78 184 92M88 120 30 132M106 158 150 186M70 204 20 214"
                    />
                  </svg>
                </div>
              )}
            </div>
          </div>
        ))}
        <div data-part="sparks" className="fate-sparks">
          {Array.from({ length: 26 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
      </div>
      <p data-part="said" className="fate-said">
        {draw.said}
      </p>
      <div data-part="flash" className="fate-flash" />
      <span role="status" className="sr-only">
        {fate
          ? `${outcomes[fate.result]}. ${fate.ability} ${fate.gain} 올랐어요`
          : "결과를 가리고 있어요"}
      </span>
    </div>
  );
}
