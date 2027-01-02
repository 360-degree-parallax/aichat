"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { auth, call, Failure } from "../../../lib/browser";
import { toneOf } from "../../../lib/tone";
import { Art, light } from "../../mood";
import { useLoad } from "../../session";
import { Area, Dialog, Icon, Input } from "../../studio/ui";
import { State } from "../cards";
import { byWork, useReader } from "../frame";
import {
  main,
  plain,
  Purse,
  Row,
  useJob,
  type Part,
  type Wallet,
} from "./parts";

export default function Me() {
  const { library, account, accountError, reloadAccount } = useReader();
  const wallet = useLoad<Wallet>("wallet");
  const [sheet, setSheet] = useState<"name" | "self" | null>(null);
  const [guest, setGuest] = useState<boolean | null>(null);
  useEffect(() => {
    void auth()
      .getSession()
      .then(({ data }) => setGuest(!!data.session?.user.is_anonymous));
  }, []);
  if (!account) return <State error={accountError} retry={reloadAccount} />;
  const name = account.profile?.nickname ?? (guest ? "게스트" : "이름 없음");
  const unread = account.notifications.filter((n) => !n.read_at).length;
  const w = wallet.data;
  const last = library?.sessions[0];
  const facts = [
    "읽은 작품 " + byWork(library?.sessions ?? []).length,
    "만난 사람 " + (library?.met ?? 0),
    ...(w && w.turnPrice > 0
      ? ["남은 대화 " + Math.floor(w.available / w.turnPrice) + "번"]
      : []),
  ];
  return (
    <div className="mx-auto max-w-[900px]">
      <header
        style={light(last ? toneOf(last.work_id, last.tone) : "violet")}
        className="relative flex h-[280px] flex-col justify-end overflow-hidden px-5 pb-4 text-white"
      >
        {last?.cover ? (
          <Art id={last.cover} position="50% 12%" />
        ) : (
          <div aria-hidden className="mood-paper absolute inset-0" />
        )}
        <div
          aria-hidden
          className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(10_8_14/.6),transparent_30%,transparent_45%,rgb(10_8_14/.8)_80%,#0A080E)]"
        />
        <div className="absolute right-2 top-2.5 flex items-center">
          {guest && (
            <Link
              href="/login"
              className="flex h-11 items-center rounded-full bg-[image:var(--fever)] px-5 text-[14px] font-semibold"
            >
              로그인하기
            </Link>
          )}
          <Link
            href="/me/settings"
            aria-label="설정"
            className="flex h-11 w-12 items-center justify-center"
          >
            <Icon name="tune" size={24} />
          </Link>
        </div>
        <div className="relative">
          <div className="flex items-center">
            <h1 className="min-w-0 truncate text-[26px] font-bold">{name}</h1>
            <button
              type="button"
              aria-label="이름과 소개 바꾸기"
              className="flex h-11 w-11 shrink-0 items-center justify-center text-[#CBC4D2]"
              onClick={() => setSheet("name")}
            >
              <Icon name="pen" size={17} />
            </button>
          </div>
          {account.profile?.bio && (
            <p className="truncate text-[15px] text-[#E9E4EE]">
              {account.profile.bio}
            </p>
          )}
          <p className="truncate text-[14px] text-[#E9E4EE]">
            {facts.join(" · ")}
          </p>
        </div>
      </header>
      <div className="px-5">
        <Link
          href="/me/credit"
          aria-label="엠버와 플레어 내역"
          className="block rounded-[18px]"
        >
          <Purse wallet={w} />
        </Link>
        <ul className="mt-2">
          <Row
            icon="bell"
            label="알림"
            note={unread ? unread + "개 안 읽음" : "모두 읽음"}
            fresh={!!unread}
            to="/notices"
          />
          {last && (
            <Row
              icon="chat"
              label="이어서 읽기"
              note={last.title}
              to={"/play/" + last.id}
            />
          )}
          <Row
            icon="face"
            label="이야기 속 나"
            note={account.personas.length + "명"}
            to={() => setSheet("self")}
          />
          <Row icon="heart" label="좋아한 작품" to="/search?shelf=liked" />
          <Row icon="mark" label="찜한 작품" to="/search?shelf=bookmarked" />
          {account.studio && (
            <>
              <Row icon="pen" label="스튜디오" to="/studio" />
              <Row icon="gauge" label="작가 통계" to="/creator" />
            </>
          )}
        </ul>
      </div>
      {sheet === "name" && (
        <Profile
          account={account}
          onClose={() => setSheet(null)}
          onSaved={reloadAccount}
        />
      )}
      {sheet === "self" && (
        <Selves
          account={account}
          onClose={() => setSheet(null)}
          onSaved={reloadAccount}
        />
      )}
    </div>
  );
}
function Profile({ account, onClose, onSaved }: Part) {
  const [nickname, setNickname] = useState(account.profile?.nickname ?? "");
  const [bio, setBio] = useState(account.profile?.bio ?? "");
  const [error, setError] = useState("");
  const [busy, run] = useJob();
  const fine = /^[\p{L}\p{N}_-]{2,24}$/u.test(nickname.trim());
  return (
    <Dialog title="이름 바꾸기" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!fine) return;
          setError("");
          void run(() =>
            call("account", "PATCH", {
              kind: "profile",
              nickname: nickname.trim(),
              bio,
            }).then(
              () => {
                onSaved();
                onClose();
              },
              (e) => {
                if (e instanceof Failure && e.status === 409)
                  setError("이미 사용 중인 닉네임이에요.");
                else throw e;
              },
            ),
          );
        }}
      >
        <Input
          label="이름"
          max={24}
          value={nickname}
          onChange={setNickname}
          hint="댓글과 작품에 보여요. 띄어쓰기 없이 2자부터 쓸 수 있어요."
        />
        {error && (
          <p role="alert" className="text-[13px] text-[#9D1F54]">
            {error}
          </p>
        )}
        <Area label="소개" max={200} rows={3} value={bio} onChange={setBio} />
        <button
          disabled={busy || !fine || Array.from(bio).length > 200}
          className={main}
        >
          저장하기
        </button>
      </form>
    </Dialog>
  );
}
function Selves({ account, onClose, onSaved }: Part) {
  const [edit, setEdit] = useState<{
    id?: string;
    name: string;
    description: string;
  } | null>(account.personas.length ? null : { name: "", description: "" });
  const [busy, run] = useJob();
  return (
    <Dialog title="이야기 속 나" onClose={onClose}>
      {edit ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              () =>
                call("account", "PATCH", {
                  kind: "persona",
                  ...edit,
                  name: edit.name.trim(),
                }),
              () => {
                onSaved();
                setEdit(null);
              },
            );
          }}
        >
          <Input
            label="이름"
            max={40}
            value={edit.name}
            onChange={(name) =>
              setEdit({ ...edit, name: name.replace(/[|[\]{}]/g, "") })
            }
          />
          <Area
            label="나는 이런 사람"
            max={2000}
            rows={4}
            placeholder="성별, 나이, 하는 일, 말투처럼 상대가 알면 좋은 것을 적어요."
            value={edit.description}
            onChange={(description) => setEdit({ ...edit, description })}
          />
          <p className="text-[13px] text-[#71717A]">새 회차부터 적용돼요.</p>
          <button disabled={busy || !edit.name.trim()} className={main}>
            저장하기
          </button>
        </form>
      ) : (
        <>
          {!account.personas.length && (
            <p className="text-[#71717A]">저장한 사람이 없어요.</p>
          )}
          <ul>
            {account.personas.map((p) => (
              <li
                key={p.id}
                className="flex items-center gap-1 border-b border-[#F4F4F5]"
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 py-2.5 text-left"
                  onClick={() => setEdit(p)}
                >
                  <b className="block truncate">{p.name}</b>
                  <span className="block truncate text-[13px] text-[#71717A]">
                    {p.description || "소개 없음"}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={p.name + " 지우기"}
                  disabled={busy}
                  className="flex h-11 w-11 items-center justify-center text-[#71717A]"
                  onClick={() =>
                    void run(
                      () =>
                        call("account", "PATCH", {
                          kind: "removePersona",
                          id: p.id,
                        }),
                      onSaved,
                    )
                  }
                >
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
          {account.personas.length < 30 && (
            <button
              type="button"
              className={plain}
              onClick={() => setEdit({ name: "", description: "" })}
            >
              새로 만들기
            </button>
          )}
        </>
      )}
    </Dialog>
  );
}
