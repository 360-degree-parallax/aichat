"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { explain } from "../../../lib/browser";
import { Coin } from "../../coin";
import { Icon, useToast, type Shape } from "../../studio/ui";
import type { Account } from "../frame";

export type Wallet = {
  available: number;
  ember: number;
  flare: number;
  turnPrice: number;
  ledger: {
    request_id: string | null;
    kind: string;
    delta: number;
    balance_after: number;
    created_at: string;
  }[];
};
export const main =
  "h-11 rounded-full bg-[#C42C6B] px-5 font-semibold text-white hover:bg-[#A82259] disabled:opacity-50";
export const plain =
  "flex h-11 items-center justify-center rounded-full border border-[#E4E4E7] px-5 font-semibold hover:bg-[#F8F8FA] disabled:opacity-50";
export type Part = {
  account: Account;
  onClose: () => void;
  onSaved: () => void;
};
export function useJob() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (job: () => Promise<unknown>, done?: () => void) => {
    setBusy(true);
    try {
      await job();
      done?.();
    } catch (e) {
      toast(explain(e));
    } finally {
      setBusy(false);
    }
  };
  return [busy, run] as const;
}

export const line =
  "flex h-[52px] w-full items-center gap-3.5 border-b border-white/[.07] text-left text-[16px]";
// One quiet row: what it is, a word on where it stands, and the way in.
export function Row({
  icon,
  label,
  note,
  fresh,
  to,
}: {
  icon: Shape;
  label: string;
  note?: string;
  fresh?: boolean;
  to: string | (() => void);
}) {
  const inside = (
    <>
      <span className="text-[#CBC4D2]">
        <Icon name={icon} size={20} />
      </span>
      <span className="relative shrink-0">
        {label}
        {fresh && (
          <i
            aria-hidden
            className="absolute -right-3 top-0.5 h-[7px] w-[7px] rounded-full bg-[#E8508F]"
          />
        )}
      </span>
      <span className="ml-auto min-w-0 truncate pl-3 text-[14px] text-[#CBC4D2]">
        {note}
      </span>
      <span className="shrink-0 text-[#A79FB0]">
        <Icon name="right" size={15} />
      </span>
    </>
  );
  return (
    <li>
      {typeof to === "string" ? (
        <Link href={to} className={line}>
          {inside}
        </Link>
      ) : (
        <button type="button" onClick={to} className={line}>
          {inside}
        </button>
      )}
    </li>
  );
}
export const Purse = ({ wallet }: { wallet: Wallet | null }) => (
  <span className="flex h-[68px] items-center divide-x divide-white/[.12] rounded-[18px] bg-[#1B1622]">
    {(
      [
        ["ember", "엠버"],
        ["flare", "플레어"],
      ] as const
    ).map(([kind, name]) => (
      <span key={kind} className="flex flex-1 items-center gap-2.5 px-4">
        <Coin kind={kind} size={26} />
        <span>
          <span className="block text-[13px] leading-[1.3] text-[#CBC4D2]">
            {name}
          </span>
          <b className="block text-[18px] leading-[1.3]">
            {wallet ? wallet[kind].toLocaleString() : "–"}
          </b>
        </span>
      </span>
    ))}
  </span>
);
export const Inner = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <div className="px-5 pt-2.5">
    <div className="-ml-3 flex h-11 items-center">
      <Link
        href="/me"
        aria-label="마이로 돌아가기"
        className="flex h-11 w-11 items-center justify-center"
      >
        <Icon name="left" size={24} />
      </Link>
      <h1 className="text-[20px] font-bold">{title}</h1>
    </div>
    {children}
  </div>
);
