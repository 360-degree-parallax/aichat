"use client";
import { FeverBrand } from "../fever";
import { Phone } from "../phone";
import "@fontsource/song-myung";
import Link from "next/link";
import { useEffect, useState } from "react";
import { auth } from "../../lib/browser";
import { adult, Birth, Field, fine, keepDetails, Nickname } from "./details";
import { Ask, box, Google, Kakao, main, Mark, wide } from "./parts";
type Who = "loading" | "out" | "guest" | "in";
type Social = "kakao" | "google";
// Which outside accounts the server accepts. A button that leads to an error
// is not shown; if the server does not say, both stay.
async function accepted(): Promise<Social[]> {
  const all: Social[] = ["kakao", "google"];
  try {
    const r = await fetch(
      process.env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1/settings",
      { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } },
    );
    const { external } = await r.json();
    return external ? all.filter((p) => external[p]) : all;
  } catch {
    return all;
  }
}
export default function Login() {
  const [who, setWho] = useState<Who>("loading");
  const [mine, setMine] = useState("");
  const [email, setEmail] = useState("");
  const [nickname, setNickname] = useState("");
  const [birth, setBirth] = useState("");
  // Someone who already joined only needs the address.
  const [member, setMember] = useState(false);
  const [page, setPage] = useState<"start" | "mail" | "sent">("start");
  const [socials, setSocials] = useState<Social[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    void accepted().then(setSocials);
    const { data } = auth().onAuthStateChange((_, s) => {
      setWho(!s ? "out" : s.user.is_anonymous ? "guest" : "in");
      setMine(s?.user.email ?? "");
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function login(provider?: Social) {
    setBusy(true);
    setNote("");
    const url = location.origin + "/";
    const { error } = provider
      ? await auth().signInWithOAuth({ provider, options: { redirectTo: url } })
      : await auth().signInWithOtp({
          email,
          options: { emailRedirectTo: url },
        });
    setBusy(false);
    if (error) setNote("로그인하지 못했어요. 잠시 뒤 다시 해 주세요.");
    else if (!provider) {
      if (!member) keepDetails({ nickname, birth });
      setPage("sent");
    }
  }
  const alert = note && (
    <p
      role="alert"
      className="text-center text-[14px] font-semibold text-[#FFDBE7]"
    >
      {note}
    </p>
  );
  const open = (next: typeof page) => {
    setNote("");
    setPage(next);
  };
  return (
    <Phone>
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
        <div
          className={
            "absolute inset-0 " +
            (page === "start"
              ? "bg-[linear-gradient(to_bottom,rgba(8,6,11,.35),rgba(8,6,11,.35)_22%,rgba(8,6,11,.92)_52%,#08060b_68%)]"
              : "bg-[#08060b]/94")
          }
        />
        {page === "mail" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void login();
            }}
          >
            <Ask
              title={
                member ? "이메일을 입력해 주세요" : "가입 정보를 알려 주세요"
              }
              note="비밀번호는 필요 없어요. 메일로 받은 링크를 누르면 바로 시작돼요."
              onBack={() => open("start")}
              foot={
                <>
                  {alert}
                  <button
                    className={main}
                    disabled={
                      busy ||
                      !/^\S+@\S+\.\S+$/.test(email) ||
                      (!member && !(fine(nickname) && adult(birth)))
                    }
                  >
                    링크 받기
                  </button>
                  <button
                    type="button"
                    className="h-11 text-[14px] text-white/80 underline underline-offset-4"
                    onClick={() => setMember(!member)}
                  >
                    {member ? "처음 왔어요" : "이미 가입했어요"}
                  </button>
                </>
              }
            >
              <div className="flex flex-col gap-5">
                <Field label="이메일">
                  <input
                    aria-label="이메일"
                    placeholder="이메일 주소 입력"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value.trim())}
                    className={box}
                  />
                </Field>
                {!member && (
                  <>
                    <Nickname value={nickname} onChange={setNickname} />
                    <Birth value={birth} onChange={setBirth} />
                  </>
                )}
              </div>
            </Ask>
          </form>
        ) : page === "sent" ? (
          <Ask
            title="메일을 확인해 주세요"
            note={
              <>
                <b className="text-white">{email}</b>
                <br />
                메일이 안 보이면 스팸함도 확인해 주세요.
              </>
            }
            onBack={() => open("mail")}
            foot={
              <>
                {alert}
                <button
                  type="button"
                  className={wide + "bg-white/15"}
                  disabled={busy}
                  onClick={() => void login()}
                >
                  다시 보내기
                </button>
              </>
            }
          >
            <span className="mx-auto mt-6 flex size-28 items-center justify-center rounded-full bg-[linear-gradient(140deg,#DC397D,#7A35D8)]">
              <Mark size={52} d={envelope} />
            </span>
          </Ask>
        ) : (
          <div className="relative flex min-h-(--tall) flex-col px-6 pb-7">
            <div className="mt-auto flex flex-col items-center text-center">
              <Link href="/" className="text-[30px] font-extrabold">
                <FeverBrand />
              </Link>
              <h1 className="mood-title mt-4 text-[40px]!">
                {who === "in" ? "다시 만났네요" : "오늘 밤, 누구를 만날까요"}
              </h1>
              {who === "in" && <p className="mood-line mt-3">{mine}</p>}
            </div>
            <div className="mt-8 flex flex-col gap-2.5">
              {who === "in" ? (
                <>
                  <Link href="/" className={main}>
                    이야기 보러 가기
                  </Link>
                  <button
                    type="button"
                    className="h-12 text-[14px] font-semibold"
                    onClick={async () => {
                      const { error } = await auth().signOut({
                        scope: "local",
                      });
                      // A full load also drops everything kept from this account.
                      if (error) setNote("로그아웃하지 못했어요.");
                      else location.href = "/login";
                    }}
                  >
                    로그아웃
                  </button>
                </>
              ) : (
                socials && (
                  <>
                    {socials.includes("kakao") && (
                      <button
                        type="button"
                        disabled={busy}
                        className={wide + "bg-[#FEE500] text-[#191600]"}
                        onClick={() => void login("kakao")}
                      >
                        <Kakao />
                        카카오로 시작하기
                      </button>
                    )}
                    {socials.includes("google") && (
                      <button
                        type="button"
                        disabled={busy}
                        className={wide + "bg-white text-[#18181B]"}
                        onClick={() => void login("google")}
                      >
                        <Google />
                        구글로 시작하기
                      </button>
                    )}
                    {socials.length > 0 && (
                      <p className="flex items-center gap-3 py-1.5 text-[13px] text-white/70 before:h-px before:flex-1 before:bg-white/20 after:h-px after:flex-1 after:bg-white/20">
                        또는
                      </p>
                    )}
                    <button
                      type="button"
                      className={main}
                      onClick={() => open("mail")}
                    >
                      <Mark d={envelope} />
                      이메일로 시작하기
                    </button>
                    {who === "guest" && (
                      <p className="mt-1 text-balance text-center text-[13px] leading-[1.6] text-[#FFDBE7]">
                        게스트로 나눈 대화는 새 계정으로 옮겨지지 않아요.
                      </p>
                    )}
                  </>
                )
              )}
              {alert}
            </div>
            <p className="mt-6 flex justify-between text-[13px] text-white/75">
              <Link href="/terms">이용약관</Link>
              <span>만 19세 이상</span>
              <Link href="/privacy">개인정보 처리방침</Link>
            </p>
          </div>
        )}
      </main>
    </Phone>
  );
}
const envelope = "M3 6.500h18v11.500H3zM3.500 7l8.500 6.500L20.500 7";
