"use client";
import { features, modes, autonomy } from "../../../lib/autonomy";
import { combat } from "../../../lib/combat";
import { useState } from "react";
import { z } from "zod";
import { plot, type Plot } from "../../../lib/plot";
import { draft, problems } from "../../../lib/studio";
import { gamePlan, applyDesign } from "../../../lib/gamePlan";
import { inspector, heroName } from "../../../lib/inspector";
import { useEditor } from "./editor";
import { Dialog } from "../ui";

type Schema = {
  type?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  enum?: string[];
  const?: string;
  default?: unknown;
  anyOf?: Schema[];
  oneOf?: Schema[];
  minimum?: number;
  maximum?: number;
  maxLength?: number;
};
const root = z.toJSONSchema(plot, {
  io: "input",
  unrepresentable: "any",
}) as Schema;
const names: Record<string, string> = {
  modules: "자동 규칙",
  indicators: "상단 지표",
  on: "발동 조건",
  op: "연산",
  conditions: "모두 충족할 조건",
  effects: "실행할 효과",
  enabled: "활성화",
  repeat: "반복 제한",
  freeAction: "무료 행동으로 제공",
  freeReplies: "무료 연락 응답",
  source: "표시할 값",
  unit: "단위",
  name: "표시명",
  minimumFlags: "필수 사건 기록",
  startMinute: "첫날 시작 시각",
  world: "게임 세계",
  starts: "시작 장",
  scenes: "장면과 분기",
  bible: "기본 진행 지침",
  avoid: "금지 문구",
  samples: "문체 예문",
  quality: "진행 품질",
  minds: "인물별 지식",
  romance: "관계와 연애",
  places: "장소",
  start: "시작 위치",
  actors: "인물 위치",
  variables: "상태와 재화",
  rules: "행동 · 보상",
  beats: "사건 · 관계 · 결말",
  calendar: "일정 · 약속",
  timetable: "시간표 · 행동력",
  combat: "전투",
  growth: "성장",
  inventory: "거래 · 소지품",
  dispatch: "연락 · 약속",
  days: "기간(일)",
  score: "실적 변수",
  funds: "활동비 변수",
  reviewMinute: "심사 시각",
  visitFrom: "방문 시작",
  visitUntil: "방문 종료",
  reviewEvery: "심사 주기(일)",
  pass: "통과 기준",
  partial: "보완 기준",
  visits: "하루 방문 상한",
  letters: "하루 편지 상한",
  gap: "사적 연락 간격(일)",
  contacts: "발신 조건",
  personal: "사적 연락",
  priority: "우선순위",
  message: "본문",
  channel: "전달 방식",
  trigger: "선행 행동",
  delay: "행동 후 대기일",
  until: "마감일",
  meeting: "약속 제안",
  after: "제안 후 며칠 뒤",
  onTime: "정시 보정",
  late: "지각 보정",
  missed: "불참 보정",
  trust: "신뢰",
  affinity: "호감",
  rewards: "보상",
  minimum: "하한 조건",
  place: "장소",
  at: "지정 장소",
  id: "이름(ID)",
  title: "제목",
  day: "일차",
  minute: "시각",
  minutes: "소요 분",
  slots: "시간대",
  points: "행동력",
  choices: "가능 행동",
  command: "행동명",
  intent: "자연어 판정 의도",
  alias: "연결할 선택지 문구",
  openingChoice: "첫 선택지 번호 (0~2)",
  cost: "소모",
  gain: "독자에게 보일 보상",
  finish: "구간 마감",
  plan: "예약 순서",
  arriveFirst: "도착 후 시간 진행",
  holdDialogue: "일반 대화 중 정지",
  overrides: "예외 일과",
  from: "시작일",
  to: "대상",
  fromDay: "최초 일차",
  toDay: "최종 일차",
  daily: "하루 한 번",
  once: "회차당 한 번",
  moves: "이동",
  who: "대상",
  changes: "상태 변경",
  add: "증감량",
  set: "고정값",
  when: "일치 조건",
  equals: "필요 값",
  initial: "초기값",
  min: "최소",
  max: "최대",
  npcMode: "NPC 목표·행동 방식",
  hidden: "비공개",
  owner: "소유자",
  value: "값",
  actor: "인물",
  routines: "인물 일과",
  appointments: "고정 약속",
  activity: "활동",
  weekdays: "요일 (월 1~일 7)",
  grace: "유예 분",
  meetings: "모임",
  anniversaries: "기념일",
  epoch: "첫날 날짜",
  turnMinutes: "턴당 분",
  encounters: "전투 목록",
  player: "조작 캐릭터 능력치",
  controller: "조작 캐릭터 ID",
  formation: "참전 방식",
  autoJoin: "현장 자동 참전",
  leveling: "캐릭터 레벨 성장",
  xp: "승리 EXP",
  xpPerLevel: "레벨당 EXP",
  cap: "최고 레벨",
  recipients: "EXP 지급 대상",
  incidents: "돌발 사건",
  pool: "소재와 조건",
  cash: "완료 보상 (게임 화폐)",
  rewardItem: "지급 아이템 (월드 재고 ID)",
  rewardCount: "지급 수량",
  affinityDelta: "지정 인물 호감도 변화 (−5~5)",
  followFeature: "후속 기능 (AI 자율만)",
  followTitle: "후속 제목 (비우면 AI 생성)",
  npcTurnMinutes: "달력 없는 NPC 대화 경과 (분)",
  npcGoals: "NPC 자율 목표",
  workDays: "목표 달성에 필요한 활동 일수",
  repeatDays: "완료 후 재시작 간격 (일, 0이면 1회)",
  afterFeature: "선행 완료 기능",
  waitDays: "시작 또는 선행 완료 후 대기 일수",
  followDays: "후속 사건까지 대기 일수",
  autonomy: "사건 진행 방식",
  feature: "기능",
  mode: "진행 방식",
  cooldown: "쉬는 턴 수",
  condition: "AI 판단 조건",
  difficulty: "난이도",
  lifetime: "유효 턴 수",
  cooldownDays: "발생 후 쉬는 일수",
  enemies: "적",
  allies: "동료",
  hp: "체력",
  mp: "마력",
  attack: "공격",
  defense: "방어",
  speed: "속도",
  skill: "기술",
  power: "위력",
  mana: "마력 소모",
  escape: "도주율",
  challenge: "행동 판정",
  verdict: "전투 결과 조건",
  encounter: "전투명",
  result: "결과",
  kind: "종류",
  cue: "진행 지시",
  action: "행동 조건",
  group: "택일 그룹",
  requires: "선행 사건",
  chance: "발동 확률",
  scene: "장면",
  stats: "상태값 조건",
  gains: "상태값 보상",
  present: "동석 인물",
  speaker: "화자",
  goal: "목표",
  chapter: "장",
  next: "다음 장면",
  fromMinute: "허용 시작",
  throughMinute: "허용 종료",
  slot: "시간대",
  free: "자유 진행",
  ending: "종결 장면",
  event: "사건",
  route: "개인 루트",
  attackMove: "공격",
  guard: "방어",
  surrender: "항복",
  flee: "도주",
  victory: "승리",
  defeat: "패배",
  text: "본문",
  boolean: "참/거짓",
  integer: "정수",
  string: "글",
  object: "설정",
  commandName: "명령",
};
const label = (x: string) => names[x] ?? x;
type Val = any;
function seed(s: Schema): Val {
  const u = (s.anyOf ?? s.oneOf)?.[0];
  if (u) return seed(u);
  return s.default !== undefined
    ? structuredClone(s.default)
    : (s.const ??
        s.enum?.[0] ??
        (s.type === "object"
          ? Object.fromEntries(
              (s.required ?? []).map((k) => [k, seed(s.properties![k])]),
            )
          : s.type === "array"
            ? []
            : s.type === "boolean"
              ? false
              : s.type === "integer" || s.type === "number"
                ? Math.max(0, s.minimum ?? 0)
                : ""));
}
function fits(s: Schema, v: Val): boolean {
  if (s.const !== undefined) return v === s.const;
  if (s.enum) return s.enum.includes(v);
  if (s.properties)
    return (
      v &&
      typeof v === "object" &&
      (s.required ?? []).every((k) => k in v) &&
      (!s.properties.kind || fits(s.properties.kind, v.kind))
    );
  return s.type === "integer" ? Number.isInteger(v) : typeof v === s.type;
}
const button =
  "rounded-lg border border-zinc-400/40 px-3 py-1.5 text-sm hover:bg-pink-500/10";
