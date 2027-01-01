"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { auth } from "../../lib/browser";
type Who = "loading" | "out" | "guest" | "in";
export default function Login() {
  const [who, setWho] = useState<Who>("loading");
  const [mine, setMine] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(
    null,
  );
  useEffect(() => {
    const { data } = auth().onAuthStateChange((_, s) => {
      setWho(!s ? "out" : s.user.is_anonymous ? "guest" : "in");
      setMine(s?.user.email ?? "");
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function login(provider?: "google" | "kakao") {
    setBusy(true);
    setNote(null);
    const url = location.origin + "/";
    const { error } = provider
      ? await auth().signInWithOAuth({ provider, options: { redirectTo: url } })
      : await auth().signInWithOtp({
          email,
          options: { emailRedirectTo: url },
        });
    setBusy(false);
    setNote(
      error
        ? { text: "로그인하지 못했어요. 잠시 뒤 다시 해 주세요.", bad: true }
        : {
            text: provider
              ? "로그인 페이지로 이동해요."
              : "메일을 보냈어요. 메일 속 링크를 열면 로그인돼요.",
          },
    );
  }
  const wide =
    "flex h-12 w-full items-center justify-center rounded-xl font-semibold disabled:opacity-50 ";
  return (
    <main className="mx-auto flex min-h-dvh max-w-[400px] flex-col justify-center gap-6 px-5 py-10">
      <Link
        href="/"
        className="text-[28px] font-extrabold tracking-[.5px] text-[#DC397D]"
      >
        LUCID
      </Link>
      {who === "in" ? (
        <>
          <div>
            <h1 className="text-[22px] font-bold">로그인되어 있어요</h1>
            <p className="text-[#71717A]">{mine}</p>
          </div>
          <Link href="/" className={wide + "bg-[#C42C6B] text-white"}>
            이야기 보러 가기
          </Link>
          <button
            type="button"
            className={wide + "border border-[#E4E4E7]"}
            onClick={async () => {
              const { error } = await auth().signOut({ scope: "local" });
              // A full load also drops everything kept from this account.
              if (error) setNote({ text: "로그아웃하지 못했어요.", bad: true });
              else location.href = "/login";
            }}
          >
            로그아웃
          </button>
        </>
      ) : (
        <>
          <div>
            <h1 className="text-[22px] font-bold">
              이어서 읽으려면 로그인해요
            </h1>
            {who === "guest" && (
              <p className="mt-2 rounded-xl bg-[#FCE7F0] px-4 py-3 text-[14px] text-[#9D1F54]">
                지금은 게스트예요. 로그인하면 게스트로 나눈 대화는 옮겨지지
                않고, 다시 볼 수 없을 수도 있어요.
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={busy}
              className={wide + "bg-[#FEE500] text-[#191600]"}
              onClick={() => void login("kakao")}
            >
              카카오로 계속하기
            </button>
            <button
              type="button"
              disabled={busy}
              className={wide + "border border-[#E4E4E7]"}
              onClick={() => void login("google")}
            >
              Google로 계속하기
            </button>
          </div>
          <form
            className="flex flex-col gap-2 border-t border-[#E4E4E7] pt-6"
            onSubmit={(e) => {
              e.preventDefault();
              void login();
            }}
          >
            <label htmlFor="email" className="text-[14px] font-bold">
              이메일로 받기
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 w-full rounded-xl border border-[#E4E4E7] px-3.5"
            />
            <button
              disabled={busy}
              className={wide + "bg-[#C42C6B] text-white"}
            >
              로그인 링크 받기
            </button>
          </form>
        </>
      )}
      {note && (
        <p
          role={note.bad ? "alert" : "status"}
          className={note.bad ? "text-[#9D1F54]" : ""}
        >
          {note.text}
        </p>
      )}
      <p className="text-[13px] text-[#71717A]">
        만 19세부터 쓸 수 있어요 ·{" "}
        <Link className="underline" href="/terms">
          이용약관
        </Link>{" "}
        ·{" "}
        <Link className="underline" href="/privacy">
          개인정보 처리방침
        </Link>
      </p>
    </main>
  );
}
