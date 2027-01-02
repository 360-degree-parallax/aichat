"use client";
import { itemKinds, used, worn } from "../../../lib/inventory";
import {
  dropItem,
  renameItem,
  setKind,
  type Item,
  type World,
} from "../../../lib/gameEdit";
import {
  Area,
  Button,
  Chip,
  Head,
  Input,
  NumberInput,
  Select,
  Square,
  Switch,
} from "../ui";
import { useEditor } from "./editor";
import { another, Column, Main } from "./parts";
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

type Kind = (typeof itemKinds)[number];
const notes: Record<Kind, string> = {
  회복약: "전투 중에 쓰면 체력이나 MP가 차요. 쓰면 하나 줄어요.",
  "공격 도구": "전투 중에 던져 맨 앞의 적에게 피해를 줘요. 쓰면 하나 줄어요.",
  성장약: "전투가 아닐 때 쓰면 능력치가 영구히 올라요. 쓰면 하나 줄어요.",
  무기: "손에 들면 능력치가 올라요. 한 번에 하나만 들 수 있어요.",
  방패: "방어구예요. 방패끼리는 하나만 착용해요.",
  갑옷: "방어구예요. 갑옷끼리는 하나만 착용해요.",
  투구: "방어구예요. 투구끼리는 하나만 착용해요.",
  장신구: "한 번에 하나만 착용해요.",
  선물: "인물에게 주면 호감이 달라져요.",
  "중요한 물건": "팔 수 없어요. 이야기를 여는 열쇠로 써요.",
};
const stats = {
  hp: "체력",
  mp: "MP",
  attack: "공격력",
  defense: "방어력",
  speed: "속도",
  power: "피해",
} as const;
type Stat = keyof typeof stats;
const fields = (kind?: Kind): Stat[] =>
  kind === "회복약"
    ? ["hp", "mp"]
    : kind === "공격 도구"
      ? ["power"]
      : kind === "성장약"
        ? ["hp", "mp", "attack", "defense", "speed"]
        : worn.some((k) => k === kind)
          ? ["attack", "defense", "speed"]
          : [];
const brief = (i: Item) =>
  [
    i.kind ?? "종류 없음",
    ...fields(i.kind).flatMap((k) => (i[k] ? [stats[k] + " +" + i[k]] : [])),
  ]
    .slice(0, 3)
    .join(" · ");
const amount = (w: World, owner: string, item: string) =>
  w.inventory!.stock.find((s) => s.owner === owner && s.item === item)?.count ??
  0;
