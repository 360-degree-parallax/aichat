"use client";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  call,
  explain,
  Failure,
  uploadImage,
  type Kind,
} from "../../../lib/browser";
import { review, type Screen } from "../../../lib/review";
import { draft } from "../../../lib/studio";
import { upgrade, type Full } from "../../../lib/upgrade";
import { Shell } from "../shell";
import { Button, Icon, Pic, useToast, type Shape } from "../ui";
import {
  EditorContext,
  replaceImage,
  type Editor,
  type Launch,
  type Work,
} from "./editor";
import { World } from "./world";
import { Cast } from "./cast";
import { Images } from "./images";
import { Media } from "./media";
import { Sounds } from "./sounds";
import { Prologue } from "./prologue";
import { Ai, Direction } from "./settings";
import { Publish, Versions } from "./publish";
import { Events, Lorebook } from "./lore";
import { Plan } from "./plan";
import { Realms } from "./realms";
import { SnsScreen } from "./sns";
import { StatsScreen } from "./stats";
import { Battle } from "./battle";
import { Items } from "./items";
import { Errands, Ties } from "./errands";
import { Training } from "./training";
import {
  Actions,
  Contacts,
  Happenings,
  Places,
  Schedule,
  Timetable,
} from "./days";
import { follow, type Base } from "../../../lib/plan";

const screens: Record<Screen, React.ComponentType> = {
  world: World,
  cast: Cast,
  images: Images,
  media: Media,
  sounds: Sounds,
  prologue: Prologue,
  ai: Ai,
  direction: Direction,
  publish: Publish,
  versions: Versions,
  plan: Plan,
  events: Events,
  lorebook: Lorebook,
  stats: StatsScreen,
  realms: Realms,
  sns: SnsScreen,
  timetable: Timetable,
  schedule: Schedule,
  actions: Actions,
  happenings: Happenings,
  battle: Battle,
  items: Items,
  errands: Errands,
  ties: Ties,
  growth: Training,
  contacts: Contacts,
  places: Places,
};
const groups: [string, [Screen, string, Shape, ((d: Full) => number)?][]][] = [
  [
    "기본 구성",
    [
      ["world", "세계관", "globe"],
      ["cast", "캐릭터", "user", (d) => d.cast.length],
      ["images", "배경", "big", (d) => d.backgrounds.length],
      ["media", "미디어", "image", (d) => d.media.items.length],
      ["sounds", "소리", "sound", (d) => d.sounds.items.length],
      ["prologue", "프롤로그", "book", (d) => d.starts.length],
    ],
  ],
  [
    "게임 시스템",
    [
      [
        "places",
        "장소와 인물",
        "home",
        (d) => d.plot?.world?.places.length ?? 0,
      ],
      ["actions", "행동", "bolt", (d) => d.plot?.world?.rules.length ?? 0],
      ["timetable", "시간표", "clock"],
      [
        "schedule",
        "일정",
        "bell",
        (d) => d.plot?.world?.calendar?.appointments.length ?? 0,
      ],
      ["happenings", "사건 진행", "share"],
      [
        "battle",
        "전투",
        "star",
        (d) => d.plot?.world?.combat?.foes?.length ?? 0,
      ],
      [
        "items",
        "아이템",
        "box",
        (d) => d.plot?.world?.inventory?.items.length ?? 0,
      ],
      ["errands", "의뢰", "text", (d) => d.plot?.world?.errands?.length ?? 0],
      ["ties", "관계", "heart"],
      [
        "growth",
        "훈련과 성장",
        "up",
        (d) => d.plot?.world?.growth?.lessons?.length ?? 0,
      ],
      ["contacts", "연락", "chat"],
      ["sns", "LINK", "link"],
    ],
  ],
  [
    "에피소드 설정",
    [
      ["ai", "AI 설정", "ai"],
      ["direction", "연출 설정", "big"],
      ["publish", "발행 설정", "pen"],
      ["versions", "버전 관리", "send"],
    ],
  ],
  [
    "고급기능",
    [
      ["plan", "스토리 설계", "mark", (d) => d.plot?.scenes.length ?? 0],
      ["events", "이벤트", "flag", (d) => d.events.length],
      ["lorebook", "로어북", "key", (d) => d.lorebook.length],
      [
        "stats",
        "상태값",
        "gauge",
        (d) => d.stats.player.length + d.stats.cast.length,
      ],
      ["realms", "직접 만든 화면", "planet"],
    ],
  ],
];
type Saving = { kind: "saved" | "saving" | "error"; text: string };
// Names the screen where a value did not fit.
const places: Record<string, string> = {
  world: "세계관",
  secretPrompt: "비공개 지침",
  style: "문체",
  cast: "캐릭터",
  starts: "프롤로그",
  lorebook: "로어북",
  events: "이벤트",
  stats: "상태값",
  plot: "스토리 설계",
  media: "미디어",
  sounds: "소리",
  title: "제목",
  intro: "소개",
  pitch: "MD 추천 문구",
};
// The menu is longer than a small window.
const show = (e: HTMLElement | null) => e?.scrollIntoView({ block: "nearest" });
const clock = () =>
  new Date().toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
