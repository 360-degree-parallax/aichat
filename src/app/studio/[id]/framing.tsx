"use client";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useImage } from "../../../lib/browser";
import {
  colors,
  filling,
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
import { Picture, useCut } from "../../picture";
import { Layers, Letters } from "../../talk";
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
// The picture of one line. Drag to place it.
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
// What a picture is for decides which screens it is tried out on.
export type Role = "person" | "picture" | "place" | "foe";
type View = "scene" | "choices" | "story" | "fight";
const views: Record<Role, [View, string][]> = {
  person: [
    ["scene", "읽을 때"],
    ["choices", "선택지가 나올 때"],
  ],
  picture: [
    ["scene", "씬으로 보기"],
    ["choices", "선택지가 나올 때"],
    ["story", "스토리로 보기"],
  ],
  place: [
    ["scene", "씬으로 보기"],
    ["choices", "선택지가 나올 때"],
    ["story", "스토리로 보기"],
  ],
  foe: [["fight", "전투 화면"]],
};
const phone = { width: 390, height: 844, scale: 0.66 };
const areas: Record<View, CSSProperties> = {
  scene: { inset: "0 0 auto", height: "58%" },
  choices: { inset: "0 0 auto", height: "40%" },
  story: { inset: "190px 20px auto", aspectRatio: "5/6", borderRadius: 16 },
  fight: { inset: 0 },
};
// Every shape a picture of this kind is shown in, on small phones too.
const stages = [0.79, 1.15, 2].map((shape) => ({ shape, at: 12 }));
const frames: Record<
  Exclude<Role, "person">,
  { shape: number; at: number }[]
> = {
  picture: [...stages, { shape: 5 / 6, at: 12 }],
  place: [...stages, { shape: 0.46, at: 50 }, { shape: 0.57, at: 50 }],
  foe: [
    { shape: 0.46, at: 0 },
    { shape: 0.57, at: 0 },
  ],
};
// The reader's own screen, made small. Drag, or press the arrows.
function Phone({
  view,
  role,
  spot,
  onSpot,
  behind,
  children,
}: {
  view: View;
  role: Role;
  spot: Spot;
  onSpot: (spot: Spot) => void;
  behind?: string;
  children: ReactNode;
}) {
  const from = useRef<{ x: number; y: number; spot: Spot } | null>(null);
  const back = useImage(behind);
  const whole = role === "place" && view === "story";
  const area = whole ? areas.fight : areas[view];
  const by = (x: number, y: number) =>
    onSpot({
      ...spot,
      x: level(spot.x + x, -100, 100),
      y: level(spot.y + y, -100, 100),
    });
  return (
    <div
      className="shrink-0 overflow-hidden rounded-[26px] bg-[#0A080E] shadow-[0_0_0_1px_#D4D4D8]"
      style={{
        width: phone.width * phone.scale,
        height: phone.height * phone.scale,
      }}
    >
      <div
        className="relative origin-top-left overflow-hidden bg-[linear-gradient(165deg,#2b1830,#3a2350_55%,#7a2f63)]"
        style={{
          width: phone.width,
          height: phone.height,
          transform: `scale(${phone.scale})`,
        }}
      >
        <div
          role="group"
          tabIndex={0}
          aria-label="화면 미리보기. 화살표로도 옮길 수 있어요"
          style={area}
          className={
            "absolute cursor-grab touch-none select-none overflow-hidden outline-offset-[-4px] focus-visible:outline-4 focus-visible:outline-[#C42C6B] active:cursor-grabbing " +
            (whole ? "mood-ground" : view === "fight" ? "" : "mood-cut")
          }
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            from.current = { x: e.clientX, y: e.clientY, spot };
          }}
          onPointerMove={(e) => {
            const start = from.current;
            if (!start) return;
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
          onKeyDown={(e) => {
            const n = e.shiftKey ? 5 : 1;
            const go = {
              ArrowLeft: () => by(-n, 0),
              ArrowRight: () => by(n, 0),
              ArrowUp: () => by(0, -n),
              ArrowDown: () => by(0, n),
            }[e.key];
            if (!go) return;
            e.preventDefault();
            go();
          }}
        >
          {back && <Picture url={back} />}
          {children}
          {view === "fight" && (
            <div className="fight-shade pointer-events-none absolute inset-0" />
          )}
        </div>
        {/* What lies over the picture, so nothing important hides under it. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-3 top-2.5 flex justify-between [&>i]:h-11 [&>i]:rounded-full [&>i]:border [&>i]:border-white/25 [&>i]:bg-black/40"
        >
          <i className="w-11" />
          <i className="w-[226px]" />
          <i className="w-11" />
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-5 bottom-6 flex flex-col gap-3.5 [&>i]:h-3 [&>i]:rounded-full [&>i]:bg-white/30"
        >
          {(view === "choices"
            ? [88, 70, 0, 82, 0, 74, 0, 60]
            : view === "scene"
              ? [92, 64, 0, 84, 40]
              : [90, 56]
          ).map((w, i) =>
            w ? (
              <i key={i} style={{ width: w + "%" }} />
            ) : (
              <span key={i} className="my-1 h-px bg-white/15" />
            ),
          )}
        </div>
      </div>
    </div>
  );
}
type Put = { spot: Spot; onChange: (spot: Spot) => void };
const Place = ({ spot, onChange }: Put) => (
  <div className="flex gap-2">
    <NumberInput
      label="가로"
      value={spot.x}
      onChange={(v) => onChange({ ...spot, x: level(v ?? 0, -100, 100) })}
    />
    <NumberInput
      label="세로"
      value={spot.y}
      onChange={(v) => onChange({ ...spot, y: level(v ?? 0, -100, 100) })}
    />
  </div>
);
const Size = ({ spot, onChange }: Put) => (
  <label className="flex items-center gap-3">
    <span className="shrink-0 font-semibold">
      크기 {Math.round(spot.zoom)}%
    </span>
    <input
      type="range"
      className="min-w-0 flex-1 accent-[#C42C6B]"
      min={50}
      max={300}
      value={spot.zoom}
      onChange={(e) => onChange({ ...spot, zoom: Number(e.target.value) })}
    />
  </label>
);
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
// A ready-made movement starts from where the picture was put.
const shifted = (home: Spot, s: Spot): Spot => ({
  x: level(home.x + s.x, -100, 100),
  y: level(home.y + s.y, -100, 100),
  zoom: level((home.zoom * s.zoom) / 100, 50, 300),
});
const moved = (home: Spot, p: Motion): Motion => ({
  ...p,
  from: shifted(home, p.from),
  to: shifted(home, p.to),
});
// Where it had been put before the movement it has now was chosen.
const homeOf = (m: Motion): Spot =>
  presets
    .map(([, p]) => ({
      p,
      home: {
        x: level(m.to.x - p.to.x, -100, 100),
        y: level(m.to.y - p.to.y, -100, 100),
        zoom: level((m.to.zoom * 100) / p.to.zoom, 50, 300),
      },
    }))
    .find(({ p, home }) => same(moved(home, p), m))?.home ?? m.to;
function useRatio(url: string | null) {
  const [known, set] = useState<{ url: string; ratio: number }>();
  useEffect(() => {
    if (!url) return;
    const img = new window.Image();
    img.onload = () =>
      img.naturalHeight &&
      set({ url, ratio: img.naturalWidth / img.naturalHeight });
    img.src = url;
    return () => void (img.onload = null);
  }, [url]);
  return known?.url === url ? known?.ratio : undefined;
}
// Where one image stands, how large, and how it moves whenever it comes on.
export function FramingDialog({
  id,
  role,
  castId,
  title,
  onClose,
}: {
  id: string;
  role: Role;
  // Whose picture it is. Every look follows the plain one until placed itself.
  castId?: string;
  title: string;
  onClose: () => void;
}) {
  const { d, change } = useEditor();
  const url = useImage(id);
  const clear = useCut(role === "person" ? url : null);
  const who = d.cast.find((c) => c.id === castId)?.visuals;
  const base = who?.portrait;
  const looks = (who?.expressions ?? []).map((e) => e.assetId);
  const own = d.motions[id];
  const follows = !own && !!base && base !== id && !!d.motions[base];
  const m = own ?? (follows ? d.motions[base] : undefined) ?? plain;
  const auto = !own && !follows;
  const [view, setView] = useState<View>(views[role][0][0]);
  const [side, setSide] = useState<"from" | "to">("to");
  const [run, setRun] = useState(0);
  const [home, setHome] = useState(() => homeOf(m));
  const scenes = d.backgrounds.filter((b) => b.assetId);
  const [behind, setBehind] = useState(scenes[0]?.assetId ?? "");
  // The size asked for. It is only passed when an edge would show.
  const [asked, setSize] = useState<number>();
  const ratio = useRatio(role === "person" ? null : url);
  const grown =
    role !== "person" &&
    !!ratio &&
    home.zoom === Math.max(100, filling(home, ratio, frames[role]));
  const size = asked ?? (grown ? 100 : home.zoom);
  const moves = m.seconds > 0;
  const put = (next: Motion) => {
    setRun(0);
    change((d) => void (d.motions[id] = next));
  };
  const place = (to: Spot, zoom = size) => {
    setSize(zoom);
    const spot = {
      ...to,
      zoom:
        role === "person" || !ratio
          ? zoom
          : Math.max(zoom, filling(to, ratio, frames[role])),
    };
    if (moves) return put({ ...m, [side]: spot });
    setHome(spot);
    put({ ...m, from: spot, to: spot });
  };
  const spot = moves ? m[side] : m.to;
  const picture = url && (
    <Picture
      url={url}
      face={role === "person" && clear}
      at={
        role === "foe"
          ? 0
          : role === "place" && view === "story"
            ? 50
            : undefined
      }
    />
  );
  return (
    <Dialog title={title} onClose={onClose} wide>
      <div className="flex gap-6 max-md:flex-col max-md:items-center">
        <div className="flex flex-col gap-3">
          <Phone
            view={view}
            role={role}
            spot={spot}
            onSpot={(to) => place(to)}
            behind={role === "person" ? behind : undefined}
          >
            {run > 0 ? (
              <Moving key={run} motion={m} spot={m.to} first move={null}>
                {picture}
              </Moving>
            ) : (
              <div
                data-picture
                className="absolute inset-0"
                style={{ transform: placed(spot) }}
              >
                {picture}
              </div>
            )}
          </Phone>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4 max-md:w-full">
          {views[role].length > 1 && (
            <div className="flex flex-col gap-2">
              <b>어느 화면에서 볼까요</b>
              <div className="flex flex-wrap gap-1.5">
                {views[role].map(([v, name]) => (
                  <Button
                    key={v}
                    small
                    look={view === v ? "dark" : "plain"}
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                  >
                    {name}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {role === "person" && scenes.length > 0 && (
            <div className="flex">
              <Select
                label="뒤에 둘 배경(미리보기용)"
                value={behind}
                onChange={setBehind}
                options={scenes.map((b) => [b.assetId!, b.name])}
              />
            </div>
          )}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <b>위치</b>
              <Button
                small
                icon="undo"
                disabled={!own}
                onClick={() => {
                  setRun(0);
                  setHome(rest);
                  setSize(100);
                  change((d) => void delete d.motions[id]);
                }}
              >
                처음대로
              </Button>
            </div>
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
            <Place spot={spot} onChange={(to) => place(to)} />
            <p className="text-[13px] text-[#71717A]">
              {follows
                ? "지금은 기본 그림의 위치를 따라가요. 여기서 옮기면 이 표정만 달라져요."
                : role === "person"
                  ? "왼쪽 그림을 끌어서 옮겨요. 화살표 키로 조금씩 옮길 수도 있어요."
                  : "왼쪽 그림을 끌어서 옮겨요. 가장자리가 비면 그만큼 그림이 커져요."}
            </p>
            {role === "person" && base && looks.length > 0 && (
              <Button
                small
                className="self-start"
                onClick={() =>
                  change((d) => {
                    for (const look of looks) delete d.motions[look];
                    d.motions[base] = m;
                  }, "모든 표정을 이 위치에 맞췄어요.")
                }
              >
                모든 표정에 이 위치 쓰기
              </Button>
            )}
          </div>
          <details className="group rounded-xl border border-[#E4E4E7] px-4 py-3">
            <summary className="cursor-pointer font-bold">
              크기와 움직임
              <span className="ml-2 text-[13px] font-normal text-[#71717A]">
                {auto && role !== "person" && role !== "foe"
                  ? "자동"
                  : (presets.find(([, p]) => same(moved(home, p), m))?.[0] ??
                    "직접 정함")}
              </span>
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              <Size spot={spot} onChange={(to) => place(to, to.zoom)} />
              <div className="flex flex-wrap gap-1.5">
                {presets.map(([name, p]) => {
                  const next = moved(home, p);
                  const on = !auto && same(m, next);
                  return (
                    <Button
                      key={name}
                      small
                      look={on ? "soft" : "plain"}
                      aria-pressed={on}
                      onClick={() => {
                        put(next);
                        setSide("to");
                        if (p.seconds || p.shake) setRun(run + 1);
                      }}
                    >
                      {name}
                    </Button>
                  );
                })}
                <Button
                  small
                  icon="play"
                  disabled={!moves && !m.shake}
                  onClick={() => setRun(run + 1)}
                >
                  움직여 보기
                </Button>
              </div>
              {(role === "picture" || role === "place") && (
                <p className="text-[13px] text-[#71717A]">
                  {auto
                    ? "손대지 않은 그림은 알아서 천천히 움직여요. 위치를 정하면 그 자리에 멈춰요."
                    : "위치를 정한 그림은 고른 대로만 움직여요."}
                </p>
              )}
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
                    shake: on
                      ? { power: 4, speed: 6, seconds: 0.6 }
                      : undefined,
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
                          shake: {
                            ...m.shake!,
                            [k]: level(v ?? min, min, max),
                          },
                        })
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          </details>
          <Button look="main" className="mt-auto" onClick={onClose}>
            완료
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
// The way in, next to any picture.
export function FramingButton({
  id,
  role,
  title,
}: {
  id: string;
  role: Role;
  title: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button small icon="tune" onClick={() => setOpen(true)}>
        위치 맞추기
      </Button>
      {open && (
        <FramingDialog
          id={id}
          role={role}
          title={title}
          onClose={() => setOpen(false)}
        />
      )}
    </>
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
        <>
          <Place spot={value.to} onChange={(to) => set({ to })} />
          <Size spot={value.to} onChange={(to) => set({ to })} />
        </>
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
