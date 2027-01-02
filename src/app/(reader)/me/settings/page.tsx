"use client";
import { useState } from "react";
import { call } from "../../../../lib/browser";
import { tastes } from "../../../../lib/taste";
import { sizeNames, usePref, type Size } from "../../../session";
import { Dialog } from "../../../studio/ui";
import { State } from "../../cards";
import { useReader } from "../../frame";
import { Inner, plain, Row, useJob, type Part } from "../parts";

function Pick({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <div className="flex h-[66px] items-center justify-between gap-3 border-b border-white/[.07] text-[16px]">
      <span className="shrink-0">{label}</span>
      <span
        role="group"
        aria-label={label}
        className="flex rounded-full bg-[#1B1622] px-1"
      >
        {options.map(([v, text]) => (
          <button
            key={v}
            type="button"
            aria-pressed={v === value}
            onClick={() => onChange(v)}
            className="flex h-11 items-center text-[14px]"
          >
            <span
              className={
                "flex h-[34px] items-center rounded-full px-3.5 " +
                (v === value
                  ? "bg-[#433A4E] font-bold text-white"
                  : "text-[#CBC4D2]")
              }
            >
              {text}
            </span>
          </button>
        ))}
      </span>
    </div>
  );
}
export default function Settings() {
  const { account, accountError, reloadAccount } = useReader();
  const [size, setSize] = usePref<Size>("size", "normal");
  const [taste, setTaste] = usePref<string>("taste", "");
  const [blocks, setBlocks] = useState(false);
  return (
    <Inner title="설정">
      <Pick
        label="글자 크기"
        value={size}
        onChange={(v) => setSize(v as Size)}
        options={sizeNames}
      />
      <Pick
        label="좋아하는 이야기"
        value={taste || "둘 다"}
        onChange={setTaste}
        options={tastes.map((t) => [t, t])}
      />
      <ul className="mt-5">
        <Row icon="user" label="로그인 계정" to="/login" />
        <Row icon="bolt" label="충전과 환불" to="/credits" />
        <Row icon="lock" label="차단한 사람" to={() => setBlocks(true)} />
        <Row icon="info" label="이용 안내" to="/safety" />
      </ul>
      {blocks &&
        (account ? (
          <Blocks
            account={account}
            onClose={() => setBlocks(false)}
            onSaved={reloadAccount}
          />
        ) : (
          <State error={accountError} retry={reloadAccount} />
        ))}
    </Inner>
  );
}
function Blocks({ account, onClose, onSaved }: Part) {
  const [busy, run] = useJob();
  return (
    <Dialog title="차단한 사람" onClose={onClose}>
      {!account.blocks.length && (
        <p className="text-[#71717A]">차단한 사람이 없어요.</p>
      )}
      <ul>
        {account.blocks.map((b) => (
          <li
            key={b.target}
            className="flex items-center justify-between gap-3 border-b border-[#F4F4F5] py-2"
          >
            <span className="truncate">{b.nickname ?? "이름 없는 사람"}</span>
            <button
              type="button"
              disabled={busy}
              className={plain}
              onClick={() =>
                void run(
                  () =>
                    call("account", "PATCH", { kind: "unblock", id: b.target }),
                  onSaved,
                )
              }
            >
              차단 풀기
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
