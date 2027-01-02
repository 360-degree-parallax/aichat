"use client";
import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { call } from "../../../../lib/browser";
import type { Sns, Talk } from "../../../../lib/sns";
import { useLoad } from "../../../session";
import { Icon, Pic, useToast } from "../../../studio/ui";
import { State } from "../../cards";
import { useReader } from "../../frame";

type Shared = {
  id: string;
  sns?: Sns;
  // Marks what was read. Several in a row go together.
  see: (item: string) => void;
  answer: (item: string, pick: 0 | 1) => Promise<boolean>;
};
const Context = createContext<Shared | null>(null);
export const useSns = () => useContext(Context)!;

// Keeps what LINK shows while the reader walks between the list and a talk.
export function Social({ id, children }: { id: string; children: ReactNode }) {
  const { library, libraryError, reloadLibrary } = useReader();
  const talk = library?.sessions.find((s) => s.id === id);
  const path = talk?.sns ? "sns?chatId=" + encodeURIComponent(id) : null;
  const { data, error, reload, put } = useLoad<Sns>(path);
  const toast = useToast();
  const wait = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // One request at a time, so an older answer never lands on a newer one.
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const now = useRef(put);
  useEffect(() => {
    now.current = put;
  });
  const send = useCallback(
    (body: object) => {
      const job = line.current.then(async () => {
        const next = await call<Sns>("sns", "PUT", { chatId: id, ...body });
        now.current(next);
      });
      line.current = job.catch(() => {});
      return job;
    },
    [id],
  );
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const seen = [...wait.current];
    wait.current.clear();
    // Not worth a warning: it only stays new for a little longer.
    if (seen.length) void send({ seen }).catch(() => {});
  }, [send]);
  useEffect(() => flush, [flush]);
  const see = useCallback(
    (item: string) => {
      wait.current.add(item);
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 700);
    },
    [flush],
  );
  const fail = () => toast("방금 한 일을 저장하지 못했어요.");
  const answer = (item: string, pick: 0 | 1) =>
    send({ reply: { id: item, pick } }).then(
      () => true,
      () => {
        fail();
        return false;
      },
    );
  if (!library) return <State error={libraryError} retry={reloadLibrary} />;
  if (path && !data) return <State error={error} retry={reload} />;
  return (
    <Context.Provider value={{ id, sns: path ? data : undefined, see, answer }}>
      {children}
    </Context.Provider>
  );
}
export const Top = ({
  back,
  label,
  title,
  children,
}: {
  back: string;
  label: string;
  title: string;
  children?: ReactNode;
}) => (
  <header className="absolute inset-x-0 top-0 z-10 flex h-16 items-center gap-1 bg-[linear-gradient(to_bottom,rgb(13_10_17/.8),transparent)] pl-2 pr-5">
    <Link
      href={back}
      aria-label={label}
      className="flex h-11 w-11 shrink-0 items-center justify-center"
    >
      <Icon name="left" size={24} />
    </Link>
    <h1 className="min-w-0 flex-1 truncate text-[19px] font-extrabold">
      {title}
    </h1>
    {children}
  </header>
);
// What someone says sits on a dark shade of their own colour.
export const tint = (color: string) =>
  "color-mix(in srgb, " + color + " 20%, #21172F)";
// A tall portrait cut down to its face.
export const Face = ({ id, size }: { id: string | null; size: number }) => (
  <span className="block w-fit overflow-hidden rounded-full">
    <Pic
      id={id}
      alt=""
      position="50% 7%"
      className="origin-[50%_26%] scale-[1.7] bg-[#33264A]! text-white/60!"
      size={size}
    />
  </span>
);
export const New = ({ n }: { n: number }) =>
  n > 0 && (
    <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-[4px] bg-[#8B4DF0] px-1.5 text-[14px] font-extrabold leading-none tracking-normal">
      <span className="sr-only">새 소식 </span>
      {n}
    </span>
  );
// How far the relation has come, one bar for each step of it.
export const Steps = ({ t: { step, color } }: { t: Talk }) =>
  step && (
    <span
      role="img"
      aria-label={"관계 " + step.of + "단계 중 " + step.at + "단계"}
      className="flex shrink-0 gap-1"
    >
      {Array.from({ length: step.of }, (_, i) => (
        <i
          key={i}
          className="h-[5px] w-[18px] rounded-full"
          style={{
            background: i < step.at ? color : "rgb(255 255 255 / .28)",
          }}
        />
      ))}
    </span>
  );
// Which page this is: a long bar among dots, in the colours of who is on it.
export const Dots = ({
  n,
  at,
  colors,
}: {
  n: number;
  at: number;
  colors: { color: string }[];
}) =>
  n > 1 && (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--dock)-4px)] flex h-4 items-center justify-center gap-1.5"
    >
      {Array.from({ length: n }, (_, i) => (
        <i
          key={i}
          className={
            "h-[5px] rounded-full transition-[width] duration-300 " +
            (i === at ? "w-9" : "w-[5px] bg-white/45")
          }
          style={
            i === at
              ? {
                  background: `linear-gradient(90deg,${colors[0].color},${colors.at(-1)!.color})`,
                }
              : undefined
          }
        />
      ))}
    </div>
  );
