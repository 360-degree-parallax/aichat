"use client";
import { autonomy, type modes } from "../../../lib/autonomy";
import { combat, foe as foeSchema, type Foe } from "../../../lib/combat";
import { outlook, type World } from "../../../lib/gameEdit";
import {
  Area,
  Button,
  Chip,
  Choice,
  Files,
  Head,
  NumberInput,
  Pic,
  Select,
  Square,
  Switch,
} from "../ui";
import { useEditor } from "./editor";
import { FramingButton } from "./framing";
import { another, Column, Main } from "./parts";
import { Pattern, Skills, States } from "./skills";
import {
  Begin,
  elementOptions,
  Group,
  Name,
  Numbers,
  Rows,
  Toggles,
  useWorld,
  Wrong,
} from "./rules";

// Pages in front of the foes.
const front = 3;
type Combat = NonNullable<World["combat"]>;
const bodies: [
  keyof Pick<Foe, "hp" | "attack" | "defense" | "speed">,
  string,
  number?,
][] = [
  ["hp", "체력", 1],
  ["attack", "공격력"],
  ["defense", "방어력"],
  ["speed", "속도"],
];
const grounds: [number, string][] = [
  [10, "드물게"],
  [20, "가끔"],
  [40, "자주"],
];
const signed = (n: number, list: [number, string][]): [number, string][] =>
  list.some(([x]) => x === n) ? list : [[n, n + "%"], ...list];
