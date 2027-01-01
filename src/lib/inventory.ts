import { z } from "zod";
const key = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((x) => !x.includes("\0"));
const qty = z.int().min(1).max(10000),
  money = z.int().min(0).max(100000000);
const stack = { item: key, count: qty.default(1) };
const peer = { ...stack, actor: key };
export const inventory = z.strictObject({
  currency: key.default("골드"),
  items: z
    .array(
      z.strictObject({
        id: key,
        unique: z.boolean().default(false),
        slot: key.optional(),
        consumable: z.boolean().default(false),
      }),
    )
    .min(1)
    .max(100),
  stock: z
    .array(z.strictObject({ ...stack, owner: key }))
    .max(256)
    .default([]),
  wallets: z
    .array(z.strictObject({ owner: key, balance: money }))
    .max(65)
    .default([]),
  prices: z
    .array(
      z.strictObject({
        actor: key,
        item: key,
        buy: money.min(1),
        sell: money.min(1),
      }),
    )
    .max(128)
    .default([]),
  tastes: z
    .array(
      z.strictObject({
        actor: key,
        item: key,
        affinity: z.int().min(-100).max(100),
      }),
    )
    .max(128)
    .default([]),
});
export const needs = z
  .array(
    z.strictObject({
      ...stack,
      owner: key.default("player"),
      equipped: z.boolean().default(false),
    }),
  )
  .min(1)
  .max(8)
  .optional();
export const transaction = z
  .discriminatedUnion("op", [
    z.strictObject({ ...stack, op: z.enum(["pickup", "consume", "lose"]) }),
    z.strictObject({
      op: z.enum(["equip", "unequip"]),
      item: key,
      owner: key.default("player"),
    }),
    z.strictObject({ ...peer, op: z.enum(["buy", "sell", "gift", "receive"]) }),
    z.strictObject({
      ...peer,
      op: z.literal("swap"),
      take: key,
      amount: qty.default(1),
    }),
  ])
  .optional();
