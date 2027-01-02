"use client";
import Link from "next/link";
import { useState } from "react";
import { call, explain } from "../../../lib/browser";
import { usePages } from "../../flip";
import { ago } from "../../session";
import { Icon, Pic, useToast, type Shape } from "../../studio/ui";
import { State } from "../cards";
import { useReader, type Notice } from "../frame";
import { Updates } from "../updates";

// What happened, in one line, with a second line that says more.
function words(n: Notice): { icon: Shape; text: string; note: string } {
  const who = (n.nickname ?? "이름 없는 독자") + " 님이 ";
  const title = n.title ?? "";
  switch (n.kind) {
    case "like":
      return { icon: "heart", text: who + "좋아해요", note: title };
    case "follow":
      return {
        icon: "user",
        text: who + "나를 팔로우해요",
        note: "작가 페이지 보기",
      };
    case "comment":
      return {
        icon: "chat",
        text: who + "댓글을 남겼어요",
        note: n.body ?? title,
      };
    case "review":
      return {
        icon: "star",
        text:
          who + "별점" + (n.rating ? " " + n.rating + "점" : "") + "을 줬어요",
        note: n.body || title,
      };
    case "restricted":
      return {
        icon: "info",
        text: "이용이 잠시 제한됐어요",
        note: "이용 안내 보기",
      };
    case "restriction_lifted":
      return {
        icon: "info",
        text: "이용 제한이 풀렸어요",
        note: "다시 이용할 수 있어요",
      };
    default:
      return {
        icon: "info",
        text: "보낸 신고를 확인했어요",
        note: "도움 주셔서 고마워요",
      };
  }
}
const goes = (n: Notice) =>
  n.kind === "follow" && n.actor
    ? "/authors/" + n.actor
    : n.kind === "restricted"
      ? "/safety"
      : null;
function Row({
  notice: n,
  open,
  onPress,
}: {
  notice: Notice;
  open: boolean;
  onPress: () => void;
}) {
  const { icon, text, note } = words(n);
  const fresh = !n.read_at;
  const to = goes(n);
  const row = "flex w-full gap-[13px] py-[15px] text-left";
  const inside = (
    <>
      <span
        className={
          "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#211B29] " +
          (fresh ? "" : "text-[#A79FB0]")
        }
      >
        <Icon name={icon} size={19} />
        {fresh && (
          <span className="absolute -right-px -top-px h-2.5 w-2.5 rounded-full border-2 border-[#0A080E] bg-[#E8508F]">
            <span className="sr-only">안 읽음</span>
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span
            className={
              "min-w-0 flex-1 break-words text-[16px] " +
              (fresh ? "font-bold" : "text-[#D5CEDB]")
            }
          >
            {text}
          </span>
          <span className="shrink-0 text-[13px] text-[#CBC4D2]">
            {ago(n.created_at)}
          </span>
        </span>
        <span className="mt-0.5 block truncate text-[14px] text-[#CBC4D2]">
          {open
            ? new Date(n.created_at).toLocaleString("ko-KR", {
                month: "long",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })
            : note}
        </span>
      </span>
    </>
  );
  return (
    <li className="border-b border-white/[.07]">
      {to ? (
        <Link href={to} onClick={onPress} className={row}>
          {inside}
        </Link>
      ) : (
        <button
          type="button"
          aria-expanded={n.work_id ? open : undefined}
          onClick={onPress}
          className={row}
        >
          {inside}
        </button>
      )}
      {open && n.work_id && (
        <div className="st-fade -mt-1 pb-4 pl-[53px]">
          {n.body && (
            <p className="mb-3.5 whitespace-pre-line break-words text-[16px] leading-[1.6]">
              {n.body}
            </p>
          )}
          <Link
            href={"/works/" + n.work_id}
            className="flex min-h-11 items-center gap-[11px]"
          >
            <Pic
              id={n.cover}
              alt=""
              position="50% 18%"
              className="h-[46px] w-9 rounded-[7px]"
            />
            <span className="line-clamp-2 min-w-0 flex-1 break-keep text-[14px] leading-[1.45] text-[#E9E4EE]">
              {n.title}
            </span>
            <b className="flex shrink-0 items-center gap-1 text-[15px]">
              보러 가기
              <Icon name="right" size={15} />
            </b>
          </Link>
        </div>
      )}
    </li>
  );
}
export default function Notices() {
  const { account, accountError, reloadAccount } = useReader();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const pages = usePages(account?.notifications ?? [], 8);
  if (!account) return <State error={accountError} retry={reloadAccount} />;
  const list = account.notifications;
  const press = (n: Notice) => {
    setOpen(open === n.id ? null : n.id);
    if (!n.read_at)
      call("account", "PATCH", { kind: "read", id: n.id }).then(
        reloadAccount,
        () => {},
      );
  };
  return (
    <div className="px-5 pt-2.5">
      <div className="flex h-11 items-center justify-between">
        <h1 className="text-[22px] font-bold">알림</h1>
        {list.some((n) => !n.read_at) && (
          <button
            type="button"
            disabled={busy}
            className="-mr-2 h-11 px-2 text-[14px] text-[#CBC4D2] disabled:opacity-50"
            onClick={async () => {
              setBusy(true);
              await call("account", "PATCH", { kind: "readAll" }).then(
                reloadAccount,
                (e) => toast(explain(e)),
              );
              setBusy(false);
            }}
          >
            모두 읽음
          </button>
        )}
      </div>
      <Updates className="my-2 w-full" />
      {!list.length && <State>아직 온 알림이 없어요.</State>}
      <ul>
        {pages.shown.map((n) => (
          <Row
            key={n.id}
            notice={n}
            open={open === n.id}
            onPress={() => press(n)}
          />
        ))}
      </ul>
      {pages.controls}
    </div>
  );
}
