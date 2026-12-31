// What the public catalogue sends. Shared with the browser, so no server imports.
export type Card = {
  id: string;
  version: number;
  summary: string;
  title: string;
  intro: string;
  tagline: string;
  genre: string;
  // Age label. "rating" is the average of reader reviews.
  ageRating: string | null;
  tags: string[];
  // The author's nickname, when they made a profile.
  nickname: string | null;
  author: string;
  cover: string | null;
  gallery: string[];
  teaser: { speaker: string; text: string; asset: string | null }[];
  cast: {
    name: string;
    age: number | null;
    job: string;
    line: string;
    traits: string[];
    image: string | null;
  }[];
  starts: string[];
  startCards: {
    title: string;
    when: string;
    where: string;
    role: string;
    image: string | null;
  }[];
  focus: Record<string, [number, number]>;
  lucidOnly: boolean;
  shelves: string[];
  plays: number;
  likes: number;
  liked: boolean;
  bookmarked: boolean;
  comments: number;
};
