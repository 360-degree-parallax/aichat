"use client";
import type { Errand } from "../../../lib/errands";
import type { World } from "../../../lib/gameEdit";
import type { Plot } from "../../../lib/plot";
import {
  Area,
  Button,
  Files,
  Head,
  Input,
  NumberInput,
  Pic,
  Select,
  Square,
  Switch,
} from "../ui";
import { useEditor } from "./editor";
import { another, Column, Conditions, Effects, Main } from "./parts";
import { Begin, Group, Name, Rows, Toggles, useWorld, Wrong } from "./rules";

type Step = Errand["steps"][number];
type Edit = (fn: (w: World) => World | void, undo?: string) => void;
const whole = (n: number | null, min: number, max: number) =>
  Math.max(min, Math.min(max, Math.round(n ?? min)));
const people = (w: World) => w.actors.filter((a) => !a.hidden).map((a) => a.id);
const pick = (list: string[], none: string): [string, string][] => [
  ["", none],
  ...list.map((x): [string, string] => [x, x]),
];
// An empty choice takes the field away.
function put<O extends object, K extends keyof O>(
  o: O,
  k: K,
  v: O[K] | "" | null,
) {
  if (v === "" || v === null) delete o[k];
  else o[k] = v;
}
function Steps({
  w,
  e,
  set,
}: {
  w: World;
  e: Errand;
  set: (fn: (e: Errand) => void) => void;
}) {
  const lists = {
    at: ["장소", w.places],
    actor: ["함께 있는 사람", people(w)],
    action: [
      "한 행동",
      [...new Set(w.rules.flatMap((r) => (r.command ? [r.command] : [])))],
    ],
    foe: ["이긴 적", (w.combat?.foes ?? []).map((f) => f.id)],
    item: ["가진 물건", (w.inventory?.items ?? []).map((i) => i.id)],
  } satisfies Record<string, [string, string[]]>;
  const step = (i: number, fn: (s: Step) => void) => set((e) => fn(e.steps[i]));
  return (
    <Group
      title="해야 할 일"
      note="위에서부터 차례로 진행돼요. 고른 조건이 모두 맞으면 다음 단계로 넘어가요."
    >
      {e.steps.map((s, i) => (
        <div
          key={i}
          className="flex flex-col gap-3 rounded-xl border border-[#E4E4E7] p-3.5"
        >
          <div className="flex items-end gap-2">
            <Input
              className="flex-1"
              label={i + 1 + "단계"}
              max={60}
              required
              placeholder="예: 폐요새로 간다"
              value={s.text}
              onChange={(v) => step(i, (s) => void (s.text = v))}
            />
            {i > 0 && (
              <Square
                icon="up"
                bare
                label={i + 1 + "단계를 위로"}
                size={44}
                onClick={() =>
                  set((e) => {
                    const [x] = e.steps.splice(i, 1);
                    e.steps.splice(i - 1, 0, x);
                  })
                }
              />
            )}
            {e.steps.length > 1 && (
              <Square
                icon="x"
                bare
                label={i + 1 + "단계 빼기"}
                size={44}
                onClick={() => set((e) => void e.steps.splice(i, 1))}
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {(Object.keys(lists) as (keyof typeof lists)[]).map((k) =>
              lists[k][1].length ? (
                <Select
                  key={k}
                  label={lists[k][0]}
                  value={s[k] ?? ""}
                  onChange={(v) =>
                    step(i, (s) => {
                      put(s, k, v);
                      if (k === "item" && !v) delete s.give;
                    })
                  }
                  options={pick(lists[k][1], "상관없음")}
                />
              ) : null,
            )}
          </div>
          {s.item && (
            <div className="flex items-end gap-5">
              <NumberInput
                className="max-w-[140px]"
                label="필요한 개수"
                value={s.count}
                onChange={(n) =>
                  step(i, (s) => void (s.count = whole(n, 1, 100)))
                }
              />
              <div className="pb-2.5">
                <Switch
                  label="물건을 건네주기"
                  on={!!s.give}
                  onChange={(on) => step(i, (s) => put(s, "give", on || null))}
                />
              </div>
            </div>
          )}
        </div>
      ))}
      <Button
        icon="plus"
        disabled={e.steps.length >= 6}
        onClick={() =>
          set(
            (e) =>
              void e.steps.push({ text: "새 단계", at: w.places[0], count: 1 }),
          )
        }
      >
        단계 추가
      </Button>
    </Group>
  );
}
function One({
  w,
  e,
  at,
  edit,
}: {
  w: World;
  e: Errand;
  at: number;
  edit: Edit;
}) {
  const set = (fn: (e: Errand) => void) => edit((w) => fn(w.errands![at]));
  const { d } = useEditor();
  const shots = [
    ...d.backgrounds.flatMap((b) =>
      b.assetId ? [[b.assetId, "배경 · " + b.name] as [string, string]] : [],
    ),
    ...d.media.items.map((m): [string, string] => [m.assetId, m.name]),
  ];
  const above = w.errands!.slice(0, at).map((x) => x.id);
  const items = (w.inventory?.items ?? []).map((i) => i.id);
  const money = w.inventory?.currency ?? "골드";
  return (
    <>
      <Group title="의뢰서">
        <div className="flex gap-3">
          <Name
            label="제목"
            value={e.id}
            taken={w.errands!.map((x) => x.id)}
            onChange={(name) =>
              edit((w) => {
                for (const x of w.errands!)
                  x.after = x.after.map((id) => (id === e.id ? name : id));
                w.errands![at].id = name;
              })
            }
          />
          <Select
            label="맡긴 사람"
            value={e.from ?? ""}
            onChange={(v) => set((e) => put(e, "from", v))}
            options={pick(people(w), "적지 않음")}
          />
          <Select
            label="장소"
            value={e.place ?? ""}
            onChange={(v) => set((e) => put(e, "place", v))}
            options={pick(w.places, "적지 않음")}
          />
        </div>
        <Select
          label="의뢰서에 붙일 그림"
          value={e.assetId ?? ""}
          onChange={(v) => set((e) => put(e, "assetId", v))}
          options={[["", "장소와 이름이 같은 배경"], ...shots]}
        />
        <Area
          label="내용"
          max={300}
          rows={3}
          placeholder="예: 등대의 불이 사흘째 꺼져 있다. 누가 기름을 빼돌리는지 알아봐 달라."
          value={e.about}
          onChange={(v) => set((e) => void (e.about = v))}
        />
      </Group>
      <Steps w={w} e={e} set={set} />
      <Group title="언제 들어오나요">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <NumberInput
            label="들어오는 날 (일차)"
            value={e.day}
            onChange={(n) =>
              set((e) => {
                e.day = whole(n, 1, 100000);
                if (e.until !== undefined) e.until = Math.max(e.until, e.day);
              })
            }
          />
          <NumberInput
            label="사라지는 날 (일차)"
            placeholder="계속 있음"
            value={e.until ?? null}
            onChange={(n) =>
              set((e) => put(e, "until", n && whole(n, e.day, 100000)))
            }
          />
          <NumberInput
            label="맡은 뒤 기한 (일)"
            placeholder="없음"
            value={e.days ?? null}
            onChange={(n) => set((e) => put(e, "days", n && whole(n, 1, 1000)))}
          />
        </div>
        {above.length > 0 && (
          <Toggles
            label="먼저 마쳐야 하는 의뢰"
            options={above}
            value={e.after}
            onChange={(v) => set((e) => void (e.after = v.slice(0, 5)))}
          />
        )}
        <Conditions
          value={e.stats ?? []}
          onChange={(v) => set((e) => put(e, "stats", v.length ? v : null))}
        />
      </Group>
      <Group title="마치면 받는 것">
        <div className="flex gap-3">
          {w.inventory ? (
            <>
              <NumberInput
                label={money}
                value={e.gold}
                onChange={(n) =>
                  set((e) => void (e.gold = whole(n, 0, 1000000)))
                }
              />
              <Select
                label="물건"
                value={e.item ?? ""}
                onChange={(v) =>
                  set((e) => {
                    put(e, "item", v);
                    e.count = 1;
                  })
                }
                options={pick(items, "없음")}
              />
              {e.item && (
                <NumberInput
                  label="개수"
                  value={e.count}
                  onChange={(n) =>
                    set((e) => void (e.count = whole(n, 1, 100)))
                  }
                />
              )}
            </>
          ) : (
            <p className="text-[13px] text-[#71717A]">
              아이템 메뉴에서 물건을 만들면 돈과 물건도 줄 수 있어요.
            </p>
          )}
        </div>
        <Effects
          title="바뀌는 상태값"
          note="의뢰를 마친 대답에서 한 번 바뀌어요"
          value={e.gains ?? []}
          onChange={(v) => set((e) => put(e, "gains", v.length ? v : null))}
        />
      </Group>
      <Group
        title="실패하면"
        note="기한을 넘기거나 포기했을 때예요. 같은 의뢰는 다시 들어오지 않아요."
      >
        <Effects
          title="바뀌는 상태값"
          note="비워 두면 아무것도 바뀌지 않아요"
          value={e.penalty ?? []}
          onChange={(v) => set((e) => put(e, "penalty", v.length ? v : null))}
        />
      </Group>
    </>
  );
}
export function Errands() {
  const { item, select } = useEditor();
  const { w, wrong, edit, ready } = useWorld();
  const list = w?.errands ?? [];
  const add = (copy?: Errand) => {
    const taken = list.map((x) => x.id);
    const name = copy?.id ?? "새 의뢰";
    edit((w) => {
      (w.errands ??= []).push({
        ...(copy
          ? structuredClone(copy)
          : {
              about: "",
              day: 1,
              days: 3,
              after: [],
              steps: [{ text: "그곳으로 간다", at: w.places[0], count: 1 }],
              gold: 0,
              count: 1,
            }),
        id: taken.includes(name) ? another(name, taken) : name,
      });
    });
    select(list.length);
  };
  if (!ready || !w || !list.length)
    return (
      <Begin
        title="의뢰를 만들어 보세요"
        note="인물이 맡기는 일이에요. 단계와 기한, 보상을 정해 두면 독자의 수첩에 의뢰서로 들어와요."
        action="새 의뢰"
        onAdd={() => add()}
      />
    );
  const at = Math.min(item, list.length - 1);
  const e = list[at];
  return (
    <>
      <Column
        title="의뢰"
        total={list.length}
        max={60}
        selected={at}
        onSelect={select}
        onAdd={() => add()}
        addLabel="새 의뢰"
        items={list.map((x, n) => ({
          key: x.id + n,
          index: n,
          title: x.id,
          note: [x.from, x.day + "일차부터", x.steps.length + "단계"]
            .filter(Boolean)
            .join(" · "),
        }))}
      />
      <Main>
        <Head title={e.id}>
          <Button
            icon="copy"
            disabled={list.length >= 60}
            onClick={() => add(e)}
          >
            복제
          </Button>
          <Button
            icon="trash"
            onClick={() => {
              edit((w) => void w.errands!.splice(at, 1), "‘" + e.id + "’ 삭제");
              select(Math.max(0, at - 1));
            }}
          >
            삭제
          </Button>
        </Head>
        <Wrong on={wrong} />
        <One key={at} w={w} e={e} at={at} edit={edit} />
      </Main>
    </>
  );
}
type Tie = NonNullable<NonNullable<Plot["world"]>["ties"]>[number];
export function Ties() {
  const { d, item, select, upload } = useEditor();
  const { w, wrong, edit, ready } = useWorld();
  const known = w ? people(w) : [];
  if (!ready || !w || !known.length)
    return (
      <Begin
        title="관계를 이름으로 보여 주세요"
        note="장소와 인물에서 사람을 먼저 넣어 주세요. 그다음 사람마다 그림과 관계의 이름을 정할 수 있어요."
        action="관계 만들기"
      />
    );
  const at = Math.min(item, known.length - 1);
  const who = known[at];
  const t = w.ties?.find((t) => t.actor === who);
  const set = (fn: (t: Tie) => void) =>
    edit((w) => {
      const list = (w.ties ??= []);
      let t = list.find((t) => t.actor === who);
      if (!t) list.push((t = { actor: who, stages: [] }));
      fn(t);
    });
  const shots = d.media.items.map((m): [string, string] => [m.assetId, m.name]);
  const stages = t?.stages ?? [];
  return (
    <>
      <Column
        title="관계"
        total={known.length}
        max={64}
        selected={at}
        onSelect={select}
        items={known.map((name, n) => ({
          key: name,
          index: n,
          title: name,
          note:
            (w.ties?.find((t) => t.actor === name)?.stages.length ?? 0) +
            "단계",
        }))}
      />
      <Main>
        <Head title={who} note="독자의 수첩에 한 사람이 한 장으로 나와요." />
        <Wrong on={wrong} />
        <Group title="수첩 그림">
          <div className="flex items-center gap-4">
            <Files
              label={who + " 그림 올리기"}
              className="h-[120px] w-[74px] shrink-0 overflow-hidden rounded-xl"
              onFiles={async ([file]) => {
                const id = await upload(file, "media", who);
                if (id) set((t) => void (t.assetId = id));
              }}
            >
              <Pic id={t?.assetId} alt="" className="h-full w-full" />
            </Files>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Select
                label="그림"
                value={t?.assetId ?? ""}
                onChange={(v) => set((t) => put(t, "assetId", v))}
                options={[
                  ["", "캐릭터 대표 그림"],
                  ...(t?.assetId && !shots.some(([id]) => id === t.assetId)
                    ? [[t.assetId, "올린 그림"] as [string, string]]
                    : []),
                  ...shots,
                ]}
              />
              <p className="text-[13px] text-[#71717A]">
                세로로 긴 그림이 잘 맞아요. 얼굴이 위쪽에 있으면 글자에 가리지
                않아요.
              </p>
            </div>
          </div>
        </Group>
        <Group
          title="관계의 단계"
          note="호감도와 신뢰도가 둘 다 기준에 닿으면 그 이름으로 바뀌어요. 독자는 지금 이름과 바로 다음 안내만 봐요."
        >
          <Rows
            title="단계"
            note="아래로 갈수록 가까운 사이예요"
            add="단계 추가"
            max={8}
            list={stages}
            onAdd={() =>
              set((t) => {
                const last = t.stages.at(-1);
                t.stages.push({
                  title: last ? "새 관계" : "낯선 사이",
                  affinity: last ? Math.min(100, last.affinity + 20) : 0,
                  trust: last?.trust ?? 0,
                });
              })
            }
          >
            {(s, i) => (
              <div className="flex w-full flex-wrap items-end gap-2 rounded-xl border border-[#E4E4E7] p-3.5">
                <Input
                  className="min-w-[150px] flex-1"
                  label={i + 1 + "단계 이름"}
                  max={30}
                  value={s.title}
                  onChange={(v) => set((t) => void (t.stages[i].title = v))}
                />
                {(["affinity", "trust"] as const).map((k) => (
                  <NumberInput
                    key={k}
                    className="w-[92px]"
                    label={k === "affinity" ? "호감도" : "신뢰도"}
                    value={s[k]}
                    onChange={(n) =>
                      set((t) => void (t.stages[i][k] = whole(n, 0, 100)))
                    }
                  />
                ))}
                <Square
                  icon="x"
                  bare
                  label={i + 1 + "단계 빼기"}
                  size={44}
                  onClick={() => set((t) => void t.stages.splice(i, 1))}
                />
                <Input
                  className="w-full"
                  label="열리기 전에 보여 줄 안내"
                  max={60}
                  placeholder="예: 지난 전쟁 이야기를 꺼내요."
                  hint="‘신뢰도 40이 되면’ 뒤에 이어져요."
                  value={s.hint ?? ""}
                  onChange={(v) =>
                    set((t) => put(t.stages[i], "hint", v || null))
                  }
                />
              </div>
            )}
          </Rows>
        </Group>
      </Main>
    </>
  );
}
