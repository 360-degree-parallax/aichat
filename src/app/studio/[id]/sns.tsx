"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { call, explain, Failure } from "../../../lib/browser";
import type { Note, Person, Post, Sheet } from "../../../lib/sns";
import type { Full } from "../../../lib/upgrade";
import {
  Area,
  Button,
  Chip,
  Dialog,
  Head,
  Input,
  moved,
  NumberInput,
  Pic,
  Select,
  Switch,
  useToast,
} from "../ui";
import { useEditor } from "./editor";
import { Column, Empty, Main } from "./parts";
import { Group, Rows } from "./rules";

type Saved = {
  version: number;
  draft: Sheet | null;
  live: boolean;
  changed: boolean;
};
type Tab = "people" | "link" | "pulse";
const shades = [
  "#FF8FA8",
  "#FFB35C",
  "#7FE0B4",
  "#C9D3E6",
  "#FFD166",
  "#8FD3FF",
];
const whole = (n: number | null, max: number) =>
  Math.max(0, Math.min(max, Math.round(n ?? 0)));
const tie = (d: Full, who: string) =>
  d.plot?.world?.ties?.find((t) => t.actor === who);
const account = (d: Full, name: string, i: number): Person => ({
  name,
  short: name.split(/\s/)[0].slice(0, 12),
  handle: "user_" + (i + 1),
  color: shades[i % shades.length],
  picture:
    tie(d, name)?.assetId ??
    d.cast.find((c) => c.name === name)?.visuals?.portrait ??
    null,
});
// One line of the box is one message.
const split = (text: string, max: number) => text.split("\n").slice(0, max);
// What is kept while typing may be empty. What is saved may not.
const tidy = (s: Sheet): Sheet => ({
  ...s,
  link: s.link.map((n) => ({
    ...n,
    lines: n.lines.map((l) => l.trim()).filter(Boolean),
    replies: n.replies.map((r) => ({
      ...r,
      then: r.then.map((l) => l.trim()).filter(Boolean),
    })),
  })),
});
function Gate({
  x,
  set,
  turns,
}: {
  x: Note | Post;
  set: (p: { who?: string; after?: number; stage?: number }) => void;
  turns: string;
}) {
  const { d } = useEditor();
  const stages = tie(d, x.who)?.stages ?? [];
  return (
    <>
      <NumberInput
        label={turns}
        value={x.after}
        onChange={(n) => set({ after: whole(n, 1000) })}
      />
      <Select
        label="관계가 여기까지 오면"
        value={String(x.stage)}
        onChange={(v) => set({ stage: Number(v) })}
        options={[
          ["0", "처음부터"],
          ...stages
            .slice(1)
            .map((s, i): [string, string] => [String(i + 1), s.title]),
          ...(x.stage >= Math.max(1, stages.length)
            ? [[String(x.stage), x.stage + "단계"] as [string, string]]
            : []),
        ]}
      />
    </>
  );
}
function Editing({ first }: { first: Saved & { draft: Sheet } }) {
  const { d, work, item, select } = useEditor();
  const toast = useToast();
  const [s, setS] = useState(first.draft);
  const [meta, setMeta] = useState<Saved>(first);
  const [tab, setTab] = useState<Tab>("link");
  const [state, setState] = useState("저장됨");
  const [ask, setAsk] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const latest = useRef(s);
  const saved = useRef(s);
  const version = useRef(first.version);
  const running = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flush = () => {
    clearTimeout(timer.current);
    running.current ??= (async () => {
      while (saved.current !== latest.current) {
        const copy = latest.current;
        setState("저장 중");
        const r = await call<Saved>("sns", "PATCH", {
          workId: work.id,
          version: version.current,
          action: "save",
          sheet: tidy(copy),
        });
        version.current = r.version;
        saved.current = copy;
        setMeta(r);
        setState("저장됨");
      }
    })()
      .catch((e) => {
        setState(
          e instanceof Failure && e.status === 409
            ? "다른 창에서 고쳤어요 · 새로고침해 주세요"
            : e instanceof Failure && e.status === 400
              ? "저장 안 됨 · 빈칸이나 너무 긴 글이 있어요"
              : "저장 안 됨 · " + explain(e),
        );
        throw e;
      })
      .finally(() => {
        running.current = null;
      });
    return running.current;
  };
  const write = useEffectEvent(() => void flush().catch(() => {}));
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => {
      if (saved.current === latest.current) return;
      write();
      e.preventDefault();
    };
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("beforeunload", leave);
      if (saved.current !== latest.current) write();
    };
  }, []);
  const edit = (fn: (s: Sheet) => void) => {
    const copy = structuredClone(latest.current);
    fn(copy);
    latest.current = copy;
    setS(copy);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush().catch(() => {}), 900);
  };
  const act = async (action: "release" | "close") => {
    setBusy(true);
    try {
      await flush();
      const r = await call<Saved>("sns", "PATCH", {
        workId: work.id,
        version: version.current,
        action,
        ...(action === "release" ? { checked: true } : {}),
      });
      version.current = r.version;
      setMeta(r);
      setAsk(false);
      toast(
        action === "release" ? "독자에게 열었어요." : "독자에게서 내렸어요.",
      );
    } catch (e) {
      toast(
        e instanceof Failure && e.status === 403
          ? "운영자로 등록된 계정만 열 수 있어요."
          : e instanceof Failure && e.status === 422
            ? "쓸 수 없는 그림이 있어요. 그림을 다시 골라 주세요."
            : explain(e),
      );
    } finally {
      setBusy(false);
    }
  };
  const list = s[tab];
  const i = Math.min(item, Math.max(0, list.length - 1));
  const names = s.people.map((p): [string, string] => [p.name, p.short]);
  const short = (who: string) =>
    s.people.find((p) => p.name === who)?.short ?? who;
  const missing = d.cast.filter(
    (c) => c.name && !s.people.some((p) => p.name === c.name),
  );
  const shots: [string, string][] = [
    ...d.media.items
      .filter((m) => m.assetId)
      .map((m): [string, string] => [m.assetId, m.name]),
    ...d.backgrounds.flatMap((b) =>
      b.assetId ? [[b.assetId, "배경 · " + b.name] as [string, string]] : [],
    ),
    ...d.cast.flatMap((c) =>
      c.visuals?.portrait
        ? [[c.visuals.portrait, "인물 · " + c.name] as [string, string]]
        : [],
    ),
  ];
  const picture = (
    now: string | null,
    none: string,
    put: (id: string | null) => void,
  ) => (
    <div className="flex items-end gap-4">
      <Pic id={now} alt="" className="h-[120px] w-[90px] rounded-xl" />
      <div className="flex-1">
        <Select
          label="그림"
          value={now ?? ""}
          onChange={(v) => put(v || null)}
          options={[
            ["", none],
            ...(now && !shots.some(([id]) => id === now)
              ? [[now, "지금 그림"] as [string, string]]
              : []),
            ...shots,
          ]}
        />
      </div>
    </div>
  );
  const add = () => {
    edit((s) => {
      const base = {
        id: crypto.randomUUID(),
        who: s.link[i]?.who ?? s.people[0].name,
        after: 0,
        stage: 0,
      };
      if (tab === "people")
        s.people.push(account(d, missing[0].name, s.people.length));
      if (tab === "link")
        s.link.push({ ...base, lines: ["새 연락"], replies: [] });
      if (tab === "pulse")
        s.pulse.push({
          ...base,
          text: "새 글",
          picture: null,
          likes: 100,
          talks: 10,
          shares: 5,
          comments: [],
        });
    });
    select(list.length);
  };
  const remove = () => {
    edit((s) => {
      if (tab === "people") {
        const { name } = s.people[i];
        s.people.splice(i, 1);
        s.link = s.link.filter((n) => n.who !== name);
        s.pulse = s.pulse.filter((p) => p.who !== name);
      } else s[tab].splice(i, 1);
    });
    select(Math.max(0, i - 1));
  };
  const person = tab === "people" ? s.people[i] : undefined;
  const note = tab === "link" ? s.link[i] : undefined;
  const post = tab === "pulse" ? s.pulse[i] : undefined;
  return (
    <>
      <Column
        title={{ people: "계정", link: "LINK", pulse: "PULSE" }[tab]}
        total={list.length}
        max={{ people: 50, link: 400, pulse: 300 }[tab]}
        selected={i}
        onSelect={select}
        onAdd={tab === "people" && !missing.length ? undefined : add}
        addLabel={
          { people: "계정 추가", link: "연락 추가", pulse: "글 추가" }[tab]
        }
        onMove={(from, to) =>
          edit((s) => {
            if (tab === "people") s.people = moved(s.people, from, to);
            if (tab === "link") s.link = moved(s.link, from, to);
            if (tab === "pulse") s.pulse = moved(s.pulse, from, to);
          })
        }
        width="md:w-[260px]"
        before={
          <div
            role="group"
            aria-label="무엇을 고칠까요"
            className="flex gap-1 rounded-xl bg-[#F4F4F5] p-1"
          >
            {(
              [
                ["link", "LINK"],
                ["pulse", "PULSE"],
                ["people", "계정"],
              ] as const
            ).map(([key, name]) => (
              <button
                key={key}
                type="button"
                aria-pressed={tab === key}
                onClick={() => {
                  setTab(key);
                  select(0);
                }}
                className={
                  "h-9 flex-1 rounded-lg text-[13px] font-bold " +
                  (tab === key ? "bg-white text-[#9D1F54]" : "text-[#52525B]")
                }
              >
                {name}
              </button>
            ))}
          </div>
        }
        items={
          tab === "people"
            ? s.people.map((p, index) => ({
                key: p.name,
                index,
                title: p.short,
                note: "@" + p.handle,
              }))
            : list.map((x, index) => {
                const e = x as Note | Post;
                return {
                  key: e.id,
                  index,
                  title:
                    short(e.who) +
                    " · " +
                    ("lines" in e ? (e.lines[0] ?? "") : e.text),
                  note:
                    (e.after ? e.after + "턴 뒤" : "바로") +
                    (e.stage
                      ? " · " +
                        (tie(d, e.who)?.stages[e.stage]?.title ??
                          e.stage + "단계")
                      : ""),
                };
              })
        }
      />
      <Main>
        <Head title="SNS" note={state}>
          <Chip tone={meta.live ? "pink" : "gray"}>
            {meta.live
              ? meta.changed
                ? "열려 있음 · 고친 내용은 아직"
                : "독자에게 열려 있음"
              : "초안 · 독자에게 안 보여요"}
          </Chip>
          {meta.live && (
            <Button disabled={busy} onClick={() => void act("close")}>
              내리기
            </Button>
          )}
          <Button
            look="main"
            disabled={busy || (meta.live && !meta.changed)}
            onClick={() => {
              setChecked(false);
              setAsk(true);
            }}
          >
            {meta.live ? "고친 내용 열기" : "독자에게 열기"}
          </Button>
        </Head>
        {person && (
          <Group
            title={person.name}
            note="LINK와 PULSE에 함께 쓰는 계정이에요."
          >
            <div className="flex gap-3">
              <Input
                className="flex-1"
                label="보이는 이름"
                required
                max={12}
                value={person.short}
                onChange={(v) => edit((s) => void (s.people[i].short = v))}
              />
              <Input
                className="flex-1"
                label="아이디"
                required
                max={20}
                hint="영어, 숫자, 밑줄, 점만 쓸 수 있어요."
                value={person.handle}
                onChange={(v) =>
                  edit(
                    (s) =>
                      void (s.people[i].handle = v.replace(
                        /[^A-Za-z0-9_.]/g,
                        "",
                      )),
                  )
                }
              />
              <label className="flex flex-col gap-2 text-[14px] font-bold">
                이름 색
                <input
                  type="color"
                  value={person.color}
                  onChange={(e) =>
                    edit((s) => void (s.people[i].color = e.target.value))
                  }
                  className="h-11 w-16 cursor-pointer rounded-xl border border-[#E4E4E7] bg-white p-1"
                />
              </label>
            </div>
            {picture(person.picture, "그림 없음", (id) =>
              edit((s) => void (s.people[i].picture = id)),
            )}
          </Group>
        )}
        {note && (
          <>
            <Group
              title="언제 오나요"
              note="이야기에서 만난 사람만 연락해요. 답장이 있는 연락은 독자가 답한 뒤에 다음 연락이 와요."
            >
              <div className="grid grid-cols-3 gap-3">
                <Select
                  label="보낸 사람"
                  value={note.who}
                  onChange={(who) => edit((s) => void (s.link[i].who = who))}
                  options={names}
                />
                <Gate
                  x={note}
                  turns="만나고 몇 턴 뒤"
                  set={(p) => edit((s) => void Object.assign(s.link[i], p))}
                />
              </div>
            </Group>
            <Group
              title="연락"
              note="한 줄이 말풍선 하나예요. {user}는 주인공 이름이 돼요."
            >
              <Area
                label="내용"
                required
                rows={5}
                value={note.lines.join("\n")}
                onChange={(v) =>
                  edit((s) => void (s.link[i].lines = split(v, 8)))
                }
              />
              <Switch
                label="답장 두 개 중에 고르기"
                on={note.replies.length > 0}
                onChange={(on) =>
                  edit(
                    (s) =>
                      void (s.link[i].replies = on
                        ? [
                            { text: "첫 번째 답장", then: [] },
                            { text: "두 번째 답장", then: [] },
                          ]
                        : []),
                  )
                }
              />
              {note.replies.map((r, n) => (
                <div
                  key={n}
                  className="flex flex-col gap-3 rounded-xl border border-[#E4E4E7] p-3.5"
                >
                  <Input
                    label={n + 1 + "번 답장"}
                    required
                    max={40}
                    value={r.text}
                    onChange={(v) =>
                      edit((s) => void (s.link[i].replies[n].text = v))
                    }
                  />
                  <Area
                    label="그다음에 오는 말"
                    rows={2}
                    value={r.then.join("\n")}
                    onChange={(v) =>
                      edit(
                        (s) => void (s.link[i].replies[n].then = split(v, 6)),
                      )
                    }
                  />
                </div>
              ))}
            </Group>
          </>
        )}
        {post && (
          <>
            <Group title="언제 올라오나요">
              <div className="grid grid-cols-3 gap-3">
                <Select
                  label="글쓴이"
                  value={post.who}
                  onChange={(who) => edit((s) => void (s.pulse[i].who = who))}
                  options={names}
                />
                <Gate
                  x={post}
                  turns="이야기 시작 몇 턴 뒤"
                  set={(p) => edit((s) => void Object.assign(s.pulse[i], p))}
                />
              </div>
            </Group>
            <Group title="글">
              <Area
                label="내용"
                required
                max={200}
                rows={3}
                value={post.text}
                onChange={(v) => edit((s) => void (s.pulse[i].text = v))}
              />
              {picture(post.picture, "글쓴이 그림", (id) =>
                edit((s) => void (s.pulse[i].picture = id)),
              )}
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    ["likes", "좋아요", 9999999],
                    ["talks", "댓글 수", 999999],
                    ["shares", "퍼간 수", 999999],
                  ] as const
                ).map(([k, label, max]) => (
                  <NumberInput
                    key={k}
                    label={label}
                    value={post[k]}
                    onChange={(n) =>
                      edit((s) => void (s.pulse[i][k] = whole(n, max)))
                    }
                  />
                ))}
              </div>
              <Rows
                title="보이는 댓글"
                note="인물 이름을 그대로 쓰면 얼굴이 붙어요"
                add="댓글 추가"
                max={3}
                list={post.comments}
                onAdd={() =>
                  edit(
                    (s) =>
                      void s.pulse[i].comments.push({
                        who: s.people[0].name,
                        text: "새 댓글",
                      }),
                  )
                }
              >
                {(c, n) => (
                  <>
                    <Input
                      className="w-[170px]"
                      label="이름"
                      max={40}
                      value={c.who}
                      onChange={(v) =>
                        edit((s) => void (s.pulse[i].comments[n].who = v))
                      }
                    />
                    <Input
                      className="flex-1"
                      label="댓글"
                      max={60}
                      value={c.text}
                      onChange={(v) =>
                        edit((s) => void (s.pulse[i].comments[n].text = v))
                      }
                    />
                    <Button
                      icon="trash"
                      className="self-end"
                      aria-label="댓글 지우기"
                      onClick={() =>
                        edit((s) => void s.pulse[i].comments.splice(n, 1))
                      }
                    />
                  </>
                )}
              </Rows>
            </Group>
          </>
        )}
        {list.length > (tab === "people" ? 1 : 0) && (
          <Button icon="trash" className="self-start" onClick={remove}>
            {tab === "people" ? "계정과 이 사람의 글 지우기" : "지우기"}
          </Button>
        )}
      </Main>
      {ask && (
        <Dialog title="독자에게 열까요?" onClose={() => setAsk(false)}>
          <p>
            진행 중인 이야기에도 바로 보여요. 연락 {s.link.length}개와 글{" "}
            {s.pulse.length}개가 저마다 정한 때에 열려요.
          </p>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-semibold">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[#C42C6B]"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            연락과 글을 모두 읽어 봤어요
          </label>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setAsk(false)}>취소</Button>
            <Button
              look="main"
              disabled={!checked || busy}
              onClick={() => void act("release")}
            >
              열기
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
// LINK and PULSE are kept apart from the draft of the work, like the pages an
// author codes: a release reaches every talk, old and new.
export function SnsScreen() {
  const { work, d } = useEditor();
  const toast = useToast();
  const [now, setNow] = useState<Saved | null>(null);
  const [error, setError] = useState("");
  const id = work.id;
  useEffect(() => {
    let on = true;
    call<Saved>("sns?workId=" + id).then(
      (r) => on && setNow(r),
      (e) => on && setError(explain(e)),
    );
    return () => {
      on = false;
    };
  }, [id]);
  if (!now)
    return (
      <p role={error ? "alert" : "status"} className="m-auto text-[#71717A]">
        {error || "불러오는 중이에요"}
      </p>
    );
  const { draft } = now;
  if (draft) return <Editing first={{ ...now, draft }} />;
  return (
    <Empty
      title="인물들의 SNS를 만들어 보세요"
      note="LINK는 만난 사람이 보내오는 일대일 연락, PULSE는 모두가 보는 글이에요. 미리 써 두는 글이라 독자의 재화가 들지 않아요."
      action="계정 만들기"
      onAdd={() => {
        const people = d.cast
          .filter((c) => c.name)
          .map((c, i) => account(d, c.name, i));
        if (!people.length) return toast("캐릭터를 먼저 만들어 주세요.");
        call<Saved>("sns", "PATCH", {
          workId: id,
          version: 0,
          action: "save",
          sheet: { people, link: [], pulse: [] },
        }).then(setNow, (e) => toast(explain(e)));
      }}
    />
  );
}
