import { used, worn, type inventory } from "./inventory";
import type { challenge } from "./combat";
import type { transaction } from "./inventory";
import type { z } from "zod";
type Command = {
  command: string;
  intent: string;
  challenge?: z.infer<typeof challenge>;
  transaction?: z.infer<typeof transaction>;
};
// Commands every item brings along, in a fixed order: chats replay them by
// their place in the list. Items without a kind keep to the written rules.
export function kit(
  bag: z.infer<typeof inventory> | undefined,
  fights: boolean,
): Command[] {
  const list: Command[] = [];
  for (const i of bag?.items ?? []) {
    if (!i.kind) continue;
    if (fights && used.some((k) => k === i.kind))
      list.push({
        command: "사용 · " + i.id,
        intent: i.id + " 사용하기",
        challenge: { kind: i.kind === "성장약" ? "grow" : "use", item: i.id },
      });
    if (worn.some((k) => k === i.kind))
      for (const [op, name, verb] of [
        ["equip", "장착", "착용하기"],
        ["unequip", "해제", "벗기"],
      ] as const)
        list.push({
          command: name + " · " + i.id,
          intent: i.id + " " + verb,
          transaction: { op, item: i.id, owner: "player" },
        });
    for (const p of bag!.prices.filter((p) => p.item === i.id))
      for (const [op, name] of [
        ["buy", "구매"],
        ["sell", "판매"],
      ] as const)
        if (op === "buy" || i.kind !== "중요한 물건")
          list.push({
            command: [name, i.id, p.actor].join(" · "),
            intent: p.actor + "에게 " + i.id + " " + name,
            transaction: { op, item: i.id, actor: p.actor, count: 1 },
          });
    for (const t of bag!.tastes.filter((t) => t.item === i.id))
      list.push({
        command: ["선물", i.id, t.actor].join(" · "),
        intent: t.actor + "에게 " + i.id + " 선물",
        transaction: { op: "gift", item: i.id, actor: t.actor, count: 1 },
      });
  }
  return list;
}
