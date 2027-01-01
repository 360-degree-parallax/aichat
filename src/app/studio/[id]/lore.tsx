"use client";
import { useState } from "react";
import { slots } from "../../../lib/stats";
import type { Full } from "../../../lib/upgrade";
import {
  Area,
  Button,
  Head,
  Icon,
  Input,
  moved,
  Select,
  Switch,
  Words,
} from "../ui";
import { useEditor } from "./editor";
import {
  another,
  Column,
  Conditions,
  conditionText,
  Effects,
  Empty,
  Main,
} from "./parts";
type Lore = Full["lorebook"][number];
const blank = (key: string): Lore => ({
  key,
  keywords: [],
  content: "",
  hold: 0,
  exclude: [],
  require: [],
  enabled: true,
  priority: 50,
  minAffinity: 0,
  minTrust: 0,
  conditions: [],
});
const next = (name: string, taken: string[]) =>
  taken.includes(name) ? another(name, taken, 60) : name;
const note = (d: Full, e: Lore) =>
  !e.enabled
    ? "꺼 둠"
    : conditionText(d, e.conditions) || e.keywords.join(", ") || "트리거 없음";
const levels: [number, string][] = [
  [80, "높음"],
  [50, "보통"],
  [20, "낮음"],
];
function More({ e, set }: { e: Lore; set: (patch: Partial<Lore>) => void }) {
  return (
    <>
      <div className="flex gap-3">
        <Select
          label="불러온 뒤 유지"
          value={e.hold}
          onChange={(v) => set({ hold: Number(v) })}
          options={[0, 1, 2, 3, 4, 5].map((n) => [
            n,
            n ? n + "턴" : "이번 대답만",
          ])}
        />
        <Select
          label="우선순위"
          value={e.priority}
          onChange={(v) => set({ priority: Number(v) })}
          options={
            levels.some(([n]) => n === e.priority)
              ? levels
              : [[e.priority, String(e.priority)], ...levels]
          }
        />
      </div>
      <details className="rounded-xl border border-[#E4E4E7] px-4">
        <summary className="flex h-11 items-center font-bold">
          함께 나와야 할 말과 빼야 할 말
        </summary>
        <div className="flex flex-col gap-4 pb-4">
          <Words
            label="이 말도 모두 나와야 불러와요"
            values={e.require}
            onChange={(require) => set({ require })}
          />
          <Words
            label="이 말이 나오면 불러오지 않아요"
            values={e.exclude}
            onChange={(exclude) => set({ exclude })}
          />
        </div>
      </details>
      <Switch
        label="사용"
        note="꺼 두면 지우지 않고 잠시 멈출 수 있어요"
        on={e.enabled}
        onChange={(enabled) => set({ enabled })}
      />
    </>
  );
}
export function Lorebook() {
  const { d, change, item, select } = useEditor();
  const [query, setQuery] = useState("");
  const i = Math.min(item, d.lorebook.length - 1);
  const e = d.lorebook[i];
  const set = (patch: Partial<Lore>) =>
    change((d) => void Object.assign(d.lorebook[i], patch));
  const add = () => {
    setQuery("");
    change(
      (d) =>
        void d.lorebook.push(
          blank(
            next(
              "새 키워드",
              d.lorebook.map((e) => e.key),
            ),
          ),
        ),
    );
    select(d.lorebook.length);
  };
  if (!e)
    return (
      <Empty
        title="로어북을 만들어 보세요"
        note="인물, 장소, 물건의 설명을 적어 두면 대화에 나올 때만 AI가 읽어요. 모두 50개까지 만들 수 있어요."
        action="새 키워드"
        onAdd={add}
      />
    );
  const find = query.trim();
  return (
    <>
      <Column
        title="로어북"
        total={d.lorebook.length}
        max={50}
        selected={i}
        onSelect={select}
        onAdd={add}
        addLabel="새 키워드"
        onMove={
          find
            ? undefined
            : (a, b) => {
                change((d) => void (d.lorebook = moved(d.lorebook, a, b)));
                select(b);
              }
        }
        before={
          <label className="mb-1.5 flex h-9 shrink-0 items-center gap-2 rounded-[10px] border border-[#E4E4E7] bg-white px-2.5 text-[#71717A] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#C42C6B]">
            <Icon name="search" size={15} />
            <input
              aria-label="로어북 찾기"
              placeholder="찾기"
              className="min-w-0 flex-1 text-[13px] text-[#18181B] outline-none!"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        }
        items={d.lorebook
          .map((e, index) => ({
            e,
            key: String(index),
            index,
            title: e.key || "이름 없음",
            note: note(d, e),
          }))
          .filter(
            ({ e }) =>
              !find ||
              [e.key, ...e.keywords, e.content].some((s) => s.includes(find)),
          )}
      />
      <Main key={i}>
        <Head
          title={e.key || "새 키워드"}
          note="호출 트리거가 대화에 나올 때만 AI가 읽어요."
        >
          <Button
            disabled={d.lorebook.length >= 50}
            onClick={() => {
              change(
                (d) =>
                  void d.lorebook.splice(i + 1, 0, {
                    ...structuredClone(d.lorebook[i]),
                    key: another(
                      e.key || "키워드",
                      d.lorebook.map((e) => e.key),
                      60,
                    ),
                  }),
              );
              select(i + 1);
            }}
          >
            복제
          </Button>
          <Button
            icon="trash"
            onClick={() => {
              change(
                (d) => void d.lorebook.splice(i, 1),
                "키워드를 삭제했어요.",
              );
              select(Math.max(0, i - 1));
            }}
          >
            삭제
          </Button>
        </Head>
        <Input
          label="키워드 이름"
          required
          max={60}
          value={e.key}
          onChange={(key) => set({ key })}
        />
        <Words
          label="호출 트리거"
          required
          values={e.keywords}
          onChange={(keywords) => set({ keywords })}
        />
        <Area
          label="키워드 설명"
          required
          hidden
          max={500}
          rows={6}
          value={e.content}
          onChange={(content) => set({ content })}
        />
        <Conditions
          value={e.conditions}
          onChange={(conditions) => set({ conditions })}
        />
        <More e={e} set={set} />
        <p className="text-[13px] text-[#71717A]">
          한 번에 3개까지, 우선순위가 높은 것부터 AI에게 전달돼요.
        </p>
      </Main>
    </>
  );
}
export function Events() {
  const { d, change, item, select, go, setLaunch } = useEditor();
  const i = Math.min(item, d.events.length - 1);
  const e = d.events[i];
  const set = (patch: Partial<Full["events"][number]>) =>
    change((d) => void Object.assign(d.events[i], patch));
  const add = () => {
    change(
      (d) =>
        void d.events.push({
          ...blank(
            next(
              "새 이벤트",
              d.events.map((e) => e.key),
            ),
          ),
          effects: [],
        }),
    );
    select(d.events.length);
  };
  if (!e)
    return (
      <Empty
        title="이벤트를 만들어 보세요"
        note="트리거가 나오고 상태값 조건이 맞으면 적어 둔 대로 이야기가 흘러가요. 모두 50개까지 만들 수 있어요."
        action="이벤트 추가"
        onAdd={add}
      />
    );
  // Start from values that meet every condition of this event.
  const play = () => {
    const values: Record<string, number> = {};
    for (const s of slots(d.stats, d.cast)) {
      const all = e.conditions.filter((c) => c.stat === s.id);
      if (!all.length) continue;
      const low = Math.max(
        s.min ?? -1000000,
        ...all.filter((c) => c.op === "gte").map((c) => c.value),
      );
      const high = Math.min(
        s.max ?? 1000000,
        ...all.filter((c) => c.op === "lte").map((c) => c.value),
      );
      const start = Number(s.start) || 0;
      values[s.id] = Math.min(high, Math.max(low, start));
    }
    setLaunch({ text: [e.keywords[0], ...e.require].join(" "), values });
    go("prologue");
  };
  return (
    <>
      <Column
        title="이벤트"
        total={d.events.length}
        max={50}
        selected={i}
        onSelect={select}
        onAdd={add}
        addLabel="이벤트 추가"
        onMove={(a, b) => {
          change((d) => void (d.events = moved(d.events, a, b)));
          select(b);
        }}
        items={d.events.map((e, index) => ({
          key: String(index),
          index,
          title: e.key || "이름 없음",
          note: note(d, e),
        }))}
      />
      <Main key={i}>
        <Head
          title={e.key || "새 이벤트"}
          note="트리거가 나오고 상태값 조건이 맞으면 시작돼요."
        >
          <Button
            icon="play"
            disabled={!e.keywords.length || !d.starts.length}
            title={
              !d.starts.length
                ? "프롤로그를 먼저 만들어 주세요"
                : !e.keywords.length
                  ? "트리거를 먼저 넣어 주세요"
                  : undefined
            }
            onClick={play}
          >
            이 이벤트부터 플레이
          </Button>
          <Button
            icon="trash"
            onClick={() => {
              change((d) => void d.events.splice(i, 1), "이벤트를 삭제했어요.");
              select(Math.max(0, i - 1));
            }}
          >
            삭제
          </Button>
        </Head>
        <Input
          label="이름"
          required
          max={60}
          value={e.key}
          onChange={(key) => set({ key })}
        />
        <Words
          label="트리거"
          required
          values={e.keywords}
          onChange={(keywords) => set({ keywords })}
        />
        <Conditions
          value={e.conditions}
          onChange={(conditions) => set({ conditions })}
        />
        <Area
          label="진행 가이드"
          required
          hidden
          max={3000}
          rows={8}
          placeholder="무슨 일이 일어나고 어떻게 흘러가는지 적어요."
          value={e.content}
          onChange={(content) => set({ content })}
        />
        <Effects value={e.effects} onChange={(effects) => set({ effects })} />
        <More e={e} set={set} />
      </Main>
    </>
  );
}
