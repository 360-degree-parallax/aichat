"use client";
import Link from "next/link";
import { toneOf } from "../../../lib/tone";
import { tastes } from "../../../lib/taste";
import { Art, light } from "../../mood";
import { useEffect, useState, type ReactNode } from "react";
import { auth, call, explain, Failure } from "../../../lib/browser";
import { Names } from "../../flip";
import { ago, sizeNames, useLoad, usePref, type Size } from "../../session";
import { Area, Dialog, Icon, Input, useToast } from "../../studio/ui";
import { State } from "../cards";
import { byWork, useReader, type Account } from "../frame";

type Wallet = {
  available: number;
  turnPrice: number;
  ledger: {
    request_id: string | null;
    kind: string;
    delta: number;
    balance_after: number;
    created_at: string;
  }[];
};
type Sheet = "name" | "credit" | "self" | "blocks" | "leave" | null;
const main =
  "h-11 rounded-full bg-[#C42C6B] px-5 font-semibold text-white hover:bg-[#A82259] disabled:opacity-50";
const plain =
  "flex h-11 items-center justify-center rounded-full border border-[#E4E4E7] px-5 font-semibold hover:bg-[#F8F8FA] disabled:opacity-50";
const row =
  "flex min-h-[52px] w-full items-center justify-between gap-4 border-b border-[#F4F4F5] text-left";
