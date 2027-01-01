"use client";
import { FeverBrand } from "../fever";
import { Phone } from "../phone";
import "@fontsource/song-myung";
import Link from "next/link";
import { useEffect, useState } from "react";
import { auth } from "../../lib/browser";
import {
  adult,
  Birth,
  Email,
  fine,
  keepDetails,
  Nickname,
  Password,
  strong,
} from "./details";
import { Ask, Google, Kakao, main, Mark, wide } from "./parts";
type Who = "loading" | "out" | "guest" | "in";
type Social = "kakao" | "google";
// "new" sets a password: after the mail for a lost one, or when signed in.
type Page = "start" | "join" | "enter" | "lost" | "new" | "sent";
const reasons: Record<string, string> = {
  invalid_credentials: "이메일이나 비밀번호가 맞지 않아요.",
  user_already_exists: "이미 가입한 이메일이에요. 로그인해 주세요.",
  email_exists: "이미 가입한 이메일이에요. 로그인해 주세요.",
  email_address_invalid: "이메일 주소를 다시 확인해 주세요.",
  weak_password: "더 어려운 비밀번호로 정해 주세요.",
  same_password: "지금 쓰는 비밀번호와 달라야 해요.",
  over_email_send_rate_limit:
    "메일을 잠깐 동안 너무 많이 보냈어요. 잠시 뒤 다시 해 주세요.",
  over_request_rate_limit: "너무 여러 번 시도했어요. 잠시 뒤 다시 해 주세요.",
  reauthentication_needed:
    "안전을 위해 로그아웃한 뒤 ‘비밀번호를 잊었어요’로 바꿔 주세요.",
};
const explain = (code?: string) =>
  reasons[code ?? ""] ?? "처리하지 못했어요. 잠시 뒤 다시 해 주세요.";
