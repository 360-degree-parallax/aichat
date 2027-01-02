"use client";
import {
  addTraining,
  dropLesson,
  dropTraining,
  hoursOf,
  renameTraining,
  setHours,
  slotTitles,
  type World,
} from "../../../lib/gameEdit";
import {
  Button,
  Files,
  Head,
  Input,
  NumberInput,
  Pic,
  Select,
  Square,
} from "../ui";
import { GrowthRules } from "./days";
import { useEditor } from "./editor";
import { another, Column, Effects, Main } from "./parts";
import {
  Begin,
  Group,
  Name,
  Numbers,
  Rows,
  Toggles,
  useWorld,
  Wrong,
} from "./rules";

type Growth = NonNullable<World["growth"]>;
type Lesson = NonNullable<Growth["lessons"]>[number];
type Train = Extract<Growth["activities"][number]["effect"], { kind: "train" }>;
type Edit = (fn: (w: World) => World | void, undo?: string) => void;
const whole = (n: number | null, min: number, max: number) =>
  Math.max(min, Math.min(max, Math.round(n ?? min)));
const people = (w: World) => w.actors.filter((a) => !a.hidden).map((a) => a.id);
const commands = (w: World) => w.rules.flatMap((r) => r.command ?? []);
const put = <O extends object, K extends keyof O>(
  o: O,
  k: K,
  v: O[K] | "" | undefined,
) => {
  if (v === "" || v === undefined) delete o[k];
  else o[k] = v as O[K];
};
// The place every lesson of this teacher leads to.
const placeOf = (w: World, l: Lesson) =>
  w.rules
    .find((r) => r.command && l.commands.includes(r.command))
    ?.moves.find((m) => m.who === "player")?.to ?? "";

