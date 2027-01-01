"use client";
import Link from "next/link";
import { toneOf } from "../../../lib/tone";
import { tastes } from "../../../lib/taste";
import { Art, light } from "../../mood";
import { useEffect, useState, type ReactNode } from "react";
import { auth, call, explain, Failure } from "../../../lib/browser";
import { Names } from "../../flip";
import { ago, sizeNames, useLoad, usePref, type Size } from "../../session";
import {
  Area,
  Dialog,
  Icon,
  Input,
  Pic,
  useToast,
  type Shape,
} from "../../studio/ui";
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
  const last = library?.sessions[0];
  const panel = "rounded-[18px] border border-white/10 bg-white/[.055]";
  const pick = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    options: [string, string][],
  ) => (
    <div className="flex min-h-[58px] items-center justify-between gap-3 pl-4 pr-2">
      <span className="shrink-0 text-[15px] font-semibold">{label}</span>
      <span
        role="group"
        aria-label={label}
        className="flex rounded-full bg-black/40 p-1"
      >
        {options.map(([v, text]) => (
          <button
            key={v}
            type="button"
            aria-pressed={v === value}
            onClick={() => onChange(v)}
            className={
              "h-9 min-w-[54px] rounded-full px-2.5 text-[14px] font-semibold " +
              (v === value
                ? "bg-[image:var(--fever)] text-white"
                : "text-[#B4B4BD]")
            }
          >
            {text}
          </button>
        ))}
      </span>
    </div>
  );
  type Place = [label: string, icon: Shape, to: string | Sheet, note?: string];
  // A link goes somewhere. Anything else opens over this page.
  const go = (to: Place[2], className: string, children: ReactNode) =>
    to?.startsWith("/") ? (
      <Link key={to} href={to} className={className}>
        {children}
      </Link>
    ) : (
      <button
        key={to}
        type="button"
        className={className}
        onClick={() => setSheet(to as Sheet)}
      >
        {children}
      </button>
    );
  const places: Place[] = [
    ["알림", "bell", "/notices", unread ? unread + "개 안 읽음" : "모두 읽음"],
    ["이야기 속 나", "face", "self", account.personas.length + "명"],
    ["좋아한 작품", "heart", "/search?shelf=liked"],
    ["찜한 작품", "mark", "/search?shelf=bookmarked"],
    ...(account.studio
      ? ([
          ["스튜디오", "pen", "/studio"],
          ["작가 통계", "gauge", "/creator"],
        ] as Place[])
      : ([
          ["충전과 환불", "bolt", "/credits"],
          ["크레딧 내역", "text", "credit"],
        ] as Place[])),
  ];
  const settings: Place[] = [
    ["로그인 계정", "user", "/login"],
    ["이용 안내", "info", "/safety"],
    ...(account.studio
      ? ([["충전과 환불", "bolt", "/credits"]] as Place[])
      : []),
    ["차단한 사람", "lock", "blocks"],
    ["탈퇴하기", "x", "leave"],
  ];
  return (
    <div className="mx-auto flex max-w-[900px] flex-col">
      <header
        style={light(last ? toneOf(last.work_id, last.tone) : "violet")}
        className="relative flex h-[calc(var(--tall)*0.47)] min-h-[330px] flex-col justify-end overflow-hidden px-5 text-white"
      >
        {last?.cover ? (
          <Art id={last.cover} position="50% 0%" />
        ) : (
          <div aria-hidden className="mood-paper absolute inset-0" />
        )}
        <div
          aria-hidden
          className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_38%,rgb(10_8_14/.78)_72%,#0A080E)]"
        />
        {guest && (
          <Link
            href="/login"
            className="absolute right-4 top-4 flex h-11 items-center rounded-full bg-[image:var(--fever)] px-5 text-[14px] font-semibold shadow-[0_4px_18px_rgb(0_0_0/.5)]"
          >
            로그인하기
          </Link>
        )}
        <div className="relative">
          <div className="flex items-center gap-1">
            <h1 className="mood-title min-w-0 truncate text-[40px]">{name}</h1>
            <button
              type="button"
              aria-label="이름과 소개 바꾸기"
              className="flex h-11 w-11 shrink-0 items-center justify-center text-white/85"
              onClick={() => setSheet("name")}
            >
              <Icon name="pen" size={18} />
            </button>
          </div>
          {account.profile?.bio && (
            <p className="truncate text-[14px] text-white/80">
              {account.profile.bio}
            </p>
          )}
          <dl className="mood-glass mt-2.5 grid grid-cols-3 divide-x divide-white/15 rounded-[18px] py-3 text-center">
            {facts.map(([k, v]) => (
              <div key={k} className="flex flex-col-reverse">
                <dt className="text-[12px] text-white/75">{k}</dt>
                <dd className="font-serif text-[23px] font-bold leading-[1.3]">
                  {v}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </header>
      <div className="flex min-w-0 flex-col gap-3 px-5 pt-1">
        <Names names={["나", "설정"]} at={part} go={setPart} />
        {part === 0 ? (
          <>
            {last && (
              <Link
                href={"/play/" + last.id}
                className={
                  panel + " flex items-center gap-3 overflow-hidden pr-4"
                }
              >
                <Pic
                  id={last.last?.portrait ?? last.cover}
                  alt=""
                  position="50% 12%"
                  className="h-[68px] w-[68px] bg-[#26222E]!"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-semibold text-[#FFB3CF]">
                    이어서 읽기
                  </span>
                  <b className="block truncate text-[15px]">{last.title}</b>
                  <span className="block truncate text-[13px] text-[#B4B4BD]">
                    {last.last?.text ?? last.start}
                  </span>
                </span>
                <Icon name="right" size={16} />
              </Link>
            )}
            <div className="grid grid-cols-3 gap-2.5">
              {places.map(([label, icon, to, note]) =>
                go(
                  to,
                  panel +
                    " flex h-[92px] flex-col items-center justify-center gap-1 text-center",
                  <>
                    <span className="text-[#FF8FB9]">
                      <Icon name={icon} size={22} />
                    </span>
                    <span className="text-[14px] font-semibold">{label}</span>
                    {note && (
                      <span className="text-[12px] text-[#B4B4BD]">{note}</span>
                    )}
                  </>,
                ),
              )}
            </div>
          </>
        ) : (
          <>
            <div className={panel + " divide-y divide-white/10"}>
              {pick("글자 크기", size, (v) => setSize(v as Size), sizeNames)}
              {pick(
                "좋아하는 이야기",
                taste || "둘 다",
                setTaste,
                tastes.map((t) => [t, t]),
              )}
            </div>
            <div className={panel + " grid grid-cols-2 gap-x-2 p-1.5"}>
              {settings.map(([label, icon, to]) =>
                go(
                  to,
                  "flex h-[52px] items-center gap-2.5 rounded-xl px-3 text-left text-[15px] font-semibold hover:bg-white/5",
                  <>
                    <span className="text-[#B4B4BD]">
                      <Icon name={icon} size={19} />
                    </span>
                    {label}
                  </>,
                ),
              )}
            </div>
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
