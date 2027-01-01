"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { call, explain } from "../../lib/browser";
import type { Divided } from "../../lib/divide";
import { fresh, upgrade } from "../../lib/upgrade";
import { ImportDialog, place } from "./import";
import { Shell } from "./shell";
import { Button, Dialog, Icon, Pic, Square, useToast } from "./ui";

export type Listed = {
  id: string;
  version: number;
  published: number | null;
  updated_at: string;
  title: string;
  intro: string;
  cover: string | null;
  editions: number;
  edition: number;
  cast: { name: string; portrait: string | null }[];
};
const day = (s: string) => {
  const d = new Date(s);
  return d.toDateString() === new Date().toDateString()
    ? "오늘 " +
        d.toLocaleTimeString("ko-KR", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
    : d.toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
};
export default function Page() {
  return (
    <Shell>
      <List />
    </Shell>
  );
}
const empty = upgrade(fresh(), () => "");
const filters = [
  ["all", "전체"],
  ["draft", "나만 보기"],
  ["open", "전체 공개"],
] as const;
function List() {
  const router = useRouter();
  const toast = useToast();
  const [works, setWorks] = useState<Listed[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<"import" | Listed | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    call<{ works: Listed[] }>("works").then(
      (r) => on && setWorks(r.works),
      (e) => on && setError(explain(e)),
    );
    return () => {
      on = false;
    };
  }, []);
  async function create(result?: Divided) {
    const id = () => crypto.randomUUID();
    const d = upgrade(fresh(), id);
    if (result) place(d, result);
    const work = await call<{ id: string }>("works", "POST", d);
    router.push("/studio/" + work.id);
  }
  const act = async (job: () => Promise<void>) => {
    setBusy(true);
    try {
      await job();
    } catch (e) {
      toast(explain(e));
    } finally {
      setBusy(false);
    }
  };
  const count = (f: string) =>
    (works ?? []).filter(
      (w) => f === "all" || (f === "open") === (w.published !== null),
    ).length;
  const shown = (works ?? []).filter(
    (w) =>
      (filter === "all" || (filter === "open") === (w.published !== null)) &&
      (w.title + w.intro).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <main className="st-scroll min-w-0 flex-1 overflow-auto">
      <h1 className="px-4 pb-4 pt-6 text-[22px] font-bold md:px-8">에피소드</h1>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-5 md:px-8">
        <div className="flex gap-2">
          {filters.map(([f, name]) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={
                "h-9 rounded-full px-4 font-semibold " +
                (filter === f
                  ? "bg-[#18181B] text-white"
                  : "border border-[#E4E4E7] hover:bg-[#F8F8FA]")
              }
            >
              {name} {count(f)}
            </button>
          ))}
        </div>
        <label className="flex h-9 w-full items-center gap-2 rounded-[10px] border border-[#E4E4E7] px-3 text-[#71717A] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#C42C6B] sm:w-60">
          <Icon name="search" size={15} />
          <input
            aria-label="에피소드 찾기"
            placeholder="찾기"
            className="min-w-0 flex-1 text-[#18181B] outline-none!"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      {error ? (
        <p role="alert" className="px-4 py-10 text-center md:px-7">
          {error}
        </p>
      ) : works === null ? (
        <p className="px-4 py-10 text-center text-[#71717A] md:px-7">
          불러오는 중이에요
        </p>
      ) : (
        <>
          <ul className="grid gap-x-4 gap-y-7 px-4 pb-12 [grid-template-columns:repeat(auto-fill,minmax(168px,1fr))] md:px-8 xl:[grid-template-columns:repeat(auto-fill,minmax(204px,1fr))]">
            <li className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setOpen("import")}
                className="flex min-h-[128px] flex-1 flex-col items-start justify-between rounded-2xl bg-[#C42C6B] p-4 text-left text-white hover:bg-[#A92259]"
              >
                <Icon name="text" size={22} />
                <span>
                  <span className="block text-[16px] font-bold">
                    기획서로 만들기
                  </span>
                  <span className="text-[13px] text-white/85">
                    글을 넣으면 나눠 담아요
                  </span>
                </span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => act(() => create())}
                className="flex min-h-[112px] flex-1 flex-col items-start justify-between rounded-2xl bg-[#FCE7F0] p-4 text-left text-[#9D1F54] hover:bg-[#F9D7E5]"
              >
                <Icon name="plus" size={22} />
                <span className="text-[16px] font-bold">빈 에피소드</span>
              </button>
            </li>
            {shown.map((w) => (
              <li key={w.id} className="group relative flex flex-col">
                <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-[#18181B] group-has-[a:focus-visible]:outline-3 group-has-[a:focus-visible]:outline-offset-2 group-has-[a:focus-visible]:outline-[#C42C6B]">
                  <Pic
                    id={w.cover}
                    alt=""
                    className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-3.5 pb-3.5 pt-14 text-white">
                    <span
                      className={
                        "mb-1.5 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-bold " +
                        (w.published ? "bg-[#C42C6B]" : "bg-white/25")
                      }
                    >
                      {w.published ? "v" + w.edition + " 공개 중" : "나만 보기"}
                    </span>
                    <Link
                      href={"/studio/" + w.id}
                      className="line-clamp-2 break-keep text-[16px] font-bold leading-[1.35] outline-none! after:absolute after:inset-0"
                    >
                      {w.title || "제목 없음"}
                    </Link>
                  </div>
                  <Square
                    icon="trash"
                    label={(w.title || "제목 없음") + " 삭제"}
                    bare
                    size={32}
                    className="absolute right-2 top-2 bg-white/90 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                    onClick={() => setOpen(w)}
                  />
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <span className="flex -space-x-2">
                    {w.cast.slice(0, 4).map((c, i) => (
                      <Pic
                        key={i}
                        id={c.portrait}
                        alt={c.name}
                        position="50% 4%"
                        className="h-7 w-7 rounded-full border-2 border-[#0A080E]"
                      />
                    ))}
                  </span>
                  {w.cast.length > 4 && (
                    <span className="text-[12px] text-[#71717A]">
                      +{w.cast.length - 4}
                    </span>
                  )}
                  <span className="ml-auto text-[12px] text-[#71717A]">
                    {day(w.updated_at)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {!shown.length && works.length > 0 && (
            <p className="px-4 text-[#71717A] md:px-8">
              찾는 에피소드가 없어요.
            </p>
          )}
        </>
      )}
      {open === "import" && (
        <ImportDialog
          d={empty}
          action="에피소드 만들기"
          onClose={() => setOpen(null)}
          onApply={create}
        />
      )}
      {open && typeof open === "object" && (
        <Dialog title="에피소드를 삭제할까요?" onClose={() => setOpen(null)}>
          <p>
            {open.published
              ? "공개 중인 에피소드는 삭제할 수 없어요. 버전 관리에서 나만 보기로 전환한 뒤 삭제해 주세요."
              : "‘" +
                (open.title || "제목 없음") +
                "’의 설정과 발행한 버전이 모두 사라져요. 되돌릴 수 없어요."}
          </p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setOpen(null)}>취소</Button>
            {!open.published && (
              <Button
                look="main"
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await call("works", "DELETE", {
                      id: open.id,
                      version: open.version,
                    });
                    setWorks((all) => all!.filter((w) => w.id !== open.id));
                    setOpen(null);
                    toast("에피소드를 삭제했어요.");
                  })
                }
              >
                삭제
              </Button>
            )}
          </div>
        </Dialog>
      )}
    </main>
  );
}