function One({
  w,
  l,
  at,
  edit,
}: {
  w: World;
  l: Lesson;
  at: number;
  edit: Edit;
}) {
  const { d, upload } = useEditor();
  const g = w.growth!;
  const s = g.stats.find((s) => s.id === l.stat)!;
  const set = (fn: (l: Lesson, w: World) => void, undo?: string) =>
    edit((w) => fn(w.growth!.lessons![at], w), undo);
  const shots = d.media.items.map((m): [string, string] => [m.assetId, m.name]);
  const titles = slotTitles(w);
  return (
    <>
      <Group title="스승">
        <div className="flex gap-3">
          <Select
            label="가르치는 사람"
            value={l.actor}
            onChange={(v) =>
              set((l, w) => {
                for (const r of w.rules)
                  if (r.command && l.commands.includes(r.command))
                    for (const m of r.moves) if (m.who === l.actor) m.who = v;
                l.actor = v;
              })
            }
            options={people(w).map((x): [string, string] => [x, x])}
          />
          <Name
            label="오르는 능력"
            value={l.stat}
            taken={g.stats.map((s) => s.id)}
            onChange={(name) =>
              edit((w) => {
                const g = w.growth!;
                const was = l.stat;
                for (const x of g.stats) if (x.id === was) x.id = name;
                for (const x of [
                  ...g.lessons!,
                  ...g.traits,
                  ...g.rivals,
                  ...g.unlocks.map((u) => u.ability),
                  ...g.activities.map((a) => a.effect),
                  ...[...w.rules, ...(w.beats ?? [])].flatMap(
                    (r) => r.requiresGrowth?.ability ?? [],
                  ),
                ])
                  if ("stat" in x && x.stat === was) x.stat = name;
              })
            }
          />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <NumberInput
            label="처음 수치"
            value={s.initial}
            onChange={(n) =>
              edit((w) => {
                const x = w.growth!.stats.find((x) => x.id === l.stat)!;
                x.initial = whole(n, 0, x.max ?? 10000);
              })
            }
          />
          <NumberInput
            label="최대 수치"
            value={s.max ?? 100}
            onChange={(n) =>
              edit((w) => {
                const x = w.growth!.stats.find((x) => x.id === l.stat)!;
                x.max = whole(n, Math.max(1, x.initial), 10000);
              })
            }
          />
          <Select
            label="배우는 장소"
            value={placeOf(w, l)}
            onChange={(v) =>
              set((l, w) => {
                for (const r of w.rules)
                  if (r.command && l.commands.includes(r.command))
                    r.moves = [
                      ...r.moves.filter(
                        (m) => m.who !== "player" && m.who !== l.actor,
                      ),
                      ...(v
                        ? [
                            { who: "player", to: v },
                            { who: l.actor, to: v },
                          ]
                        : []),
                    ];
              })
            }
            options={[
              ["", "옮기지 않음"],
              ...w.places.map((x): [string, string] => [x, x]),
            ]}
          />
        </div>
        {titles.length > 0 && (
          <Toggles
            label="배울 수 있는 시간"
            note="시간표의 같은 이름 칸에 모두 들어가요"
            options={titles}
            value={hoursOf(w, l)}
            onChange={(v) => set((l, w) => setHours(w, l, v))}
          />
        )}
      </Group>
      <Group title="그림과 대사">
        <div className="flex items-center gap-4">
          <Files
            label={l.actor + " 훈련 그림 올리기"}
            className="h-[120px] w-[74px] shrink-0 overflow-hidden rounded-xl"
            onFiles={async ([file]) => {
              const id = await upload(file, "media", l.actor + " 훈련");
              if (id) set((l) => void (l.assetId = id));
            }}
          >
            <Pic id={l.assetId} alt="" className="h-full w-full" />
          </Files>
          <Select
            label="그림"
            value={l.assetId ?? ""}
            onChange={(v) => set((l) => put(l, "assetId", v))}
            options={[
              ["", "관계에 쓴 그림"],
              ...(l.assetId && !shots.some(([id]) => id === l.assetId)
                ? [[l.assetId, "올린 그림"] as [string, string]]
                : []),
              ...shots,
            ]}
          />
        </div>
        {(
          [
            ["line", "배우기 전", "예: 말을 타는 것과 태우는 것은 다릅니다."],
            ["praise", "잘됐을 때", "예: 방금은 저라도 그렇게 했을 겁니다."],
            ["regret", "안됐을 때", "예: 오늘은 여기까지 하지요."],
          ] as const
        ).map(([k, label, hint]) => (
          <Input
            key={k}
            label={label}
            max={80}
            placeholder={hint}
            value={l[k] ?? ""}
            onChange={(v) => set((l) => put(l, k, v))}
          />
        ))}
      </Group>
      <Group
        title="배울 것"
        note="독자는 오르는 수치, 성공 확률, 피로를 보고 골라요. 피로가 쌓이면 성공 확률이 내려가고, 하루에 같은 능력을 또 배우면 오르는 수치가 줄어요."
      >
        {l.commands.map((command, i) => {
          const a = g.activities.find((a) => a.command === command)!;
          const e = a.effect as Train;
          const change = (fn: (a: Growth["activities"][number]) => void) =>
            edit((w) =>
              fn(w.growth!.activities.find((a) => a.command === command)!),
            );
          return (
            <div
              key={i}
              className="flex flex-col gap-3 rounded-xl border border-[#E4E4E7] p-3.5"
            >
              <div className="flex items-end gap-2">
                <Name
                  label={i + 1 + "번째 훈련"}
                  value={command}
                  taken={commands(w)}
                  onChange={(name) =>
                    edit((w) => renameTraining(w, command, name))
                  }
                />
                {l.commands.length > 1 && (
                  <Square
                    icon="x"
                    bare
                    label={command + " 빼기"}
                    size={44}
                    onClick={() =>
                      edit(
                        (w) => dropTraining(w, command),
                        "‘" + command + "’ 삭제",
                      )
                    }
                  />
                )}
              </div>
              <Input
                label="한 줄 설명"
                max={60}
                placeholder="예: 근위대를 직접 움직여 본다"
                value={a.about ?? ""}
                onChange={(v) => change((a) => put(a, "about", v))}
              />
              <Numbers
                fields={[
                  ["gain", "오르는 수치", 1],
                  ["chance", "성공 (%)", 0, 100],
                  ["critical", "크게 성공 (%)", 0, 100],
                  ["fatigue", "피로", 0, 100],
                ]}
                value={e}
                onChange={(k, n) =>
                  change((a) => void ((a.effect as Train)[k] = n))
                }
              />
            </div>
          );
        })}
        <Button
          icon="plus"
          disabled={l.commands.length >= 4}
          onClick={() =>
            set((l, w) =>
              addTraining(w, l, another(l.stat + " 훈련", commands(w))),
            )
          }
        >
          훈련 추가
        </Button>
      </Group>
      <Group title="능력이 오르면">
        <Rows
          title="열리는 것"
          note="독자는 바로 다음 것만 미리 봐요. 열린 일은 이야기에도 전해져요"
          add="추가"
          max={8}
          list={l.steps}
          onAdd={() =>
            set((l) => {
              const last = l.steps.at(-1)?.at ?? s.initial;
              l.steps.push({
                at: Math.max(last + 1, Math.min(last + 20, s.max ?? 100)),
                text: "새로운 일을 할 수 있어요",
              });
            })
          }
        >
          {(x, i) => (
            <div className="flex w-full items-end gap-2">
              <NumberInput
                className="w-[92px]"
                label="수치"
                value={x.at}
                onChange={(n) =>
                  set((l) => void (l.steps[i].at = whole(n, 1, 10000)))
                }
              />
              <Input
                className="flex-1"
                label={i + 1 + "번째로 열리는 것"}
                max={60}
                placeholder="예: 동료에게 작전을 맡길 수 있어요"
                value={x.text}
                onChange={(v) => set((l) => void (l.steps[i].text = v))}
              />
              <Square
                icon="x"
                bare
                label={i + 1 + "번째 빼기"}
                size={44}
                onClick={() => set((l) => void l.steps.splice(i, 1))}
              />
            </div>
          )}
        </Rows>
        <Effects
          title="성공할 때마다 바뀌는 상태값"
          note="스승의 신뢰도처럼 이야기의 상태값을 함께 올려요"
          value={l.gains ?? []}
          onChange={(v) =>
            set((l) => put(l, "gains", v.length ? v : undefined))
          }
        />
      </Group>
    </>
  );
}
export function Training() {
  const { item, select } = useEditor();
  const { w, wrong, edit, ready } = useWorld();
  const list = w?.growth?.lessons ?? [];
  const known = w ? people(w) : [];
  const add = () => {
    edit((w) => {
      w.calendar ??= {
        epoch: "2000-01-01",
      } as unknown as NonNullable<World["calendar"]>;
      const g = (w.growth ??= {
        stats: [],
        traits: [],
        xpPerLevel: 100,
        activities: [],
        rivals: [],
        unlocks: [],
      } as Growth);
      const lessons = (g.lessons ??= []);
      const stat = another(
        "새 능력",
        g.stats.map((s) => s.id),
      );
      g.stats.push({ id: stat, initial: 10, talent: 100, max: 100 });
      const free = known.find((n) => !lessons.some((l) => l.actor === n));
      lessons.push({
        stat,
        actor: free ?? known[0],
        commands: [],
        steps: [],
      });
      addTraining(w, lessons.at(-1)!, another(stat + " 훈련", commands(w)));
    });
    select(list.length);
  };
  if (!ready || !w || !known.length || (!list.length && !w.growth))
    return (
      <Begin
        title="훈련을 만들어 보세요"
        note={
          ready && w && !known.length
            ? "먼저 장소와 인물에서 사람을 넣어 주세요. 그 사람이 스승이 돼요."
            : "인물에게 능력을 배워요. 그림과 대사, 배울 것을 정하면 독자에게 한 사람씩 한 화면으로 나와요."
        }
        action="새 스승"
        onAdd={known.length ? add : undefined}
      />
    );
  const at = Math.min(item, list.length);
  return (
    <>
      <Column
        title="훈련과 성장"
        total={list.length}
        max={16}
        selected={at}
        onSelect={select}
        onAdd={add}
        addLabel="새 스승"
        items={[
          ...list.map((l, n) => ({
            key: l.actor + l.stat + n,
            index: n,
            title: l.actor,
            note: l.stat + " · 배울 것 " + l.commands.length + "개",
          })),
          {
            key: "rules",
            index: list.length,
            title: "성장 규칙",
            note: "쉬기, 시험, 직업과 승급",
          },
        ]}
      />
      {at === list.length ? (
        <GrowthRules />
      ) : (
        <Main>
          <Head
            title={list[at].actor}
            note="독자에게 한 사람이 한 화면으로 나와요."
          >
            <Button
              icon="trash"
              onClick={() => {
                edit(
                  (w) => dropLesson(w, at),
                  "‘" + list[at].actor + "’ 훈련 삭제",
                );
                select(Math.max(0, at - 1));
              }}
            >
              삭제
            </Button>
          </Head>
          <Wrong on={wrong} />
          <One key={at} w={w} l={list[at]} at={at} edit={edit} />
        </Main>
      )}
    </>
  );
}
