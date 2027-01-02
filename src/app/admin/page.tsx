"use client";
import { FeverBrand } from "../fever";
import { createClient } from "@supabase/supabase-js";
import { useState, useEffect } from "react";
import type { Prompts } from "../../lib/admin";
import "./admin.css";
let client: ReturnType<typeof createClient> | undefined;
async function api(path: string, body?: unknown) {
  client ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  const token = (await client.auth.getSession()).data.session?.access_token;
  if (!token) throw Error("관리자 계정으로 로그인하세요.");
  const r = await fetch("/api/admin/" + path, {
    cache: "no-store",
    headers: {
      authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    method: body ? (path === "operations" ? "PATCH" : "POST") : "GET",
    body: JSON.stringify(body),
  });
  if (
    r.status === 403 &&
    (await r.json().catch(() => null))?.error === "mfa_required"
  )
    throw Error("mfa_required");
  if (!r.ok)
    throw Error(
      (
        {
          429: "1분 후 다시 시도하세요.",
          409: "다른 관리자가 저장했어요. 새로고침 후 다시 확인하세요.",
          422: "공개가 해제된 작품을 목록에서 빼 주세요.",
          403: "관리자 권한이 필요합니다.",
          400: "입력값과 기간을 확인하세요.",
        } as Record<number, string>
      )[r.status] || "요청에 실패했습니다. 로그인 상태를 확인하세요.",
    );
  return r.status === 204 ? null : r.json();
}
const fmt = (n: number) =>
  Number(n).toLocaleString("ko-KR", { maximumFractionDigits: 2 });
const metric = (v: number | null, suffix = "") =>
  v == null ? "—" : fmt(v) + suffix;
const stageLabel = (s: string) =>
  ({ chat: "답변", relationship: "관계", summary: "요약" })[s] ?? s;
const when = (v: string) =>
  new Date(v).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
const day = (ago = 0) =>
  new Date(Date.now() + 32400000 - ago * 86400000).toISOString().slice(0, 10);
const tabs = {
  analytics: "운영 현황",
  prompts: "프롬프트",
  featured: "메인 편성",
  worker: "기억 워커",
};
type Tab = keyof typeof tabs;
type Access = {
  env: string;
  roles: Record<Exclude<Tab, "worker"> | "control", boolean>;
};
type Report = {
  cash: {
    reviews: number;
    recoveryDue: number;
    recoveryOnline: boolean;
    mode: string | null;
    gross: number;
    refunds: number;
    net: number;
    vat: number;
    pending: number;
    fee: number | null;
    ai: number | null;
    margin: number | null;
  };
  protection: {
    online: boolean;
    providers: { provider: string; state: string; failures: number }[];
    models: {
      model: string;
      running: number;
      waiting: number;
      rpm: number;
      tpm: number;
      cap: { concurrent: number; queue: number; rpm: number; tpm: number };
    }[];
    budget: {
      effective: number;
      revenue: number;
      base: number;
      percent: number;
    };
    alerts: {
      issue: string;
      active: boolean;
      delivered: boolean;
      changed: string;
    }[];
  };
  paused: boolean;
  traffic: { users: number; turns: number; trials: number };
  scenario: { credits: number; estimatedMarginKrw: number };
  spend: { daily: number; monthly: number };
  limits: { day: number; month: number };
  reservations: { held: number; released: number };
  sampledAt: string;
  economics: {
    response_model: string | null;
    turns: number;
    paid: number | null;
    legacy: number;
    unknown: number;
    running: number;
    turn_cost: number | null;
    turn_margin: number | null;
    margin_pct: number | null;
  }[];
  models: {
    measured: number;
    cache_write: number | null;
    output_total: number | null;
    call_hit_pct: number | null;
    token_hit_pct: number | null;
    model: string;
    stage: string;
    calls: number;
    failures: number;
    unknown: number;
    average_ms: number;
    known_krw: number;
    reserved_krw: number;
    cache_read: number;
    input_total: number;
    credits: number;
  }[];
  daily: { day: string; turns: number; credits: number }[];
  works: {
    title: string;
    users: number;
    turns: number;
    rooms: number;
    reach10: number;
    reach30: number;
    reach100: number;
  }[];
  pulse: { seen: string; online: boolean } | null;
  memoryQueue: {
    ready: number;
    waiting: number;
    running: number;
    exhausted: number;
    retries: number;
    lag_seconds: number;
  };
};
function Stats({ items }: { items: Record<string, string | number> }) {
  return (
    <div className="tiles">
      {Object.entries(items).map(([k, v]) => (
        <div key={k}>
          {k}
          <strong>{typeof v === "number" ? fmt(v) : v}</strong>
        </div>
      ))}
    </div>
  );
}
function Table({
  columns,
  rows,
}: {
  columns: string;
  rows: React.ReactNode[][];
}) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {columns.split("|").map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>집계된 데이터가 없습니다.</p>}
    </div>
  );
}
function Monitor({
  worker,
  roles,
}: {
  worker: boolean;
  roles: Access["roles"];
}) {
  const [from, start] = useState(day(6)),
    [to, end] = useState(day()),
    [tick, refresh] = useState(0),
    [data, set] = useState<Report>(),
    [error, fail] = useState("");
  useEffect(() => {
    let current = true;
    let loading = false;
    const load = () => {
      if (loading || document.hidden) return;
      loading = true;
      api("operations?from=" + from + "&to=" + to)
        .then((d) => {
          if (current) {
            set(d);
            fail("");
          }
        })
        .catch((e) => {
          if (current) {
            set(undefined);
            fail(e.message);
          }
        })
        .finally(() => {
          loading = false;
        });
    };
    load();
    const timer = setInterval(load, 15000);
    document.addEventListener("visibilitychange", load);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", load);
      clearInterval(timer);
    };
  }, [from, to, tick, worker]);
  const q = data?.memoryQueue;
  const cost = (key: "known_krw" | "reserved_krw") =>
    fmt(data!.models.reduce((v, m) => v + Number(m[key]), 0)) + "원";
  return (
    <>
      <div className="line">
        {!worker && roles.analytics && (
          <>
            <button
              onClick={() => {
                start(day(1));
                end(day(1));
              }}
            >
              어제
            </button>
            {[1, 7, 30].map((n) => (
              <button
                key={n}
                onClick={() => {
                  start(day(n - 1));
                  end(day());
                }}
              >
                {n === 1 ? "오늘" : n + "일"}
              </button>
            ))}
            <input
              aria-label="시작일"
              type="date"
              value={from}
              onChange={(e) => start(e.target.value)}
            />
            –
            <input
              aria-label="종료일"
              type="date"
              value={to}
              onChange={(e) => end(e.target.value)}
            />{" "}
            KST
          </>
        )}
        <button onClick={() => refresh(tick + 1)}>새로고침</button>
      </div>
      {data?.sampledAt && (
        <small>15초 자동 갱신 · 최근 조회 {when(data.sampledAt)} KST</small>
      )}
      {error && <p role="alert">{error}</p>}
      {data && worker && q && (
        <>
          <section>
            <h2>
              독립 워커 · {data.pulse?.online ? "응답 중" : "최근 신호 없음"}
            </h2>
            <p>
              마지막 신호 {data.pulse ? when(data.pulse.seen) : "없음"} ·
              15초마다 조회 · 현재 모드 기준
            </p>
          </section>
          <Stats
            items={{
              "처리 가능": q.ready,
              "예약 대기": q.waiting,
              "실행 중": q.running,
              "시도 소진": q.exhausted,
            }}
          />
          <section>
            <h2>큐 진단</h2>
            <p>
              가장 오래된 처리 가능 작업의 지연 {q.lag_seconds ?? 0}초 · 2회
              이상 시도한 미완료 작업 {q.retries}건
            </p>
            <p>전체 모드와 웹 처리분 포함 · 2분 후 인계 · 총 5회 시도</p>
            {q.exhausted > 0 && (
              <strong>
                격리된 작업이 있습니다. 원인 확인 후 README의 재등록 절차를
                따르세요.
              </strong>
            )}
          </section>
        </>
      )}
      {data && !worker && (
        <>
          <section className="line">
            <b>AI 생성 · {data.paused ? "중지됨" : "허용"}</b>
            {roles.control && (
              <button
                onClick={async () => {
                  const reason = prompt("변경 사유");
                  if (
                    !reason?.trim() ||
                    !confirm(
                      data.paused
                        ? "신규 호출을 재개할까요?"
                        : "신규 호출을 중지할까요? 진행 중인 호출은 유지됩니다.",
                    )
                  )
                    return;
                  try {
                    await api("operations", { paused: !data.paused, reason });
                    refresh(tick + 1);
                  } catch (e) {
                    fail((e as Error).message);
                  }
                }}
              >
                {data.paused ? "재개" : "긴급 중지"}
              </button>
            )}
          </section>
          {roles.analytics && (
            <>
              <section>
                <h2>실시간 AI 보호 · 15초 갱신</h2>
                <p>
                  장애 감시 ·{" "}
                  {data.protection.online ? "정상" : "최근 신호 없음"}
                </p>
                <p>
                  이번 달 AI 비용(예약 포함) {fmt(data.spend.monthly)} /{" "}
                  {fmt(data.protection.budget.effective)}원 · 실매출{" "}
                  {fmt(data.protection.budget.revenue)}원 ×{" "}
                  {data.protection.budget.percent}% + 기본{" "}
                  {fmt(data.protection.budget.base)}원 · 월 상한{" "}
                  {fmt(data.limits.month)}원
                </p>
                {data.protection.providers.map((p) => (
                  <p key={p.provider}>
                    {p.provider} · {p.state} · 연속 실패 {p.failures}
                  </p>
                ))}
                {data.protection.models.length === 0 && (
                  <p>최근 모델 요청 없음</p>
                )}
                {data.protection.models.map((m) => (
                  <p key={m.model}>
                    {m.model} · 실행 {m.running}/{m.cap.concurrent} · 대기{" "}
                    {m.waiting}/{m.cap.queue} · RPM {m.rpm}/{m.cap.rpm} · 예상
                    TPM {fmt(m.tpm)}/{fmt(m.cap.tpm)}
                  </p>
                ))}
                {data.protection.alerts.map((a) => (
                  <p key={a.issue}>
                    {a.active ? "경고" : "복구"} · {a.issue} ·{" "}
                    {new Date(a.changed).toLocaleString("ko-KR")} ·{" "}
                    {a.delivered ? "발송 완료" : "발송 대기"}
                  </p>
                ))}
              </section>
              <Stats
                items={{
                  승인액: fmt(data.cash.gross) + "원",
                  환불액: fmt(data.cash.refunds) + "원",
                  순결제액: fmt(data.cash.net) + "원",
                  "실매출 · VAT 제외":
                    fmt(data.cash.net - data.cash.vat) + "원",
                }}
              />
              <section>
                <h2>
                  실제 마진 · 결제일 기준　
                  {data.cash.margin === null
                    ? "정산 대기"
                    : fmt(data.cash.margin) + "원"}
                </h2>
                <p>
                  토스페이먼츠{" "}
                  {data.cash.mode === "live"
                    ? "운영"
                    : data.cash.mode === "test"
                      ? "테스트"
                      : "비활성"}{" "}
                  · 실결제만 집계 · 순부가세 {fmt(data.cash.vat)}원
                </p>
                {data.cash.mode && (
                  <p>
                    결제 복구 워커 ·{" "}
                    {data.cash.recoveryOnline ? "응답 중" : "최근 신호 없음"} ·
                    처리 대기 {data.cash.recoveryDue}건
                  </p>
                )}
                {data.cash.reviews > 0 && (
                  <p role="alert">
                    결제 검토 {data.cash.reviews}건 · 원장 대조 전까지 매출이
                    다를 수 있습니다.
                  </p>
                )}
                {data.cash.margin === null ? (
                  <p>
                    결제 확인 중·미마감·대조 불일치 {data.cash.pending}일 ·
                    마감된 날짜만 선택하면 확정 마진을 볼 수 있습니다.
                  </p>
                ) : (
                  <p>
                    실매출에서 결제 수수료 {fmt(data.cash.fee!)}원과 AI 청구액{" "}
                    {fmt(data.cash.ai!)}원을 차감했습니다.
                  </p>
                )}
                <p>
                  충전 시점 기준으로 집계하며 미사용 잔액과 고정비는 조정하지
                  않습니다.
                </p>
              </section>
              <Stats
                items={{
                  "차감 크레딧": fmt(data.scenario.credits) + " C",
                  "사용량 기반 원가": cost("known_krw"),
                  "미확정 예약": cost("reserved_krw"),
                }}
              />
              <section>
                <h2>가정 마진　{fmt(data.scenario.estimatedMarginKrw)}원</h2>
                <p>
                  모든 차감분을 1 C당 1원으로 가정합니다. 부가세와 수수료 3%,
                  사용량 기반 원가와 미확정 예약액을 뺀 값입니다.
                </p>
                <p>
                  크레딧 보류 {fmt(data.reservations.held)} C · 해제{" "}
                  {fmt(data.reservations.released)} C
                </p>
              </section>
              <Stats
                items={{
                  "활성 계정": data.traffic.users,
                  "완료 턴": data.traffic.turns,
                  "체험 턴": data.traffic.trials,
                  "평균 턴 / 계정":
                    data.traffic.turns / (data.traffic.users || 1),
                }}
              />
              <section>
                <h2>AI 예산 · 현재</h2>
                {(["day", "month"] as const).map((k) => {
                  const v = data.spend[k === "day" ? "daily" : "monthly"];
                  return (
                    <p key={k}>
                      {k === "day" ? "오늘" : "이번 달"}　{fmt(v)} /{" "}
                      {fmt(data.limits[k])}원　
                      <progress max={data.limits[k] || 1} value={v} />{" "}
                      {v >= data.limits[k] * 0.8 && (
                        <a href="#cost">예산 주의</a>
                      )}
                    </p>
                  );
                })}
              </section>
              <section id="cost">
                <h2>답변 모델별 손익 · 원/턴</h2>
                <p>
                  완료 턴 기준 · 무료 턴 포함 · 판정과 요약, 실패 비용까지 합산
                  · 진행 중인 호출은 완료 후 반영
                </p>
                <Table
                  columns="답변 모델|완료 턴|유료 사용 ₩|턴당 원가 ₩|턴당 마진 ₩|마진율|진행 중|원가 미상|유료분 미상"
                  rows={data.economics.map((m) => [
                    m.response_model ?? "미배정",
                    fmt(m.turns),
                    Number(m.legacy) ? "—" : metric(m.paid),
                    metric(m.turn_cost),
                    m.turn_margin == null ? (
                      "—"
                    ) : (
                      <strong
                        style={{
                          color:
                            Number(m.turn_margin) < 0 ? "#DC397D" : "inherit",
                        }}
                      >
                        {fmt(m.turn_margin)}
                      </strong>
                    ),
                    metric(m.margin_pct, "%"),
                    fmt(m.running),
                    fmt(Number(m.unknown) - Number(m.running)),
                    fmt(m.legacy),
                  ])}
                />
                <p>
                  유료 충전분 사용액에서 부가세와 결제 수수료 3%, 사용량 기반 AI
                  원가를 뺀 추정치입니다. 현금 마감과 별개이며 요약은 마지막
                  턴의 모델에 귀속됩니다. 미확정 원가나 유료분은 — 로
                  표시합니다.
                </p>
              </section>
              <section>
                <h2>실측 토큰과 캐시</h2>
                <p>
                  입력에는 캐시 읽기와 쓰기가 포함됩니다. 호출 적중률은 캐시를
                  읽은 호출 비율, 토큰 적중률은 전체 입력 중 캐시로 읽은
                  비율입니다.
                </p>
                <Table
                  columns="호출 모델|단계|집계/호출|입력|출력|캐시 읽기|캐시 쓰기|호출 적중률|토큰 적중률"
                  rows={data.models.map((m) => [
                    m.model,
                    stageLabel(m.stage),
                    m.measured + " / " + m.calls,
                    metric(m.input_total),
                    metric(m.output_total),
                    metric(m.cache_read),
                    metric(m.cache_write),
                    metric(m.call_hit_pct, "%"),
                    metric(m.token_hit_pct, "%"),
                  ])}
                />
              </section>
              <section>
                <h2>호출 비용과 지연</h2>

                <Table
                  columns="모델|단계|호출|실패|평균 ms|차감 C|원가 ₩|예약 ₩|미확정"
                  rows={data.models.map((m) => [
                    m.model,
                    stageLabel(m.stage),
                    m.calls,
                    m.failures,
                    m.average_ms ?? "—",
                    m.credits,
                    fmt(m.known_krw),
                    fmt(m.reserved_krw),
                    m.unknown,
                  ])}
                />
              </section>
              <section>
                <h2>공개 작품 · 기간 내 대화방별 도달률</h2>
                <Table
                  columns="작품|계정|턴|10턴|30턴|100턴"
                  rows={data.works.map((w) => [
                    w.title,
                    w.users,
                    w.turns,
                    ...[w.reach10, w.reach30, w.reach100].map(
                      (n) => fmt((100 * n) / w.rooms) + "%",
                    ),
                  ])}
                />
              </section>
              <section>
                <h2>일별 사용량</h2>
                <Table
                  columns="날짜|완료 턴|차감 C"
                  rows={data.daily.map((d) => [d.day, d.turns, d.credits])}
                />
              </section>
            </>
          )}
        </>
      )}
    </>
  );
}
type Slot = {
  id: string;
  slot: "banner" | "pick";
  start: string | null;
  end: string | null;
};
type Work = { id: string; title: string; nickname: string };
type Version = {
  id: number;
  published: boolean;
  created_at: string;
  reason: string;
  config: Prompts | Slot[];
};
type State = { history: Version[]; active: Version | null; works: Work[] };
const labels = {
  chat: "본문",
  story: "스토리",
  relationship: "관계 판정",
  leaf: "하위 요약",
  parent: "상위 요약",
};
const blank = { chat: "", story: "", relationship: "", leaf: "", parent: "" };
function Editor({ section }: { section: "prompts" | "featured" }) {
  const path = "settings?section=" + section;
  const [state, set] = useState<State>(),
    [config, edit] = useState<Version["config"]>(
      section === "prompts" ? blank : [],
    ),
    [reason, note] = useState(""),
    [msg, say] = useState(""),
    [busy, lock] = useState(false),
    [query, search] = useState(""),
    [works, list] = useState<Work[]>([]);
  useEffect(() => {
    api(path)
      .then((s: State) => {
        set(s);
        list(s.works);
        if (s.history.length) edit(s.history[0].config);
      })
      .catch((e) => say(e.message));
  }, [path]);
  async function save(published: boolean) {
    if (!state || !reason.trim() || busy) return;
    if (
      published &&
      !confirm("다음 조회 또는 생성부터 반영됩니다. 발행할까요?")
    )
      return;
    lock(true);
    try {
      await api(path, {
        base: state.history[0]?.id ?? 0,
        reason,
        config,
        published,
      });
      set(await api(path));
      note("");
      say(published ? "발행 완료" : "초안 저장 완료");
    } catch (e) {
      say((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const active = state?.active;
  const name = (id: string) =>
    [...works, ...(state?.works ?? [])].find((w) => w.id === id)?.title || id;
  return (
    <>
      {msg && <p role="status">{msg}</p>}
      {state && (
        <>
          <p>
            운영 중　
            {active
              ? "v" + active.id + " · " + when(active.created_at) + " KST"
              : "기본 설정"}
            　 /　편집 기준　
            {state.history[0] ? "v" + state.history[0].id : "기본값"}
          </p>
          {Array.isArray(config) ? (
            <>
              <section>
                <h2>공개 작품 찾기</h2>
                <form
                  className="line"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      list(
                        (await api(path + "&q=" + encodeURIComponent(query)))
                          .works,
                      );
                    } catch (e) {
                      say((e as Error).message);
                    }
                  }}
                >
                  <input
                    aria-label="작품 검색"
                    placeholder="작품명, 작가 또는 ID"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <button>검색</button>
                </form>
                <div className="results">
                  {works.map((w) => (
                    <button
                      key={w.id}
                      disabled={
                        config.length >= 12 || config.some((x) => x.id === w.id)
                      }
                      onClick={() =>
                        edit([
                          ...config,
                          { id: w.id, slot: "pick", start: null, end: null },
                        ])
                      }
                    >
                      ＋ {w.title} · {w.nickname || "작가"}
                    </button>
                  ))}
                  {!works.length && "검색 결과 없음"}
                </div>
              </section>
              <section>
                <h2>편성 목록　{config.length} / 12</h2>
                <p>
                  배너가 추천보다 먼저 표시됩니다. 입력 시각은 기기 현지
                  시간이며 비우면 기간 제한이 없습니다.
                </p>
                {config.map((x, i) => {
                  const change = (patch: Partial<Slot>) =>
                    edit(config.map((y) => (x === y ? { ...x, ...patch } : y)));
                  return (
                    <div key={x.id} className="row">
                      <b>
                        {i + 1}. {name(x.id)}
                      </b>
                      <div className="line">
                        <select
                          aria-label="섹션"
                          value={x.slot}
                          onChange={(e) =>
                            change({ slot: e.target.value as Slot["slot"] })
                          }
                        >
                          <option value="banner">배너</option>
                          <option value="pick">추천</option>
                        </select>
                        {(["start", "end"] as const).map((k) => (
                          <label key={k}>
                            {k === "start" ? "시작" : "종료"}{" "}
                            <input
                              type="datetime-local"
                              value={
                                x[k]
                                  ? new Date(
                                      Date.parse(x[k]) -
                                        new Date(x[k]).getTimezoneOffset() *
                                          60000,
                                    )
                                      .toISOString()
                                      .slice(0, 16)
                                  : ""
                              }
                              onChange={(e) =>
                                change({
                                  [k]: e.target.value
                                    ? new Date(e.target.value).toISOString()
                                    : null,
                                })
                              }
                            />
                          </label>
                        ))}
                        <button
                          disabled={!i}
                          onClick={() => {
                            const a = config.slice();
                            a.splice(i, 1);
                            a.splice(i - 1, 0, x);
                            edit(a);
                          }}
                        >
                          위로
                        </button>
                        <button
                          onClick={() => edit(config.filter((y) => y !== x))}
                        >
                          제외
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            </>
          ) : (
            <>
              <p>
                추가 지침만 편집합니다. 필수 규칙과 출력 스키마는 유지됩니다.
                빈칸은 기본 동작을 사용합니다.
              </p>
              {(Object.keys(labels) as (keyof Prompts)[]).map((k) => {
                const prior = (active?.config as Prompts)?.[k] || "";
                return (
                  <section key={k}>
                    <h2>
                      {labels[k]}　<small>{config[k].length} / 800</small>
                    </h2>
                    {prior !== config[k] && (
                      <p>현재 적용　{prior || "기본값"}</p>
                    )}
                    <textarea
                      aria-label={labels[k]}
                      rows={3}
                      maxLength={800}
                      value={config[k]}
                      onChange={(e) => edit({ ...config, [k]: e.target.value })}
                    />
                    <details>
                      <summary>
                        합성 입력 미리보기 · 추가 지침{" "}
                        {new TextEncoder().encode(config[k]).length}바이트
                      </summary>
                      <p>
                        {config[k]}
                        {"\n"}[필수 지침 유지]{"\n"}사용자　다음 주에도 여기서
                        만나자.
                      </p>
                    </details>
                  </section>
                );
              })}
            </>
          )}
          <section>
            <div className="line">
              <input
                placeholder="변경 사유"
                maxLength={200}
                value={reason}
                onChange={(e) => note(e.target.value)}
              />
              <button
                disabled={busy || !reason.trim()}
                onClick={() => save(false)}
              >
                초안 저장
              </button>
              <button
                className="primary"
                disabled={busy || !reason.trim()}
                onClick={() => save(true)}
              >
                발행
              </button>
            </div>
          </section>
          <section>
            <h2>변경 이력</h2>
            {state.history.map((v) => (
              <div className="line row" key={v.id}>
                v{v.id} · {v.published ? "발행" : "초안"} · {when(v.created_at)}
                　{v.reason}
                <button
                  onClick={() => {
                    edit(v.config);
                    note("v" + v.id + " 복원");
                    say("편집기에 불러왔습니다. 확인 후 발행하세요.");
                  }}
                >
                  불러오기
                </button>
              </div>
            ))}
          </section>
        </>
      )}
    </>
  );
}
export default function Admin() {
  const [grant, set] = useState<Access>(),
    [error, fail] = useState(""),
    [tab, open] = useState<Tab>("analytics");
  useEffect(() => {
    api("settings")
      .then((g: Access) => {
        set(g);
        open(
          g.roles.analytics || g.roles.control
            ? "analytics"
            : g.roles.prompts
              ? "prompts"
              : "featured",
        );
      })
      .catch((e) => fail(e.message));
  }, []);
  return (
    <main className="console18">
      <div>
        <header className="line">
          <strong>
            <FeverBrand />
          </strong>
          운영 콘솔 · {grant?.env}
          <a href="/admin/moderation">신고 심사</a>
          <a href="/">서비스로 이동 ↗</a>
        </header>
        {!grant ? (
          <section>
            {error === "mfa_required" ? (
              <SecondFactor />
            ) : (
              error || "접근 권한 확인 중"
            )}
            　<a href="/login">로그인</a>
          </section>
        ) : (
          <>
            <nav>
              {(Object.keys(tabs) as Tab[])
                .filter((t) =>
                  t === "worker"
                    ? grant.roles.analytics
                    : grant.roles[t] ||
                      (t === "analytics" && grant.roles.control),
                )
                .map((t) => (
                  <button
                    aria-pressed={tab === t}
                    key={t}
                    onClick={() => open(t)}
                  >
                    {tabs[t]}
                  </button>
                ))}
            </nav>
            <h1>{tabs[tab]}</h1>
            {tab === "analytics" || tab === "worker" ? (
              <Monitor
                key={tab}
                roles={grant.roles}
                worker={tab === "worker"}
              />
            ) : (
              <Editor key={tab} section={tab} />
            )}
          </>
        )}
      </div>
    </main>
  );
}

function SecondFactor() {
  const [id, setId] = useState(""),
    [qr, setQr] = useState(""),
    [code, setCode] = useState(""),
    [message, say] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    say("");
    try {
      const mfa = client!.auth.mfa;
      if (!id) {
        const factors = await mfa.listFactors();
        if (factors.error) throw factors.error;
        const existing = factors.data.totp[0];
        if (existing) {
          setId(existing.id);
          return;
        }
        if (factors.data.all.some((f) => f.status === "verified")) {
          say("등록된 인증 수단을 확인하고 운영 담당자에게 문의하세요.");
          return;
        }
        const result = await mfa.enroll({
          factorType: "totp",
          issuer: "FEVER",
        });
        if (result.error) throw result.error;
        setQr(result.data.totp.qr_code);
        setId(result.data.id);
      } else {
        const result = await mfa.challengeAndVerify({ factorId: id, code });
        if (result.error) throw result.error;
        setQr("");
        window.location.reload();
      }
    } catch {
      setCode("");
      say("인증 앱과 기기 시간을 확인하고 다시 시도하세요.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h2>관리자 2단계 인증</h2>
      {qr && (
        <>
          <p>인증 앱으로 QR 코드를 스캔하세요. 이 화면을 공유하지 마세요.</p>
          <img width="200" height="200" src={qr} alt="인증 앱 등록 QR 코드" />
        </>
      )}
      {id && (
        <label>
          인증 앱 코드{" "}
          <input
            required
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
      )}
      <button disabled={busy}>
        {id ? "인증하기" : "인증 앱 확인 또는 등록"}
      </button>
      <p role="alert">{message}</p>
    </form>
  );
}
