"use client";
import { createClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
let instance: ReturnType<typeof createClient> | undefined;
function auth() {
  instance ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  return instance.auth;
}
export default function Login() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [state, setState] = useState("확인 중");
  useEffect(() => {
    const { data } = auth().onAuthStateChange((_, s) =>
      setState(
        !s
          ? "로그아웃"
          : s.user.is_anonymous
            ? "게스트"
            : (s.user.email ?? "로그인됨"),
      ),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  async function login(provider?: "google" | "kakao") {
    const url = location.origin + "/";
    const { error } = provider
      ? await auth().signInWithOAuth({ provider, options: { redirectTo: url } })
      : await auth().signInWithOtp({
          email,
          options: { emailRedirectTo: url },
        });
    setMessage(
      error
        ? "로그인 요청에 실패했습니다. 설정과 입력을 확인해 주세요."
        : provider
          ? "로그인 페이지로 이동합니다."
          : "메일에서 로그인 링크를 열어 주세요.",
    );
  }
  return (
    <main className="mx-auto max-w-md space-y-6 px-6 py-16">
      <a href="/">← 대화로 돌아가기</a>
      <h1 className="text-2xl font-semibold">LUCID 계정</h1>
      <p>{state}</p>
      <p>
        만 19세 이상 이용 가능 · <a href="/terms">이용약관</a> ·{" "}
        <a href="/privacy">개인정보 처리방침</a> ·{" "}
        <a href="/safety">이용 확인</a>
      </p>
      {state === "게스트" && (
        <p>
          다른 계정으로 로그인하거나 로그아웃하면 현재 게스트 기록에 다시
          접근하지 못할 수 있습니다. 기록은 자동으로 이전되지 않습니다.
        </p>
      )}
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void login();
        }}
      >
        <label htmlFor="email">이메일</label>
        <input
          id="email"
          className="rounded border p-3"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="rounded bg-[#C42C6B] p-3 text-white">
          로그인 링크 받기
        </button>
      </form>
      <div className="flex justify-between">
        <button onClick={() => login("google")}>Google 로그인</button>
        <button onClick={() => login("kakao")}>카카오 로그인</button>
      </div>
      <button
        onClick={async () => {
          const { error } = await auth().signOut({ scope: "local" });
          setMessage(error ? "로그아웃 실패" : "로그아웃했습니다.");
        }}
      >
        로그아웃
      </button>
      <p role="status">{message}</p>
    </main>
  );
}