const field =
  "w-full min-w-0 rounded-lg border border-zinc-400/40 bg-transparent px-3 py-2 text-sm";
function Fold({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const [open, set] = useState(false);
  return (
    <div className="min-w-0 flex-1">
      <button
        type="button"
        className="w-full break-words py-1 text-left font-semibold"
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        {open ? "▾" : "▸"} {title}
      </button>
      {open && children}
    </div>
  );
}
function Form({
  s,
  v,
  on,
  k,
}: {
  s: Schema;
  v: Val;
  on: (v: Val) => void;
  k: string;
}) {
  const variants = s.anyOf ?? s.oneOf;
  if (variants) {
    const i = Math.max(
      0,
      variants.findIndex((a) => fits(a, v)),
    );
    return (
      <>
        <select
          className={field}
          value={i}
          onChange={(e) => on(seed(variants[+e.target.value]))}
        >
          {variants.map((a, j) => (
            <option key={j} value={j}>
              {label(
                a.properties?.kind?.const ??
                  a.required?.at(-1) ??
                  a.type ??
                  String(j),
              )}
            </option>
          ))}
        </select>
        <Form s={variants[i]} v={v} k={k} on={on} />
      </>
    );
  }
  if (s.const !== undefined) return <span>{label(s.const)}</span>;
  if (s.enum)
    return (
      <select className={field} value={v} onChange={(e) => on(e.target.value)}>
        {s.enum.map((n) => (
          <option value={n} key={n}>
            {label(n)}
          </option>
        ))}
      </select>
    );
  if (s.items && Array.isArray(v))
    return (
      <div className="space-y-2 border-l border-pink-300 pl-2">
        {v.map((x, i) => {
          const edit = (y: Val) => on(v.map((a, j) => (i === j ? y : a)));
          const swap = (j: number) => {
            const a = v.slice();
            a.splice(j, 0, ...a.splice(i, 1));
            on(a);
          };
          return (
            <div className="rounded-lg border border-zinc-400/30 p-2" key={i}>
              <div className="mb-1 flex justify-end gap-2 text-xs">
                <button disabled={!i} onClick={() => swap(i - 1)}>
                  ↑
                </button>
                <button
                  disabled={i === v.length - 1}
                  onClick={() => swap(i + 1)}
                >
                  ↓
                </button>
                <button onClick={() => on([...v, structuredClone(x)])}>
                  복제
                </button>
                <button onClick={() => on(v.filter((_, j) => i !== j))}>
                  삭제
                </button>
              </div>
              {typeof x === "object" && x !== null ? (
                <Fold
                  title={`${i + 1}. ${x.title || x.id || x.name || x.command || x.actor || x.who || x.to || x.kind || label(k)}`}
                >
                  <Form s={s.items!} v={x} k={k} on={edit} />
                </Fold>
              ) : (
                <Form s={s.items!} v={x} k={k} on={edit} />
              )}
            </div>
          );
        })}
        <button className={button} onClick={() => on([...v, seed(s.items!)])}>
          ＋ {label(k)} 추가
        </button>
      </div>
    );
  if (s.properties)
    return (
      <div className="space-y-2">
        {Object.entries(s.properties).map(([key, sub]) => {
          const edit = (y: Val) => {
            const next = { ...v };
            if (y === undefined) delete next[key];
            else next[key] = y;
            on(next);
          };
          const obj = !!(sub.items || sub.properties || sub.anyOf || sub.oneOf);
          const title =
            (k === "modules" && key === "day" && v.on === "주기"
              ? "주기(일)"
              : k === "modules" && key === "message"
                ? "공개 기록"
                : (k === "conditions" ||
                      k === "effects" ||
                      k === "indicators") &&
                    key === "id"
                  ? "변수 이름"
                  : label(key)) +
            (Array.isArray(v[key]) ? " · " + v[key].length : "");
          const fieldValue =
            key === "npcMode" ? (v[key] ?? "작가 지정") : v[key];
          const child = <Form k={key} s={sub} v={fieldValue} on={edit} />;
          return (
            <div
              key={key}
              className="flex items-start gap-2 border-b border-zinc-400/20 py-2 text-sm"
            >
              {fieldValue === undefined ? (
                <button
                  className="text-pink-600"
                  onClick={() => edit(seed(sub))}
                >
                  ＋ {title}
                </button>
              ) : (
                <>
                  {obj ? (
                    <Fold title={title}>{child}</Fold>
                  ) : (
                    <label className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      {title}
                      {child}
                    </label>
                  )}
                  {key !== "npcMode" && !s.required?.includes(key) && (
                    <button
                      aria-label={title + " 해제"}
                      onClick={() => edit(undefined)}
                    >
                      ×
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    );
  if (s.type === "boolean")
    return (
      <input
        type="checkbox"
        checked={!!v}
        onChange={(e) => on(e.target.checked)}
      />
    );
  if (
    [
      "minute",
      "visitFrom",
      "visitUntil",
      "reviewMinute",
      "startMinute",
      "fromMinute",
      "throughMinute",
    ].includes(k)
  )
    return (
      <input
        type="time"
        className={field}
        value={[Math.floor(v / 60), v % 60]
          .map((n) => String(n).padStart(2, "0"))
          .join(":")}
        onChange={(e) => {
          if (e.target.value) on(e.target.valueAsNumber / 60000);
        }}
      />
    );
  if (s.type === "integer" || s.type === "number")
    return (
      <input
        type="number"
        className={field}
        min={s.minimum}
        max={s.maximum}
        value={v}
        onChange={(e) => on(Number(e.target.value))}
      />
    );
  return (
    <textarea
      className={field}
      rows={String(v).length > 40 ? 4 : 1}
      maxLength={s.maxLength}
      value={v ?? ""}
      onChange={(e) => on(e.target.value)}
    />
  );
}
export function GameDesign() {
  const { d, change } = useEditor();
  const [open, show] = useState(false),
    [p, set] = useState<Plot>(),
    [msg, say] = useState(""),
    [raw, write] = useState(""),
    [tab, pick] = useState("modules");
  const begin = () => {
    pick("modules");
    set(d.plot);
    show(true);
    say("");
    write("");
  };
  const apply = () => {
    try {
      if (!d.starts.length) throw Error("프롤로그를 먼저 등록하세요.");
      const x = plot.parse(p);
      const next = structuredClone(d);
      applyDesign(next, x);
      draft.parse(next);
      if (problems(next).includes("plot"))
        throw Error("장면 화자, 상태값 또는 프롤로그 연결을 확인해 주세요.");
      change((v) => {
        v.plot = x;
        v.starts = next.starts;
      }, "게임 설계를 적용했어요.");
      show(false);
    } catch (e) {
      say(
        e instanceof z.ZodError
          ? e.issues
              .slice(0, 3)
              .map(
                (x) =>
                  x.path.map((k) => label(String(k))).join(" › ") +
                  " " +
                  x.message,
              )
              .join(" / ") +
              " · 행동명, 장소, 인물, 사건 참조와 종료 경로를 확인하세요."
          : String(e),
      );
    }
  };
  const w = p?.world;
  const fields = root.properties!.world.properties!;
  const tabs = Object.keys(fields);
  const addFeature = (k: string) => {
    if (!p) return;
    const next = structuredClone(p);
    const world = (next.world ??= {
      places: ["시작점"],
      start: "시작점",
      day: 1,
      minute: 480,
      variables: [],
      rules: [],
      actors: [],
    });
    const data = world as Record<string, Val>;
    world.rules ??= [];
    world.minute ??= 480;
    if (k === "dispatch" || k === "timetable")
      world.calendar ??= { ...seed(fields.calendar), epoch: "2000-01-01" };
    if (k === "dispatch" && !world.timetable)
      world.timetable = {
        holdDialogue: true,
        slots: [
          {
            title: "하루",
            minute: world.minute,
            points: 1,
            choices: [{ command: "다음 날", cost: 1, finish: true }],
          },
        ],
        overrides: [],
      };
    if (
      k === "dispatch" &&
      !world.rules.some((r) => r.command === "다음 날") &&
      world.timetable?.slots.some((x) =>
        x.choices.some((c) => c.command === "다음 날"),
      )
    )
      world.rules.push({
        command: "다음 날",
        freeAction: true,
        minutes: 0,
        changes: [],
        moves: [],
        when: [],
      });
    if (k === "npcGoals") {
      world.npcGoals = [
        ...(world.npcGoals ?? []),
        {
          actor: world.actors[0]?.id ?? "",
          goal: "새 목표",
          activity: "주변 조사",
          place: world.start,
          minute: 540,
          priority: 0,
          workDays: 1,
          repeatDays: 0,
          waitDays: 0,
          when: [],
          changes: [],
        },
      ];
    } else if (k === "modules")
      world.modules = [
        ...(world.modules ?? []),
        {
          id: "새 규칙 " + ((world.modules?.length ?? 0) + 1),
          enabled: true,
          on: "주기",
          day: 1,
          minute: 1080,
          conditions: [],
          effects: [],
          repeat: "매번",
          message: "하루 정산",
        },
      ];
    else if (k === "indicators")
      world.indicators = [
        ...(world.indicators ?? []),
        { name: "경과일", source: "일차", unit: "일" },
      ];
    else if (k === "dispatch")
      world.dispatch = {
        ...seed(fields.dispatch),
        days: 90,
        contacts: [],
        freeReplies: true,
      };
    else if (k === "calendar")
      world.calendar = { ...seed(fields.calendar), epoch: "2000-01-01" };
    else data[k] = seed(fields[k]);
    set(next);
    pick(k);
    say(label(k) + " 추가 · 아래에서 세부 내용을 수정하세요.");
  };
  const blank = () => {
    try {
      if (!d.starts.length || !d.cast[0]?.name)
        throw Error("캐릭터와 프롤로그를 먼저 등록하세요.");
      set(
        plot.parse({
          bible: "작품의 설정과 확정된 결과에 따라 진행한다.",
          starts: d.starts.map(() => "시작"),
          scenes: [
            {
              id: "시작",
              chapter: "시작",
              goal: "자유롭게 진행한다.",
              speaker: d.cast[0].name,
            },
          ],
          world: {
            places: ["시작점"],
            start: "시작점",
            autonomy: [],
          },
        }),
      );
      pick("autonomy");
      say(
        "빈 게임입니다. 기능별 진행 방식을 선택하세요. 사건과 엔딩은 생략할 수 있어요.",
      );
    } catch (e) {
      say(String(e));
    }
  };
  const exportFile = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ plot: p }, null, 2)], {
        type: "application/json",
      }),
    );
    a.download = "FEVER-game.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <div className="my-4 rounded-2xl border border-pink-400/40 p-4">
      <b>게임 설계</b>
      <p className="my-2 text-sm">
        시간과 장소, 행동 보상, 먼저 오는 연락과 전투를 한 판본에 담아요.
      </p>
      <button className={button} onClick={begin}>
        게임 규칙 편집
      </button>
      {open && (
        <Dialog title="게임 설계" wide onClose={() => show(false)}>
          <p className="text-sm">
            적용 전에는 원고가 바뀌지 않아요. 적용하면 현재 스토리 설계와 연결된
            첫 선택지를 교체합니다. 저장은 관리자 권한이 필요해요.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className={button}
              onClick={() => {
                try {
                  if (!d.cast[0]?.name || !d.starts.length)
                    throw Error("캐릭터와 프롤로그를 먼저 만들어 주세요.");
                  set(inspector(heroName(d.cast), d.starts.length));
                  pick("modules");
                  say(
                    "감시관 90일 · 첫 프롤로그 선택지 3개 포함. 배역 이름과 원고를 확인하세요.",
                  );
                } catch (e) {
                  say(String(e));
                }
              }}
            >
              폐급 용사 · 90일 불러오기
            </button>
            <button className={button} onClick={blank}>
              빈 게임으로 시작
            </button>
            <button className={button} disabled={!p} onClick={exportFile}>
              설계 파일 저장
            </button>
          </div>
          <details>
            <summary>기획서 변환 · 설계 파일 열기</summary>
            <input
              type="file"
              accept=".md,.txt,.json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f && f.size <= 400000) write(await f.text());
                else say("400KB 이하의 파일을 선택하세요.");
              }}
            />
            <textarea
              className={field}
              value={raw}
              onChange={(e) => write(e.target.value)}
              rows={7}
              placeholder={
                "# 하루 일과\n- 08:00 아침\n- 18:00 저녁\n일과: 아침|2\n장소: 항구\n행동: 아침|항구 조사|60|1|항구\n약속: 면담|2|기사|항구|08:30|30"
              }
            />
            <button
              className={button}
              onClick={() => {
                try {
                  const x = gamePlan(d, raw);
                  set(x.plot);
                  pick("timetable");
                  say(
                    x.notes.join(" ") ||
                      "변환 완료. 설정을 확인하고 적용하세요.",
                  );
                } catch (e) {
                  say(String(e).slice(0, 400));
                }
              }}
            >
              게임 설계로 변환
            </button>
          </details>
          {msg && (
            <p role="status" className="rounded-lg bg-pink-500/10 p-3 text-sm">
              {msg}
            </p>
          )}
          {p && (
            <>
              {w?.dispatch && (
                <details className="my-2 rounded-lg border border-pink-400/40 p-2 text-sm">
                  <summary>
                    첫 선택지와 행동 연결 · {w.dispatch.days}일 · 연락{" "}
                    {w.dispatch.contacts?.length ?? 0}건
                  </summary>
                  {w.rules?.map((r, i) =>
                    r.openingChoice === undefined ? null : (
                      <label className="mt-2 block" key={i}>
                        {r.openingChoice + 1}번 → {r.command}{" "}
                        {r.challenge?.kind === "start" &&
                          " · 전투 " + r.challenge.encounter}
                        <textarea
                          className={field}
                          maxLength={200}
                          value={r.alias ?? r.command}
                          onChange={(e) => {
                            const next = structuredClone(p);
                            next.world!.rules[i].alias =
                              e.target.value === r.command
                                ? undefined
                                : e.target.value;
                            set(next);
                          }}
                        />
                      </label>
                    ),
                  )}
                </details>
              )}
              <div className="flex flex-wrap gap-1">
                <select
                  className={button}
                  value=""
                  aria-label="기능 추가"
                  onChange={(e) => e.target.value && addFeature(e.target.value)}
                >
                  <option value="">＋ 기능 추가</option>
                  {tabs
                    .filter(
                      (k) =>
                        !w ||
                        !(k in w) ||
                        k === "modules" ||
                        (k === "indicators" && (w.indicators?.length ?? 0) < 3),
                    )
                    .map((k) => (
                      <option value={k} key={k}>
                        {label(k)}
                      </option>
                    ))}
                </select>
                {[...tabs.filter((k) => w && k in w), "story"].map((k) => (
                  <button
                    key={k}
                    className={
                      button + (tab === k ? " bg-pink-600 text-white" : "")
                    }
                    onClick={() => pick(k)}
                  >
                    {k === "story" ? "장면 · 관계 · 진행" : label(k)}
                  </button>
                ))}
              </div>
              <div className="max-h-[45vh] overflow-auto p-1" key={tab}>
                {tab === "autonomy" && w && (
                  <div className="space-y-3 text-sm">
                    <p>
                      작가 지정은 등록된 사건만, 유저 주도는 직접 시도할 때만,
                      AI 자율은 조건에 맞으면 먼저 기회를 제안해요. 활동 완료나
                      전투 승리 시 설정한 보상을 지급해요. 아이템은 world 소유
                      재고에서 차감하며 호감도에는 인물 지정이 필요해요. 후속
                      기능이 전투이거나 AI 판단 조건이 있으면 제목을 비워
                      주세요.
                    </p>
                    {features.map((feature) => {
                      const item = w.autonomy?.find(
                        (a) => a.feature === feature,
                      );
                      const update = (
                        patch: Partial<NonNullable<typeof item>>,
                      ) => {
                        const next = structuredClone(p),
                          world = next.world!;
                        const current =
                          item ??
                          autonomy.parse([{ feature, mode: "작가 지정" }])[0];
                        const data = { ...current, ...patch };
                        world.autonomy = [
                          ...(world.autonomy ?? []).filter(
                            (x) => x.feature !== feature,
                          ),
                          data,
                        ];
                        if (
                          feature === "전투" &&
                          data.mode !== "작가 지정" &&
                          !world.combat
                        )
                          world.combat = combat.parse({
                            player: { hp: 30, attack: 8, defense: 2 },
                            formation: "단독",
                            leveling: {},
                          });
                        set(next);
                      };
                      return (
                        <div
                          key={feature}
                          className="rounded-xl border border-zinc-400/30 p-3"
                        >
                          <label className="flex items-center justify-between gap-4">
                            <b>{feature}</b>
                            <select
                              className={button}
                              aria-label={feature + " 진행 방식"}
                              value={item?.mode ?? "작가 지정"}
                              onChange={(e) =>
                                update({
                                  mode: e.target
                                    .value as (typeof modes)[number],
                                })
                              }
                            >
                              {modes.map((m) => (
                                <option key={m}>{m}</option>
                              ))}
                            </select>
                          </label>
                          {item && item.mode !== "작가 지정" && (
                            <div className="mt-2 space-y-2">
                              <input
                                aria-label={feature + " AI 판단 조건"}
                                placeholder="추가 조건 (선택)"
                                className={field}
                                maxLength={200}
                                value={item.condition ?? ""}
                                onChange={(e) =>
                                  update({ condition: e.target.value })
                                }
                              />
                              <Fold title="발생 조건 · 완료 보상 · 후속 사건">
                                <Form
                                  k="autonomy"
                                  s={{
                                    ...fields.autonomy.items,
                                    properties: Object.fromEntries(
                                      Object.entries(
                                        fields.autonomy.items!.properties!,
                                      ).filter(
                                        ([k]) =>
                                          ![
                                            "feature",
                                            "mode",
                                            "condition",
                                            ...(feature === "전투"
                                              ? []
                                              : ["xp", "difficulty"]),
                                            ...(item.mode === "AI 자율"
                                              ? []
                                              : ["chance", "cooldown"]),
                                          ].includes(k),
                                      ),
                                    ),
                                  }}
                                  v={item}
                                  on={(v) => {
                                    const next = structuredClone(p);
                                    next.world!.autonomy =
                                      next.world!.autonomy!.map((x) =>
                                        x.feature === feature ? v : x,
                                      );
                                    set(next);
                                  }}
                                />
                              </Fold>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                {tab === "modules" && (
                  <div className="my-2 text-sm">
                    발동 시점 → 조건 전체 충족 → 효과 순서로 실행합니다. 주기의
                    일차는 반복 간격입니다. 같은 시각의 조건은 효과 적용 전에
                    판정합니다.{" "}
                    <button
                      className={button}
                      onClick={() => addFeature("modules")}
                    >
                      ＋ 규칙 만들기
                    </button>
                  </div>
                )}
                {tab === "incidents" && (
                  <p>
                    소재 이름과 조건만 등록하세요. 고정 사건이 없는 행동 후 후보
                    하나를 추첨하고 AI가 장면을 씁니다.
                  </p>
                )}
                {tab === "combat" && w?.combat && (
                  <fieldset className="grid gap-2 rounded-lg border p-3 text-sm">
                    <legend>참전 설정</legend>
                    <label>
                      조작 캐릭터{" "}
                      <select
                        className={field}
                        value={w.combat.controller ?? ""}
                        onChange={(e) =>
                          set({
                            ...p,
                            world: {
                              ...w,
                              combat: {
                                ...w.combat!,
                                controller: e.target.value || undefined,
                              },
                            },
                          })
                        }
                      >
                        <option value="">플레이어 본인</option>
                        {w.actors
                          ?.filter((a) => !a.hidden)
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.id}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      참전 방식{" "}
                      <select
                        className={field}
                        value={w.combat.formation ?? "파티"}
                        onChange={(e) =>
                          set({
                            ...p,
                            world: {
                              ...w,
                              combat: {
                                ...w.combat!,
                                formation: e.target.value as "단독" | "파티",
                              },
                            },
                          })
                        }
                      >
                        <option>단독</option>
                        <option>파티</option>
                      </select>
                    </label>
                    <p>
                      지정 인물이 같은 장소에 있을 때 전투를 시작합니다. 파티는
                      현장 동료 최대 3명이 자동으로 싸웁니다. 동료에 조작
                      캐릭터를 중복 등록하지 마세요.
                    </p>
                    <label>
                      <input
                        type="checkbox"
                        checked={!!w.combat.leveling}
                        onChange={(e) =>
                          set({
                            ...p,
                            world: {
                              ...w,
                              combat: {
                                ...w.combat!,
                                leveling: e.target.checked
                                  ? {
                                      xpPerLevel: 100,
                                      cap: 100,
                                      hp: 3,
                                      attack: 1,
                                      defense: 1,
                                      recipients: "조작 캐릭터",
                                    }
                                  : undefined,
                              },
                            },
                          })
                        }
                      />{" "}
                      전투 EXP 사용
                    </label>
                    {w.combat.leveling && (
                      <p>
                        레벨당 EXP {w.combat.leveling.xpPerLevel} · 레벨마다
                        체력 +{w.combat.leveling.hp}, 공격 +
                        {w.combat.leveling.attack}, 방어 +
                        {w.combat.leveling.defense}. 전투 목록에서 승리 EXP를
                        정하세요.
                      </p>
                    )}
                  </fieldset>
                )}
                {tab === "actors" && (
                  <p>
                    기본은 작가 지정이에요. 인물별 NPC 목표·행동 방식을 AI
                    자율로 바꾸면 등록한 목표는 보관하고 AI가 새 목표와 행동을
                    정해요. 기존 일과와 약속을 우선해요.
                  </p>
                )}
                {tab === "npcGoals" && (
                  <p>
                    목표는 비공개이며 활동은 현장에서만 보여요. 시각은 자정 기준
                    분으로 입력하세요. 인물별 하루 한 번, 같은 시각에는 높은
                    우선순위부터 실행해요. 달력이 없으면 일반 대화마다 기본
                    10분이 지나며 달력이 있으면 달력 설정을 따릅니다.
                  </p>
                )}
                {tab === "rules" && (
                  <p>
                    무료 행동을 켜면 AI 응답 없이 실행합니다. 전투와 첫 선택지는
                    제외됩니다.
                  </p>
                )}
                {tab === "story" ? (
                  <Form
                    k="story"
                    s={{
                      ...root,
                      properties: Object.fromEntries(
                        Object.entries(root.properties!).filter(
                          ([k]) => k !== "world",
                        ),
                      ),
                    }}
                    v={p}
                    on={set}
                  />
                ) : tab !== "autonomy" && tab in (w ?? {}) ? (
                  <Form
                    k="world"
                    s={{
                      properties: {
                        [tab]: root.properties!.world.properties![tab],
                      },
                      required: ["places", "start", "minute", "day"],
                    }}
                    v={w ?? {}}
                    on={(world) => set({ ...p, world })}
                  />
                ) : null}
              </div>
              <div className="flex justify-end gap-2">
                <button className={button} onClick={() => show(false)}>
                  취소
                </button>
                <button
                  className="rounded-lg bg-[#C42C6B] px-4 py-2 text-white"
                  onClick={apply}
                >
                  검사 후 적용
                </button>
              </div>
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}
