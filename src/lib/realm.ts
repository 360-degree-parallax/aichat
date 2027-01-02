// The world behind a story. Each talk has its own, and its pages open one by
// one as the talk goes on. Flares open a page before its turn.
export const steps = [0, 100, 200] as const;
export type Opens = (typeof steps)[number];
export const priceOf = (at: number) => (at >= 200 ? 4000 : at ? 2000 : 0);
export const maxPages = 12;
export const icons = [
  "chat",
  "bell",
  "flag",
  "image",
  "play",
  "book",
  "star",
  "heart",
  "key",
  "box",
  "clock",
  "globe",
] as const;
export type Face = {
  name: string;
  note: string;
  color: string;
  icon: (typeof icons)[number];
};
export type Sheet = Face & {
  source: string;
  opensAt: Opens;
  // One of the work's own pictures, shown behind the name.
  picture: string | null;
};
export type Live = Sheet & { code: string };
export type Draft = Sheet & {
  id: string;
  version: number;
  // Whether readers have it, and whether it has been edited since.
  live: boolean;
  changed: boolean;
};
// What a page is told about the talk it belongs to. Nothing else reaches it.
export type Story = {
  title: string;
  player: string;
  round: number;
  turns: number;
  day: number | null;
  cast: { name: string }[];
  stats: {
    name: string;
    who: string | null;
    value: string | number | null;
    unit: string;
  }[];
};
export type Page = Face & { id: string; code: string; data: unknown };
// What a reader may see of every page, open or not.
export type Place = {
  id: string;
  name: string;
  note: string;
  picture: string | null;
  opensAt: number;
  price: number;
  open: boolean;
};
export type World = {
  turns: number;
  flare: number;
  // Whether flares can be bought at the moment.
  selling: boolean;
  places: Place[];
  workId: string;
  pages: Page[];
  story: Story;
  // Names a page may ask a picture by.
  images: Record<string, string>;
};
// Dark or white letters, whichever reads better on a page's own colour.
export function ink(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(color.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? "#14121a" : "#ffffff";
}
