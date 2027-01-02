"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { call, explain, Failure } from "../../../lib/browser";
import type { Note, Person, Sheet } from "../../../lib/sns";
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
  useToast,
} from "../ui";
import { useEditor } from "./editor";
import { Column, Empty, Main } from "./parts";
import { Group } from "./rules";

type Saved = {
  version: number;
  draft: Sheet | null;
  live: boolean;
  changed: boolean;
};
type Tab = "people" | "link";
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
  })),
});
function Gate({
  x,
  set,
  turns,
}: {
  x: Note;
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
      if (tab === "link") s.link.push({ ...base, lines: ["새 연락"] });
    });
    select(list.length);
  };
  const remove = () => {
    edit((s) => {
      if (tab === "people") {
        const { name } = s.people[i];
        s.people.splice(i, 1);
        s.link = s.link.filter((n) => n.who !== name);
      } else s[tab].splice(i, 1);
    });
    select(Math.max(0, i - 1));
  };
  const person = tab === "people" ? s.people[i] : undefined;
  const note = tab === "link" ? s.link[i] : undefined;
  return (
    <>
      <Column
        title={{ people: "인물", link: "연락" }[tab]}
        total={list.length}
        max={{ people: 50, link: 400 }[tab]}
        selected={i}
        onSelect={select}
        onAdd={tab === "people" && !missing.length ? undefined : add}
        addLabel={tab === "people" ? "인물 추가" : "연락 추가"}
        onMove={(from, to) =>
          edit((s) => {
            if (tab === "people") s.people = moved(s.people, from, to);
            if (tab === "link") s.link = moved(s.link, from, to);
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
                ["link", "연락"],
                ["people", "인물"],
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
                note: p.name,
              }))
            : list.map((x, index) => {
                const e = x as Note;
                return {
                  key: e.id,
                  index,
                  title: short(e.who) + " · " + (e.lines[0] ?? ""),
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
        <Head title="링크" note={state}>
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
          <Group title={person.name} note="링크에 보이는 모습이에요.">
            <div className="flex gap-3">
              <Input
                className="flex-1"
                label="보이는 이름"
                required
                max={12}
                value={person.short}
                onChange={(v) => edit((s) => void (s.people[i].short = v))}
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
              note="이야기에서 만난 사람만 연락해요. 답장은 독자가 직접 쓰고 인물이 그때그때 대답해요."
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
              title="복선"
              note="한 사람과 대화 중 독자가 직접 언급한 주제를 기억해요. 지정한 장면에서 같은 인물이 대표 화자일 때 한 번만 사용해요."
            >
              <Select
                label="기억할 말"
                value={note.recall?.kind ?? ""}
                options={[
                  ["", "일반 연락"],
                  ["약속", "약속"],
                  ["농담", "농담"],
                  ["취향", "취향"],
                ]}
                onChange={(k) =>
                  edit((s) => {
                    const n = s.link[i];
                    if (!k) delete n.recall;
                    else
                      n.recall = {
                        scene: d.plot?.scenes[0]?.id ?? "",
                        delay: 20,
                        topic: "",
                        channel: "LINK",
                        ...n.recall,
                        kind: k as NonNullable<Note["recall"]>["kind"],
                      };
                  })
                }
              />
              {note.recall && (
                <>
                  <Input
                    label="주제어"
                    required
                    hint="글자와 숫자, 공백만 사용해요. 독자가 쓴 말에 그대로 들어 있어야 해요."
                    max={32}
                    placeholder="소고기"
                    value={note.recall.topic}
                    onChange={(v) =>
                      edit((s) => void (s.link[i].recall!.topic = v))
                    }
                  />
                  <Select
                    label="떠올릴 장면"
                    value={note.recall.scene}
                    options={(d.plot?.scenes ?? []).map((x) => [
                      x.id,
                      x.chapter + " · " + x.speaker + " · " + x.id,
                    ])}
                    onChange={(v) =>
                      edit((s) => void (s.link[i].recall!.scene = v))
                    }
                  />
                  <NumberInput
                    label="기억한 뒤 최소 턴"
                    value={note.recall.delay}
                    onChange={(v) =>
                      edit(
                        (s) =>
                          void (s.link[i].recall!.delay = Math.max(
                            1,
                            whole(v, 1000),
                          )),
                      )
                    }
                  />
                  <Select
                    label="표현 방식"
                    value={note.recall.channel}
                    options={[
                      ["LINK", "문자"],
                      ["행동", "씬·스토리 행동"],
                    ]}
                    onChange={(v) =>
                      edit(
                        (s) =>
                          void (s.link[i].recall!.channel =
                            v === "LINK" ? "LINK" : "행동"),
                      )
                    }
                  />
                </>
              )}
            </Group>
            <Group
              title={note.recall?.channel === "행동" ? "행동 지시" : "연락"}
              note={
                note.recall?.channel === "행동"
                  ? "본문에 나타날 인물의 행동을 적어 주세요."
                  : "한 줄이 말풍선 하나예요. {user}는 주인공 이름이 돼요. 복선 문자의 {기억}은 독자가 쓴 짧은 한 줄을 그대로 인용해요."
              }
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
            </Group>
          </>
        )}
        {list.length > (tab === "people" ? 1 : 0) && (
          <Button icon="trash" className="self-start" onClick={remove}>
            {tab === "people" ? "이 사람과 연락 지우기" : "지우기"}
          </Button>
        )}
      </Main>
      {ask && (
        <Dialog title="독자에게 열까요?" onClose={() => setAsk(false)}>
          <p>
            진행 중인 이야기에도 바로 보여요. 연락 {s.link.length}개가 저마다
            정한 때에 열려요.
          </p>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-semibold">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[#C42C6B]"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            연락을 모두 읽어 봤어요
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
// LINK is kept apart from the draft of the work, like the pages an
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
      title="인물들이 보낼 연락을 써 보세요"
      note="이야기에서 만난 사람이 독자에게 보내는 일대일 연락이에요. 미리 써 두는 글이라 독자의 재화가 들지 않아요."
      action="시작하기"
      onAdd={() => {
        const people = d.cast
          .filter((c) => c.name)
          .map((c, i) => account(d, c.name, i));
        if (!people.length) return toast("캐릭터를 먼저 만들어 주세요.");
        call<Saved>("sns", "PATCH", {
          workId: id,
          version: 0,
          action: "save",
          sheet: { people, link: [] },
        }).then(setNow, (e) => toast(explain(e)));
      }}
    />
  );
}
