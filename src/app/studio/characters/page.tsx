"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { call, explain } from "../../../lib/browser";
import type { Listed } from "../page";
import { Shell } from "../shell";
import { Head, Pic } from "../ui";
export default function Page() {
  return (
    <Shell>
      <Characters />
    </Shell>
  );
}
function Characters() {
  const [works, setWorks] = useState<Listed[] | null>(null);
  const [error, setError] = useState("");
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
  const all = (works ?? []).flatMap((w) =>
    w.cast.map((c, i) => ({ ...c, i, work: w })),
  );
  return (
    <main className="st-scroll flex min-w-0 flex-1 flex-col gap-5 overflow-auto px-4 py-5 md:px-7">
      <Head
        title="내 캐릭터"
        note="에피소드마다 만든 캐릭터를 한곳에서 찾아요."
      />
      {error || !all.length ? (
        <p className="py-16 text-center text-[#71717A]">
          {error ||
            (works
              ? "아직 캐릭터가 없어요. 에피소드의 캐릭터 화면에서 만들 수 있어요."
              : "불러오는 중이에요")}
        </p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4">
          {all.map((c) => (
            <li key={c.work.id + c.i}>
              <Link
                href={"/studio/" + c.work.id + "?s=cast&i=" + c.i}
                className="flex flex-col gap-2"
              >
                <Pic
                  id={c.portrait}
                  alt=""
                  className="aspect-[3/4] w-full rounded-xl"
                />
                <span>
                  <span className="block font-bold">
                    {c.name || "이름 없음"}
                  </span>
                  <span className="block truncate text-[12px] text-[#71717A]">
                    {c.work.title || "제목 없음"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
