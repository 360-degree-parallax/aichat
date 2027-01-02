import type { Look } from "./script";

// The pictures a work already has, for the screens where no one is speaking:
// the place of the day, the faces of those in it, and the foe being fought.
export type Scenery = {
  place?: string;
  foe?: string;
  // The turn that brought the reader there.
  since?: number;
  people: Record<string, string>;
};
const flat = (s: string) => s.toLowerCase().replace(/[\s·_-]/g, "");
// The picture of a place, by its name.
export function pictured(
  look: Pick<Look, "places" | "scenes"> | null,
  place?: string,
): string | undefined {
  const at = place && flat(place);
  // "04-1F 로비" is the picture of "1F 로비". The longest match
  // wins, since one place is often named after the building around it.
  const named = [
    ...(look?.places ?? []).map((p) => ({ word: p.name, id: p.assetId })),
    ...(look?.scenes ?? []).flatMap((s) =>
      s.keywords.map((word) => ({ word, id: s.assetId })),
    ),
  ]
    .map(({ word, id }) => ({ word: flat(word), id }))
    .filter(
      ({ word }) =>
        at && word.length > 1 && (word.includes(at) || at.includes(word)),
    )
    .sort(
      (a, b) =>
        +b.word.includes(at!) - +a.word.includes(at!) ||
        b.word.length - a.word.length,
    );
  return named[0]?.id;
}
export function scenery(
  look: Pick<Look, "cast" | "places" | "scenes"> | null,
  place?: string,
  foe?: string,
  since?: number,
): Scenery {
  const here = pictured(look, place);
  return {
    ...(here ? { place: here } : {}),
    ...(foe ? { foe } : {}),
    ...(since === undefined ? {} : { since }),
    people: Object.fromEntries(
      (look?.cast ?? []).flatMap((c) =>
        c.portrait ? [[c.name, c.portrait]] : [],
      ),
    ),
  };
}
