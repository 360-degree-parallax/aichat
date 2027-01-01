// Every work has its own light: one colour and one lettering on all its pages.
export const toneNames = [
  "violet",
  "crimson",
  "cobalt",
  "rose",
  "amber",
  "jade",
] as const;
export type Tone = (typeof toneNames)[number];
export const tones: Record<
  Tone,
  { name: string; key: string; high: string; deep: string; font: string }
> = {
  violet: {
    name: "보라",
    key: "#9b2be0",
    high: "#f1c4ff",
    deep: "#10041c",
    font: "Song Myung",
  },
  crimson: {
    name: "진홍",
    key: "#c8142a",
    high: "#ffc9bd",
    deep: "#190306",
    font: "Song Myung",
  },
  cobalt: {
    name: "남색",
    key: "#2f66d8",
    high: "#d6e6ff",
    deep: "#030a1a",
    font: "Hahmlet",
  },
  rose: {
    name: "장미",
    key: "#d93a74",
    high: "#ffdbe7",
    deep: "#1b040e",
    font: "Diphylleia",
  },
  amber: {
    name: "호박",
    key: "#b87412",
    high: "#ffe9b8",
    deep: "#160c01",
    font: "Yeon Sung",
  },
  jade: {
    name: "비취",
    key: "#0f8f7c",
    high: "#c9fff1",
    deep: "#011311",
    font: "Hahmlet",
  },
};
// A work without a chosen colour always gets the same one.
export const toneOf = (id: string, tone?: string | null): Tone =>
  toneNames.find((t) => t === tone) ??
  toneNames[
    [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) %
      toneNames.length
  ];
