"use client";
import { Coin } from "../../../coin";
import { usePages } from "../../../flip";
import { PlateLink } from "../../../mood";
import { useLoad } from "../../../session";
import { State } from "../../cards";
import { Inner, Purse, type Wallet } from "../parts";

const names: Record<string, [string, ("ember" | "flare")?]> = {
  welcome: ["가입 선물", "ember"],
  grant: ["받은 엠버", "ember"],
  // A turn may take some of both.
  charge: ["대화"],
  topup: ["플레어 충전", "flare"],
  refund: ["플레어 환불", "flare"],
  unlock: ["월드 열기", "flare"],
};
export default function Credit() {
  const wallet = useLoad<Wallet>("wallet");
  const w = wallet.data;
  const pages = usePages(w?.ledger ?? [], 5);
  return (
    <Inner title="엠버와 플레어">
      {!w ? (
        <State error={wallet.error} retry={wallet.reload} />
      ) : (
        <>
          <div className="mt-2">
            <Purse wallet={w} />
          </div>
          <div className="mt-2.5 flex text-[14px] leading-[1.5] text-[#CBC4D2]">
            <p className="flex-1 pl-4">
              받은 것
              <br />
              대화에 먼저 써요
            </p>
            <p className="flex-1 pl-4">
              충전한 것
              <br />
              엠버가 모자라면 써요
            </p>
          </div>
          <h2 className="mt-6 text-[18px] font-bold">내역</h2>
          {!w.ledger.length && <State>아직 내역이 없어요.</State>}
          <ul>
            {pages.shown.map((l, i) => {
              const [name, kind] = names[l.kind] ?? ["변동"];
              return (
                <li
                  key={l.created_at + i}
                  className="flex h-16 items-center border-b border-white/[.07]"
                >
                  <span>
                    <span className="block text-[16px]">{name}</span>
                    <span className="block text-[14px] text-[#CBC4D2]">
                      {new Date(l.created_at).toLocaleString("ko-KR", {
                        month: "long",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                  </span>
                  <b className="ml-auto text-[16px]">
                    {l.delta > 0 ? "+" : ""}
                    {l.delta.toLocaleString()}
                  </b>
                  <span className="flex w-6 justify-end">
                    {kind && <Coin kind={kind} size={17} />}
                  </span>
                </li>
              );
            })}
          </ul>
          {pages.controls}
          <div className="mt-4 flex *:flex-1">
            <PlateLink href="/credits">플레어 충전하기</PlateLink>
          </div>
        </>
      )}
    </Inner>
  );
}
