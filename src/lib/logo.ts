// A title drawn as a logotype: one phrase stands large and the rest lines up
// with it. The writer picks the look and, if they like, the phrase.
export const logoNames = [
  "pearl",
  "gilt",
  "brush",
  "poster",
  "neon",
  "romance",
  "ink",
  "film",
] as const;
export type LogoName = (typeof logoNames)[number];
export type Lettering = { style: LogoName; accent?: string };
export const logoOf = (style?: string | null): LogoName =>
  logoNames.find((n) => n === style) ?? "pearl";
// What a work shows under its title.
export const keywords = (tags: string[] = [], genre = "") =>
  [
    ...new Set(
      [...tags, genre].filter((t) => t && t !== "여성향" && t !== "남성향"),
    ),
  ].slice(0, 3);

const long = (words: string[]) => words.join(" ").length;
// The opening words, until there is enough to carry the whole title.
function opening(words: string[]) {
  let n = 1;
  while (n < words.length && long(words.slice(0, n)) < 4) n++;
  return words.length - n === 1 && long(words) <= 8 ? words.length : n;
}
// Small lines stay short enough to be read next to the large one.
function small(words: string[]) {
  if (!words.length) return [];
  if (long(words) <= 13 || words.length === 1) return [words.join(" ")];
  let cut = 1;
  for (let i = 1; i < words.length; i++)
    if (
      Math.abs(long(words.slice(0, i)) - long(words.slice(i))) <
      Math.abs(long(words.slice(0, cut)) - long(words.slice(cut)))
    )
      cut = i;
  return [words.slice(0, cut).join(" "), words.slice(cut).join(" ")];
}
export function lockup(title: string, accent?: string) {
  const words = title.trim().split(/\s+/).filter(Boolean);
  const wanted = (accent ?? "").trim().split(/\s+/).filter(Boolean);
  let from = wanted.length
    ? words.findIndex((_, i) => wanted.every((w, n) => words[i + n] === w))
    : -1;
  let n = wanted.length;
  if (from < 0) {
    from = 0;
    n = opening(words);
  }
  return [
    ...small(words.slice(0, from)).map((text) => ({ text, large: false })),
    { text: words.slice(from, from + n).join(" "), large: true },
    ...small(words.slice(from + n)).map((text) => ({ text, large: false })),
  ];
}