export default function Me() {
  const { library, account, accountError, reloadAccount } = useReader();
  const wallet = useLoad<Wallet>("wallet");
  const [size, setSize] = usePref<Size>("size", "normal");
  const [taste, setTaste] = usePref<string>("taste", "");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [part, setPart] = useState(0);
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
  const facts: [string, string][] = [
    ["읽은 작품", String(byWork(library?.sessions ?? []).length)],
    ["만난 사람", String(library?.met ?? 0)],
    w && w.turnPrice > 0
      ? ["남은 대화", Math.floor(w.available / w.turnPrice) + "번"]
      : ["크레딧", w ? w.available.toLocaleString() : "–"],
  ];
  const option = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    options: [string, string][],
  ) => (
    <label className={row}>
      {label}
      <span className="relative flex items-center text-[#71717A]">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 appearance-none bg-white pr-6 text-right"
        >
          {options.map(([v, text]) => (
            <option key={v} value={v}>
              {text}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute right-0">
          <Icon name="down" size={14} />
        </span>
      </span>
    </label>
  );
  const end = (note: ReactNode) => (
    <span className="flex items-center gap-2 text-[#71717A]">
      {note}
      <Icon name="right" size={14} />
    </span>
  );
  const open = (label: string, to: Sheet, note?: ReactNode) => (
    <button type="button" className={row} onClick={() => setSheet(to)}>
      {label}
      {end(note)}
    </button>
  );
  const link = (label: string, href: string, note?: ReactNode) => (
    <Link href={href} className={row}>
      {label}
      {end(note)}
    </Link>
  );
  const hero = library?.sessions[0];
  const mine = (
    <>
      {link("알림", "/notices", unread ? unread + "개 안 읽음" : undefined)}
      {open("이야기 속 나", "self", account.personas.length + "명")}
      {link("좋아한 작품", "/search?shelf=liked")}
      {link("찜한 작품", "/search?shelf=bookmarked")}
      {account.studio && link("스튜디오", "/studio")}
      {account.studio && link("작가 통계", "/creator")}
    </>
  );
  const reading = (
    <>
      {option("글자 크기", size, (v) => setSize(v as Size), sizeNames)}
      {option(
        "좋아하는 이야기",
        taste || "둘 다",
        setTaste,
        tastes.map((t) => [t, t]),
      )}
    </>
  );
  const settings = (
    <>
      {guest && open("크레딧 내역", "credit")}
      {open("차단한 사람", "blocks", account.blocks.length || undefined)}
      {link("충전과 환불", "/credits")}
      {link("이용 안내와 신고 결과", "/safety")}
      {link("로그인 계정", "/login", guest ? "게스트" : undefined)}
      {open("탈퇴하기", "leave")}
    </>
  );
  return (
    <div className="mx-auto flex max-w-[900px] flex-col gap-5 px-5 py-4">
      <header
        style={light(hero ? toneOf(hero.work_id, hero.tone) : "rose")}
        className="relative -mx-5 -mt-4 flex h-[calc(var(--tall)*0.4)] min-h-[250px] flex-col justify-end overflow-hidden px-5 pb-4 text-center text-white"
      >
        <Art id={hero?.cover} position="50% 12%" />
        <div className="relative">
          <h1 className="mood-title truncate text-[46px]">{name}</h1>
          <dl className="mood-plate mt-3 grid grid-cols-3 px-4 py-3">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt className="text-[13px]">{k}</dt>
                <dd className="text-[24px] leading-[1.2]">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>
      <div className="min-w-0 flex-1">
        {account.profile?.bio && (
          <p className="pb-4 text-[#71717A]">{account.profile.bio}</p>
        )}
        <div className="flex gap-2 pb-3">
          {guest ? (
            <Link
              href="/login"
              className={main + " flex flex-1 items-center justify-center"}
            >
              로그인하기
            </Link>
          ) : (
            <button
              type="button"
              className={main + " flex-1"}
              onClick={() => setSheet("credit")}
            >
              크레딧 보기
            </button>
          )}
          <button
            type="button"
            className={plain + " flex-1"}
            onClick={() => setSheet("name")}
          >
            이름 바꾸기
          </button>
        </div>
        <Names names={["나", "설정"]} at={part} go={setPart} />
        {part === 0 ? (
          mine
        ) : (
          <>
            {reading}
            {settings}
          </>
        )}
      </div>
      {sheet === "name" && (
        <Profile
          account={account}
          onClose={() => setSheet(null)}
          onSaved={reloadAccount}
        />
      )}
      {sheet === "credit" && (
        <Dialog title="크레딧" onClose={() => setSheet(null)}>
          {!w ? (
            <State error={wallet.error} retry={wallet.reload} />
          ) : (
            <>
              <p>
                지금 쓸 수 있는 크레딧은{" "}
                <b>{w.available.toLocaleString()}크레딧</b>이에요.
              </p>
              <ul>
                {w.ledger.map((l, i) => (
                  <li
                    key={i}
                    className="flex items-center justify-between border-b border-[#F4F4F5] py-2.5"
                  >
                    <span>
                      {{
                        welcome: "가입 선물",
                        grant: "받은 크레딧",
                        charge: "대화",
                      }[l.kind] ?? "변동"}
                      <span className="block text-[12px] text-[#71717A]">
                        {ago(l.created_at)}
                      </span>
                    </span>
                    <b>
                      {l.delta > 0 ? "+" : ""}
                      {l.delta.toLocaleString()}
                    </b>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Dialog>
      )}
      {sheet === "self" && (
        <Selves
          account={account}
          onClose={() => setSheet(null)}
          onSaved={reloadAccount}
        />
      )}
      {sheet === "blocks" && (
        <Blocks
          account={account}
          onClose={() => setSheet(null)}
          onSaved={reloadAccount}
        />
      )}
      {sheet === "leave" && (
        <Leave id={account.id} onClose={() => setSheet(null)} />
      )}
    </div>
  );
}
type Part = { account: Account; onClose: () => void; onSaved: () => void };
function useJob() {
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
                  setError("이미 누가 쓰고 있는 이름이에요.");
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
          <p className="text-[13px] text-[#71717A]">
            새로 시작하는 회차부터 쓰여요. 이미 읽던 회차는 그대로예요.
          </p>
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
function Leave({ id, onClose }: { id: string; onClose: () => void }) {
  const [text, setText] = useState("");
  const [busy, run] = useJob();
  return (
    <Dialog title="정말 탈퇴할까요?" onClose={onClose}>
      <p>
        작품, 대화, 크레딧, 댓글이 모두 지워지고 되돌릴 수 없어요. 계속하려면
        아래에 ‘탈퇴’라고 써 주세요.
      </p>
      <input
        aria-label="탈퇴라고 쓰기"
        className="h-11 w-full rounded-xl border border-[#E4E4E7] px-3.5"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button
        type="button"
        disabled={busy || text.trim() !== "탈퇴"}
        className={main}
        onClick={() =>
          void run(async () => {
            await call("account", "DELETE", { confirm: id });
            await auth().signOut({ scope: "local" });
            location.href = "/login";
          })
        }
      >
        탈퇴하기
      </button>
    </Dialog>
  );
}
