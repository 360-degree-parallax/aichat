"use client";
import { useState } from "react";
import type { World } from "../../../lib/gameEdit";
import {
  Button,
  Head,
  Input,
  NumberInput,
  Select,
  Square,
  Switch,
  Words,
} from "../ui";
import { useEditor } from "./editor";
import { Autonomy, Form, label, root, withFeature } from "./game";
import { Column, Main } from "./parts";
import { Begin, Group, Rows, Time, useWorld, Wrong } from "./rules";

type Table = NonNullable<World["timetable"]>;
type Slots = Table["slots"];
const week = "월화수목금토일";
const span = (o: Table["overrides"][number]) =>
  [
    o.from && o.from === o.to
      ? o.from + "일째"
      : o.from || o.to
        ? (o.from ?? 1) + "~" + (o.to ?? "") + "일째"
        : "",
    o.weekdays?.map((d) => week[d - 1]).join("·") ?? "",
  ]
    .filter(Boolean)
    .join(" ") || "조건 없음";
// The first part of every day starts when the day does.
function opening(w: World, minute: number) {
  w.minute = minute;
  w.timetable!.slots[0].minute = minute;
  for (const o of w.timetable!.overrides) o.slots[0].minute = minute;
}
function Day({
  w,
  slots,
  edit,
}: {
  w: World;
  slots: Slots;
  edit: (fn: (s: Slots, w: World) => void) => void;
}) {
  const commands = [
    ...new Set(
      w.rules.flatMap((r) => (r.command && !r.challenge ? [r.command] : [])),
    ),
  ];
  return slots.map((s, n) => {
    const spare = commands.filter(
      (c) => !s.choices.some((x) => x.command === c),
    );
    return (
      <section
        key={n}
        className="flex flex-col gap-4 rounded-[14px] border border-[#E4E4E7] p-4 md:p-5"
      >
        <div className="flex flex-wrap items-end gap-3">
          <Input
            className="min-w-[160px] flex-1"
            label={n + 1 + "번째 시간대"}
            max={40}
            value={s.title}
            onChange={(v) => edit((s) => void (s[n].title = v))}
          />
          <label className="flex flex-col gap-2 text-[14px] font-bold">
            시작
            <Time
              label={s.title + " 시작"}
              value={s.minute}
              onChange={(m) =>
                edit((s, w) => (n ? void (s[n].minute = m) : opening(w, m)))
              }
            />
          </label>
          <NumberInput
            className="max-w-[150px]"
            label="행동력"
            placeholder="제한 없음"
            value={s.points ?? null}
            onChange={(v) =>
              edit((s) => {
                if (v) s[n].points = Math.min(100, Math.max(1, Math.round(v)));
                else delete s[n].points;
              })
            }
          />
          <Square
            icon="trash"
            label={s.title + " 삭제"}
            size={44}
            disabled={slots.length < 2 || !n}
            onClick={() => edit((s) => void s.splice(n, 1))}
          />
        </div>
        <Rows
          title="할 수 있는 일"
          add="할 일 추가"
          max={32}
          list={s.choices}
          onAdd={
            spare.length
              ? () =>
                  edit(
                    (s) =>
                      void s[n].choices.push({
                        command: spare[0],
                        cost: 0,
                        finish: true,
                      }),
                  )
              : undefined
          }
        >
          {(c, i) => (
            <>
              <Select
                bare
                className="min-w-[180px] flex-[2]"
                label={i + 1 + "번째 할 일"}
                value={c.command}
                onChange={(v) =>
                  edit((s) => void (s[n].choices[i].command = v))
                }
                options={[c.command, ...spare].map((x) => [x, x])}
              />
              <input
                aria-label={c.command + " 보상 안내"}
                placeholder="독자에게 보일 보상"
                maxLength={40}
                className="h-10 min-w-[120px] flex-1 rounded-[10px] border border-[#E4E4E7] px-3 text-[14px]"
                value={c.gain ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  edit((s) => {
                    if (v.trim()) s[n].choices[i].gain = v;
                    else delete s[n].choices[i].gain;
                  });
                }}
              />
              {s.points !== undefined && (
                <label className="flex items-center gap-1.5 text-[13px] text-[#71717A]">
                  행동력
                  <NumberInput
                    bare
                    label={c.command + " 행동력"}
                    value={c.cost}
                    onChange={(v) =>
                      edit(
                        (s) =>
                          void (s[n].choices[i].cost = Math.max(
                            0,
                            Math.min(100, Math.round(v ?? 0)),
                          )),
                      )
                    }
                  />
                </label>
              )}
              <label className="flex h-10 items-center gap-1.5 text-[13px] text-[#3F3F46]">
                <input
                  type="checkbox"
                  className="h-[18px] w-[18px] accent-[#C42C6B]"
                  checked={c.finish}
                  onChange={(e) => {
                    const on = e.target.checked;
                    edit((s) => void (s[n].choices[i].finish = on));
                  }}
                />
                하면 다음 시간대로
              </label>
              {c.plan && (
                <span
                  className="text-[13px] text-[#71717A]"
                  title={c.plan.join(" → ")}
                >
                  이어서 {c.plan.length}가지
                </span>
              )}
              <Square
                icon="x"
                bare
                label={c.command + " 빼기"}
                size={36}
                disabled={s.choices.length < 2}
                onClick={() => edit((s) => void s[n].choices.splice(i, 1))}
              />
            </>
          )}
        </Rows>
      </section>
    );
  });
}
export function Timetable() {
  const { item, select, go } = useEditor();
  const { w, wrong, edit, ready } = useWorld();
  if (!ready || !w?.timetable)
    return (
      <Begin
        title="하루 일과를 만들어 보세요"
        note="아침, 낮, 밤처럼 하루를 나누고 시간대마다 할 수 있는 일을 정하면, 독자가 골라서 하루를 보내요."
        action="시간표 만들기"
        onAdd={() =>
          edit((w) => {
            w.calendar ??= {
              epoch: "2000-01-01",
              turnMinutes: 0,
              routines: [],
              meetings: [],
              appointments: [],
              anniversaries: [],
            };
            w.minute ??= 540;
            if (!w.rules.some((r) => r.command === "하루 마치기"))
              w.rules.push({
                command: "하루 마치기",
                intent: "하루 마치기",
                minutes: 0,
                when: [],
                moves: [],
                changes: [],
              });
            w.timetable = {
              holdDialogue: true,
              overrides: [],
              slots: [
                {
                  title: "하루",
                  minute: w.minute,
                  choices: [{ command: "하루 마치기", cost: 0, finish: true }],
                },
              ],
            };
          })
        }
      />
    );
  const t = w.timetable;
  const at = Math.min(item, t.overrides.length);
  const o = t.overrides[at - 1];
  const slots = o?.slots ?? t.slots;
  const change = (fn: (s: Slots, w: World) => void) =>
    edit((w) =>
      fn(at ? w.timetable!.overrides[at - 1].slots : w.timetable!.slots, w),
    );
  const last = slots.at(-1)!;
  return (
    <>
      <Column
        title="시간표"
        total={t.overrides.length}
        max={32}
        selected={at}
        onSelect={select}
        onAdd={() => {
          edit((w) => {
            const day = Math.max(1, ...t.overrides.map((o) => o.to ?? 0)) + 1;
            w.timetable!.overrides.push({
              from: day,
              to: day,
              slots: structuredClone(t.slots),
            });
          });
          select(t.overrides.length + 1);
        }}
        addLabel="특별한 날"
        items={[
          {
            key: "base",
            index: 0,
            title: "평소",
            note: t.slots.length + "개 시간대",
          },
          ...t.overrides.map((x, i) => ({
            key: String(i),
            index: i + 1,
            title: span(x),
            note: x.slots.length + "개 시간대",
          })),
        ]}
      />
      <Main>
        <Head
          title={o ? span(o) : "평소 하루"}
          note={
            o
              ? "이 날에는 평소 시간표 대신 이 시간표를 써요."
              : "특별한 날이 아니면 매일 이 시간표로 흘러가요."
          }
        >
          {o && (
            <Button
              icon="trash"
              onClick={() => {
                edit(
                  (w) => void w.timetable!.overrides.splice(at - 1, 1),
                  "특별한 날을 지웠어요.",
                );
                select(at - 1);
              }}
            >
              삭제
            </Button>
          )}
        </Head>
        <Wrong on={wrong}>
          시간대가 시간 순서인지, 이름이 겹치지 않는지, 시간대마다 ‘다음
          시간대로’ 넘어가는 일이 하나 이상 있는지 확인해 주세요.
        </Wrong>
        {o && (
          <div className="flex flex-wrap gap-3">
            {(["from", "to"] as const).map((k) => (
              <NumberInput
                key={k}
                label={k === "from" ? "며칠째부터" : "며칠째까지"}
                value={o[k] ?? null}
                onChange={(n) =>
                  edit((w) => {
                    const x = w.timetable!.overrides[at - 1];
                    if (n) x[k] = Math.max(1, Math.round(n));
                    else delete x[k];
                  })
                }
              />
            ))}
          </div>
        )}
        <Day w={w} slots={slots} edit={change} />
        <div className="flex flex-wrap gap-2">
          <Button
            look="dashed"
            icon="plus"
            disabled={slots.length >= 24 || last.minute >= 1439}
            onClick={() =>
              change(
                (s) =>
                  void s.push({
                    title: "시간대 " + (s.length + 1),
                    minute: Math.min(1439, last.minute + 120),
                    choices: [{ ...last.choices[0], finish: true }],
                  }),
              )
            }
          >
            시간대 추가
          </Button>
          <Button icon="bolt" onClick={() => go("actions")}>
            행동 만들기
          </Button>
        </div>
        {!o && (
          <Switch
            label="대화하는 동안 시간 멈추기"
            note="끄면 대화만 해도 사건이 진행될 수 있어요"
            on={t.holdDialogue}
            onChange={(on) =>
              edit((w) => void (w.timetable!.holdDialogue = on))
            }
          />
        )}
      </Main>
    </>
  );
}
export function Schedule() {
  const { w, wrong, edit, ready } = useWorld();
  if (!ready || !w?.calendar)
    return (
      <Begin
        title="달력을 만들어 보세요"
        note="정해진 약속, 기념일, 인물이 요일마다 있는 곳을 적어 두면 날짜에 맞춰 움직여요."
        action="달력 만들기"
        onAdd={() =>
          edit(
            (w) =>
              void (w.calendar = {
                epoch: "2000-01-01",
                turnMinutes: 0,
                routines: [],
                meetings: [],
                appointments: [],
                anniversaries: [],
              }),
          )
        }
      />
    );
  const c = w.calendar;
  const people = w.actors.filter((a) => !a.hidden).map((a) => a.id);
  const fresh = (name: string) => {
    const ids = [...c.appointments, ...c.anniversaries, ...c.meetings].map(
      (x) => x.id,
    );
    for (let n = 1; ; n++)
      if (!ids.includes(name + " " + n)) return name + " " + n;
  };
  const places = w.places.map((p): [string, string] => [p, p]);
  const input =
    "h-10 min-w-[140px] flex-1 rounded-[10px] border border-[#E4E4E7] px-3 text-[14px]";
  return (
    <Main>
      <Head
        title="일정"
        note="독자의 달력과 약속에 보이고, 그날이 되면 AI도 알고 있어요."
      />
      <Wrong on={wrong} />
      <Group title="첫날">
        <label className="flex flex-col gap-2 text-[14px] font-bold sm:max-w-[240px]">
          이야기가 시작되는 날짜
          <input
            type="date"
            className="h-11 rounded-xl border border-[#E4E4E7] px-3.5 font-normal"
            value={c.epoch}
            onChange={(e) => {
              const v = e.target.value;
              if (v) edit((w) => void (w.calendar!.epoch = v));
            }}
          />
        </label>
      </Group>
      <Group title="정해진 약속">
        <Rows
          title={c.appointments.length + "개"}
          add="약속 추가"
          max={64}
          list={c.appointments}
          onAdd={
            people.length
              ? () =>
                  edit(
                    (w) =>
                      void w.calendar!.appointments.push({
                        id: fresh("약속"),
                        title: "새 약속",
                        day: w.day + 1,
                        minute: 1080,
                        actor: people[0],
                        place: w.places[0],
                        grace: 30,
                      }),
                  )
              : undefined
          }
        >
          {(a, i) => {
            const set = (patch: Partial<typeof a>) =>
              edit(
                (w) => void Object.assign(w.calendar!.appointments[i], patch),
              );
            return (
              <>
                <NumberInput
                  bare
                  label={a.title + " 날"}
                  value={a.day}
                  onChange={(n) =>
                    set({ day: Math.max(1, Math.round(n ?? 1)) })
                  }
                />
                <span className="text-[13px] text-[#71717A]">일째</span>
                <Time
                  label={a.title + " 시각"}
                  value={a.minute}
                  onChange={(minute) => set({ minute })}
                />
                <input
                  aria-label={i + 1 + "번째 약속 이름"}
                  className={input}
                  maxLength={40}
                  value={a.title}
                  onChange={(e) => set({ title: e.target.value })}
                />
                <Select
                  bare
                  className="w-[150px]"
                  label={a.title + " 상대"}
                  value={a.actor}
                  onChange={(actor) => set({ actor })}
                  options={people.map((p) => [p, p])}
                />
                <Select
                  bare
                  className="w-[170px]"
                  label={a.title + " 장소"}
                  value={a.place}
                  onChange={(place) => set({ place })}
                  options={places}
                />
                <Square
                  icon="x"
                  bare
                  label={a.title + " 빼기"}
                  size={36}
                  onClick={() =>
                    edit((w) => void w.calendar!.appointments.splice(i, 1))
                  }
                />
              </>
            );
          }}
        </Rows>
      </Group>
      <Group title="기념일" note="해마다 같은 날에 돌아와요.">
        <Rows
          title={c.anniversaries.length + "개"}
          add="기념일 추가"
          max={32}
          list={c.anniversaries}
          onAdd={() =>
            edit(
              (w) =>
                void w.calendar!.anniversaries.push({
                  id: fresh("기념일"),
                  title: "새 기념일",
                  date: "01-01",
                }),
            )
          }
        >
          {(a, i) => {
            const [m, d] = a.date.split("-").map(Number);
            const set = (m: number, d: number) =>
              edit(
                (w) =>
                  void (w.calendar!.anniversaries[i].date =
                    String(m).padStart(2, "0") +
                    "-" +
                    String(d).padStart(2, "0")),
              );
            const long = new Date(2000, m, 0).getDate();
            return (
              <>
                <Select
                  bare
                  className="w-[90px]"
                  label={a.title + " 월"}
                  value={m}
                  onChange={(v) =>
                    set(
                      Number(v),
                      Math.min(d, new Date(2000, Number(v), 0).getDate()),
                    )
                  }
                  options={Array.from({ length: 12 }, (_, n) => [
                    n + 1,
                    n + 1 + "월",
                  ])}
                />
                <Select
                  bare
                  className="w-[90px]"
                  label={a.title + " 일"}
                  value={d}
                  onChange={(v) => set(m, Number(v))}
                  options={Array.from({ length: long }, (_, n) => [
                    n + 1,
                    n + 1 + "일",
                  ])}
                />
                <input
                  aria-label={i + 1 + "번째 기념일 이름"}
                  className={input}
                  maxLength={40}
                  value={a.title}
                  onChange={(e) => {
                    const v = e.target.value;
                    edit((w) => void (w.calendar!.anniversaries[i].title = v));
                  }}
                />
                <Square
                  icon="x"
                  bare
                  label={a.title + " 빼기"}
                  size={36}
                  onClick={() =>
                    edit((w) => void w.calendar!.anniversaries.splice(i, 1))
                  }
                />
              </>
            );
          }}
        </Rows>
      </Group>
      <Group
        title="인물이 늘 가는 곳"
        note="그 시각이 되면 인물이 그곳으로 가요. 요일을 고르지 않으면 매일이에요."
      >
        <Rows
          title={c.routines.length + "개"}
          add="일과 추가"
          max={128}
          list={c.routines}
          onAdd={
            w.actors.length
              ? () =>
                  edit(
                    (w) =>
                      void w.calendar!.routines.push({
                        who: w.actors[0].id,
                        place: w.places[0],
                        minute: 540,
                        activity: "자리를 지킨다",
                      }),
                  )
              : undefined
          }
        >
          {(r, i) => {
            const set = (patch: Partial<typeof r>) =>
              edit((w) => void Object.assign(w.calendar!.routines[i], patch));
            return (
              <>
                <Select
                  bare
                  className="w-[150px]"
                  label={i + 1 + "번째 일과의 인물"}
                  value={r.who}
                  onChange={(who) => set({ who })}
                  options={w.actors.map((a) => [a.id, a.id])}
                />
                <Time
                  label={r.who + " 시각"}
                  value={r.minute}
                  onChange={(minute) => set({ minute })}
                />
                <Select
                  bare
                  className="w-[170px]"
                  label={r.who + " 장소"}
                  value={r.place}
                  onChange={(place) => set({ place })}
                  options={places}
                />
                <input
                  aria-label={r.who + " 하는 일"}
                  className={input}
                  maxLength={40}
                  value={r.activity}
                  onChange={(e) => set({ activity: e.target.value })}
                />
                {r.day ? (
                  <span className="text-[13px] text-[#71717A]">
                    {r.day}일째만
                  </span>
                ) : (
                  <span className="flex gap-0.5" role="group" aria-label="요일">
                    {[...week].map((name, n) => {
                      const on = !!r.weekdays?.includes(n + 1);
                      return (
                        <button
                          key={name}
                          type="button"
                          aria-pressed={on}
                          className={
                            "h-8 w-8 rounded-full text-[12px] font-semibold " +
                            (on
                              ? "bg-[#FCE7F0] text-[#9D1F54]"
                              : "text-[#71717A] hover:bg-[#F4F4F5]")
                          }
                          onClick={() =>
                            edit((w) => {
                              const x = w.calendar!.routines[i];
                              const list = on
                                ? x.weekdays!.filter((d) => d !== n + 1)
                                : [...(x.weekdays ?? []), n + 1].sort();
                              if (list.length) x.weekdays = list;
                              else delete x.weekdays;
                            })
                          }
                        >
                          {name}
                        </button>
                      );
                    })}
                  </span>
                )}
                <Square
                  icon="x"
                  bare
                  label={r.who + " 일과 빼기"}
                  size={36}
                  onClick={() =>
                    edit((w) => void w.calendar!.routines.splice(i, 1))
                  }
                />
              </>
            );
          }}
        </Rows>
      </Group>
    </Main>
  );
}
// The rest of the game keeps its full form, one screen for each subject.
function Parts({
  title,
  note,
  keys,
  children,
}: {
  title: string;
  note: string;
  keys: [key: keyof World & string, note: string][];
  children?: (x: ReturnType<typeof useWorld>) => React.ReactNode;
}) {
  const world = useWorld();
  const { w, p, wrong, edit, ready } = world;
  const [open, show] = useState<string>();
  if (!ready || !w)
    return <Begin title={title} note={note} action="게임 시작하기" />;
  const fields = root.properties!.world.properties!;
  return (
    <Main>
      <Head title={title} note={note} />
      <Wrong on={wrong} />
      {children?.(world)}
      {keys.map(([k, text]) => {
        const has = w[k] !== undefined;
        return (
          <Group key={k} title={label(k)} note={text}>
            {has ? (
              <>
                <Form
                  k={k}
                  s={fields[k]}
                  v={w[k]}
                  on={(v) => edit((w) => void ((w[k] as unknown) = v))}
                />
                {!["actors", "rules", "variables"].includes(k) && (
                  <Button
                    className="self-start"
                    icon="trash"
                    small
                    onClick={() =>
                      edit(
                        (w) => void delete w[k],
                        label(k) + " 설정을 지웠어요.",
                      )
                    }
                  >
                    {label(k)} 쓰지 않기
                  </Button>
                )}
              </>
            ) : (
              <Button
                className="self-start"
                icon="plus"
                onClick={() => {
                  const next = withFeature({ ...p!, world: w }, k);
                  edit(() => next.world!);
                  show(k);
                }}
              >
                {label(k)} 쓰기
              </Button>
            )}
            {open === k && wrong && (
              <p className="text-[13px] text-[#9D1F54]">
                빈칸을 채우면 저장돼요.
              </p>
            )}
          </Group>
        );
      })}
    </Main>
  );
}
export const Actions = () => (
  <Parts
    title="행동"
    note="독자가 고르거나 대화로 시도할 수 있는 일이에요. 시간표, 전투, 사건이 이 이름으로 이어져요."
    keys={[
      [
        "rules",
        "행동마다 이동하는 곳, 걸리는 시간, 바뀌는 값을 정해요. 자연어 판정 의도를 적으면 대화로 말해도 알아들어요.",
      ],
      ["variables", "행동과 사건으로 오르내리는 값이에요."],
      ["indicators", "플레이 화면 위에 보여 줄 값을 세 개까지 골라요."],
    ]}
  />
);
export const Happenings = () => (
  <Parts
    title="사건 진행"
    note="누가 이야기를 먼저 움직일지 정해요. 전투는 전투 메뉴에서 정해요."
    keys={[
      ["incidents", "행동한 뒤 가끔 끼어드는 작은 사건의 소재예요."],
      ["modules", "날짜나 행동에 맞춰 저절로 실행되는 규칙이에요."],
      ["beats", "날짜, 조건, 결과가 정해진 사건과 결말이에요."],
    ]}
  >
    {({ w, p, edit }) => (
      <Group title="기능별 진행 방식">
        <Autonomy
          p={{ ...p!, world: w! }}
          skip={["전투"]}
          set={(next) => edit(() => next.world!)}
        />
      </Group>
    )}
  </Parts>
);
export const GrowthRules = () => (
  <Parts
    title="성장 규칙"
    note="훈련, 시험, 직업으로 주인공이 자라는 규칙이에요."
    keys={[["growth", "능력치와 훈련, 피로와 부상, 직업과 승급을 정해요."]]}
  />
);
export const Contacts = () => (
  <Parts
    title="연락"
    note="인물이 먼저 보내는 편지와 약속 제안이에요."
    keys={[["dispatch", "누가 언제 어떤 조건에서 연락할지 정해요."]]}
  />
);
export const Places = () => (
  <Parts
    title="장소와 인물"
    note="이야기에 나오는 장소와 인물이 처음 있는 곳이에요."
    keys={[
      ["actors", "인물마다 처음 있는 곳과, 스스로 움직일지를 정해요."],
      ["npcGoals", "인물이 독자 모르게 이루려는 목표예요."],
    ]}
  >
    {({ w, edit }) => (
      <Group title="장소">
        <Words
          label="장소"
          max={100}
          length={40}
          values={w!.places}
          onChange={(places) => edit((w) => void (w.places = places))}
        />
        <Select
          label="이야기가 시작되는 곳"
          value={w!.start}
          onChange={(start) => edit((w) => void (w.start = start))}
          options={[...new Set([w!.start, ...w!.places])].map((x) => [x, x])}
        />
      </Group>
    )}
  </Parts>
);
