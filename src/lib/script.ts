import { builtin, effect, silence } from "./cue";
import type { Effect, Motion, Sound } from "./cue";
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
  places?: { name: string; assetId: string; music?: string }[];
  media?: { name: string; assetId: string }[];
  motions?: Record<string, Motion>;
  sounds?: { name: string; assetId: string; volume: number }[];
  music?: string;
};
export type Block = {
  kind:
    | "narration"
    | "dialogue"
    | "monologue"
    | "player"
    | "background"
    | "media"
    | "effect"
    | "music"
    | "sound";
  speaker: string | null;
  text: string;
  mood?: string;
};
export type Frame = Block & {
  portrait: string | null;
  background: string | null;
  media?: string;
  // How each picture on this line moves, by its id.
  motions?: Record<string, Motion>;
  effects?: Effect[];
  sounds?: Sound[];
  // null is a wanted silence.
  music?: Sound | null;
};
const cues = {
  배경: "background",
  상황: "media",
  연출: "effect",
  음악: "music",
  효과음: "sound",
} as const;
export const isCue = (b: Block) =>
  (Object.values(cues) as string[]).includes(b.kind);
const same = (a: string, b: string) =>
  a.normalize("NFKC").toLowerCase() === b.normalize("NFKC").toLowerCase();

export function parse(line: string): Block {
  const cue = /^\[(배경|상황|연출|음악|효과음)\|([^|\[\]]{1,60})\]$/.exec(line);
  if (cue?.[2].trim())
    return {
      kind: cues[cue[1] as keyof typeof cues],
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
  const cue = Object.entries(cues).find(([, kind]) => kind === b.kind);
  if (cue) return "[" + cue[0] + "|" + text + "]";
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
  music?: Sound | null,
): Frame[] {
  const frames: Frame[] = [];
  const sound = (x?: { assetId: string; volume: number }) =>
    x && { id: x.assetId, volume: x.volume };
  const track = (id?: string) =>
    sound(look?.sounds?.find((s) => s.assetId === id));
  if (music === undefined)
    music =
      track(look?.places?.find((p) => p.assetId === background)?.music) ??
      track(look?.music);
  let effects: Effect[] = [];
  let sounds: Sound[] = [];
  // Commands written between two lines belong to the line after them.
  const show = (f: Frame) => {
    const motions = Object.fromEntries(
      [f.media, f.portrait, f.background].flatMap((id) =>
        id && look?.motions?.[id] ? [[id, look.motions[id]]] : [],
      ),
    );
    frames.push({
      ...f,
      ...(Object.keys(motions).length ? { motions } : {}),
      ...(effects.length ? { effects } : {}),
      ...(sounds.length ? { sounds } : {}),
      ...(music === undefined ? {} : { music }),
    });
    effects = [];
    sounds = [];
  };
  for (const b of list) {
    if (b.kind === "background") {
      const place = look?.places?.find((p) => same(p.name, b.text));
      if (place && place.assetId !== background)
        music = track(place.music) ?? music;
      background = place?.assetId ?? background;
      continue;
    }
    if (b.kind === "effect") {
      const e = effect(b.text);
      if (e) effects.push(e);
      continue;
    }
    if (b.kind === "music" || b.kind === "sound") {
      const own = sound(look?.sounds?.find((s) => same(s.name, b.text)));
      if (b.kind === "music")
        music = b.text === silence ? null : (own ?? music);
      else {
        const x =
          own ?? (builtin[b.text] && { id: builtin[b.text], volume: 80 });
        if (x) sounds.push(x);
      }
      continue;
    }
    if (b.kind === "media") {
      const media = look?.media?.find((m) => same(m.name, b.text))?.assetId;
      if (media)
        show({ ...b, media, portrait: null, background, speaker: null });
      continue;
    }
    const who = b.speaker
      ? look?.cast?.find((c) => same(c.name, b.speaker!))
      : undefined;
    const feeling = b.mood ?? (who === look?.cast?.[0] ? mood : undefined);
    const face =
      feeling && who?.expressions.find((e) => same(e.mood, feeling))?.assetId;
    show({
      ...b,
      portrait: face || who?.portrait || null,
      background,
    });
  }
  const end = frames.at(-1);
  if (end && (effects.length || sounds.length)) {
    end.effects = [...(end.effects ?? []), ...effects];
    end.sounds = [...(end.sounds ?? []), ...sounds];
  }
  return frames;
}
export function lookOf(d: {
  cast: {
    name: string;
    visuals?: { portrait?: string; expressions: Art["expressions"] };
  }[];
  backgrounds?: {
    name: string;
    assetId?: string;
    keywords: string[];
    music?: string;
  }[];
  media?: { items: { name: string; assetId: string }[] };
  motions?: Record<string, Motion>;
  sounds?: {
    items: { name: string; assetId: string; volume: number }[];
    main?: string;
  };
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
    places: places.map(({ name, assetId, music }) => ({
      name,
      assetId,
      ...(music ? { music } : {}),
    })),
    ...(d.motions && Object.keys(d.motions).length
      ? { motions: d.motions }
      : {}),
    ...(d.sounds?.items.length
      ? {
          sounds: d.sounds.items.map(({ name, assetId, volume }) => ({
            name,
            assetId,
            volume,
          })),
          music: d.sounds.main,
        }
      : {}),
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
