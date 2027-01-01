// Who the reader is in a story, told to the writer with the name.
export const genders = ["여성", "남성", "안 밝힘"] as const;
export type Gender = (typeof genders)[number];
export const genderLine = (gender?: string) =>
  gender === "여성" || gender === "남성" ? "\n성별: " + gender : "";

// Whom a work is written for. It is one of the work's tags.
export const aims = ["여성향", "남성향"] as const;
export const tastes = [...aims, "둘 다"] as const;
export type Taste = (typeof tastes)[number];
// Works for the reader's taste come first and those for the other one last.
// Nothing is hidden, and the order inside each group stays.
export function byTaste<T extends { tags: string[] }>(works: T[], taste = "") {
  const other = aims.find((a) => a !== taste);
  if (!(aims as readonly string[]).includes(taste)) return works;
  const place = (w: T) =>
    w.tags.includes(taste) ? 0 : w.tags.includes(other!) ? 2 : 1;
  return [...works].sort((a, b) => place(a) - place(b));
}
// A work is for one side or for everyone.
export const aimed = (tags: string[], aim: string) => [
  ...(aim ? [aim] : []),
  ...tags.filter((t) => !(aims as readonly string[]).includes(t)),
];
