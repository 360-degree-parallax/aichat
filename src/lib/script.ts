// The one text format shared by prologues, model answers and the editor.
type Art = {
  name: string;
  portrait?: string;
  expressions: { mood: string; assetId: string }[];
};
export type Look = {
  portrait?: string;
  background?: string;
  expressions: { mood: string; assetId: string }[];
  scenes: { keywords: string[]; assetId: string }[];
  // Present only in rooms opened from a work.
  cast?: Art[];
  places?: { name: string; assetId: string }[];
  media?: { name: string; assetId: string }[];
};
export type Block = {
  kind:
    "narration" | "dialogue" | "monologue" | "player" | "background" | "media";
  speaker: string | null;
  text: string;
  mood?: string;
};
export type Frame = Block & {
  portrait: string | null;
  background: string | null;
  media?: string;
};
const same = (a: string, b: string) =>
  a.normalize("NFKC").toLowerCase() === b.normalize("NFKC").toLowerCase();

export function parse(line: string): Block {
  const cue = /^\[(배경|상황)\|([^|\[\]]{1,60})\]$/.exec(line);
  if (cue?.[2].trim())
    return {
      kind: cue[1] === "배경" ? "background" : "media",
      speaker: null,
      text: cue[2].trim(),
    };
  const match =
    /^\[(대사|독백)\|([^|\[\]]{1,60})(?:\|([^|\[\]]{0,40}))?\]\s*(.+)$/.exec(
      line,
    );
  if (!match || !match[2].trim() || !match[4].trim())
    return { kind: "narration", speaker: null, text: line };
  return {
    kind: match[1] === "대사" ? "dialogue" : "monologue",
    speaker: match[2].trim(),
    text: match[4].trim(),
    ...(match[3]?.trim() ? { mood: match[3].trim() } : {}),
  };
}
export const blocks = (text: string) =>
  text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(parse);

export function write(b: Block) {
  const text = b.text.replace(/\s*\n\s*/g, " ").trim();
  if (b.kind === "background" || b.kind === "media")
    return "[" + (b.kind === "background" ? "배경" : "상황") + "|" + text + "]";
  if (!b.speaker || b.kind === "narration") return text;
  return (
    "[" +
    (b.kind === "dialogue" ? "대사" : "독백") +
    "|" +
    b.speaker +
    (b.mood ? "|" + b.mood : "") +
    "] " +
    text
  );
}
// Put blocks on stage. Cues change what is shown and are never read aloud.
export function stage(
  list: Block[],
  look: Look | null,
  background: string | null,
  mood?: string,
): Frame[] {
  const frames: Frame[] = [];
  for (const b of list) {
    if (b.kind === "background") {
      background =
        look?.places?.find((p) => same(p.name, b.text))?.assetId ?? background;
      continue;
    }
    if (b.kind === "media") {
      const media = look?.media?.find((m) => same(m.name, b.text))?.assetId;
      if (media)
        frames.push({ ...b, media, portrait: null, background, speaker: null });
      continue;
    }
    const who = b.speaker
      ? look?.cast?.find((c) => same(c.name, b.speaker!))
      : undefined;
    const feeling = b.mood ?? (who === look?.cast?.[0] ? mood : undefined);
    const face =
      feeling && who?.expressions.find((e) => same(e.mood, feeling))?.assetId;
    frames.push({
      ...b,
      portrait: face || who?.portrait || null,
      background,
    });
  }
  return frames;
}
export function lookOf(d: {
  cast: {
    name: string;
    visuals?: { portrait?: string; expressions: Art["expressions"] };
  }[];
  backgrounds?: { name: string; assetId?: string; keywords: string[] }[];
  media?: { items: { name: string; assetId: string }[] };
}): Look {
  const cast = d.cast.map((c) => ({
    name: c.name,
    portrait: c.visuals?.portrait,
    expressions: c.visuals?.expressions ?? [],
  }));
  const places = (d.backgrounds ?? []).flatMap((b) =>
    b.assetId ? [{ ...b, assetId: b.assetId }] : [],
  );
  return {
    portrait: cast[0]?.portrait,
    expressions: cast[0]?.expressions ?? [],
    background: places.find((b) => !b.keywords.length)?.assetId,
    scenes: places
      .filter((b) => b.keywords.length)
      .map(({ keywords, assetId }) => ({ keywords, assetId })),
    cast,
    places: places.map(({ name, assetId }) => ({ name, assetId })),
    media: (d.media?.items ?? []).map(({ name, assetId }) => ({
      name,
      assetId,
    })),
  };
}
// Korean particles depend on the final consonant of the name they follow.
const particles: [string, string][] = [
  ["은", "는"],
  ["이", "가"],
  ["을", "를"],
  ["과", "와"],
];
export function named(text: string, name: string) {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  const closed = code >= 0 && code < 11172 && code % 28 > 0;
  return text.replace(
    /\{user\}(은|는|이|가|을|를|과|와)?(?![가-힣])|\{user\}/g,
    (_, p?: string) => {
      const pair = particles.find((x) => x.includes(p ?? ""));
      return name + (pair && p ? pair[closed ? 0 : 1] : (p ?? ""));
    },
  );
}
