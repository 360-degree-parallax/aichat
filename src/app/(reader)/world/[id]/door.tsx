"use client";
import Link from "next/link";
import { unread, type Sns } from "../../../../lib/sns";
import { Pic } from "../../../studio/ui";
import { Home } from "./home";
import { New, Top, useSns } from "./social";

// Two apps, half the screen each.
function Half({
  href,
  name,
  n,
  picture,
  who,
  color,
  text,
  low,
}: {
  href: string;
  name: string;
  n: number;
  picture: string | null;
  who?: string;
  color?: string;
  text: string;
  low?: boolean;
}) {
  return (
    <Link
      href={href}
      className={
        "relative min-h-0 flex-1 overflow-hidden " +
        (low ? "" : "border-b-[3px] border-[#E8517B]")
      }
    >
      <Pic
        id={picture}
        alt=""
        position="50% 5%"
        className="absolute! inset-0 bg-[#15121b]!"
      />
      <span
        className={
          "absolute inset-0 " +
          (low
            ? "bg-[linear-gradient(to_bottom,transparent_20%,rgb(18_12_28/.85)_62%,#120C1C)]"
            : "bg-[linear-gradient(to_bottom,transparent_46%,rgb(18_12_28/.9)_88%,#120C1C)]")
        }
      />
      <span
        className={
          "absolute inset-x-[22px] " +
          (low ? "bottom-[calc(var(--dock)+10px)]" : "bottom-5")
        }
      >
        <span className="flex items-center gap-2.5">
          <b className="text-[40px] font-extrabold leading-[1.1] tracking-[1.5px]">
            {name}
          </b>
          <New n={n} />
        </span>
        <span className="mt-1.5 block truncate text-[16px]">
          {who && (
            <b className="mr-2" style={{ color }}>
              {who}
            </b>
          )}
          {text}
        </span>
      </span>
    </Link>
  );
}
export const byNews = (sns: Sns) =>
  [...sns.link].sort(
    (a, b) =>
      Number(b.notes.some((n) => !n.seen)) -
      Number(a.notes.some((n) => !n.seen)),
  );
// The last thing said in a talk, by whoever said it.
export const last = (t: Sns["link"][number]) => {
  const n = t.notes.at(-1)!;
  return n.seen ? (n.then.at(-1) ?? n.lines.at(-1)!) : n.lines[0];
};
export function Door({ id }: { id: string }) {
  const { sns } = useSns();
  if (!sns) return <Home id={id} />;
  const n = unread(sns);
  const talk = byNews(sns)[0];
  const post = sns.pulse.find((p) => !p.seen) ?? sns.pulse[0];
  return (
    <div className="absolute inset-0 flex h-(--tall) flex-col overflow-hidden bg-[#120C1C] text-white">
      <Half
        href={"/world/" + id + "/link"}
        name="LINK"
        n={n.link}
        picture={talk?.picture ?? null}
        who={talk?.short}
        color={talk?.color}
        text={talk ? last(talk) : "이야기에서 만난 사람이 연락해 와요"}
      />
      <Half
        low
        href={"/world/" + id + "/pulse"}
        name="PULSE"
        n={n.pulse}
        picture={post?.picture ?? null}
        who={post?.who.short}
        color={post?.who.color}
        text={post?.text ?? "아직 올라온 글이 없어요"}
      />
      <Top back="/world" label="이야기 고르기로" title={sns.title} />
    </div>
  );
}
