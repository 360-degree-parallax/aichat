"use client";
import { FeverBrand } from "../fever";
import { Phone } from "../phone";
import "@fontsource/song-myung";
import Link from "next/link";
import { useEffect, useState } from "react";
import { auth } from "../../lib/browser";
type Who = "loading" | "out" | "guest" | "in";
export default function Login() {
  const [who, setWho] = useState<Who>("loading");
  const [mine, setMine] = useState("");
  const [email, setEmail] = useState("");
  const [mail, setMail] = useState(false);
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
    "flex h-14 w-full items-center justify-center rounded-full text-[16px] font-bold disabled:opacity-50 ";
  return (
    <Phone>
      {" "}
      <main className="relative min-h-(--tall) overflow-hidden bg-[#08060b] text-white">
        <div
          aria-hidden
          className="absolute -inset-x-24 -top-16 grid rotate-[-9deg] grid-cols-4 gap-3"
        >
          {Array.from({ length: 24 }, (_, i) => (
            // A background, so a missing cover leaves a plain card.
            <div
              key={i}
              style={{ backgroundImage: `url(/posters?n=${i})` }}
              className={
                "aspect-3/4 w-full rounded-xl bg-white/5 bg-cover bg-center " +
                (i % 2 ? "translate-y-10" : "")
              }
            />
          ))}
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(8,6,11,.55),rgba(8,6,11,.5)_25%,rgba(8,6,11,.9)_58%,#08060b_80%)]" />
        <div className="relative mx-auto flex min-h-(--tall) max-w-[420px] flex-col px-6 pb-7 pt-5">
          <Link href="/" className="self-center text-[22px] font-extrabold"><FeverBrand /></Link>
          <div className="mt-auto text-center">
            <h1 className="mood-title text-[46px]!">
              {who === "in" ? "다시 만났네요" : "오늘 밤, 누구를 만날까요"}
            </h1>
            <p className="mood-line mt-3">
              {who === "in"
                ? mine
                : "로그인하면 나눈 이야기가 사라지지 않아요."}
            </p>
            {who === "guest" && (
              <p className="mt-2 text-balance text-[13px] leading-[1.6] text-[#FFDBE7]">
                게스트로 나눈 대화는 옮겨지지 않고, 다시 볼 수 없을 수도 있어요.
              </p>
            )}
          </div>
          <div className="mt-8 flex flex-col gap-2.5">
            {who === "in" ? (
              <>
                <Link href="/" className={wide + "bg-white text-[#18181B]"}>
                  이야기 보러 가기
                </Link>
                <button
                  type="button"
                  className="h-12 text-[14px] font-semibold"
                  onClick={async () => {
                    const { error } = await auth().signOut({ scope: "local" });
                    // A full load also drops everything kept from this account.
                    if (error)
                      setNote({ text: "로그아웃하지 못했어요.", bad: true });
                    else location.href = "/login";
                  }}
                >
                  로그아웃
                </button>
              </>
            ) : (
              <>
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
                  className={wide + "bg-white text-[#18181B]"}
                  onClick={() => void login("google")}
                >
                  Google로 계속하기
                </button>
                {mail ? (
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void login();
                    }}
                  >
                    <input
                      aria-label="이메일"
                      placeholder="이메일 주소"
                      type="email"
                      autoComplete="email"
                      autoFocus
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-14 min-w-0 flex-1 rounded-full border border-white/50 bg-black/40 px-5 text-[16px] placeholder:text-white/70"
                    />
                    <button
                      disabled={busy}
                      className="h-14 shrink-0 rounded-full bg-white px-5 font-bold text-[#18181B] disabled:opacity-50"
                    >
                      링크 받기
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="h-12 text-[14px] font-semibold underline underline-offset-4"
                    onClick={() => setMail(true)}
                  >
                    이메일로 계속하기
                  </button>
                )}
              </>
            )}
            {note && (
              <p
                role={note.bad ? "alert" : "status"}
                className="text-center text-[14px] font-semibold text-[#FFDBE7]"
              >
                {note.text}
              </p>
            )}
          </div>
          <p className="mt-5 text-center text-[12px] text-white/75">
            만 19세부터 쓸 수 있어요 ·{" "}
            <Link className="underline" href="/terms">
              이용약관
            </Link>{" "}
            ·{" "}
            <Link className="underline" href="/privacy">
              개인정보 처리방침
            </Link>
          </p>
        </div>
      </main>
    </Phone>
  );
}
