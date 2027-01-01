"use client";
import Link from "next/link";
import { useState } from "react";
import { call, explain } from "../../../lib/browser";
import { usePages } from "../../flip";
import { ago } from "../../session";
import { Icon, useToast, type Shape } from "../../studio/ui";
import { State } from "../cards";
import { useReader } from "../frame";
const kinds: Record<string, [Shape, string]> = {
  like: ["heart", "님이 작품을 좋아해요"],
  follow: ["user", "님이 나를 팔로우해요"],
  comment: ["chat", "님이 댓글을 남겼어요"],
  review: ["star", "님이 별점을 남겼어요"],
};
export default function Notices() {
  const { account, accountError, reloadAccount } = useReader();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const pages = usePages(account?.notifications ?? [], 8);
  if (!account) return <State error={accountError} retry={reloadAccount} />;
  const list = account.notifications;
  const unread = list.filter((n) => !n.read_at);
  const read = (ids: string[]) =>
    Promise.all(
      ids.map((id) => call("account", "PATCH", { kind: "read", id })),
    ).then(reloadAccount);
  return (
    <div className="mx-auto max-w-[720px] px-4 py-4">
      <div className="flex h-11 items-center justify-between">
        <h1 className="font-serif text-[24px] font-bold">알림</h1>
        {unread.length > 0 && (
          <button
            type="button"
            disabled={busy}
            className="h-11 text-[13px] font-semibold text-[#71717A] disabled:opacity-50"
            onClick={async () => {
              setBusy(true);
              await read(unread.map((n) => n.id)).catch((e) =>
                toast(explain(e)),
              );
              setBusy(false);
            }}
          >
            모두 읽음
          </button>
        )}
      </div>
      {!list.length && <State>아직 온 알림이 없어요.</State>}
      <ul>
        {pages.shown.map((n) => {
          const [icon, text] = kinds[n.kind] ?? ["info", ""];
          return (
            <li key={n.id} className="border-b border-[#F4F4F5]">
              <Link
                href={
                  n.kind === "follow" && n.actor
                    ? "/authors/" + n.actor
                    : n.work_id
                      ? "/works/" + n.work_id
                      : "/notices"
                }
                onClick={() => {
                  if (!n.read_at) void read([n.id]).catch(() => {});
                }}
                className="flex items-center gap-3 py-3.5 hover:bg-[#F8F8FA]"
              >
                <span
                  className={
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-full " +
                    (n.read_at
                      ? "bg-[#F4F4F5] text-[#71717A]"
                      : "bg-[#FCE7F0] text-[#9D1F54]")
                  }
                >
                  <Icon name={icon} size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={n.read_at ? "" : "font-bold"}>
                    {text
                      ? (n.nickname ?? "이름 없는 독자") + text
                      : "보낸 신고를 확인했어요"}
                  </span>
                  {n.title && (
                    <span className="block truncate text-[13px] text-[#71717A]">
                      {n.title}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-[12px] text-[#71717A]">
                  {ago(n.created_at)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {pages.controls}
    </div>
  );
}
