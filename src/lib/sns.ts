import { recallRule } from "./foreshadow";
import { z } from "zod";
import { blocks } from "./script";
import { field } from "./studio";

// LINK is a messenger between one person and the reader. What it sends is
// written beforehand, so it is free. The reader answers in their own
// words, and that costs.
const words = (n: number) => field(n).min(1);
const id = z.uuid().toLowerCase();
const turns = z.int().min(0).max(1000);
const level = z.int().min(0).max(7);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const person = z.object({
  name: words(40),
  // The one readers see.
  short: words(12),
  color,
  picture: id.nullable(),
});
const note = z.object({
  recall: recallRule.optional(),
  id,
  who: words(40),
  // Turns since this person first spoke in the talk, and how close they are.
  after: turns,
  stage: level,
  lines: z.array(words(120)).min(1).max(8),
});
export const sheet = z
  .object({
    people: z.array(person).min(1).max(50),
    link: z.array(note).max(400),
  })
  .superRefine((s, ctx) => {
    const names = s.people.map((p) => p.name);
    if (
      s.link.some(
        (n) =>
          n.lines.some((l) => l.includes("{기억}")) &&
          n.recall?.channel !== "LINK",
      )
    )
      ctx.addIssue("기억 인용은 복선 문자에만 쓸 수 있어요.");
    const ids = s.link.map((x) => x.id);
    const known = (who: string) => names.includes(who);
    if (new Set(names).size < names.length)
      ctx.addIssue("같은 인물이 두 번 있어요.");
    if (new Set(ids).size < ids.length) ctx.addIssue("같은 글이 두 번 있어요.");
    if (!s.link.every((x) => known(x.who)))
      ctx.addIssue("글쓴이가 인물 목록에 없어요.");
  });
export type Sheet = z.infer<typeof sheet>;
export type Person = Sheet["people"][number];
export type Note = Sheet["link"][number];
// Written by the reader after one message, and what came back.
export type Said = {
  id: string;
  who: string;
  item: string;
  text: string;
  lines: string[];
};

export const picturesOf = (s: Sheet) => [
  ...new Set(s.people.flatMap((x) => (x.picture ? [x.picture] : []))),
];
const flat = (s: string) => s.normalize("NFKC").toLowerCase().trim();
// The turn each person first spoke at. The prologue is turn nought.
export function meetings(names: string[], texts: string[]) {
  const met = new Map<string, number>();
  texts.forEach((text, turn) => {
    for (const b of blocks(text)) {
      if (!b.speaker || (b.kind !== "dialogue" && b.kind !== "monologue"))
        continue;
      const said = flat(b.speaker);
      const who = names.find(
        (n) => flat(n) === said || flat(n).split(/\s/)[0] === said,
      );
      if (who && !met.has(who)) met.set(who, turn);
    }
  });
  return met;
}
export type State = {
  turns: number;
  met: Map<string, number>;
  // How far each relation has come, and what it is called now.
  bonds: Map<string, { level: number; of?: number; title?: string }>;
  // What was read. It stays, even after the story is turned back.
  seen: Set<string>;
  said: Said[];
  delivered?: Note[];
};
type Face = {
  name: string;
  short: string;
  color: string;
  picture: string | null;
};
export type Talk = Face & {
  bond: string | null;
  // How many steps of the relation are behind them, out of how many.
  step: { at: number; of: number } | null;
  // Whether playing on can bring another message.
  more: boolean;
  notes: {
    id: string;
    lines: string[];
    talk: Pick<Said, "id" | "text" | "lines">[];
    seen: boolean;
  }[];
};
export type Sns = {
  title: string;
  // Everyone who has an account, met or not.
  people: number;
  // What one answer in the reader's own words costs.
  price: number;
  link: Talk[];
};
// What is open in one talk. Nothing else of the sheet leaves the server.
export function unfold(s: Sheet, now: State, say: (text: string) => string) {
  const level = (who: string) => now.bonds.get(who)?.level ?? 0;
  const face = ({ name, short, color, picture }: Person): Face => ({
    name,
    short,
    color,
    picture,
  });
  const link = s.people.flatMap((p): Talk[] => {
    const since = now.met.get(p.name);
    const notes: Talk["notes"] = [];
    const tie = now.bonds.get(p.name);
    const said = now.said.filter((x) => x.who === p.name);
    const all = [
      ...s.link.filter((n) => !n.recall),
      ...(now.delivered ?? []),
    ].filter((n) => n.who === p.name);
    for (const n of all) {
      const seen = now.seen.has(n.id);
      if (
        !seen &&
        !now.delivered?.includes(n) &&
        (since === undefined ||
          now.turns - since < n.after ||
          level(p.name) < n.stage)
      )
        // Later ones may ask less. They do not wait for this one.
        continue;
      notes.push({
        id: n.id,
        lines: n.lines.map(say),
        talk: said
          .filter((x) => x.item === n.id)
          .map(({ id, text, lines }) => ({ id, text, lines })),
        seen,
      });
    }
    // The author may take a message away. What was paid for stays.
    const lost = said.filter((x) => !notes.some((n) => n.id === x.item));
    notes[0]?.talk.unshift(
      ...lost.map(({ id, text, lines }) => ({ id, text, lines })),
    );
    return notes.length
      ? [
          {
            ...face(p),
            bond: tie?.title ?? null,
            step: tie?.of ? { at: tie.level + 1, of: tie.of } : null,
            more: notes.length < all.length,
            notes,
          },
        ]
      : [];
  });
  return { link };
}
