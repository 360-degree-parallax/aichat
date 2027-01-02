import { used, worn, type inventory } from "./inventory";
import type { challenge } from "./combat";
import type { transaction } from "./inventory";
import type { z } from "zod";
type Command = {
  command: string;
  intent: string;
  // What the reader's own line says instead of the command.
  alias?: string;
  // Done at once, without an answer and without credits.
  freeAction?: true;
  challenge?: z.infer<typeof challenge>;
  transaction?: z.infer<typeof transaction>;
};
const gift = (item: string, actor: string): Command => ({
  command: ["선물", item, actor].join(" · "),
  intent: actor + "에게 " + item + " 선물",
  alias: actor + "에게 " + item + " 선물하기",
  transaction: { op: "gift", item, actor, count: 1 },
});
// Commands every item brings along, in a fixed order: chats replay them by
// their place in the list. Items without a kind keep to the written rules.
export function kit(
  bag: z.infer<typeof inventory> | undefined,
  fights: boolean,
  people: string[] = [],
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
          freeAction: true,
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
            freeAction: true,
            transaction: { op, item: i.id, actor: p.actor, count: 1 },
          });
    for (const t of bag!.tastes.filter((t) => t.item === i.id))
      list.push(gift(i.id, t.actor));
  }
  // Anyone can be handed a present. Were only those who care for it offered,
  // the list would give their tastes away. Last, so no older place moves.
  for (const i of bag?.items ?? [])
    if (i.kind === "선물")
      for (const who of people)
        if (!bag!.tastes.some((t) => t.item === i.id && t.actor === who))
          list.push(gift(i.id, who));
  return list;
}
