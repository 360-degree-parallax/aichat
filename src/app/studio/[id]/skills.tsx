"use client";
import type { World } from "../../../lib/gameEdit";
import { dropArt, renameArt } from "../../../lib/gameEdit";
import {
  deed,
  deeds,
  plain,
  presets,
  scopes,
  skill,
  state,
  type Deed,
  type Skill,
  type State,
} from "../../../lib/tactics";
import type { Foe } from "../../../lib/combat";
import { Area, Button, Head, NumberInput, Select, Square, Switch } from "../ui";
import { another, Main } from "./parts";
import { elementOptions, Group, Name, Numbers, Rows, Toggles } from "./rules";

type Combat = NonNullable<World["combat"]>;
type Edit = (fn: (c: Combat, w: World) => void, undo?: string) => void;
const felt = (c: Combat) => [
  ...Object.keys(plain),
  ...(c.states ?? []).map((s) => s.id),
];
const reach: Record<Skill["scope"], string> = {
  one: "적 하나",
  all: "적 전체",
  self: "자신",
  ally: "아군 하나",
  party: "아군 전체",
};
const clamp = (n: number | null, low: number, high: number) =>
  Math.round(Math.max(low, Math.min(high, n ?? low)));

export function Skills({ w, edit }: { w: World; edit: Edit }) {
  const c = w.combat!;
  const list = c.skills ?? [];
  const taken = [
    ...list.map((s) => s.id),
    ...w.rules.flatMap((r) => (r.command ? [r.command] : [])),
    "공격",
    "방어",
    "도주",
    "항복",
  ];
  const people = w.actors.filter((a) => !a.hidden).map((a) => a.id);
  return (
    <Main>
      <Head
        title="기술"
        note="싸우는 인물, 동료, 적이 함께 쓰는 목록이에요. 여기서 만든 기술을 적의 행동 패턴에 넣을 수 있어요."
      >
        <Button
          icon="plus"
          disabled={list.length >= 40}
          onClick={() =>
            edit((c) => {
              c.skills = [
                ...(c.skills ?? []),
                skill.parse({
                  id: taken.includes("새 기술")
                    ? another("새 기술", taken, 20)
                    : "새 기술",
                  mana: 5,
                  power: 10,
                }),
              ];
            })
          }
        >
          기술 추가
        </Button>
      </Head>
      {!list.length && (
        <p className="text-[14px] text-[#71717A]">
          아직 기술이 없어요. 기술을 만들면 전투에 기술 메뉴가 생겨요.
        </p>
      )}
      {list.map((s, i) => {
        const set = (fn: (s: Skill) => void) => edit((c) => fn(c.skills![i]));
        return (
          <Group key={i} title={s.id}>
            <div className="flex items-end gap-3">
              <Name
                label="이름"
                value={s.id}
                max={20}
                plain
                taken={taken}
                onChange={(name) => edit((c) => renameArt(c, s.id, name))}
              />
              <Square
                icon="trash"
                label={s.id + " 지우기"}
                onClick={() =>
                  edit((c) => dropArt(c, s.id), "‘" + s.id + "’ 삭제")
                }
              />
            </div>
            <Area
              label="어떤 기술인가요"
              hidden
              max={120}
              rows={2}
              placeholder="예: 낙인의 힘을 칼날에 실어 벤다."
              value={s.about ?? ""}
              onChange={(v) => set((s) => void (s.about = v))}
            />
            <div className="flex flex-wrap gap-3">
              <Select
                label="하는 일"
                value={s.effect}
                onChange={(v) =>
                  set((s) => void (s.effect = v as Skill["effect"]))
                }
                options={[
                  ["damage", "피해 주기"],
                  ["heal", "체력 회복"],
                  ["none", "상태만 바꾸기"],
                ]}
              />
              <Select
                label="대상"
                value={s.scope}
                onChange={(v) =>
                  set((s) => void (s.scope = v as Skill["scope"]))
                }
                options={scopes.map((x) => [x, reach[x]])}
              />
              <Select
                label="기준이 되는 힘"
                value={s.base}
                onChange={(v) => set((s) => void (s.base = v as Skill["base"]))}
                options={[
                  ["attack", "공격력 (물리)"],
                  ["mind", "정신력 (마법)"],
                ]}
              />
              <Select
                label="속성"
                value={s.element ?? ""}
                onChange={(v) =>
                  set((s) => {
                    if (v) s.element = v;
                    else delete s.element;
                  })
                }
                options={elementOptions(s.element)}
              />
            </div>
            <Numbers
              fields={[
                ["power", s.effect === "heal" ? "회복량" : "더하는 위력"],
                ["mana", "쓰는 MP"],
                ["hit", "명중률 (%)", 0, 100],
                ["level", "배우는 레벨", 1, 100],
              ]}
              value={s}
              onChange={(k, n) => set((s) => void (s[k] = n))}
            />
            {s.effect === "damage" && (
              <Switch
                label="흡수"
                note="준 피해의 절반만큼 체력을 회복해요"
                on={!!s.drain}
                onChange={(on) => set((s) => void (s.drain = on))}
              />
            )}
            <Rows
              title="함께 거는 상태"
              add="상태 추가"
              max={3}
              list={s.states}
              onAdd={() =>
                set((s) => {
                  const free = felt(c).find(
                    (x) => !s.states.some((y) => y.id === x),
                  );
                  if (free) s.states.push({ id: free, chance: 50 });
                })
              }
            >
              {(x, k) => (
                <>
                  <Select
                    bare
                    className="min-w-[140px] flex-1"
                    label={k + 1 + "번째 상태"}
                    value={x.id}
                    onChange={(v) => set((s) => void (s.states[k].id = v))}
                    options={felt(c).map((n) => [n, n])}
                  />
                  <NumberInput
                    bare
                    label="걸릴 확률"
                    value={x.chance}
                    onChange={(n) =>
                      set((s) => void (s.states[k].chance = clamp(n, 0, 100)))
                    }
                  />
                  <span className="text-[13px] text-[#71717A]">%</span>
                  <Square
                    icon="x"
                    bare
                    size={36}
                    label={x.id + " 빼기"}
                    onClick={() => set((s) => void s.states.splice(k, 1))}
                  />
                </>
              )}
            </Rows>
            {["self", "ally", "party"].includes(s.scope) && (
              <Toggles
                label="고쳐 주는 상태"
                options={felt(c)}
                value={s.cures}
                onChange={(v) => set((s) => void (s.cures = v.slice(0, 6)))}
              />
            )}
            <Switch
              label="적만 쓰는 기술"
              note="전투의 기술 메뉴에 나오지 않아요"
              on={!!s.foes}
              onChange={(on) => set((s) => void (s.foes = on))}
            />
            {!s.foes && (
              <Toggles
                label="쓸 수 있는 인물"
                note={
                  s.users.length
                    ? undefined
                    : "고르지 않으면 싸우는 사람이 써요."
                }
                options={people}
                value={s.users}
                onChange={(v) => set((s) => void (s.users = v.slice(0, 8)))}
              />
            )}
          </Group>
        );
      })}
    </Main>
  );
}
const acts: [State["act"], string][] = [
  ["none", "움직일 수 있음"],
  ["stop", "움직이지 못함"],
  ["silence", "기술을 못 씀"],
  ["confuse", "자기편을 때리기도 함"],
];
export function States({ w, edit }: { w: World; edit: Edit }) {
  const c = w.combat!;
  const list = c.states ?? [];
  const taken = felt(c);
  const ready = presets.filter((p) => !taken.includes(p.id));
  const add = (s: State) =>
    edit((c) => void (c.states = [...(c.states ?? []), s]));
  return (
    <Main>
      <Head
        title="상태 이상"
        note="중독(3턴, 턴마다 체력 10%)과 기절(한 번 못 움직임)은 처음부터 있어요."
      >
        <Button
          icon="plus"
          disabled={list.length >= 20}
          onClick={() =>
            add(
              state.parse({
                id: taken.includes("새 상태")
                  ? another("새 상태", taken, 20)
                  : "새 상태",
              }),
            )
          }
        >
          직접 만들기
        </Button>
      </Head>
      {!!ready.length && list.length < 20 && (
        <Group title="자주 쓰는 상태" note="누르면 바로 추가돼요.">
          <div className="flex flex-wrap gap-2">
            {ready.map((p) => (
              <Button
                key={p.id}
                small
                icon="plus"
                onClick={() => add(structuredClone(p))}
              >
                {p.id}
              </Button>
            ))}
          </div>
        </Group>
      )}
      {list.map((s, i) => {
        const set = (fn: (s: State) => void) => edit((c) => fn(c.states![i]));
        return (
          <Group key={i} title={s.id}>
            <div className="flex items-end gap-3">
              <Name
                label="이름"
                value={s.id}
                max={20}
                plain
                taken={taken}
                onChange={(name) => edit((c, w) => renameArt(c, s.id, name, w))}
              />
              <Select
                label="행동"
                value={s.act}
                onChange={(v) => set((s) => void (s.act = v as State["act"]))}
                options={acts}
              />
              <Square
                icon="trash"
                label={s.id + " 지우기"}
                onClick={() =>
                  edit((c, w) => dropArt(c, s.id, w), "‘" + s.id + "’ 삭제")
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {(
                [
                  ["turns", "이어지는 턴", 1, 9],
                  ["hp", "턴마다 체력 (%)", -50, 50],
                  ["attack", "공격력 (%)", 10, 300],
                  ["defense", "방어력 (%)", 10, 300],
                  ["speed", "속도 (%)", 10, 300],
                ] as const
              ).map(([k, label, low, high]) => (
                <NumberInput
                  key={k}
                  label={label}
                  value={s[k]}
                  onChange={(n) =>
                    set((s) => void (s[k] = clamp(n, low, high)))
                  }
                />
              ))}
            </div>
            <Switch
              label="맞으면 풀리기"
              on={!!s.wakes}
              onChange={(on) => set((s) => void (s.wakes = on))}
            />
            <Switch
              label="좋은 상태"
              note="화면에 초록색으로 보여요"
              on={!!s.good}
              onChange={(on) => set((s) => void (s.good = on))}
            />
          </Group>
        );
      })}
    </Main>
  );
}
const does: Record<Deed["do"], string> = {
  attack: "공격",
  double: "연속 공격 (두 번)",
  guard: "방어",
  charge: "힘 모으기 (다음 공격 2배)",
  watch: "지켜보기",
  flee: "달아나기",
  burst: "자폭",
  skill: "기술",
};
// When a foe does what. The turn and its life decide which ones are open, and
// how often each is written decides between them.
export function Pattern({
  c,
  f,
  set,
}: {
  c: Combat;
  f: Foe;
  set: (fn: (f: Foe) => void) => void;
}) {
  const list = f.acts ?? [];
  const options: [string, string][] = [
    ...deeds
      .filter((d) => d !== "skill")
      .map((d): [string, string] => [d, does[d]]),
    ...(c.skills ?? []).map((s): [string, string] => [
      "skill:" + s.id,
      "기술 · " + s.id,
    ]),
  ];
  return (
    <Group
      title="행동 패턴"
      note="조건에 맞는 행동 가운데 잦기가 높은 것을 더 자주 골라요. 하나도 없으면 공격만 해요."
    >
      <Rows
        title="행동"
        add="행동 추가"
        max={8}
        list={list}
        onAdd={() =>
          set(
            (f) =>
              void (f.acts = [
                ...(f.acts ?? []),
                deed.parse({ do: list.length ? "double" : "attack" }),
              ]),
          )
        }
      >
        {(a, i) => {
          const one = (fn: (a: Deed) => void) => set((f) => fn(f.acts![i]));
          const field = (
            label: string,
            value: number | null,
            change: (n: number | null) => void,
            after: string,
          ) => (
            <label className="flex items-center gap-1.5 text-[13px] text-[#71717A]">
              {label}
              <NumberInput
                bare
                label={i + 1 + "번째 행동 " + label}
                value={value}
                placeholder={value === null ? "늘" : undefined}
                onChange={change}
              />
              {after}
            </label>
          );
          return (
            <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-[#F8F8FA] px-3 py-3">
              <Select
                bare
                className="min-w-[180px] flex-1"
                label={i + 1 + "번째 행동"}
                value={a.do === "skill" ? "skill:" + a.skill : a.do}
                onChange={(v) =>
                  one((a) => {
                    const [what, ...id] = v.split(":");
                    a.do = what as Deed["do"];
                    if (id.length) a.skill = id.join(":");
                    else delete a.skill;
                  })
                }
                options={options}
              />
              {field(
                "잦기",
                a.rate,
                (n) => one((a) => void (a.rate = clamp(n, 1, 10))),
                "/ 10",
              )}
              {field(
                "시작",
                a.from,
                (n) => one((a) => void (a.from = clamp(n, 1, 50))),
                "턴부터",
              )}
              {field(
                "간격",
                a.every,
                (n) => one((a) => void (a.every = clamp(n, 1, 20))),
                "턴마다",
              )}
              {field(
                "체력",
                a.below ?? null,
                (n) =>
                  one((a) => {
                    if (n === null) delete a.below;
                    else a.below = clamp(n, 0, 100);
                  }),
                "% 이하",
              )}
              <label className="flex items-center gap-1.5 text-[13px] text-[#71717A]">
                <input
                  type="checkbox"
                  className="accent-[#DC397D]"
                  checked={!!a.once}
                  onChange={(e) => one((a) => void (a.once = e.target.checked))}
                />
                한 번만
              </label>
              <Square
                icon="x"
                bare
                size={36}
                label={i + 1 + "번째 행동 빼기"}
                onClick={() => set((f) => void f.acts!.splice(i, 1))}
              />
            </div>
          );
        }}
      </Rows>
      <Toggles
        label="걸리지 않는 상태"
        options={felt(c)}
        value={f.immune ?? []}
        onChange={(v) => set((f) => void (f.immune = v.slice(0, 12)))}
      />
      <div className="sm:max-w-[260px]">
        <NumberInput
          label="기습할 확률 (%)"
          value={f.surprise ?? 0}
          onChange={(n) => set((f) => void (f.surprise = clamp(n, 0, 100)))}
        />
      </div>
    </Group>
  );
}