function stock(w: World, owner: string, item: string, count: number) {
  const bag = w.inventory!;
  bag.stock = bag.stock.filter((s) => s.owner !== owner || s.item !== item);
  if (count > 0) bag.stock.push({ owner, item, count });
}
function One({
  w,
  i,
  edit,
}: {
  w: World;
  i: Item;
  edit: (fn: (w: World) => World | void) => void;
}) {
  const bag = w.inventory!;
  const at = bag.items.indexOf(i);
  const set = (fn: (i: Item) => void) =>
    edit((w) => fn(w.inventory!.items[at]));
  const people = w.actors.filter((a) => !a.hidden).map((a) => a.id);
  const sellers = bag.prices.filter((p) => p.item === i.id);
  const fans = bag.tastes.filter((t) => t.item === i.id);
  const open = (list: { actor: string }[]) =>
    people.filter((n) => !list.some((x) => x.actor === n));
  const price = (actor: string, patch: Partial<(typeof sellers)[number]>) =>
    edit((w) => {
      const p = w.inventory!.prices.find(
        (p) => p.item === i.id && p.actor === actor,
      )!;
      Object.assign(p, patch);
      p.buy = Math.max(1, p.buy);
      p.sell = Math.max(1, Math.min(p.sell, p.buy));
    });
  const gates = w.rules.filter(
    (r) => r.command && !r.transaction && !r.challenge,
  );
  const from = (w.combat?.foes ?? []).filter((f) =>
    f.drops.some((x) => x.item === i.id),
  );
  const fights = !!w.combat;
  return (
    <>
      <Group title="어떤 물건인가요">
        <div className="flex gap-3">
          <Name
            label="이름"
            value={i.id}
            taken={bag.items.map((x) => x.id)}
            onChange={(name) => edit((w) => renameItem(w, i.id, name))}
          />
          <Select
            className="max-w-[170px]"
            label="종류"
            value={i.kind ?? ""}
            onChange={(v) => v && set((i) => setKind(i, v as Kind))}
            options={[
              ...(i.kind ? [] : ([["", "고르세요"]] as [string, string][])),
              ...itemKinds.map((k): [string, string] => [k, k]),
            ]}
          />
        </div>
        {i.kind && (
          <p className="text-[13px] text-[#71717A]">
            {notes[i.kind]}
            {!fights &&
              (used.some((k) => k === i.kind) ||
                worn.some((k) => k === i.kind)) &&
              " 효과는 전투를 만들어야 나타나요."}
          </p>
        )}
        <Area
          label="설명"
          max={200}
          rows={2}
          placeholder="예: 길드 창고에서 나온 낡은 물약. 쓴맛이 오래 남는다."
          hint="가지고 있는 동안 AI가 읽고 장면에 써요."
          value={i.about ?? ""}
          onChange={(v) => set((i) => void (i.about = v))}
        />
        <Switch
          label="세상에 하나뿐인 물건"
          on={i.unique}
          onChange={(on) =>
            edit((w) => {
              w.inventory!.items[at].unique = on;
              if (!on) return;
              // One owner keeps one.
              let left = 1;
              w.inventory!.stock = w.inventory!.stock.flatMap((s) =>
                s.item !== i.id ? [s] : left-- > 0 ? [{ ...s, count: 1 }] : [],
              );
            })
          }
        />
      </Group>
      {fields(i.kind).length > 0 && (
        <Group title="효과">
          <Numbers
            fields={fields(i.kind).map((k) => [
              k,
              stats[k] +
                (k === "power" ? "" : i.kind === "회복약" ? " 회복" : " +"),
            ])}
            value={i}
            onChange={(k, n) => set((i) => void (i[k] = n))}
          />
          {i.kind === "회복약" && (
            <Toggles
              label="고쳐 주는 상태"
              options={["중독", "기절"]}
              value={(i.cures ?? []).map((c) =>
                c === "poison" ? "중독" : "기절",
              )}
              onChange={(v) =>
                set(
                  (i) =>
                    void (i.cures = v.map((x) =>
                      x === "중독" ? "poison" : "stun",
                    )),
                )
              }
            />
          )}
          {w.combat?.tactics && worn.some((k) => k === i.kind) && (
            <>
              <Numbers
                fields={[
                  ["mind", "정신력 +"],
                  ["critical", "치명타 확률 +%", 0, 100],
                ]}
                value={i}
                onChange={(k, n) => set((i) => void (i[k] = n))}
              />
              {i.kind === "무기" && (
                <Switch
                  label="두 번 공격하기"
                  on={!!i.twice}
                  onChange={(on) => set((i) => void (i.twice = on))}
                />
              )}
              <Toggles
                label="막아 주는 상태"
                options={[
                  "중독",
                  "기절",
                  ...(w.combat.states ?? [])
                    .filter((s) => !s.good)
                    .map((s) => s.id),
                ]}
                value={i.wards ?? []}
                onChange={(v) => set((i) => void (i.wards = v.slice(0, 6)))}
              />
            </>
          )}
          {(i.kind === "공격 도구" || i.kind === "무기") && (
            <div className="flex gap-3">
              <Select
                label="속성"
                value={i.element ?? ""}
                onChange={(v) =>
                  set((i) => {
                    if (v) i.element = v;
                    else delete i.element;
                  })
                }
                options={elementOptions(i.element)}
              />
              {i.kind === "공격 도구" && (
                <Select
                  label="함께 거는 상태"
                  value={i.status ?? ""}
                  onChange={(v) =>
                    set((i) => {
                      if (v) i.status = v as "poison";
                      else delete i.status;
                    })
                  }
                  options={[
                    ["", "없음"],
                    ["poison", "중독"],
                    ["stun", "기절"],
                  ]}
                />
              )}
            </div>
          )}
        </Group>
      )}
      <Group title="어떻게 얻나요">
        <div className="sm:max-w-[260px]">
          <NumberInput
            label="처음부터 가진 개수"
            value={amount(w, "player", i.id)}
            onChange={(n) =>
              edit((w) =>
                stock(
                  w,
                  "player",
                  i.id,
                  Math.min(
                    i.unique ? 1 : 10000,
                    Math.max(0, Math.round(n ?? 0)),
                  ),
                ),
              )
            }
          />
        </div>
        <Rows
          title="파는 사람"
          note="같은 장소에 있을 때 사고팔아요"
          add="파는 사람 추가"
          max={8}
          list={sellers}
          onAdd={
            open(sellers).length
              ? () =>
                  edit((w) => {
                    const free = open(sellers);
                    const actor =
                      free.find((n) => n !== w.combat?.controller) ?? free[0];
                    const bag = w.inventory!;
                    bag.prices.push({ actor, item: i.id, buy: 100, sell: 50 });
                    if (!i.unique || !bag.stock.some((s) => s.item === i.id))
                      stock(w, actor, i.id, i.unique ? 1 : 10);
                    // A shop needs money to buy things back.
                    if (!bag.wallets.some((x) => x.owner === actor))
                      bag.wallets.push({ owner: actor, balance: 10000 });
                  })
              : undefined
          }
        >
          {(p) => (
            <>
              <Select
                bare
                className="min-w-[140px] flex-1"
                label="파는 사람"
                value={p.actor}
                onChange={(v) =>
                  edit((w) => {
                    const n = amount(w, p.actor, i.id);
                    stock(w, p.actor, i.id, 0);
                    stock(w, v, i.id, n);
                    const bag = w.inventory!;
                    bag.prices.find(
                      (x) => x.item === i.id && x.actor === p.actor,
                    )!.actor = v;
                    if (!bag.wallets.some((x) => x.owner === v))
                      bag.wallets.push({ owner: v, balance: 10000 });
                  })
                }
                options={[p.actor, ...open(sellers)].map((n) => [n, n])}
              />
              {(
                [
                  ["살 때", p.buy, (n: number) => price(p.actor, { buy: n })],
                  ...(i.kind === "중요한 물건"
                    ? []
                    : [
                        [
                          "팔 때",
                          p.sell,
                          (n: number) => price(p.actor, { sell: n }),
                        ],
                      ]),
                  [
                    "재고",
                    amount(w, p.actor, i.id),
                    (n: number) =>
                      edit((w) =>
                        stock(w, p.actor, i.id, i.unique ? Math.min(1, n) : n),
                      ),
                  ],
                ] as [string, number, (n: number) => void][]
              ).map(([label, n, on]) => (
                <label
                  key={label}
                  className="flex items-center gap-1.5 text-[13px] text-[#71717A]"
                >
                  {label}
                  <NumberInput
                    bare
                    label={p.actor + " " + label}
                    value={n}
                    onChange={(n) => on(Math.max(0, Math.round(n ?? 0)))}
                  />
                </label>
              ))}
              <Square
                icon="x"
                bare
                label={p.actor + " 빼기"}
                size={36}
                onClick={() =>
                  edit((w) => {
                    stock(w, p.actor, i.id, 0);
                    w.inventory!.prices = w.inventory!.prices.filter(
                      (x) => x.item !== i.id || x.actor !== p.actor,
                    );
                  })
                }
              />
            </>
          )}
        </Rows>
        {from.length > 0 && (
          <p className="text-[13px] text-[#71717A]">
            이 적을 이겨도 얻어요: {from.map((f) => f.id).join(", ")}
          </p>
        )}
      </Group>
      <Group title="이야기에서 하는 일">
        <Rows
          title="선물하면 반응하는 사람"
          note="처음 줄 때 한 번 호감이 바뀌어요"
          add="사람 추가"
          max={16}
          list={fans}
          onAdd={
            open(fans).length
              ? () =>
                  edit(
                    (w) =>
                      void w.inventory!.tastes.push({
                        actor: open(fans)[0],
                        item: i.id,
                        affinity: 5,
                      }),
                  )
              : undefined
          }
        >
          {(t) => (
            <>
              <Select
                bare
                className="min-w-[140px] flex-1"
                label="받는 사람"
                value={t.actor}
                onChange={(v) =>
                  edit(
                    (w) =>
                      void (w.inventory!.tastes.find(
                        (x) => x.item === i.id && x.actor === t.actor,
                      )!.actor = v),
                  )
                }
                options={[t.actor, ...open(fans)].map((n) => [n, n])}
              />
              <label className="flex items-center gap-1.5 text-[13px] text-[#71717A]">
                호감
                <NumberInput
                  bare
                  label={t.actor + " 호감"}
                  value={t.affinity}
                  onChange={(n) =>
                    edit(
                      (w) =>
                        void (w.inventory!.tastes.find(
                          (x) => x.item === i.id && x.actor === t.actor,
                        )!.affinity = Math.max(
                          -100,
                          Math.min(100, Math.round(n ?? 0)),
                        )),
                    )
                  }
                />
              </label>
              <Square
                icon="x"
                bare
                label={t.actor + " 빼기"}
                size={36}
                onClick={() =>
                  edit(
                    (w) =>
                      void (w.inventory!.tastes = w.inventory!.tastes.filter(
                        (x) => x.item !== i.id || x.actor !== t.actor,
                      )),
                  )
                }
              />
            </>
          )}
        </Rows>
        {gates.length > 0 && (
          <Toggles
            label="이 물건이 있어야 할 수 있는 행동"
            options={[...new Set(gates.map((r) => r.command!))]}
            value={[
              ...new Set(
                gates.flatMap((r) =>
                  r.needs?.some((n) => n.item === i.id) ? [r.command!] : [],
                ),
              ),
            ]}
            onChange={(list) =>
              edit((w) => {
                for (const r of w.rules) {
                  if (!r.command || r.transaction || r.challenge) continue;
                  const on = list.includes(r.command);
                  if (on === !!r.needs?.some((n) => n.item === i.id)) continue;
                  const rest = (r.needs ?? []).filter((n) => n.item !== i.id);
                  if (on)
                    rest.push({
                      item: i.id,
                      count: 1,
                      owner: "player",
                      equipped: false,
                    });
                  if (rest.length) r.needs = rest;
                  else delete r.needs;
                }
              })
            }
          />
        )}
      </Group>
    </>
  );
}
export function Items() {
  const { item, select } = useEditor();
  const { w, wrong, edit, ready } = useWorld();
  const list = w?.inventory?.items ?? [];
  const add = (copy?: Item) => {
    const taken = list.map((x) => x.id);
    const name = copy?.id ?? "새 아이템";
    edit((w) => {
      w.inventory ??= {
        currency: "골드",
        items: [],
        stock: [],
        wallets: [{ owner: "player", balance: 0 }],
        prices: [],
        tastes: [],
      };
      w.inventory.items.push({
        ...(copy
          ? structuredClone(copy)
          : { unique: false, consumable: true, kind: "회복약", hp: 20 }),
        id: taken.includes(name) ? another(name, taken) : name,
      } as Item);
    });
    select(list.length + 1);
  };
  if (!ready || !w?.inventory)
    return (
      <Begin
        title="아이템을 만들어 보세요"
        note="회복약, 무기와 방어구, 선물, 이야기를 여는 열쇠까지 100개까지 만들 수 있어요."
        action="새 아이템"
        onAdd={() => add()}
      />
    );
  const at = Math.min(item, list.length);
  const i = list[at - 1];
  const bag = w.inventory;
  return (
    <>
      <Column
        title="아이템"
        total={list.length}
        max={100}
        selected={at}
        onSelect={select}
        onAdd={() => add()}
        addLabel="새 아이템"
        items={[
          {
            key: "base",
            index: 0,
            title: "기본 설정",
            note: "돈 · " + bag.currency,
          },
          ...list.map((x, n) => ({
            key: x.id + n,
            index: n + 1,
            title: x.id,
            note: brief(x),
            tag: x.unique ? <Chip tone="pink">하나뿐</Chip> : undefined,
          })),
        ]}
      />
      <Main>
        <Head
          title={i ? i.id : "아이템"}
          note={i ? undefined : "모든 아이템에 함께 쓰는 설정이에요."}
        >
          {i && (
            <>
              <Button
                icon="copy"
                disabled={list.length >= 100}
                onClick={() => add(i)}
              >
                복제
              </Button>
              <Button
                icon="trash"
                onClick={() => {
                  edit((w) => dropItem(w, i.id), "‘" + i.id + "’ 삭제");
                  select(at - 1);
                }}
              >
                삭제
              </Button>
            </>
          )}
        </Head>
        <Wrong on={wrong} />
        {i ? (
          <One key={at} w={w} i={i} edit={edit} />
        ) : (
          <Group title="돈">
            <div className="flex gap-3">
              <Input
                className="flex-1"
                label="돈의 이름"
                max={10}
                value={bag.currency}
                onChange={(v) => edit((w) => void (w.inventory!.currency = v))}
              />
              <NumberInput
                label="처음 가진 돈"
                value={
                  bag.wallets.find((x) => x.owner === "player")?.balance ?? 0
                }
                onChange={(n) =>
                  edit((w) => {
                    const bag = w.inventory!;
                    bag.wallets = [
                      ...bag.wallets.filter((x) => x.owner !== "player"),
                      {
                        owner: "player",
                        balance: Math.max(0, Math.round(n ?? 0)),
                      },
                    ];
                  })
                }
              />
            </div>
            <p className="text-[13px] text-[#71717A]">
              주인공 상태값에 같은 이름의 숫자가 있으면 그 값과 한 지갑으로
              써요.
            </p>
          </Group>
        )}
      </Main>
    </>
  );
}
