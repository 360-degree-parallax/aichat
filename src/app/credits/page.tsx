"use client";
import { Coin } from "../coin";
import { FeverBrand } from "../fever";
import { Phone } from "../phone";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import "./credits.css";
type Order = {
  id: string;
  state: string;
  amount: number;
  remaining: number;
  created_at: string;
  review_at: string | null;
};
type Catalog = {
  packages: number[];
  clientKey: string | null;
  customerKey: string;
  mode: string | null;
  orders: Order[];
};
type Checkout = { orderId: string; orderName: string; amount: number };
type Payment = (clientKey: string) => {
  payment(options: { customerKey: string }): {
    requestPayment(input: Record<string, unknown>): Promise<void>;
  };
};
let client: ReturnType<typeof createClient> | undefined;
async function call(path: string, body?: unknown) {
  client ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  const token = (await client.auth.getSession()).data.session?.access_token;
  if (!token) throw Error("로그인 후 이용해 주세요.");
  const r = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    body: JSON.stringify(body),
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      authorization: "Bearer " + token,
    },
  });
  if (r.status === 422) {
    sessionStorage.removeItem(pending);
    return { state: "failed" };
  }
  if (!r.ok)
    throw Error(
      (
        {
          401: "다시 로그인해 주세요.",
          403: "이메일 또는 전화번호 인증이 완료된 계정으로 로그인해 주세요.",
          409: "주문 상태나 잔액이 변경됐어요. 내역을 다시 확인해 주세요.",
          503: "현재 결제를 이용할 수 없어요.",
        } as Record<number, string>
      )[r.status] ||
        "처리 결과를 확인하지 못했어요. 추가 결제 전에 내역을 확인해 주세요.",
    );
  return r.json();
}
async function sdk() {
  const g = window as Window & { TossPayments?: Payment };
  if (!g.TossPayments)
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://js.tosspayments.com/v2/standard";
      s.onload = () => resolve();
      s.onerror = () =>
        reject(Error("결제창을 열지 못했어요. 잠시 뒤 다시 시도해 주세요."));
      document.head.append(s);
    });
  if (!g.TossPayments)
    throw Error("결제창을 열지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  return g.TossPayments;
}
const fmt = (n: number) => n.toLocaleString("ko-KR");
const names: Record<string, string> = {
  created: "결제 대기",
  confirming: "승인 확인 중",
  paid: "충전 완료",
  failed: "결제 실패",
  refunding: "환불 처리 중",
  refunded: "환불 완료",
};
const pending = "lucid.checkout";
export default function Credits() {
  const [data, set] = useState<Catalog>(),
    [balance, wallet] = useState<{ flare: number; ember: number }>(),
    [amount, choose] = useState(5000),
    [busy, lock] = useState(true),
    [msg, say] = useState(""),
    [error, fail] = useState(""),
    [refund, select] = useState<Order>(),
    [retry, again] = useState(false);
  const ran = useRef(false);
  async function load() {
    const [d, w] = await Promise.all([call("payments"), call("wallet")]);
    set(d);
    wallet(w);
  }
  async function run(fn: () => Promise<void>) {
    lock(true);
    fail("");
    say("");
    try {
      await fn();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      try {
        await load();
      } catch (e) {
        fail((e as Error).message);
      }
      lock(false);
    }
  }
  async function finish() {
    const raw = sessionStorage.getItem(pending);
    if (!raw) {
      again(false);
      return;
    }
    const input = JSON.parse(raw);
    if (!input.paymentKey) return;
    again(true);
    const result = await call("payments", {
      action: "confirm",
      orderId: input.orderId,
      paymentKey: input.paymentKey,
      amount: input.amount,
    });
    again(false);
    sessionStorage.removeItem(pending);
    say(
      result.state === "paid"
        ? "플레어 " + fmt(result.amount) + "개를 충전했어요."
        : names[result.state],
    );
  }
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const q = new URLSearchParams(location.search);
    if (location.search) history.replaceState(null, "", "/credits");
    void run(async () => {
      const raw = sessionStorage.getItem(pending);
      const stored = raw ? JSON.parse(raw) : null;
      if (q.has("result")) {
        if (!stored || q.get("token") !== stored.token)
          throw Error(
            "이 탭에서 시작한 결제인지 확인할 수 없어요. 주문 내역을 확인해 주세요.",
          );
        if (q.get("result") === "fail") {
          sessionStorage.removeItem(pending);
          await call("payments", {
            action: "abandon",
            orderId: stored.orderId,
          });
          say(
            q.get("code") === "PAY_PROCESS_CANCELED"
              ? "결제를 취소했어요."
              : "결제에 실패했어요. 결제 수단을 확인해 주세요.",
          );
          return;
        }
        if (
          q.get("result") !== "success" ||
          q.get("orderId") !== stored.orderId ||
          Number(q.get("amount")) !== stored.amount ||
          !q.get("paymentKey")
        )
          throw Error("결제 정보가 일치하지 않아요.");
        sessionStorage.setItem(
          pending,
          JSON.stringify({ ...stored, paymentKey: q.get("paymentKey") }),
        );
      }
      await finish();
    });
  }, []);
  async function checkout() {
    if (!data?.clientKey) return;
    const toss = await sdk();
    const order: Checkout = await call("payments", {
      action: "create",
      requestId: crypto.randomUUID(),
      amount,
    });
    const token = crypto.randomUUID();
    sessionStorage.setItem(pending, JSON.stringify({ ...order, token }));
    const base = location.origin + "/credits?token=" + token;
    try {
      await toss(data.clientKey)
        .payment({ customerKey: data.customerKey })
        .requestPayment({
          method: "CARD",
          amount: { value: order.amount, currency: "KRW" },
          orderId: order.orderId,
          orderName: order.orderName,
          successUrl: base + "&result=success",
          failUrl: base + "&result=fail",
        });
    } catch (e) {
      sessionStorage.removeItem(pending);
      await call("payments", { action: "abandon", orderId: order.orderId });
      say(
        (e as { code?: string }).code === "USER_CANCEL"
          ? "결제를 취소했어요."
          : "결제창을 열지 못했어요. 다시 시도해 주세요.",
      );
    }
  }
  const available = data?.clientKey && !busy && !retry;
  return (
    <Phone>
      {" "}
      <main className="credits20">
        <div>
          <header>
            <a href="/">← 홈</a>
            <strong>
              <FeverBrand />
            </strong>
            <a href="/login">계정</a>
          </header>
          <h1>플레어 충전</h1>
          <section className="balance">
            가진 플레어
            <b>
              <Coin kind="flare" size={28} />{" "}
              {balance ? fmt(balance.flare) : "—"}
            </b>
            <span>
              <Coin kind="ember" size={16} /> 엠버{" "}
              {balance ? fmt(balance.ember) : "—"}
            </span>
            {data?.mode === "test" && <em>테스트 결제</em>}
          </section>
          <div aria-live="polite">
            {busy && <p>처리 중…</p>}
            {msg && <p className="notice">{msg}</p>}
            {error && <p role="alert">{error}</p>}
          </div>
          {!data && !busy && <a href="/login">로그인하기 →</a>}
          {retry && (
            <button disabled={busy} onClick={() => run(finish)}>
              기존 결제 다시 확인
            </button>
          )}
          {data && (
            <>
              <h2>충전 금액</h2>
              <div className="packs">
                {data.packages.map((n) => (
                  <button
                    key={n}
                    disabled={busy}
                    aria-pressed={n === amount}
                    onClick={() => choose(n)}
                  >
                    <b>
                      <Coin kind="flare" /> {fmt(n)}
                    </b>
                    {fmt(n)}원
                  </button>
                ))}
              </div>
              <p>1플레어 = 1원 · 부가세 포함 · 카드 결제</p>
              <button
                className="pay"
                disabled={!available}
                onClick={() => run(checkout)}
              >
                {data.clientKey
                  ? fmt(amount) + "원 결제하기"
                  : "현재 충전을 이용할 수 없어요"}
              </button>
              <h2>
                충전 내역{" "}
                <button disabled={busy} onClick={() => run(async () => {})}>
                  새로고침
                </button>
              </h2>
              <p>
                대화에는 엠버를 먼저 쓰고, 플레어는 충전한 순서대로 써요. 전혀
                쓰지 않은 주문은 전액 환불을 신청할 수 있어요.
              </p>
              {!data.orders.length && <p>아직 주문 내역이 없어요.</p>}
              {data.orders.map((o) => (
                <section className="order" key={o.id}>
                  <div>
                    <b>{fmt(o.amount)}원</b>
                    <span>{o.review_at ? "결제 확인 중" : names[o.state]}</span>
                  </div>
                  <p>
                    {new Date(o.created_at).toLocaleString("ko-KR")} · 플레어{" "}
                    {fmt(o.remaining)} 남음
                  </p>
                  <small>{o.id}</small>
                  {!o.review_at &&
                    o.state === "paid" &&
                    o.remaining === o.amount && (
                      <button disabled={busy} onClick={() => select(o)}>
                        환불 신청
                      </button>
                    )}
                </section>
              ))}
            </>
          )}
          {refund && (
            <div className="shade">
              <div role="dialog" aria-modal="true" aria-label="환불 확인">
                <h2>{fmt(refund.amount)}원 전액 환불</h2>
                <p>
                  신청하면 플레어 {fmt(refund.amount)}개를 잠시 쓸 수 없어요.
                  승인되면 원래 결제 수단으로 환불돼요.
                </p>
                <button onClick={() => select(undefined)}>돌아가기</button>
                <button
                  className="pay"
                  onClick={() => {
                    select(undefined);
                    void run(async () => {
                      const r = await call("payments", {
                        action: "refund",
                        orderId: refund.id,
                      });
                      say(
                        r.state === "refunded"
                          ? "환불이 완료됐어요. 카드사에 따라 반영 시점이 달라요."
                          : "환불 내역을 확인해 주세요.",
                      );
                    });
                  }}
                >
                  환불 확정
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </Phone>
  );
}