// Where the reader was. Only a path on this site.
function onward() {
  const next = new URL(
    new URLSearchParams(location.search).get("next") || "/",
    location.origin,
  );
  return next.origin === location.origin ? next.pathname + next.search : "/";
}
const names: Record<Social, string> = { kakao: "카카오", google: "구글" };
// Google refuses to sign anyone in inside another app's own browser.
const inApp = () =>
  /KAKAOTALK|NAVER\(inapp|Instagram|FBA[NV]|Line\/|; wv\)/i.test(
    navigator.userAgent,
  );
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
  const [password, setPassword] = useState("");
  const [page, setPage] = useState<Page>("start");
  // What the mail on its way is for.
  const [mail, setMail] = useState<"join" | "lost">("join");
  const [socials, setSocials] = useState<Social[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    void accepted().then(setSocials);
    // Set on the way out to Kakao or Google, so coming back is told apart.
    const from = new URLSearchParams(location.search).get("from");
    const failed = /[#?&]error(_code)?=/.test(location.search + location.hash);
    const back = (from === "kakao" || from === "google") && from;
    if (back && failed) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNote(names[back] + " 로그인을 마치지 못했어요. 다시 해 주세요.");
      history.replaceState(
        history.state,
        "",
        "/login?next=" + encodeURIComponent(onward()),
      );
    } else if (failed) {
      // A mail link that no longer works comes back with the reason.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNote("링크를 쓸 수 없어요. 메일을 다시 받아 주세요.");
      setPage("lost");
      history.replaceState(history.state, "", location.pathname);
    }
    const { data } = auth().onAuthStateChange((event, s) => {
      setWho(!s ? "out" : s.user.is_anonymous ? "guest" : "in");
      setMine(s?.user.email ?? "");
      if (event === "PASSWORD_RECOVERY") setPage("new");
      // A full load also drops everything kept from the guest before.
      else if (back && !failed && s && !s.user.is_anonymous)
        location.replace(onward());
    });
    return () => data.subscription.unsubscribe();
  }, []);
  // Runs one request and says what went wrong, if anything did.
  async function run(
    ask: () => Promise<{ error: { code?: string } | null }>,
    done: () => void,
  ) {
    setBusy(true);
    setNote("");
    const { error } = await ask().catch(() => ({ error: {} }));
    setBusy(false);
    if (!error) done();
    else if ((error as { code?: string }).code === "email_not_confirmed") {
      setMail("join");
      setNote("아직 메일 확인이 끝나지 않았어요.");
      setPage("sent");
    } else setNote(explain((error as { code?: string }).code));
  }
  const social = (provider: Social) => {
    if (provider === "google" && inApp())
      return setNote(
        "앱 안에서는 구글 로그인이 막혀 있어요. 크롬이나 사파리에서 열어 주세요.",
      );
    const back = new URLSearchParams({ from: provider, next: onward() });
    void run(
      () =>
        auth().signInWithOAuth({
          provider,
          options: { redirectTo: location.origin + "/login?" + back },
        }),
      () => {},
    );
  };
  const join = () => {
    let inside = false;
    return run(
      async () => {
        const { data, error } = await auth().signUp({
          email,
          password,
          options: { emailRedirectTo: location.origin + onward() },
        });
        // No session means the server wants the address confirmed first.
        inside = !!data.session;
        // A known address comes back without an identity and gets no mail.
        return !error && data.user?.identities?.length === 0
          ? { error: { code: "user_already_exists" } }
          : { error };
      },
      () => {
        keepDetails({ nickname, birth });
        if (inside) return location.replace(onward());
        setPassword("");
        setMail("join");
        setPage("sent");
      },
    );
  };
  // A full load also drops everything kept from the guest before.
  const enter = () =>
    run(
      () => auth().signInWithPassword({ email, password }),
      () => location.replace(onward()),
    );
  const lost = () =>
    run(
      () =>
        auth().resetPasswordForEmail(email, {
          redirectTo: location.origin + "/login",
        }),
      () => {
        setMail("lost");
        setPage("sent");
      },
    );
  const again = () =>
    mail === "lost"
      ? lost()
      : run(
          () =>
            auth().resend({
              type: "signup",
              email,
              options: { emailRedirectTo: location.origin + onward() },
            }),
          () => setNote("메일을 다시 보냈어요."),
        );
  const change = () =>
    run(
      () => auth().updateUser({ password }),
      () => {
        open("start");
        setNote("비밀번호를 정했어요. 다음부터 이 비밀번호로 로그인해요.");
      },
    );
  const alert = note && (
    <p
      role="alert"
      className="text-center text-[14px] font-semibold text-[#FFDBE7]"
    >
      {note}
    </p>
  );
  const known = /^\S+@\S+\.\S+$/.test(email);
  const link = "h-11 text-[14px] text-white/80 underline underline-offset-4";
  const open = (next: Page) => {
    setNote("");
    setPassword("");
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
        {page === "join" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void join();
            }}
          >
            <Ask
              title="가입 정보를 알려 주세요"
              onBack={() => open("start")}
              foot={
                <>
                  {alert}
                  <button
                    className={main}
                    disabled={
                      busy ||
                      !known ||
                      !strong(password) ||
                      !fine(nickname) ||
                      !adult(birth)
                    }
                  >
                    가입하기
                  </button>
                  <button
                    type="button"
                    className={link}
                    onClick={() => open("enter")}
                  >
                    이미 가입했어요
                  </button>
                </>
              }
            >
              <div className="flex flex-col gap-5">
                <Email value={email} onChange={setEmail} />
                <Password fresh value={password} onChange={setPassword} />
                <Nickname value={nickname} onChange={setNickname} />
                <Birth value={birth} onChange={setBirth} />
              </div>
            </Ask>
          </form>
        ) : page === "enter" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void enter();
            }}
          >
            <Ask
              title="다시 만나서 반가워요"
              onBack={() => open("start")}
              foot={
                <>
                  {alert}
                  <button
                    className={main}
                    disabled={busy || !known || !password}
                  >
                    로그인
                  </button>
                  <div className="flex justify-between px-1">
                    <button
                      type="button"
                      className={link}
                      onClick={() => open("lost")}
                    >
                      비밀번호를 잊었어요
                    </button>
                    <button
                      type="button"
                      className={link}
                      onClick={() => open("join")}
                    >
                      처음 왔어요
                    </button>
                  </div>
                </>
              }
            >
              <div className="flex flex-col gap-5">
                <Email value={email} onChange={setEmail} />
                <Password value={password} onChange={setPassword} />
              </div>
            </Ask>
          </form>
        ) : page === "lost" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void lost();
            }}
          >
            <Ask
              title="비밀번호를 새로 정할게요"
              note="가입한 이메일로 링크를 보내 드려요."
              onBack={() => open("enter")}
              foot={
                <>
                  {alert}
                  <button className={main} disabled={busy || !known}>
                    메일 받기
                  </button>
                </>
              }
            >
              <Email value={email} onChange={setEmail} />
            </Ask>
          </form>
        ) : page === "new" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void change();
            }}
          >
            <Ask
              title="새 비밀번호를 정해 주세요"
              note={mine}
              onBack={() => open("start")}
              foot={
                <>
                  {alert}
                  <button className={main} disabled={busy || !strong(password)}>
                    비밀번호 정하기
                  </button>
                </>
              }
            >
              {/* Lets a password manager file it under the right address. */}
              <input
                type="email"
                autoComplete="username"
                value={mine}
                readOnly
                hidden
              />
              <Password fresh value={password} onChange={setPassword} />
            </Ask>
          </form>
        ) : page === "sent" ? (
          <Ask
            title="메일을 확인해 주세요"
            note={
              <>
                <b className="text-white">{email}</b>
                <br />
                {mail === "join"
                  ? "메일 속 링크를 한 번만 누르면 가입이 끝나요."
                  : "메일 속 링크를 누르면 새 비밀번호를 정할 수 있어요."}
                <br />안 보이면 스팸함도 확인해 주세요.
              </>
            }
            onBack={() => open(mail === "join" ? "join" : "lost")}
            foot={
              <>
                {alert}
                <button
                  type="button"
                  className={wide + "bg-white/15"}
                  disabled={busy}
                  onClick={() => void again()}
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
                    className={wide + "bg-white/15"}
                    onClick={() => open("new")}
                  >
                    비밀번호 바꾸기
                  </button>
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
                        onClick={() => social("kakao")}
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
                        onClick={() => social("google")}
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
                      onClick={() => open("join")}
                    >
                      <Mark d={envelope} />
                      이메일로 가입하기
                    </button>
                    <button
                      type="button"
                      className={wide + "bg-white/15"}
                      onClick={() => open("enter")}
                    >
                      로그인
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
