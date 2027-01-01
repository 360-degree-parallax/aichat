"use client";
import { FeverBrand } from "../fever";
import { Phone } from "../phone";
import { useEffect, useState } from "react";
import { api, session } from "./api";
import { version } from "../../lib/policy";
import "./policy.css";
type State = {
  accepted: boolean;
  suspension?: { reason: string; until: string };
};
type Work = { id: string; title: string; author: string; nickname: string };
type Feedback = {
  id: string;
  author: string;
  nickname: string;
  body: string;
  mine: boolean;
};
export default function Safety() {
  const [state, set] = useState<State>(),
    [msg, say] = useState(""),
    [busy, lock] = useState(false),
    [works, list] = useState<Work[]>([]),
    [blocks, hide] = useState<string[]>([]),
    [user, me] = useState(""),
    [query, search] = useState(""),
    [work, choose] = useState<Work>(),
    [posts, comments] = useState<Feedback[]>([]);
  async function run(fn: () => Promise<void>) {
    lock(true);
    say("");
    try {
      await fn();
    } catch (e) {
      say((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const [hidden, setHidden] = useState<string[]>([]);
  async function toggle(id: string, kind: "hideWork" | "showWork") {
    await api("account", { kind, id }, "PATCH");
    await refresh();
    say(kind === "hideWork" ? "작품을 차단했어요." : "작품 차단을 해제했어요.");
  }
  async function refresh() {
    const a = await api("account");
    me(a.id);
    setHidden(a.hiddenWorks.map((w: { work_id: string }) => w.work_id));
    hide(a.blocks.map((b: { target: string }) => b.target));
    list(
      (await api("works?scope=public&q=" + encodeURIComponent(query))).works,
    );
    choose(undefined);
    comments([]);
  }
  useEffect(() => {
    void run(async () => {
      const s = (await session()) ? await api("safety") : { accepted: false };
      set(s);
      if (s.accepted && !s.suspension) await refresh();
    });
  }, []);
  function buttons(w: Work, post?: Feedback) {
    const target = post?.author ?? w.author;
    if (target === user) return null;
    return (
      <div className="tools">
        <button
          onClick={() => {
            const reason = prompt(
              "신고 사유를 500자 이내로 작성해 주세요. 개인 연락처는 입력하지 마세요.",
            );
            if (reason?.trim())
              void run(async () => {
                await api("social", {
                  kind: "report",
                  workId: w.id,
                  feedbackId: post?.id,
                  reason,
                });
                say(
                  "신고를 접수했어요. 심사 결과는 아래에서 확인할 수 있어요.",
                );
              });
          }}
        >
          {post ? "댓글 신고" : "작품 신고"}
        </button>
        <button
          onClick={() => {
            if (
              confirm(
                "이 사용자의 공개 작품과 댓글을 숨기고 서로의 팔로우를 해제할까요?",
              )
            )
              void run(async () => {
                await api("account", { kind: "block", id: target }, "PATCH");
                await refresh();
                say("사용자를 차단했어요.");
              });
          }}
        >
          작성자 차단
        </button>
      </div>
    );
  }
  const [notices, notify] = useState<string[]>([]);
  return (
    <Phone>
      {" "}
      <main className="policy21">
        <div>
          <header>
            <a href="/"><FeverBrand /></a>
            <a href="/login">계정</a>
            <a href="/credits">충전·환불</a>
          </header>
          <h1>
            {state?.suspension
              ? "이용 정지"
              : state?.accepted
                ? "신고 및 차단"
                : "이용 전 확인"}
          </h1>
          <nav>
            <a href="/terms">이용약관</a>　
            <a href="/privacy">개인정보 처리방침</a>
          </nav>
          {msg && <p role="status">{msg}</p>}
          <fieldset disabled={busy}>
            {state?.suspension ? (
              <section>
                <b>{state.suspension.reason}</b>
                <p>
                  {new Date(state.suspension.until).toLocaleString("ko-KR")}까지
                  이용이 제한됩니다. 이의 신청은 이용약관의 문의처를 확인하세요.
                </p>
              </section>
            ) : state && !state.accepted ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void run(async () => {
                    const birth = String(f.get("birth"));
                    const today = new Date(Date.now() + 32400000)
                      .toISOString()
                      .slice(0, 10);
                    if (
                      birth >
                      String(Number(today.slice(0, 4)) - 19) + today.slice(4)
                    )
                      throw Error("만 19세 이상만 이용할 수 있어요.");
                    const result = await api("safety", {
                      birth,
                      terms: f.has("terms"),
                      privacy: f.has("privacy"),
                      version,
                    });
                    if (result.suspension) set(result);
                    else {
                      // Only a path on this site, so links cannot lead elsewhere.
                      const next = new URL(
                        new URLSearchParams(location.search).get("next") || "/",
                        location.origin,
                      );
                      location.replace(
                        next.origin === location.origin
                          ? next.pathname + next.search
                          : "/",
                      );
                    }
                  });
                }}
              >
                <section>
                  <h2>만 19세 이상 이용할 수 있어요</h2>
                  <p>
                    생년월일은 나이 확인에만 쓰고 저장하지 않아요. 본인인증을
                    거치지 않는 자기신고 방식입니다.
                  </p>
                  <label>
                    생년월일{" "}
                    <input name="birth" type="date" required min="1900-01-01" />
                  </label>
                </section>
                <p>
                  대화와 설정은 답변 생성 및 기억 유지를 위해 저장됩니다. Claude
                  사용 시 대화와 관련 설정이 Anthropic으로 전송됩니다. 실명,
                  연락처, 민감한 정보는 입력하지 마세요.
                </p>
                <label>
                  <input type="checkbox" name="terms" required /> [필수]
                  이용약관에 동의합니다.
                </label>
                <label>
                  <input type="checkbox" name="privacy" required /> [필수]
                  개인정보 처리방침을 확인했습니다.
                </label>
                <button className="primary">확인하고 시작하기</button>
              </form>
            ) : state?.accepted ? (
              <>
                <section>
                  <h2>작품과 댓글</h2>
                  <form
                    className="tools"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void run(refresh);
                    }}
                  >
                    <input
                      aria-label="작품 검색"
                      value={query}
                      placeholder="작품명 또는 태그"
                      onChange={(e) => search(e.target.value)}
                      maxLength={100}
                    />
                    <button>검색</button>
                  </form>
                  {!works.length && <p>표시할 공개 작품이 없어요.</p>}
                  {works.map((w) => (
                    <div className="entry" key={w.id}>
                      <b>
                        {w.title} · {w.nickname || "작가"}
                      </b>
                      {buttons(w)}
                      {w.author !== user && (
                        <button
                          onClick={() => run(() => toggle(w.id, "hideWork"))}
                        >
                          작품 차단
                        </button>
                      )}
                      <button
                        onClick={() =>
                          run(async () => {
                            comments(
                              (await api("social?workId=" + w.id)).feedback,
                            );
                            choose(w);
                          })
                        }
                      >
                        댓글 보기
                      </button>
                      {work?.id === w.id &&
                        (!posts.length ? (
                          <p>댓글이 없어요.</p>
                        ) : (
                          posts.map((p) => (
                            <div className="entry" key={p.id}>
                              {p.nickname || "독자"} · {p.body}
                              {buttons(w, p)}
                            </div>
                          ))
                        ))}
                    </div>
                  ))}
                </section>
                <section>
                  <h2>차단한 작품</h2>
                  {!hidden.length && <p>차단한 작품이 없어요.</p>}
                  {hidden.map((id) => (
                    <div key={id} className="entry">
                      {id}{" "}
                      <button onClick={() => run(() => toggle(id, "showWork"))}>
                        작품 차단 해제
                      </button>
                    </div>
                  ))}
                  <h2>차단한 사용자</h2>
                  {!blocks.length && <p>차단한 사용자가 없어요.</p>}
                  {blocks.map((id) => (
                    <div className="entry" key={id}>
                      {id}{" "}
                      <button
                        onClick={() =>
                          run(async () => {
                            await api(
                              "account",
                              { kind: "unblock", id },
                              "PATCH",
                            );
                            await refresh();
                          })
                        }
                      >
                        차단 해제
                      </button>
                    </div>
                  ))}
                </section>
                <section>
                  <button
                    onClick={() =>
                      run(async () => {
                        const items = (
                          await api("account")
                        ).notifications.filter((n: { kind: string }) =>
                          n.kind.startsWith("report_"),
                        );
                        notify(
                          items.map(
                            (n: { kind: string; created_at: string }) =>
                              new Date(n.created_at).toLocaleString("ko-KR") +
                              " · " +
                              (n.kind === "report_dismiss"
                                ? "기각"
                                : "조치 완료"),
                          ),
                        );
                        if (!items.length) say("처리된 신고가 없어요.");
                      })
                    }
                  >
                    신고 처리 결과 확인
                  </button>
                  {notices.map((n, i) => (
                    <p key={i}>{n}</p>
                  ))}
                </section>
              </>
            ) : null}
          </fieldset>
        </div>
      </main>
    </Phone>
  );
}
