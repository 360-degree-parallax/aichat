"use client";
import { createClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
type Work = {
  id: string | null;
  title: string;
  readers: number;
  turns: number;
  likes: number;
  repeat_readers: number;
  newcomers: number;
  single: number;
  reach10: number;
  reach30: number;
  reach100: number;
};
type Report = {
  works: Work[];
  followers: number;
  daily: { day: string; turns: number; likes: number; follows: number }[];
  models: { model: string; n: number }[] | null;
};
const metrics = {
  turns: "대화",
  likes: "좋아요",
  follows: "팔로우 · 작가 전체",
};
const format = (n: number) =>
  n.toLocaleString("ko-KR", { maximumFractionDigits: 1 });
const ratio = (n: number, d: number) => (d ? format((100 * n) / d) + "%" : "—");
let client: ReturnType<typeof createClient> | undefined;
export default function Creator() {
  const [days, period] = useState(30),
    [id, choose] = useState(""),
    [metric, select] = useState<keyof typeof metrics>("turns");
  const [data, set] = useState<Report>(),
    [error, fail] = useState("");
  useEffect(() => {
    const controller = new AbortController(),
      signal = controller.signal;
    set(undefined);
    fail("");
    async function load() {
      client ??= createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      const token = (await client.auth.getSession()).data.session?.access_token;
      if (!token) throw Error();
      const params = new URLSearchParams({ days: String(days) });
      if (id) params.set("workId", id);
      const r = await fetch("/api/creator?" + params, {
        headers: { Authorization: "Bearer " + token },
        signal,
        cache: "no-store",
      });
      if (!r.ok) throw Error();
      const result = await r.json();
      if (!signal.aborted) set(result);
    }
    load().catch(() => {
      if (!signal.aborted)
        fail("통계를 불러오지 못했어요. 로그인 상태와 작품을 확인해 주세요.");
    });
    return () => controller.abort();
  }, [id, days]);
  const work = data?.works.find((w) => (w.id ?? "") === id);
  const max = Math.max(1, ...(data?.daily.map((d) => d[metric]) ?? []));
  const panel = "rounded-2xl border border-zinc-200 p-5";
  return (
    <main className="min-h-screen bg-white text-zinc-900 tabular-nums">
      <div className="mx-auto max-w-5xl space-y-6 px-5 py-8">
        <nav className="flex justify-between text-sm">
          <a className="font-bold tracking-widest text-[#DC397D]" href="/">
            LUCID(루시드)
          </a>
          <a href="/login">계정</a>
        </nav>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-sans text-3xl font-bold">작가 통계</h1>
          <div className="flex gap-1 rounded-xl bg-zinc-100 p-1">
            {[7, 30, 90].map((n) => (
              <button
                key={n}
                aria-pressed={days === n}
                className="cursor-pointer rounded-lg px-4 py-2 text-sm aria-pressed:bg-white aria-pressed:font-bold aria-pressed:shadow-sm"
                onClick={() => period(n)}
              >
                {n}일
              </button>
            ))}
          </div>
        </div>
        {error ? (
          <p role="alert">
            {error}{" "}
            <a className="underline" href="/creator">
              다시 보기
            </a>
          </p>
        ) : !work || !data ? (
          <p role="status">통계를 불러오는 중…</p>
        ) : (
          <>
            <select
              aria-label="작품 선택"
              value={id}
              onChange={(e) => choose(e.target.value)}
              className="max-w-full rounded-lg border border-zinc-300 p-2"
            >
              {[...data.works]
                .sort((a, b) => Number(!!a.id) - Number(!!b.id))
                .map((w) => (
                  <option key={w.id ?? ""} value={w.id ?? ""}>
                    {w.title}
                  </option>
                ))}
            </select>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Object.entries({
                "완료 대화": format(work.turns) + "턴",
                독자: format(work.readers) + "명",
                "신규 독자": format(work.newcomers) + "명",
                재방문율: ratio(work.repeat_readers, work.readers),
                "독자당 평균": work.readers
                  ? format(work.turns / work.readers) + "턴"
                  : "—",
                "현재 팔로워 · 작가 전체": format(data.followers) + "명",
              }).map(([label, value]) => (
                <div key={label} className={panel}>
                  <dt className="text-sm text-zinc-600">{label}</dt>
                  <dd className="mt-2 text-2xl font-bold">{value}</dd>
                </div>
              ))}
            </dl>
            <section className={panel}>
              <div className="flex flex-wrap justify-between gap-2">
                <h2 className="font-bold">일별 추이</h2>
                <select
                  aria-label="추이 지표"
                  value={metric}
                  onChange={(e) =>
                    select(e.target.value as keyof typeof metrics)
                  }
                >
                  {Object.entries(metrics).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <p className="mt-2 text-sm text-zinc-600">
                기간 합계{" "}
                {format(data.daily.reduce((n, d) => n + d[metric], 0))} · 한국
                시간
              </p>
              <div className="mt-5 flex h-36 items-end gap-px border-b border-zinc-200">
                {data.daily.map((d) => (
                  <div
                    key={d.day}
                    title={d.day + " · " + d[metric]}
                    className="flex-1 rounded-t bg-[#DC397D]"
                    style={{ height: (100 * d[metric]) / max + "%" }}
                  />
                ))}
              </div>
              <div className="flex justify-between py-2 text-xs text-zinc-500">
                <span>{data.daily[0].day}</span>
                {data.daily.at(-1)?.day}
              </div>
              <details className="text-sm">
                <summary className="cursor-pointer">일별 수치 보기</summary>
                {data.daily.map((d) => (
                  <p
                    key={d.day}
                    className="flex justify-between border-b border-zinc-100 py-1"
                  >
                    {d.day}
                    <span>{format(d[metric])}</span>
                  </p>
                ))}
              </details>
            </section>
            <div className="grid gap-4 sm:grid-cols-2">
              <section className={panel}>
                <h2 className="mb-3 font-bold">독자별 대화 깊이</h2>
                {Object.entries({
                  "1턴만 대화": work.single,
                  "10턴 이상": work.reach10,
                  "30턴 이상": work.reach30,
                  "100턴 이상": work.reach100,
                }).map(([k, v]) => (
                  <p key={k} className="flex justify-between py-1">
                    {k}
                    <span>
                      {format(v)}명 · {ratio(v, work.readers)}
                    </span>
                  </p>
                ))}
              </section>
              <section className={panel}>
                <h2 className="mb-3 font-bold">모델별 대화 비중</h2>
                {data.models?.map((m) => (
                  <p
                    key={m.model}
                    className="flex flex-wrap justify-between py-1"
                  >
                    {m.model}
                    <span>{ratio(m.n, work.turns)}</span>
                  </p>
                )) ?? "기간 내 완료된 대화가 없어요."}
              </section>
            </div>
            <section className={panel}>
              <h2 className="mb-4 font-bold">작품별 대화 순위</h2>
              {data.works.length === 1 && "아직 등록한 작품이 없어요."}
              {data.works
                .filter((w) => w.id)
                .map((w) => (
                  <button
                    key={w.id}
                    onClick={() => {
                      choose(w.id!);
                      window.scrollTo(0, 0);
                    }}
                    className="flex w-full cursor-pointer flex-wrap justify-between gap-2 border-t border-zinc-100 py-3 text-left hover:text-[#C42C6B]"
                  >
                    <strong>{w.title}</strong>
                    <span className="text-sm">
                      독자 {format(w.readers)}명 · {format(w.turns)}턴 · 현재
                      좋아요 {format(w.likes)}
                    </span>
                  </button>
                ))}
            </section>
            <p className="text-sm leading-6 text-zinc-600">
              기간 내 완료한 답변을 재생성까지 합산해요. 작가 본인과 미리보기는
              제외해요. 전체 작품에서는 같은 독자를 한 명으로 세고 대화 수를
              합쳐요. 신규는 첫 대화가 기간 내인 독자, 재방문은 이전 날짜에도
              대화한 독자예요. 좋아요와 팔로우 추이는 현재 유지 중인 반응의
              등록일 기준이며, 날짜 기록 이전 팔로우는 총원에만 포함해요.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
