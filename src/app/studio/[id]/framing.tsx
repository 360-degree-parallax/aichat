"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useImage } from "../../../lib/browser";
import {
  colors,
  moments,
  rest,
  strengths,
  type Color,
  type Ease,
  type Effect,
  type Moment,
  type Motion,
  type Spot,
} from "../../../lib/cue";
import { Moving, placed, shake } from "../../motion";
import { moment } from "../../moment";
import { Layers, Letters, Picture } from "../../talk";
import { Button, Dialog, NumberInput, Select, Switch } from "../ui";
import { useEditor } from "./editor";

const level = (v: number, min: number, max: number) =>
  Math.round(Math.min(max, Math.max(min, v)) * 10) / 10;
const easeOptions: [Ease, string][] = [
  ["ease-in-out", "부드럽게"],
  ["linear", "일정하게"],
  ["ease-in", "천천히 시작"],
  ["ease-out", "천천히 끝"],
];
const plain: Motion = {
  from: rest,
  to: rest,
  seconds: 0,
  ease: "ease-in-out",
  loop: false,
};
const presets: [string, Motion][] = [
  ["고정", plain],
  [
    "다가가기",
    { ...plain, to: { x: 0, y: 0, zoom: 120 }, seconds: 6, ease: "ease-out" },
  ],
  [
    "물러나기",
    { ...plain, from: { x: 0, y: 0, zoom: 130 }, seconds: 6, ease: "ease-out" },
  ],
  [
    "옆으로 훑기",
    {
      ...plain,
      from: { x: 12, y: 0, zoom: 130 },
      to: { x: -12, y: 0, zoom: 130 },
      seconds: 8,
    },
  ],
  [
    "위로 훑기",
    {
      ...plain,
      from: { x: 0, y: -14, zoom: 130 },
      to: { x: 0, y: 14, zoom: 130 },
      seconds: 8,
    },
  ],
  [
    "숨쉬기",
    { ...plain, to: { x: 0, y: -1, zoom: 104 }, seconds: 3, loop: true },
  ],
  [
    "떨림",
    {
      ...plain,
      from: { x: 0, y: 0, zoom: 106 },
      to: { x: 0, y: 0, zoom: 106 },
      shake: { power: 2, speed: 7, seconds: 0 },
    },
  ],
];
// The picture exactly as framed on a phone. Drag to place, wheel to zoom.
function Frame({
  id,
  face,
  spot,
  onSpot,
  children,
}: {
  id: string;
  face?: boolean;
  spot: Spot;
  onSpot?: (spot: Spot) => void;
  children?: ReactNode;
}) {
  const url = useImage(id);
  const from = useRef<{ x: number; y: number; spot: Spot } | null>(null);
  return (
    <div
      role="group"
      aria-label="화면 미리보기"
      className={
        "relative mx-auto aspect-[10/11] w-full max-w-[280px] touch-none select-none overflow-hidden rounded-xl bg-[#0A080E] " +
        (onSpot ? "cursor-grab active:cursor-grabbing" : "")
      }
      onPointerDown={(e) => {
        if (!onSpot) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { x: e.clientX, y: e.clientY, spot };
      }}
      onPointerMove={(e) => {
        const start = from.current;
        if (!start || !onSpot) return;
        const box = e.currentTarget.getBoundingClientRect();
        onSpot({
          ...start.spot,
          x: level(
            start.spot.x + ((e.clientX - start.x) / box.width) * 100,
            -100,
            100,
          ),
          y: level(
            start.spot.y + ((e.clientY - start.y) / box.height) * 100,
            -100,
            100,
          ),
        });
      }}
      onPointerUp={() => (from.current = null)}
      onPointerCancel={() => (from.current = null)}
    >
      <div className="absolute inset-0">
        {url &&
          (children ?? (
            <div
              data-picture
              className="absolute inset-0"
              style={{ transform: placed(spot) }}
            >
              <Picture url={url} face={face} />
            </div>
          ))}
      </div>
      {onSpot && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(#fff6,#fff6),linear-gradient(#fff6,#fff6)] bg-[length:1px_100%,100%_1px] bg-center bg-no-repeat"
        />
      )}
    </div>
  );
}
function Spots({
  spot,
  onChange,
}: {
  spot: Spot;
  onChange: (spot: Spot) => void;
}) {
  return (
    <>
      <div className="flex gap-2">
        <NumberInput
          label="가로 X"
          value={spot.x}
          onChange={(v) => onChange({ ...spot, x: level(v ?? 0, -100, 100) })}
        />
        <NumberInput
          label="세로 Y"
          value={spot.y}
          onChange={(v) => onChange({ ...spot, y: level(v ?? 0, -100, 100) })}
        />
        <NumberInput
          label="확대 %"
          value={spot.zoom}
          onChange={(v) =>
            onChange({ ...spot, zoom: level(v ?? 100, 50, 300) })
          }
        />
      </div>
      <input
        type="range"
        aria-label="확대"
        className="accent-[#C42C6B]"
        min={50}
        max={300}
        value={spot.zoom}
        onChange={(e) => onChange({ ...spot, zoom: Number(e.target.value) })}
      />
    </>
  );
}
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
// Where one image stands and how it moves whenever it comes on.
export function Framing({ id, face }: { id: string; face?: boolean }) {
  const { d, change } = useEditor();
  const m = d.motions[id] ?? plain;
  const url = useImage(id);
  const [side, setSide] = useState<"from" | "to">("to");
  const [run, setRun] = useState(0);
  const moves = m.seconds > 0;
  // Without a choice the picture moves by itself, each in its own way.
  const auto = !d.motions[id];
  const put = (next: Motion) => {
    setRun(0);
    change((d) => void (d.motions[id] = next));
  };
  const place = (spot: Spot) =>
    put(moves ? { ...m, [side]: spot } : { ...m, from: spot, to: spot });
  const spot = moves ? m[side] : m.to;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <b>위치와 움직임</b>
        <Button
          small
          icon="play"
          disabled={!moves && !m.shake}
          onClick={() => setRun(run + 1)}
        >
          움직여 보기
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button
          small
          look={auto ? "soft" : "plain"}
          aria-pressed={auto}
          onClick={() => {
            setRun(0);
            change((d) => void delete d.motions[id]);
          }}
        >
          자동
        </Button>
        {presets.map(([name, p]) => (
          <Button
            key={name}
            small
            look={!auto && same(m, p) ? "soft" : "plain"}
            aria-pressed={!auto && same(m, p)}
            onClick={() => {
              put(p);
              setSide("to");
              if (p.seconds || p.shake) setRun(run + 1);
            }}
          >
            {name}
          </Button>
        ))}
      </div>
      {auto && (
        <p className="text-[13px] text-[#71717A]">
          {face
            ? "제자리에 가만히 서 있어요. 표정만 부드럽게 바뀌어요."
            : "그림이 나올 때마다 여덟 가지 움직임이 차례로 바뀌어요."}
        </p>
      )}
      <Frame id={id} face={face} spot={spot} onSpot={place}>
        {run > 0 && url ? (
          <Moving key={run} motion={m} spot={m.to} first move={null}>
            <Picture url={url} face={face} />
          </Moving>
        ) : undefined}
      </Frame>
      {moves && (
        <div className="flex gap-1.5">
          {(["from", "to"] as const).map((v) => (
            <Button
              key={v}
              small
              className="flex-1"
              look={side === v ? "dark" : "plain"}
              aria-pressed={side === v}
              onClick={() => {
                setSide(v);
                setRun(0);
              }}
            >
              {v === "from" ? "시작 위치" : "끝 위치"}
            </Button>
          ))}
        </div>
      )}
      <Spots spot={spot} onChange={place} />
      <div className="flex gap-2">
        <NumberInput
          label="움직이는 시간(초)"
          value={m.seconds}
          onChange={(v) => {
            const seconds = level(v ?? 0, 0, 60);
            // Standing still means one place only.
            put({ ...m, seconds, ...(seconds ? {} : { from: m.to }) });
          }}
        />
        <Select
          label="빠르기"
          value={m.ease}
          onChange={(v) => put({ ...m, ease: v as Ease })}
          options={easeOptions}
        />
      </div>
      <Switch
        label="왔다 갔다 반복"
        on={m.loop}
        onChange={(loop) => put({ ...m, loop })}
      />
      <Switch
        label="흔들기"
        on={!!m.shake}
        onChange={(on) =>
          put({
            ...m,
            shake: on ? { power: 4, speed: 6, seconds: 0.6 } : undefined,
          })
        }
      />
      {m.shake && (
        <div className="flex gap-2">
          {(
            [
              ["power", "세기 1~9", 1, 9],
              ["speed", "속도 1~9", 1, 9],
              ["seconds", "초 (0은 계속)", 0, 30],
            ] as const
          ).map(([k, label, min, max]) => (
            <NumberInput
              key={k}
              label={label}
              value={m.shake![k]}
              onChange={(v) =>
                put({
                  ...m,
                  shake: { ...m.shake!, [k]: level(v ?? min, min, max) },
                })
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
export function FramingDialog({
  id,
  face,
  title,
  onClose,
}: {
  id: string;
  face?: boolean;
  title: string;
  onClose: () => void;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <Framing id={id} face={face} />
      <Button look="main" onClick={onClose}>
        완료
      </Button>
    </Dialog>
  );
}
export const effectNames = {
  set: "장면 세트",
  shake: "흔들기",
  flash: "번쩍임",
  dark: "암전",
  move: "그림 이동",
};
export const fresh: Record<Effect["kind"], Effect> = {
  set: { kind: "set", name: "폭발", strength: "보통" },
  shake: { kind: "shake", power: 5, speed: 6, seconds: 0.5 },
  flash: { kind: "flash", color: "흰색", seconds: 0.4 },
  dark: { kind: "dark", seconds: 1.2 },
  move: {
    kind: "move",
    to: { x: 0, y: 0, zoom: 130 },
    seconds: 1.5,
    ease: "ease-in-out",
  },
};
// One screen command on one line, tried out on the picture of that line.
export function EffectDialog({
  value,
  id,
  face,
  spot,
  onChange,
  onRemove,
  onClose,
}: {
  value: Effect;
  id: string | null;
  face?: boolean;
  spot: Spot;
  onChange: (e: Effect) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const url = useImage(id);
  const [run, setRun] = useState(0);
  const set = (patch: object) => {
    setRun(0);
    onChange({ ...value, ...patch } as Effect);
  };
  const number = (key: string, label: string, min: number, max: number) => (
    <NumberInput
      label={label}
      value={(value as unknown as Record<string, number>)[key]}
      onChange={(v) => set({ [key]: level(v ?? min, min, max) })}
    />
  );
  const stop = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => stop.current?.(), []);
  const test = (e = value) => {
    stop.current?.();
    stop.current = undefined;
    if (e.kind === "set")
      stop.current = moment(box.current!, e, {
        k: 1,
        calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
        volume: 70,
        buzz: false,
      });
    else if (value.kind === "set") return;
    else if (value.kind === "shake") shake(box.current!, value);
    else if (value.kind === "move") setRun(run + 1);
    else {
      veil.current!.style.background =
        value.kind === "flash" ? colors[value.color] : "#000";
      veil.current!.animate(
        value.kind === "dark"
          ? [{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }]
          : [{ opacity: 0.9 }, { opacity: 0 }],
        { duration: value.seconds * 1000, easing: "ease-out" },
      );
    }
  };
  return (
    <Dialog title={effectNames[value.kind]} onClose={onClose}>
      {id || value.kind !== "move" ? (
        <div
          ref={box}
          className="relative mx-auto w-full max-w-[280px] overflow-hidden rounded-xl"
        >
          <Frame
            id={id ?? ""}
            face={face}

            spot={value.kind === "move" ? value.to : spot}
            onSpot={value.kind === "move" ? (to) => set({ to }) : undefined}
          >
            {value.kind === "move" && run > 0 && url ? (
              <Trial key={run} from={spot} move={value}>
                <Picture url={url} face={face} />
              </Trial>
            ) : undefined}
          </Frame>
          <div
            ref={veil}
            data-fx="veil"
            aria-hidden
            className="pointer-events-none absolute inset-0 z-10 opacity-0"
          />
          {value.kind === "set" && (
            <>
              <Layers />
              <p
                data-line
                className="absolute inset-x-4 bottom-4 font-serif text-[15px] font-semibold text-white [text-shadow:0_1px_6px_#000]"
              >
                <Letters text="이 줄의 글은 이렇게 나와요." />
              </p>
            </>
          )}
        </div>
      ) : (
        <p className="rounded-xl bg-[#F8F8FA] px-4 py-6 text-center text-[#71717A]">
          이 줄에는 움직일 그림이 없어요. 그림을 먼저 불러 주세요.
        </p>
      )}
      {value.kind === "move" && (
        <Spots spot={value.to} onChange={(to) => set({ to })} />
      )}
      {value.kind === "set" && (
        <>
          <div className="grid grid-cols-2 gap-1.5">
            {Object.entries(moments).map(([name, note]) => (
              <button
                key={name}
                type="button"
                aria-pressed={value.name === name}
                onClick={() => {
                  const next = { ...value, name: name as Moment["name"] };
                  onChange(next);
                  test(next);
                }}
                className="rounded-xl border border-[#E4E4E7] px-3 py-2 text-left hover:bg-[#F4F4F5] aria-pressed:border-[#C42C6B] aria-pressed:bg-[linear-gradient(100deg,rgb(220_57_125/.3),rgb(155_59_214/.3))]"
              >
                <b className="block">{name}</b>
                <span className="text-[13px] text-[#71717A]">{note}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            {Object.keys(strengths).map((s) => (
              <Button
                key={s}
                small
                className="flex-1"
                look={value.strength === s ? "soft" : "plain"}
                aria-pressed={value.strength === s}
                onClick={() => {
                  const next = {
                    ...value,
                    strength: s as Moment["strength"],
                  };
                  onChange(next);
                  test(next);
                }}
              >
                {s}
              </Button>
            ))}
          </div>
        </>
      )}
      <div className="flex gap-2 empty:hidden">
        {value.kind === "shake" && number("power", "세기 1~9", 1, 9)}
        {value.kind === "shake" && number("speed", "속도 1~9", 1, 9)}
        {value.kind === "flash" && (
          <Select
            label="색"
            value={value.color}
            onChange={(v) => set({ color: v as Color })}
            options={Object.keys(colors).map((c) => [c, c])}
          />
        )}
        {value.kind !== "set" &&
          number(
            "seconds",
            "시간(초)",
            value.kind === "move" ? 0 : value.kind === "dark" ? 0.2 : 0.1,
            value.kind === "move" ? 30 : value.kind === "shake" ? 10 : 5,
          )}
        {value.kind === "move" && (
          <Select
            label="빠르기"
            value={value.ease}
            onChange={(v) => set({ ease: v as Ease })}
            options={easeOptions}
          />
        )}
      </div>
      <div className="flex justify-between">
        <Button icon="trash" onClick={onRemove}>
          빼기
        </Button>
        <div className="flex gap-2">
          <Button
            icon="play"
            disabled={!id && value.kind === "move"}
            onClick={() => test()}
          >
            해 보기
          </Button>
          <Button look="main" onClick={onClose}>
            완료
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
function Trial({
  from,
  move,
  children,
}: {
  from: Spot;
  move: Extract<Effect, { kind: "move" }>;
  children: ReactNode;
}) {
  return (
    <Moving
      motion={{
        from,
        to: move.to,
        seconds: move.seconds,
        ease: move.ease,
        loop: false,
      }}
      spot={move.to}
      first
      move={null}
    >
      {children}
    </Moving>
  );
}
