"use client";
import { useState, useEffect } from "react";
import { api } from "../../safety/api";
import "../../safety/policy.css";
type Report = {
  id: string;
  reason: string;
  feedback_id: string | null;
  evidence: string | null;
  title: string;
  intro: string;
  edition: number;
};
type Suspension = {
  id: string;
  target: string;
  reason: string;
  until_at: string;
};
export default function Moderation() {
  const [data, set] = useState<{
      reports: Report[];
      suspensions: Suspension[];
    }>(),
    [msg, say] = useState(""),
    [busy, lock] = useState(false);
  useEffect(() => {
    api("admin")
      .then(set)
      .catch((e) => say(e.message));
  }, []);
  async function decide(id: string, decision: string, days?: number) {
    const reason = prompt(
      days
        ? "대상자에게 표시할 정지 사유를 입력하세요. 신고자의 신원은 적지 마세요."
        : "처리 사유를 입력하세요.",
    );
    if (!reason?.trim() || !confirm("이 조치를 적용할까요?")) return;
    lock(true);
    try {
      await api("admin", { id, decision, days, reason }, "PATCH");
      set(await api("admin"));
      say("처리했어요.");
    } catch (e) {
      say((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <main className="policy21">
      <div>
        <header>
          <a href="/admin">LUCID 운영</a>
          <a href="/safety">이용 확인</a>
        </header>
        <h1>신고 심사</h1>
        {msg && <p role="status">{msg}</p>}
        {data && (
          <fieldset disabled={busy}>
            <h2>처리 대기 · {data.reports.length}</h2>
            {data.reports.map((r) => (
              <section key={r.id}>
                <b>
                  {r.title || "삭제된 작품"} · v{r.edition} ·{" "}
                  {r.feedback_id ? "댓글" : "작품"}
                </b>
                <p>{r.evidence ?? r.intro}</p>
                <p>신고 사유　{r.reason}</p>
                <div className="tools">
                  <button onClick={() => decide(r.id, "dismiss")}>기각</button>
                  <button onClick={() => decide(r.id, "remove")}>
                    {r.feedback_id ? "댓글 삭제" : "작품 공개 중지"}
                  </button>
                  {[1, 7, 30].map((n) => (
                    <button key={n} onClick={() => decide(r.id, "suspend", n)}>
                      작성자 {n}일 정지
                    </button>
                  ))}
                </div>
              </section>
            ))}
            <h2>이용 정지 · {data.suspensions.length}</h2>
            {data.suspensions.map((s) => (
              <section key={s.id}>
                <b>{s.target}</b>
                <p>
                  {s.reason} · {new Date(s.until_at).toLocaleString("ko-KR")}
                  까지
                </p>
                <button onClick={() => decide(s.id, "lift")}>조기 해제</button>
              </section>
            ))}
          </fieldset>
        )}
      </div>
    </main>
  );
}