type Config = z.infer<typeof inventory>;
type Tx = z.infer<typeof transaction>;
type Needs = z.infer<typeof needs>;
const pair = (owner: string, item: string) => JSON.stringify([owner, item]);
const distinct = (xs: string[]) => new Set(xs).size === xs.length;
export function validateStock(
  c: Config | undefined,
  actors: Set<string>,
  entries: { needs?: Needs; transaction?: Tx; at?: string }[],
) {
  if (!c) return entries.every((e) => !e.needs && !e.transaction);
  const items = new Map(c.items.map((x) => [x.id, x]));
  const owner = (id: string) => id === "player" || actors.has(id);
  const list = [...c.prices, ...c.tastes];
  const index = (x: { actor: string; item: string }) => pair(x.actor, x.item);
  return (
    items.size === c.items.length &&
    distinct(c.wallets.map((w) => w.owner)) &&
    c.wallets.every((w) => owner(w.owner)) &&
    distinct(c.stock.map((x) => pair(x.owner, x.item))) &&
    c.stock.every(
      (x) => (owner(x.owner) || x.owner === "world") && items.has(x.item),
    ) &&
    c.items.every(
      (i) =>
        !i.unique ||
        c.stock.reduce((n, x) => n + (x.item === i.id ? x.count : 0), 0) <= 1,
    ) &&
    distinct(c.prices.map(index)) &&
    distinct(c.tastes.map(index)) &&
    list.every((x) => actors.has(x.actor) && items.has(x.item)) &&
    c.prices.every((x) => x.sell <= x.buy) &&
    entries.every((e) => {
      if (
        e.needs?.some(
          (x) =>
            !owner(x.owner) ||
            !items.has(x.item) ||
            (x.equipped && !items.get(x.item)?.slot),
        )
      )
        return false;
      const t = e.transaction;
      if (!t) return true;
      const item = items.get(t.item);
      if (!item) return false;
      if ("actor" in t && !actors.has(t.actor)) return false;
      switch (t.op) {
        case "pickup":
          return !!e.at;
        case "consume":
          return item.consumable;
        case "equip":
        case "unequip":
          return owner(t.owner) && !!item.slot;
        case "buy":
        case "sell":
          return c.prices.some((x) => index(x) === index(t));
        case "swap":
          return items.has(t.take) && t.take !== t.item;
        default:
          return true;
      }
    })
  );
}
export function possessions(c: Config, locations: Map<string, string>) {
  const player = "player";
  const counts = new Map(c.stock.map((x) => [pair(x.owner, x.item), x.count]));
  const balances = new Map(c.wallets.map((x) => [x.owner, x.balance]));
  const gear = new Map<string, string>(),
    bonus = new Map<string, number>(),
    given = new Set<string>();
  const defs = new Map(c.items.map((x) => [x.id, x]));
  const amount = (who: string, id: string) => counts.get(pair(who, id)) ?? 0;
  const balance = (who: string) => balances.get(who) ?? 0;
  const slot = (who: string, id: string) => pair(who, defs.get(id)!.slot!);
  const worn = (who: string, id: string) => gear.get(slot(who, id)) === id;
  const has = (conditions: Needs) =>
    !conditions ||
    conditions.every(
      (x) =>
        amount(x.owner, x.item) >= x.count &&
        (!x.equipped || worn(x.owner, x.item)),
    );
  function move(from: string, to: string | null, id: string, n: number) {
    const left = amount(from, id) - n;
    counts.set(pair(from, id), left);
    if (!left && worn(from, id)) gear.delete(slot(from, id));
    if (to) counts.set(pair(to, id), amount(to, id) + n);
  }
  // All preconditions precede mutations, including both legs of barter.
  function plan(t: NonNullable<Tx>) {
    const id = t.item;
    if ("owner" in t) {
      if (
        locations.get(t.owner) !== locations.get(player) ||
        !amount(t.owner, id) ||
        worn(t.owner, id) === (t.op === "equip")
      )
        return;
      return () => {
        if (t.op === "equip") gear.set(slot(t.owner, id), id);
        else gear.delete(slot(t.owner, id));
      };
    }
    if ("actor" in t && locations.get(t.actor) !== locations.get(player))
      return;
    const from =
      t.op === "pickup"
        ? "world"
        : t.op === "buy" || t.op === "receive"
          ? t.actor
          : player;
    if (amount(from, id) < t.count) return;
    let pay: (() => void) | undefined;
    if (t.op === "buy" || t.op === "sell") {
      const price = c.prices.find((x) => x.actor === t.actor && x.item === id)!;
      const cost = price[t.op] * t.count,
        payer = t.op === "buy" ? player : t.actor;
      if (balance(payer) < cost) return;
      pay = () => {
        balances.set(payer, balance(payer) - cost);
        balances.set(from, balance(from) + cost);
      };
    }
    if (t.op === "swap" && amount(t.actor, t.take) < t.amount) return;
    return () => {
      pay?.();
      if (t.op === "swap") move(t.actor, player, t.take, t.amount);
      if (t.op === "gift") {
        const k = pair(t.actor, id);
        if (!given.has(k)) {
          given.add(k);
          const delta =
            c.tastes.find((x) => x.actor === t.actor && x.item === id)
              ?.affinity ?? 0;
          bonus.set(
            t.actor,
            Math.max(-100, Math.min(100, (bonus.get(t.actor) ?? 0) + delta)),
          );
        }
      }
      move(
        from,
        from !== player ? player : "actor" in t ? t.actor : null,
        id,
        t.count,
      );
    };
  }
  function apply(t: NonNullable<Tx>) {
    const run = plan(t);
    run?.();
    return !!run;
  }
  function view(privateView: boolean) {
    const bag = (owner: string) =>
      c.items.flatMap(({ id }) =>
        amount(owner, id)
          ? [{ item: id, count: amount(owner, id), equipped: worn(owner, id) }]
          : [],
      );
    return {
      currency: c.currency,
      balance: balance(player),
      items: bag(player),
      offers: c.prices
        .filter((x) => locations.get(x.actor) === locations.get(player))
        .map((x) => ({ ...x, available: amount(x.actor, x.item) > 0 })),
      gifts: [...bonus].map(([actor, affinity]) => ({ actor, affinity })),
      ...(privateView
        ? {
            owners: [
              "world",
              ...[...locations.keys()].filter((x) => x !== player),
            ].map((owner) => ({
              owner,
              balance: balance(owner),
              items: bag(owner),
            })),
          }
        : {}),
    };
  }
  return {
    view,
    apply,
    // Asks whether apply would succeed, without moving anything.
    can: (t: NonNullable<Tx>) => !!plan(t),
    has,
    worn,
    amount,
    settle: (
      cash: number,
      item: string | undefined,
      count: number,
      actor: string | undefined,
      delta: number,
    ) => {
      const paid = Math.max(0, Math.min(cash, 100000000 - balance(player)));
      if (paid) balances.set(player, balance(player) + paid);
      const gained =
        item &&
        defs.has(item) &&
        amount("world", item) >= count &&
        amount(player, item) + count <= 10000
          ? count
          : 0;
      if (item && gained) move("world", player, item, gained);
      let change = 0;
      if (actor && delta) {
        const prev = bonus.get(actor) ?? 0;
        change = Math.max(-100, Math.min(100, prev + delta)) - prev;
        bonus.set(actor, prev + change);
      }
      return { currency: c.currency, paid, item, gained, actor, change };
    },
    award: (id: string, count: number) => move("world", player, id, count),
    affinity: (actor?: string) => (actor ? (bonus.get(actor) ?? 0) : 0),
  };
}
