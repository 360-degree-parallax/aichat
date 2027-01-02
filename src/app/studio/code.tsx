"use client";
import Link from "next/link";
import { useState } from "react";
import { auth } from "../../lib/browser";

// Each sign-in needs the code of the authenticator app before the studio opens.
export function Code() {
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function enter() {
    setBusy(true);
    setNote("");
    try {
      const list = await auth().mfa.listFactors();
      if (list.error) throw list.error;
      const factor = list.data.totp[0];
      if (!factor) {
        setNote("등록된 인증 앱이 없어요. 아래에서 먼저 등록해 주세요.");
        return;
      }
      const { error } = await auth().mfa.challengeAndVerify({
        factorId: factor.id,
        code,
      });
      if (error) throw error;
      location.reload();
    } catch {
      setCode("");
      setNote("코드가 맞지 않아요. 인증 앱의 새 코드로 다시 해 주세요.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="m-auto flex w-full max-w-[360px] flex-col gap-3 p-6 text-center"
      onSubmit={(e) => {
        e.preventDefault();
        void enter();
      }}
    >
      <h1 className="text-[20px] font-bold">인증 앱의 코드를 넣어 주세요</h1>
      <p className="break-keep text-[14px] leading-[1.6] text-[#71717A]">
        작품을 지키려고 새로 로그인할 때마다 한 번 확인해요.
      </p>
      <input
        required
        autoFocus
        aria-label="인증 앱의 6자리 코드"
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]{6}"
        maxLength={6}
        placeholder="000000"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        className="h-14 rounded-[10px] border border-[#E4E4E7] bg-white text-center text-[24px] font-bold tracking-[.3em]"
      />
      {note && (
        <p role="alert" className="text-[14px] font-semibold text-[#9D1F54]">
          {note}
        </p>
      )}
      <button
        disabled={busy || code.length < 6}
        className="h-12 rounded-[10px] bg-[#C42C6B] font-semibold text-white disabled:opacity-50"
      >
        스튜디오 열기
      </button>
      <Link
        href="/admin"
        className="text-[13px] text-[#71717A] underline underline-offset-4"
      >
        인증 앱을 아직 등록하지 않았어요
      </Link>
    </form>
  );
}
