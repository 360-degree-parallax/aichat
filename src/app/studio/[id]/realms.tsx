"use client";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import {
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { call, explain, Failure } from "../../../lib/browser";
import {
  icons,
  ink,
  maxPages,
  priceOf,
  steps,
  type Draft,
  type Sheet,
  type Story,
} from "../../../lib/realm";
import { slots } from "../../../lib/stats";
import type { Full } from "../../../lib/upgrade";
import { Realm } from "../../realm";
import { Button, Chip, Dialog, Head, Icon, Input, Pic, useToast } from "../ui";
import { useEditor } from "./editor";
import { Column, Empty, Main } from "./parts";
import { sample } from "./sample";

type Built = { code: string } | { line: number | null; error: string };
type Saved = Draft & { built: Built };
const sheetOf = ({
  name,
  note,
  color,
  icon,
  source,
  opensAt,
  picture,
}: Sheet): Sheet => ({
  name,
  note,
  color,
  icon,
  source,
  opensAt,
  picture,
});
const when = (at: number) => (at ? at + "턴" : "바로");
const tools: [string, string][] = [
  ["story.player", "주인공 이름"],
  ["story.round / story.turns", "몇 회차인지, 나눈 대화 수"],
  ["story.day", "이야기 속 날짜. 날짜가 없는 작품은 null"],
  ["story.cast", "인물 이름 목록"],
  ["story.stats", "독자에게 보이는 상태값"],
  ["useSave(처음값)", "이 대화에만 남는 기록. useState처럼 써요"],
  ['<Image name="이름" />', "인물이나 미디어에 붙인 이름으로 그림 넣기"],
  ["back()", "월드 첫 화면으로 돌아가기"],
];
// What a reader's page would be told, made up from the draft.
function pretend(d: Full): { story: Story; images: Record<string, string> } {
  const images: Record<string, string> = {};
  const put = (name?: string, id?: string) => {
    if (name && id) images[name] ??= id;
  };
  for (const c of d.cast) {
    put(c.name, c.visuals?.portrait);
    for (const e of c.visuals?.expressions ?? [])
      put(c.name + " " + e.mood, e.assetId);
  }
  for (const b of d.backgrounds) put(b.name, b.assetId);
  for (const m of d.media.items) put(m.name, m.assetId);
  return {
    images,
    story: {
      title: d.title,
      player: "주인공",
      round: 1,
      turns: 200,
      day: d.plot?.world?.calendar ? 12 : null,
      cast: d.cast.map((c) => ({ name: c.name })),
      stats: slots(d.stats, d.cast)
        .filter((s) => s.visible)
        .map((s) => ({
          name: s.name,
          who: s.who,
          value: s.type === "number" ? Number(s.start) || 0 : s.start,
          unit: s.unit,
        })),
    },
  };
}
function Code({
  first,
  onChange,
}: {
  first: string;
  onChange: (text: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const changed = useEffectEvent(onChange);
  const text = useEffectEvent(() => first);
  useEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: text(),
        extensions: [
          lineNumbers(),
          highlightActiveLine(),
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          EditorView.contentAttributes.of({ "aria-label": "JSX 코드" }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) changed(u.state.doc.toString());
          }),
        ],
      }),
    });
    return () => view.destroy();
  }, []);
  return <div ref={host} className="st-code" />;
}
function Edit({
  page,
  put,
  gone,
}: {
  page: Draft;
  put: (p: Draft) => void;
  gone: () => void;
}) {
  const { d } = useEditor();
  const toast = useToast();
  const [s, setS] = useState(() => sheetOf(page));
  const [built, setBuilt] = useState<Built | null>(null);
  const [crash, setCrash] = useState("");
  const [state, setState] = useState("");
  const [ask, setAsk] = useState<"release" | "delete" | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [told] = useState(() => pretend(d));
  const version = useRef(page.version);
  const latest = useRef(s);
  const saved = useRef<Sheet | null>(null);
  const running = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const alive = useRef(true);
  const flush = () => {
    clearTimeout(timer.current);
    running.current ??= (async () => {
      while (saved.current !== latest.current) {
        const copy = latest.current;
        setState("저장 중");
        const r = await call<Saved>("realms", "PATCH", {
          id: page.id,
          version: version.current,
          action: "save",
          sheet: copy,
        });
        version.current = r.version;
        saved.current = copy;
        const { built, ...rest } = r;
        put(rest);
        if (!alive.current) continue;
        setBuilt(built);
        setCrash("");
        setState("저장됨");
      }
    })()
      .catch((e) => {
        setState(
          e instanceof Failure && e.status === 409
            ? "다른 창에서 고쳤어요 · 새로고침해 주세요"
            : e instanceof Failure && e.status === 400
              ? "저장 안 됨 · 이름과 색을 확인해 주세요"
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
    alive.current = true;
    // Saving also builds, so the preview is there from the start.
    write();
    return () => {
      alive.current = false;
      if (saved.current !== latest.current) write();
    };
  }, []);
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => {
      if (saved.current === latest.current) return;
      write();
      e.preventDefault();
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, []);
  const set = (patch: Partial<Sheet>) => {
    latest.current = { ...latest.current, ...patch };
    setS(latest.current);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush().catch(() => {}), 900);
  };
  const act = async (action: "release" | "close" | "delete") => {
    setBusy(true);
    try {
      if (action !== "delete") await flush();
      else {
        clearTimeout(timer.current);
        await running.current?.catch(() => {});
      }
      const r = await call<Draft>(
        "realms",
        action === "delete" ? "DELETE" : "PATCH",
        {
          id: page.id,
          version: version.current,
          ...(action === "delete" ? {} : { action }),
          ...(action === "release" ? { checked: true } : {}),
        },
      );
      setAsk(null);
      if (action === "delete") {
        saved.current = latest.current;
        return gone();
      }
      version.current = r.version;
      put(r);
      toast(
        action === "release" ? "독자에게 열었어요." : "독자에게서 내렸어요.",
      );
    } catch (e) {
      toast(
        e instanceof Failure && e.status === 403
          ? "운영자로 등록된 계정만 열 수 있어요."
          : e instanceof Failure && e.status === 423
            ? "플레어로 연 독자가 있어 지울 수 없어요. 대신 내려 주세요."
            : explain(e),
      );
    } finally {
      setBusy(false);
    }
  };
  const scenes = d.backgrounds.filter((b) => b.assetId);
  const wrong =
    built && "error" in built
      ? (built.line ? built.line + "번째 줄: " : "") + built.error
      : crash;
  return (
    <>
      <Main>
        <Head title={s.name || "이름 없음"} note={state}>
          <Chip tone={page.live ? "pink" : "gray"}>
            {page.live
              ? page.changed
                ? "열려 있음 · 고친 내용은 아직"
                : "독자에게 열려 있음"
              : "아직 안 열림"}
          </Chip>
          {page.live && (
            <Button disabled={busy} onClick={() => void act("close")}>
              내리기
            </Button>
          )}
          <Button
            look="main"
            disabled={busy || !!wrong || !built || (page.live && !page.changed)}
            onClick={() => {
              setChecked(false);
              setAsk("release");
            }}
          >
            {page.live ? "고친 내용 열기" : "독자에게 열기"}
          </Button>
        </Head>
        <div className="flex gap-3">
          <Input
            label="이름"
            required
            max={20}
            value={s.name}
            onChange={(name) => set({ name })}
            className="flex-1"
          />
          <Input
            label="한 줄 설명"
            max={40}
            value={s.note}
            onChange={(note) => set({ note })}
            className="flex-1"
          />
        </div>
        <div className="flex flex-wrap items-end gap-5">
          <label className="flex flex-col gap-2 text-[14px] font-bold">
            색
            <input
              type="color"
              value={s.color}
              onChange={(e) => set({ color: e.target.value })}
              className="h-11 w-16 cursor-pointer rounded-xl border border-[#E4E4E7] bg-white p-1"
            />
          </label>
          <div
            role="group"
            aria-label="아이콘"
            className="flex flex-wrap gap-1.5"
          >
            {icons.map((name) => (
              <button
                key={name}
                type="button"
                aria-label={"아이콘 " + name}
                aria-pressed={s.icon === name}
                onClick={() => set({ icon: name })}
                style={
                  s.icon === name
                    ? { background: s.color, color: ink(s.color) }
                    : undefined
                }
                className={
                  "flex h-11 w-11 items-center justify-center rounded-xl " +
                  (s.icon === name ? "" : "border border-[#E4E4E7]")
                }
              >
                <Icon name={name} size={20} />
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-8">
          <div role="group" aria-label="열리는 때">
            <h2 className="mb-2 text-[14px] font-bold">열리는 때</h2>
            <div className="flex gap-1.5">
              {steps.map((at) => (
                <button
                  key={at}
                  type="button"
                  aria-pressed={s.opensAt === at}
                  onClick={() => set({ opensAt: at })}
                  className={
                    "h-11 rounded-xl border px-4 text-[14px] font-semibold " +
                    (s.opensAt === at
                      ? "border-[#C42C6B] bg-[#FCE7F0] text-[#9D1F54]"
                      : "border-[#E4E4E7]")
                  }
                >
                  {when(at)}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[13px] text-[#71717A]">
              {s.opensAt
                ? "플레어 " +
                  priceOf(s.opensAt).toLocaleString("ko") +
                  "개로 먼저 열 수 있어요."
                : "시작하자마자 들어갈 수 있어요."}
            </p>
          </div>
          {scenes.length > 0 && (
            <div role="group" aria-label="카드 그림" className="min-w-0">
              <h2 className="mb-2 text-[14px] font-bold">카드 그림</h2>
              <div className="flex flex-wrap gap-1.5">
                {scenes.map((b) => (
                  <button
                    key={b.assetId}
                    type="button"
                    title={b.name}
                    aria-label={b.name}
                    aria-pressed={s.picture === b.assetId}
                    onClick={() =>
                      set({
                        picture: s.picture === b.assetId ? null : b.assetId!,
                      })
                    }
                    className={
                      "overflow-hidden rounded-xl border-2 " +
                      (s.picture === b.assetId
                        ? "border-[#C42C6B]"
                        : "border-transparent")
                    }
                  >
                    <Pic id={b.assetId} alt="" className="h-14 w-20" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <section aria-label="코드" className="flex flex-col gap-2">
          <h2 className="text-[14px] font-bold">JSX 코드</h2>
          {wrong && (
            <p
              role="alert"
              className="rounded-xl bg-[#FCE7F0] px-4 py-3 text-[14px] text-[#9D1F54]"
            >
              {wrong}
            </p>
          )}
          <Code first={page.source} onChange={(source) => set({ source })} />
        </section>
        <details className="rounded-xl border border-[#E4E4E7] px-4">
          <summary className="flex h-11 items-center font-bold">
            코드에서 쓸 수 있는 것
          </summary>
          <p className="text-[14px] text-[#71717A]">
            react와 fever 두 가지만 불러올 수 있어요. 독자의 계정과 재화, 대화
            내용, 바깥 주소에는 닿지 못해요.
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 py-4 text-[14px]">
            {tools.map(([code, text]) => (
              <div key={code} className="contents">
                <dt>
                  <code className="rounded bg-[#F4F4F5] px-1.5 py-0.5 text-[13px]">
                    {code}
                  </code>
                </dt>
                <dd className="text-[#52525B]">{text}</dd>
              </div>
            ))}
          </dl>
        </details>
        <Button
          icon="trash"
          className="self-start"
          disabled={busy}
          onClick={() => setAsk("delete")}
        >
          페이지 지우기
        </Button>
      </Main>
      <aside
        aria-label="미리보기"
        className="st-scroll flex w-[400px] shrink-0 flex-col items-center gap-3 overflow-y-auto border-l border-[#E4E4E7] bg-[#F8F8FA] p-5 max-xl:hidden"
      >
        <div className="flex h-[700px] w-[340px] shrink-0 flex-col overflow-hidden rounded-[30px] bg-white shadow-[0_0_0_7px_#3A3345]">
          <div
            className="flex h-12 shrink-0 items-center px-3 font-bold"
            style={{ background: s.color, color: ink(s.color) }}
          >
            <Icon name="left" size={22} />
            <span className="min-w-0 flex-1 truncate pr-5 text-center">
              {s.name}
            </span>
          </div>
          <div className="min-h-0 flex-1" style={{ background: s.color }}>
            {built && "code" in built && (
              <Realm
                title={s.name + " 미리보기"}
                code={built.code}
                data={null}
                story={told.story}
                images={told.images}
                onError={(text) => setCrash(text)}
              />
            )}
          </div>
        </div>
        <p className="text-[13px] text-[#71717A]">
          눌러 볼 수 있어요. 여기서 한 일은 저장되지 않아요.
        </p>
      </aside>
      {ask === "release" && (
        <Dialog title="독자에게 열까요?" onClose={() => setAsk(null)}>
          <p>
            모든 독자의 월드에 바로 보이고, 들어가는 것은{" "}
            {s.opensAt ? s.opensAt + "턴부터예요" : "처음부터 할 수 있어요"}.
            이미 저장된 독자 기록은 그대로예요.
          </p>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-semibold">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[#C42C6B]"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            코드를 읽어 봤고, 미리보기에서 직접 눌러 확인했어요
          </label>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setAsk(null)}>취소</Button>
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
      {ask === "delete" && (
        <Dialog title="이 페이지를 지울까요?" onClose={() => setAsk(null)}>
          <p>
            {s.name}의 코드와, 독자들이 여기에 남긴 기록이 모두 사라져요. 되돌릴
            수 없어요.
          </p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setAsk(null)}>그대로 두기</Button>
            <Button
              look="main"
              disabled={busy}
              onClick={() => void act("delete")}
            >
              지우기
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
// Pages an author codes for the world behind the story. They are kept apart
// from the draft: a release reaches every talk, old and new.
export function Realms() {
  const { work, item, select } = useEditor();
  const toast = useToast();
  const [pages, setPages] = useState<Draft[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const id = work.id;
  useEffect(() => {
    let on = true;
    call<{ pages: Draft[] }>("realms?workId=" + id).then(
      (r) => on && setPages(r.pages),
      (e) => on && setError(explain(e)),
    );
    return () => {
      on = false;
    };
  }, [id]);
  const add = async () => {
    if (busy || !pages) return;
    setBusy(true);
    try {
      const { built, ...made } = await call<Saved>("realms", "POST", {
        workId: id,
        sheet: {
          name: "새 페이지",
          note: "",
          color: "#1d9a8a",
          icon: "chat",
          source: sample,
        },
      });
      setPages([...pages, made]);
      select(pages.length);
    } catch (e) {
      toast(explain(e));
    } finally {
      setBusy(false);
    }
  };
  if (!pages)
    return (
      <p role={error ? "alert" : "status"} className="m-auto text-[#71717A]">
        {error || "불러오는 중이에요"}
      </p>
    );
  const i = Math.min(item, pages.length - 1);
  const page = pages[i];
  if (!page)
    return (
      <Empty
        title="이 이야기의 월드를 만들어 보세요"
        note={
          "인물들의 SNS, 게시판, 작은 게임처럼 완전히 다른 화면을 JSX로 직접 만들어요. 첫 페이지는 바로, 다음은 100턴과 200턴에 대화마다 따로 열려요."
        }
        action="새 페이지"
        onAdd={() => void add()}
      />
    );
  return (
    <>
      <Column
        title="월드"
        total={pages.length}
        max={maxPages}
        selected={i}
        onSelect={select}
        onAdd={() => void add()}
        addLabel="새 페이지"
        items={pages.map((p, index) => ({
          key: p.id,
          index,
          title: p.name,
          note: when(p.opensAt) + (p.live ? " · 열려 있음" : " · 작성 중"),
          pic: (
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px]"
              style={{ background: p.color, color: ink(p.color) }}
            >
              <Icon name={p.icon} />
            </span>
          ),
        }))}
      />
      <Edit
        key={page.id}
        page={page}
        put={(next) =>
          setPages((all) => all!.map((p) => (p.id === next.id ? next : p)))
        }
        gone={() => {
          select(0);
          setPages((all) => all!.filter((p) => p.id !== page.id));
        }}
      />
    </>
  );
}