export default function Page() {
  // The header holds the save state, which lives deeper in the editor.
  const [actions, setActions] = useState<React.ReactNode>(null);
  return (
    <Suspense>
      <Shell actions={actions}>
        <Loader setActions={setActions} />
      </Shell>
    </Suspense>
  );
}
type Loaded = { work: Work; version: number; d: Full };
async function load(id: string): Promise<Loaded> {
  const { version, draft: source, ...work } = await call("works?id=" + id);
  return { work, version, d: upgrade(source, () => crypto.randomUUID()) };
}
function Loader({ setActions }: { setActions: (x: React.ReactNode) => void }) {
  const { id } = useParams<{ id: string }>();
  const [state, set] = useState<Loaded | string>("");
  useEffect(() => {
    let on = true;
    load(id).then(
      (r) => on && set(r),
      (e) =>
        on &&
        set(
          e instanceof Failure && [400, 404].includes(e.status)
            ? "에피소드를 찾을 수 없어요."
            : explain(e),
        ),
    );
    return () => {
      on = false;
    };
  }, [id]);
  return typeof state === "string" ? (
    <p role="status" className="m-auto p-6 text-[#71717A]">
      {state || "불러오는 중이에요"}
    </p>
  ) : (
    <Studio first={state} setActions={setActions} />
  );
}
function Studio({
  first,
  setActions,
}: {
  first: Loaded;
  setActions: (x: React.ReactNode) => void;
}) {
  const toast = useToast();
  const params = useSearchParams();
  const s = params.get("s") as Screen;
  const screen = s && Object.hasOwn(screens, s) ? s : "world";
  const item = Math.max(0, Number(params.get("i")) || 0);
  const [work, setWork] = useState(first.work);
  const [d, setD] = useState(first.d);
  const [saving, setSaving] = useState<Saving>({
    kind: "saved",
    text: "자동 저장",
  });
  const [busy, setBusy] = useState("");
  const [launch, setLaunch] = useState<Launch | null>(null);
  const version = useRef(first.version);
  const latest = useRef(first.d);
  const saved = useRef(first.d);
  // The plan as last written, with the names it was written for.
  const plan = useRef<Base>(first.d);
  const running = useRef<Promise<number> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const id = work.id;

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    // One request at a time: each save must name the version before it.
    running.current ??= (async () => {
      while (saved.current !== latest.current) {
        const copy = latest.current;
        const checked = draft.safeParse(copy);
        if (!checked.success) {
          const path = checked.error.issues[0]?.path.join(".") ?? "";
          setSaving({
            kind: "error",
            text: path.includes("dice")
              ? "저장 안 됨 · 주사위 최소값과 최대값을 확인해 주세요"
              : path.includes("name") || path.includes("emotions")
                ? "저장 안 됨 · 이름에 | [ ] 는 쓸 수 없어요"
                : "저장 안 됨 · " +
                  (places[path.split(".")[0]] ?? "설정") +
                  "에 너무 길거나 큰 값이 있어요",
          });
          throw new Failure(400);
        }
        setSaving({ kind: "saving", text: "저장 중" });
        try {
          const r = await call<{ version: number }>("works", "PATCH", {
            id,
            version: version.current,
            action: "save",
            draft: copy,
          });
          version.current = r.version;
          saved.current = copy;
          setSaving({ kind: "saved", text: "자동 저장 · " + clock() });
        } catch (e) {
          setSaving({
            kind: "error",
            text:
              e instanceof Failure && e.status === 409
                ? "다른 창에서 고쳤어요 · 새로고침해 주세요"
                : e instanceof Failure && e.status === 403 && copy.plot
                  ? "저장 안 됨 · 스토리 설계는 관리자로 등록해야 저장돼요"
                  : "저장 안 됨 · " + explain(e),
          });
          throw e;
        }
      }
      return version.current;
    })().finally(() => {
      running.current = null;
    });
    return running.current;
  }, [id]);
  const put = useCallback(
    (next: Full) => {
      latest.current = next;
      setD(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush().catch(() => {}), 900);
    },
    [flush],
  );
  const change = useCallback<Editor["change"]>(
    (edit, undo) => {
      const before = latest.current;
      const next = structuredClone(before);
      edit(next);
      const base = plan.current;
      if (JSON.stringify(next.plot) !== JSON.stringify(before.plot))
        plan.current = next;
      else if (base.plot) next.plot = follow(base, next);
      put(next);
      if (undo)
        toast(undo, () => {
          plan.current = base;
          put(before);
        });
    },
    [put, toast],
  );
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => {
      if (saved.current === latest.current) return;
      void flush().catch(() => {});
      e.preventDefault();
    };
    const hide = () => {
      if (document.visibilityState === "hidden") void flush().catch(() => {});
    };
    window.addEventListener("beforeunload", leave);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("visibilitychange", hide);
      void flush().catch(() => {});
    };
  }, [flush]);

  const go = useCallback<Editor["go"]>((screen, item = 0) => {
    const q = "?s=" + screen + (item ? "&i=" + item : "");
    if (q !== location.search) history.pushState(null, "", q);
  }, []);
  const select = useCallback(
    (item: number) =>
      history.replaceState(
        null,
        "",
        "?s=" + screen + (item ? "&i=" + item : ""),
      ),
    [screen],
  );
  const reload = useCallback(async () => {
    setWork((await load(id)).work);
  }, [id]);
  const act = useCallback<Editor["act"]>(
    async (body) => {
      await flush();
      const r = await call<{ version: number }>("works", "PATCH", {
        id,
        version: version.current,
        ...body,
      });
      version.current = r.version;
      await reload();
    },
    [flush, id, reload],
  );
  const upload = useCallback(
    async (file: File, kind: Kind, name: string) => {
      setBusy("이미지를 올리는 중이에요");
      try {
        return (await uploadImage(file, kind, name)).id;
      } catch (e) {
        toast(file.name + ": " + explain(e));
        return null;
      } finally {
        setBusy("");
      }
    },
    [toast],
  );
  const cut = useCallback(
    async (ids: string[]) => {
      let done = 0;
      let plain = 0;
      for (const [i, from] of ids.entries()) {
        setBusy("배경을 지우는 중이에요 " + (i + 1) + " / " + ids.length);
        try {
          const r = await call<{ id: string }>("assets/cutout", "POST", {
            id: from,
          });
          change((d) => replaceImage(d, from, r.id));
          done++;
        } catch (e) {
          if (e instanceof Failure && e.status === 422) plain++;
          else {
            toast(explain(e));
            break;
          }
        }
      }
      setBusy("");
      if (done || plain)
        toast(
          (done ? done + "장의 배경을 지웠어요. " : "") +
            (plain
              ? plain +
                "장은 배경이 복잡해서 그대로 두었어요. 한 가지 색 배경만 지울 수 있어요."
              : ""),
        );
    },
    [change, toast],
  );
  const notices = useMemo(() => review(d, work.played), [d, work.played]);
  const editor = useMemo<Editor>(
    () => ({
      d,
      work,
      notices,
      change,
      go,
      item,
      select,
      flush,
      reload,
      act,
      upload,
      cut,
      busy,
      launch,
      setLaunch,
    }),
    [
      d,
      work,
      notices,
      change,
      go,
      item,
      select,
      flush,
      reload,
      act,
      upload,
      cut,
      busy,
      launch,
    ],
  );
  useEffect(() => {
    setActions(
      <>
        <button
          type="button"
          onClick={() => void flush().catch(() => {})}
          className={
            "flex min-w-0 items-center gap-1 text-[13px] " +
            (saving.kind === "error"
              ? "font-semibold text-[#C42C6B]"
              : "text-[#71717A]")
          }
        >
          {saving.kind === "saved" && <Icon name="check" size={15} />}
          <span role="status" className="truncate">
            {saving.text}
          </span>
        </button>
        {screen !== "prologue" && (
          <Button
            icon="play"
            className="max-md:hidden"
            onClick={() => go("prologue")}
          >
            플레이해 보기
          </Button>
        )}
        <Button className="max-lg:hidden" onClick={() => go("versions")}>
          버전 관리
        </Button>
        {notices.length > 0 && (
          <Button
            look="soft"
            className="max-sm:hidden"
            onClick={() => go("versions")}
          >
            수정 필요 {notices.length}
          </Button>
        )}
        <Button look="main" onClick={() => go("versions")}>
          <span className="max-sm:hidden">에피소드</span> 발행
        </Button>
      </>,
    );
  }, [saving, screen, notices.length, setActions, flush, go]);
  useEffect(() => () => setActions(null), [setActions]);
  const ordinal = (v: number | null) =>
    work.editions.length - work.editions.findIndex((e) => e.version === v);
  const Current = screens[screen];
  return (
    <EditorContext.Provider value={editor}>
      <div className="flex min-h-0 min-w-0 flex-1 max-md:flex-col">
        <nav
          aria-label="에피소드 메뉴"
          className="st-scroll max-md:st-strip flex shrink-0 border-[#E4E4E7] bg-white max-md:overflow-x-auto max-md:border-b max-md:px-2 md:w-[208px] md:flex-col md:overflow-y-auto md:border-r md:px-3 md:py-3.5"
        >
          <div className="flex items-center gap-2.5 px-1 pb-1.5 max-md:hidden">
            <Pic id={d.cover} alt="" className="h-11 w-11 rounded-[10px]" />
            <div className="min-w-0">
              <div className="truncate text-[15px] font-bold">
                {d.title || "제목 없음"}
              </div>
              <div className="text-[12px] text-[#71717A]">
                v{work.editions.length + 1} 작성 중
                {work.published !== null &&
                  " · v" + ordinal(work.published) + " 공개"}
              </div>
            </div>
          </div>
          {groups.map(([group, items]) => (
            <div key={group} className="contents md:block">
              <div className="px-3 pb-1.5 pt-3.5 text-[12px] text-[#71717A] max-md:hidden">
                {group}
              </div>
              {items.map(([key, name, icon, count]) => {
                const on = key === screen;
                const alert = notices.some((n) => n.screen === key);
                return (
                  <Link
                    key={key}
                    href={"?s=" + key}
                    onClick={(e) => {
                      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                      e.preventDefault();
                      go(key);
                    }}
                    aria-current={on ? "page" : undefined}
                    ref={on ? show : undefined}
                    className={
                      "flex shrink-0 items-center gap-2.5 whitespace-nowrap px-3 max-md:h-11 max-md:border-b-2 md:h-10 md:rounded-[10px] " +
                      (on
                        ? "font-bold text-[#9D1F54] max-md:border-[#C42C6B] md:bg-[linear-gradient(100deg,rgb(220_57_125/.3),rgb(155_59_214/.3))]"
                        : "font-medium text-[#27272A] hover:bg-[#F8F8FA] max-md:border-transparent")
                    }
                  >
                    <span className="max-md:hidden">
                      <Icon name={icon} size={18} />
                    </span>
                    <span className="flex-1">{name}</span>
                    {alert ? (
                      <span
                        role="img"
                        aria-label="확인할 곳 있음"
                        className="h-[7px] w-[7px] rounded-full bg-[#DC397D]"
                      />
                    ) : (
                      count && (
                        <span className="text-[12px] font-normal text-[#71717A] max-md:hidden">
                          {count(d) || ""}
                        </span>
                      )
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="flex min-h-0 min-w-0 flex-1 max-md:flex-col">
          <Current />
        </div>
      </div>
      {busy && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#18181B] px-4 py-3 text-white"
        >
          {busy}
        </div>
      )}
    </EditorContext.Provider>
  );
}
