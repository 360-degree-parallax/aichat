"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { call, explain } from "../../lib/browser";
import type { Divided } from "../../lib/divide";
import { fresh, upgrade } from "../../lib/upgrade";
import { ImportDialog, place } from "./import";
import { Shell } from "./shell";
import { Button, Choice, Dialog, Icon, Pic, Square, useToast } from "./ui";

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
  const [open, setOpen] = useState<"new" | "import" | Listed | null>(null);
  const [view, setView] = useState<"vn" | "novel">("vn");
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
    const d = upgrade(fresh(view), id);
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
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-5 md:px-7">
        <h1 className="text-[20px] font-bold">에피소드</h1>
        <div className="flex gap-2">
          <Button onClick={() => setOpen("import")}>프롬프트 불러오기</Button>
          <Button look="main" icon="plus" onClick={() => setOpen("new")}>
            새 에피소드
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-4 md:px-7">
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
      ) : !shown.length ? (
        <div className="flex flex-col items-center gap-3 px-4 py-20 text-center">
          <p className="text-[16px] font-bold">
            {works.length
              ? "찾는 에피소드가 없어요"
              : "첫 에피소드를 만들어 보세요"}
          </p>
          {!works.length && (
            <Button look="main" icon="plus" onClick={() => setOpen("new")}>
              새 에피소드
            </Button>
          )}
        </div>
      ) : (
        <ul className="border-t border-[#E4E4E7]">
          {shown.map((w) => (
            <li
              key={w.id}
              className="relative flex items-center gap-4 border-b border-[#E4E4E7] px-4 py-3 hover:bg-[#F8F8FA] md:px-7"
            >
              <Pic
                id={w.cover}
                alt=""
                className="h-[60px] w-[60px] rounded-xl"
              />
              <div className="min-w-0 flex-1">
                <Link
                  href={"/studio/" + w.id}
                  className="text-[15px] font-bold after:absolute after:inset-0"
                >
                  {w.title || "제목 없음"}
                </Link>
                <p className="truncate text-[13px] text-[#71717A]">
                  {w.intro || w.cast.map((c) => c.name).join(", ")}
                </p>
                <p className="text-[12px] text-[#71717A] md:hidden">
                  {w.published ? "v" + w.edition + " 전체 공개" : "나만 보기"} ·{" "}
                  {day(w.updated_at)}
                </p>
              </div>
              <div className="w-32 text-[13px] max-md:hidden">
                {w.published ? (
                  <span className="font-semibold text-[#9D1F54]">
                    v{w.edition} 전체 공개
                  </span>
                ) : (
                  <span className="text-[#71717A]">나만 보기</span>
                )}
              </div>
              <div className="w-28 text-[13px] text-[#71717A] max-md:hidden">
                {day(w.updated_at)}
              </div>
              <Square
                icon="trash"
                label={(w.title || "제목 없음") + " 삭제"}
                bare
                className="relative"
                onClick={() => setOpen(w)}
              />
            </li>
          ))}
        </ul>
      )}
      {open === "new" && (
        <Dialog title="어떤 화면으로 시작할까요?" onClose={() => setOpen(null)}>
          <Choice<"vn" | "novel">
            label="보기 방식"
            value={view}
            onChange={setView}
            options={[
              ["vn", "비주얼노벨", "그림이 크고 대사가 한 줄씩 넘어가요"],
              ["novel", "노벨", "아래로 내리며 소설처럼 읽어요"],
            ]}
          />
          <p className="text-[13px] text-[#71717A]">
            연출 설정에서 언제든 바꿀 수 있어요.
          </p>
          <Button
            look="main"
            className="h-11"
            disabled={busy}
            onClick={() => act(() => create())}
          >
            만들기
          </Button>
        </Dialog>
      )}
      {open === "import" && (
        <ImportDialog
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