const names = (w: World) => w.actors.filter((a) => !a.hidden).map((a) => a.id);
function Base({
  w,
  edit,
}: {
  w: World;
  edit: (fn: (c: Combat, w: World) => void) => void;
}) {
  const c = w.combat!;
  const policy = w.autonomy?.find((a) => a.feature === "전투");
  const mode = policy?.mode ?? "작가 지정";
  const set = (patch: Partial<NonNullable<typeof policy>>) =>
    edit((_, w) => {
      w.autonomy = [
        ...(w.autonomy ?? []).filter((a) => a.feature !== "전투"),
        {
          ...(policy ?? autonomy.parse([{ feature: "전투", mode }])[0]),
          ...patch,
        },
      ];
    });
  const people = names(w);
  const free = people.filter(
    (n) => n !== c.controller && !c.allies.some((a) => a.id === n),
  );
  return (
    <>
      <Group
        title="싸우는 사람"
        note="독자가 전투에서 움직이는 인물이에요. 같은 장소에 있을 때만 전투가 시작돼요."
      >
        <Select
          label="인물"
          value={c.controller ?? ""}
          onChange={(v) =>
            edit((c) => {
              c.allies = c.allies.filter((a) => a.id !== v);
              if (v) c.controller = v;
              else delete c.controller;
            })
          }
          options={[
            ["", "주인공 본인"],
            ...people.map((n): [string, string] => [n, n]),
          ]}
        />
        <Numbers
          fields={[
            ...bodies,
            ["mp", "MP"],
            ...(c.tactics ? [["mind", "정신력"] as ["mind", string]] : []),
          ]}
          value={c.player}
          onChange={(k, n) => edit((c) => void (c.player[k] = n))}
        />
        <p className="text-[13px] text-[#71717A]">
          {c.tactics
            ? "피해는 공격력에서 상대 방어력을 뺀 값에서 10% 안팎으로 달라져요. 속도가 두 배인 쪽은 한 턴에 두 번, 절반인 쪽은 두 턴에 한 번 움직여요."
            : "한 번 때릴 때 피해는 공격력에서 상대 방어력을 뺀 값이에요. 속도가 높은 쪽이 먼저 움직여요."}
        </p>
      </Group>
      <Group title="전투 방식">
        <Switch
          label="기술과 상태 이상이 있는 턴제 전투"
          note="속도에 따라 차례가 돌아오고, 기술, 상태 이상, 적의 행동 패턴, 치명타를 써요. 새로 시작하는 대화부터 적용돼요."
          on={!!c.tactics}
          onChange={(on) => edit((c) => void (c.tactics = on))}
        />
        {c.tactics && (
          <div className="sm:max-w-[260px]">
            <NumberInput
              label="치명타 확률 (%), 피해 2배"
              value={c.critical ?? 4}
              onChange={(n) =>
                edit(
                  (c) => void (c.critical = Math.max(0, Math.min(100, n ?? 0))),
                )
              }
            />
          </div>
        )}
      </Group>
      <Group title="적이 나오는 방식">
        <Choice<(typeof modes)[number]>
          label="적이 나오는 방식"
          value={mode}
          onChange={(mode) => set({ mode })}
          options={[
            [
              "작가 지정",
              "정해 둔 행동에서만",
              "적마다 고른 행동을 하면 나와요",
            ],
            [
              "유저 주도",
              "독자가 싸움을 걸 때도",
              "대화로 공격하면 알맞은 적이 나와요",
            ],
            [
              "AI 자율",
              "AI가 먼저 꺼내기도",
              "위험한 기척을 보이고 독자가 받아들이면 시작해요",
            ],
          ]}
        />
        {mode === "AI 자율" && (
          <div className="flex gap-3">
            <Select
              label="AI가 꺼내는 빈도"
              value={policy!.chance}
              onChange={(v) => set({ chance: Number(v) })}
              options={signed(policy!.chance, grounds)}
            />
            <Select
              label="다음 사건까지 쉬는 대화"
              value={policy!.cooldown}
              onChange={(v) => set({ cooldown: Number(v) })}
              options={[...new Set([policy!.cooldown, 2, 4, 8, 12])]
                .sort((a, b) => a - b)
                .map((n) => [n, n + "번"])}
            />
          </div>
        )}
        {mode !== "작가 지정" && (
          <>
            <Switch
              label="등록한 적만 나오기"
              note="끄면 목록에 없는 적도 AI가 이야기에 맞춰 지어내요"
              on={!!c.foesOnly}
              onChange={(on) => edit((c) => void (c.foesOnly = on))}
            />
            {!c.foesOnly && (
              <Select
                label="AI가 지어낸 적의 세기"
                value={policy!.difficulty}
                onChange={(v) => set({ difficulty: v as "보통" })}
                options={[
                  ["쉬움", "쉬움"],
                  ["보통", "보통"],
                  ["어려움", "어려움"],
                ]}
              />
            )}
          </>
        )}
      </Group>
      <Group title="레벨 성장">
        <Switch
          label="조작 인물은 입력한 능력치로 시작해요. 레벨이 오를 때부터 능력치가 더해져요"
          on={!!c.leveling}
          onChange={(on) =>
            edit((c) => {
              if (on)
                c.leveling = combat.parse({
                  player: c.player,
                  leveling: {},
                }).leveling;
              else delete c.leveling;
            })
          }
        />
        {c.leveling && (
          <Numbers
            fields={[
              ["startLevel", "시작 레벨", 1, c.leveling.cap],
              ["xpPerLevel", "레벨당 경험치", 1],
              [
                "cap",
                "최고 레벨",
                Math.max(2, c.leveling.startLevel ?? 1),
                100,
              ],
              ["hp", "레벨마다 체력 +"],
              ["attack", "공격력 +"],
              ["defense", "방어력 +"],
            ]}
            value={{ ...c.leveling, startLevel: c.leveling.startLevel ?? 1 }}
            onChange={(k, n) => edit((c) => void (c.leveling![k] = n))}
          />
        )}
      </Group>
      <Group
        title="함께 싸우는 동료"
        note="같은 장소에 있으면 세 명까지 알아서 싸워요."
      >
        <Rows
          title="동료"
          add="동료 추가"
          max={8}
          list={c.allies}
          onAdd={
            free.length
              ? () =>
                  edit((c) => {
                    c.formation = "파티";
                    c.allies.push({
                      ...structuredClone(c.player),
                      id: free[0],
                      autoJoin: true,
                    });
                  })
              : undefined
          }
        >
          {(a, i) => (
            <>
              <Select
                bare
                className="min-w-[140px] flex-1"
                label={i + 1 + "번째 동료"}
                value={a.id}
                onChange={(v) => edit((c) => void (c.allies[i].id = v))}
                options={[a.id, ...free].map((n) => [n, n])}
              />
              {bodies.slice(0, 3).map(([k, label, min = 0]) => (
                <label
                  key={k}
                  className="flex items-center gap-1.5 text-[13px] text-[#71717A]"
                >
                  {label}
                  <NumberInput
                    bare
                    label={a.id + " " + label}
                    value={a[k]}
                    onChange={(n) =>
                      edit(
                        (c) => void (c.allies[i][k] = Math.max(min, n ?? min)),
                      )
                    }
                  />
                </label>
              ))}
              <Square
                icon="x"
                bare
                label={a.id + " 빼기"}
                size={36}
                onClick={() => edit((c) => void c.allies.splice(i, 1))}
              />
            </>
          )}
        </Rows>
      </Group>
    </>
  );
}
function One({
  w,
  f,
  set,
}: {
  w: World;
  f: Foe;
  set: (fn: (f: Foe) => void) => void;
}) {
  const { d, go, upload } = useEditor();
  const shots = [
    ...d.media.items.map((m) => [m.assetId, m.name] as [string, string]),
    ...d.backgrounds.flatMap((b) =>
      b.assetId ? [[b.assetId, "배경 · " + b.name] as [string, string]] : [],
    ),
  ];
  const c = w.combat!;
  const view = outlook(c.player, f);
  const items = w.inventory?.items.map((i) => i.id) ?? [];
  const spare = items.filter((i) => !f.drops.some((x) => x.item === i));
  const talk =
    (w.autonomy?.find((a) => a.feature === "전투")?.mode ?? "작가 지정") !==
    "작가 지정";
  const commands = [
    ...new Set(
      w.rules.flatMap((r) => (r.command && !r.challenge ? [r.command] : [])),
    ),
  ];
  return (
    <>
      <Group title="어떤 적인가요">
        <div className="flex gap-3">
          <Name
            label="이름"
            value={f.id}
            max={20}
            plain
            taken={[
              ...w.actors.map((a) => a.id),
              ...(c.foes ?? []).map((x) => x.id),
            ]}
            onChange={(name) => set((f) => void (f.id = name))}
          />
          <Select
            className="max-w-[130px]"
            label="한 번에"
            value={f.count}
            onChange={(v) => set((f) => void (f.count = Number(v)))}
            options={[1, 2, 3, 4].map((n) => [n, n + "마리"])}
          />
        </div>
        <Area
          label="생김새와 행동"
          hidden
          max={200}
          rows={3}
          placeholder="예: 꼬리가 셋 달린 쥐. 물웅덩이에 숨어 있다가 발목을 노린다."
          value={f.about ?? ""}
          onChange={(v) => set((f) => void (f.about = v))}
        />
        <div className="flex items-center gap-3.5">
          <Files
            label={f.id + " 그림 넣기"}
            className="h-[96px] w-[74px] shrink-0 overflow-hidden rounded-xl"
            onFiles={async ([file]) => {
              const id = await upload(file, "media", f.id);
              if (id) set((f) => void (f.assetId = id));
            }}
          >
            <Pic id={f.assetId} alt="" className="h-full w-full" />
          </Files>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Select
              label="전투 화면 그림"
              value={f.assetId ?? ""}
              onChange={(v) =>
                set((f) => {
                  if (v) f.assetId = v;
                  else delete f.assetId;
                })
              }
              options={[
                ["", "싸우는 장소의 배경"],
                ...(f.assetId && !shots.some(([id]) => id === f.assetId)
                  ? [[f.assetId, "올린 그림"] as [string, string]]
                  : []),
                ...shots,
              ]}
            />
            <p className="text-[13px] text-[#71717A]">
              왼쪽 칸을 눌러 새로 올리거나, 넣어 둔 그림에서 고를 수 있어요.
            </p>
            {f.assetId && (
              <div>
                <FramingButton
                  id={f.assetId}
                  role="foe"
                  title={f.id + " 위치"}
                />
              </div>
            )}
          </div>
        </div>
        <Switch
          label="보스"
          note="도망칠 수 없고, 한 번 이기면 다시 나오지 않아요"
          on={!!f.boss}
          onChange={(on) =>
            set((f) => {
              f.boss = on;
              f.escape = on ? 0 : 70;
              f.once = on;
            })
          }
        />
      </Group>
      <Group title="얼마나 센가요">
        <Numbers
          fields={[
            ...bodies,
            ...(c.tactics
              ? ([
                  ["mp", "MP"],
                  ["mind", "정신력"],
                ] as ["mp" | "mind", string][])
              : []),
          ]}
          value={f}
          onChange={(k, n) => set((f) => void (f[k] = n))}
        />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[#F8F8FA] px-4 py-2.5 text-[13px]">
          <b>{view.level}</b>
          <span className="text-[#71717A]">
            {c.controller ?? "주인공"} 레벨 {c.leveling?.startLevel ?? 1} 기준,
            공격만 하면 약 {view.turns}턴 동안 체력 {c.player.hp} 중 {view.hurt}
            을 잃어요.
          </span>
        </div>
        <div className="flex gap-3">
          <Select
            label="약한 속성"
            value={f.weak ?? ""}
            onChange={(v) =>
              set((f) => {
                if (v) f.weak = v;
                else delete f.weak;
              })
            }
            options={elementOptions(f.weak)}
          />
          <Select
            label="잘 버티는 속성"
            value={f.resist ?? ""}
            onChange={(v) =>
              set((f) => {
                if (v) f.resist = v;
                else delete f.resist;
              })
            }
            options={elementOptions(f.resist)}
          />
        </div>
        {/* The pattern below takes its place under the fuller rules. */}
        {(!c.tactics || f.skill) && (
          <Switch
            label="특수 공격"
            note="정한 횟수만큼 더 센 공격을 먼저 써요"
            on={!!f.skill}
            onChange={(on) =>
              set((f) => {
                if (on) {
                  f.skill = { power: 5, mana: 1 };
                  f.mp = 2;
                } else {
                  delete f.skill;
                  f.mp = 0;
                }
              })
            }
          />
        )}
        {f.skill && (
          <div className="flex flex-wrap gap-3">
            <NumberInput
              label="공격력에 더하는 값"
              value={f.skill.power}
              onChange={(n) =>
                set((f) => void (f.skill!.power = Math.max(0, n ?? 0)))
              }
            />
            <NumberInput
              label="쓰는 횟수"
              value={Math.floor(f.mp / Math.max(1, f.skill.mana))}
              onChange={(n) =>
                set(
                  (f) =>
                    void (f.mp =
                      Math.max(1, n ?? 1) * Math.max(1, f.skill!.mana)),
                )
              }
            />
            <Select
              label="함께 거는 상태"
              value={f.skill.status ?? ""}
              onChange={(v) =>
                set((f) => {
                  if (v) f.skill!.status = v as "poison";
                  else delete f.skill!.status;
                })
              }
              options={[
                ["", "없음"],
                ["poison", "중독"],
                ["stun", "기절"],
              ]}
            />
          </div>
        )}
      </Group>
      {c.tactics && <Pattern c={c} f={f} set={set} />}
      <Group title="언제 어디서 나오나요">
        <Select
          label="부르는 행동"
          value={f.action ?? ""}
          onChange={(v) =>
            set((f) => {
              if (v) f.action = v;
              else delete f.action;
            })
          }
          options={[
            ["", "정하지 않음"],
            ...commands.map((x): [string, string] => [x, x]),
          ]}
        />
        {!f.action && (
          <p
            className={
              "text-[13px] " +
              (talk ? "text-[#71717A]" : "font-semibold text-[#9D1F54]")
            }
          >
            {talk
              ? "대화 중에 AI가 상황을 보고 이 적을 꺼내요."
              : "지금은 나오지 않아요. 행동을 고르거나, 기본 설정에서 적이 나오는 방식을 바꿔 주세요."}
          </p>
        )}
        <Toggles
          label="나오는 장소"
          note={f.places.length ? undefined : "고르지 않으면 어디서나 나와요"}
          options={w.places}
          value={f.places}
          onChange={(places) => set((f) => void (f.places = places))}
        />
        <div className="flex flex-wrap gap-3">
          <NumberInput
            label="며칠째부터"
            value={f.fromDay}
            onChange={(n) => set((f) => void (f.fromDay = Math.max(1, n ?? 1)))}
          />
          <NumberInput
            label="며칠째까지"
            placeholder="끝까지"
            value={f.toDay ?? null}
            onChange={(n) =>
              set((f) => {
                if (n) f.toDay = n;
                else delete f.toDay;
              })
            }
          />
          {f.action && (
            <NumberInput
              label="나올 확률 (%)"
              value={f.chance}
              onChange={(n) =>
                set((f) => void (f.chance = Math.max(0, Math.min(100, n ?? 0))))
              }
            />
          )}
          <NumberInput
            label="도망 성공률 (%)"
            value={f.escape}
            onChange={(n) =>
              set((f) => void (f.escape = Math.max(0, Math.min(100, n ?? 0))))
            }
          />
        </div>
        <Switch
          label="한 번 이기면 다시 나오지 않기"
          on={!!f.once}
          onChange={(on) => set((f) => void (f.once = on))}
        />
      </Group>
      <Group title="이기면 얻는 것">
        <div className="flex gap-3">
          <NumberInput
            label={c.leveling ? "경험치" : "경험치 (레벨 성장이 꺼져 있어요)"}
            value={f.xp}
            onChange={(n) => set((f) => void (f.xp = Math.max(0, n ?? 0)))}
          />
          <NumberInput
            label={w.inventory?.currency ?? "골드"}
            value={f.gold}
            onChange={(n) => set((f) => void (f.gold = Math.max(0, n ?? 0)))}
          />
        </div>
        {items.length ? (
          <Rows
            title="떨어뜨리는 물건"
            add="물건 추가"
            max={5}
            list={f.drops}
            onAdd={
              spare.length
                ? () =>
                    set(
                      (f) =>
                        void f.drops.push({
                          item: spare[0],
                          count: 1,
                          chance: 30,
                        }),
                    )
                : undefined
            }
          >
            {(x, i) => (
              <>
                <Select
                  bare
                  className="min-w-[140px] flex-1"
                  label={i + 1 + "번째 물건"}
                  value={x.item}
                  onChange={(v) => set((f) => void (f.drops[i].item = v))}
                  options={[x.item, ...spare].map((n) => [n, n])}
                />
                <NumberInput
                  bare
                  label="개수"
                  value={x.count}
                  onChange={(n) =>
                    set(
                      (f) =>
                        void (f.drops[i].count = Math.max(
                          1,
                          Math.min(99, n ?? 1),
                        )),
                    )
                  }
                />
                <span className="text-[13px] text-[#71717A]">개</span>
                <NumberInput
                  bare
                  label="확률"
                  value={x.chance}
                  onChange={(n) =>
                    set(
                      (f) =>
                        void (f.drops[i].chance = Math.max(
                          0,
                          Math.min(100, n ?? 0),
                        )),
                    )
                  }
                />
                <span className="text-[13px] text-[#71717A]">%</span>
                <Square
                  icon="x"
                  bare
                  label={x.item + " 빼기"}
                  size={36}
                  onClick={() => set((f) => void f.drops.splice(i, 1))}
                />
              </>
            )}
          </Rows>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F8F8FA] px-4 py-2.5">
            <span className="text-[13px] text-[#71717A]">
              아이템을 만들면 적이 떨어뜨리게 할 수 있어요.
            </span>
            <Button small icon="plus" onClick={() => go("items")}>
              아이템 만들기
            </Button>
          </div>
        )}
      </Group>
    </>
  );
}
export function Battle() {
  const { item, select } = useEditor();
  const { w, wrong, edit, ready } = useWorld();
  if (!ready || !w?.combat)
    return (
      <Begin
        title="전투를 만들어 보세요"
        note="싸우는 인물의 능력치와 나올 적을 정하면, 체력과 승패는 정해진 규칙대로 계산되고 AI는 그 장면을 써요."
        action="전투 만들기"
        onAdd={() =>
          edit((w) => {
            w.combat = combat.parse({
              player: { hp: 30, attack: 8, defense: 2 },
              leveling: {},
              foes: [],
              tactics: true,
            });
            w.autonomy ??= [];
          })
        }
      />
    );
  const foes = w.combat.foes ?? [];
  const at = Math.min(item, foes.length + front - 1);
  const f = foes[at - front];
  const arts = w.combat.skills?.length ?? 0,
    ills = w.combat.states?.length ?? 0;
  const change = (fn: (c: Combat, w: World) => void, undo?: string) =>
    edit((w) => fn(w.combat!, w), undo);
  const add = (copy?: Foe) => {
    const taken = [...foes.map((x) => x.id), ...w.actors.map((a) => a.id)];
    const name = copy?.id ?? "새 적";
    edit((w) => {
      w.combat!.foes = [
        ...foes,
        {
          ...(copy ?? foeSchema.parse({ id: name, hp: 20, attack: 6 })),
          id: taken.includes(name) ? another(name, taken, 20) : name,
        },
      ];
    });
    select(foes.length + front);
  };
  return (
    <>
      <Column
        title="적"
        total={foes.length}
        max={50}
        selected={at}
        onSelect={select}
        onAdd={() => add()}
        addLabel="새 적"
        items={[
          {
            key: "base",
            index: 0,
            title: "기본 설정",
            note: (w.combat.controller ?? "주인공") + " · 나오는 방식",
          },
          ...(w.combat.tactics
            ? [
                {
                  key: "skills",
                  index: 1,
                  title: "기술",
                  note: arts ? arts + "개" : "아직 없어요",
                },
                {
                  key: "states",
                  index: 2,
                  title: "상태 이상",
                  note: "기본 2개" + (ills ? " + " + ills + "개" : ""),
                },
              ]
            : []),
          ...foes.map((x, i) => ({
            key: x.id + i,
            index: i + front,
            title: x.id,
            note: "체력 " + x.hp + " · 공격 " + x.attack,
            tag: x.boss ? <Chip tone="pink">보스</Chip> : undefined,
          })),
        ]}
      />
      {w.combat.tactics && at === 1 ? (
        <Skills w={w} edit={change} />
      ) : w.combat.tactics && at === 2 ? (
        <States w={w} edit={change} />
      ) : (
        <Main>
          <Head
            title={f ? f.id : "전투"}
            note={
              f
                ? undefined
                : "피해와 승패는 정해진 규칙대로 계산하고, AI는 결과에 맞춰 장면만 써요."
            }
          >
            {f && (
              <>
                <Button
                  icon="copy"
                  disabled={foes.length >= 50}
                  onClick={() => add(f)}
                >
                  복제
                </Button>
                <Button
                  icon="trash"
                  onClick={() => {
                    edit(
                      (w) => void w.combat!.foes!.splice(at - front, 1),
                      "‘" + f.id + "’ 삭제",
                    );
                    select(at > front ? at - 1 : 0);
                  }}
                >
                  삭제
                </Button>
              </>
            )}
          </Head>
          <Wrong on={wrong} />
          {f ? (
            <One
              key={at}
              w={w}
              f={f}
              set={(fn) => edit((w) => fn(w.combat!.foes![at - front]))}
            />
          ) : (
            <Base w={w} edit={change} />
          )}
        </Main>
      )}
    </>
  );
}
