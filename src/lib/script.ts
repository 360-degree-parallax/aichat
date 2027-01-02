import { builtin, effect, silence } from "./cue";
import type { Effect, Motion, Sound } from "./cue";
// Two spellings of one script. Authors write 재하_긴장::"대사" and {bg::골목};
// the model and older works use [대사|재하|긴장] 대사 and [배경|골목].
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
// In answers, or in lines read. The answer it comes with is the first.
export type Keep = { turns: number } | { lines: number };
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
  // How long a full picture stays, when the author says so.
  keep?: Keep;
};
export type Frame = Block & {
  portrait: string | null;
  background: string | null;
  media?: string;
  // How the speaker looks while saying this, when it was drawn. Only the scene
  // way of reading shows it. Lists and names keep the portrait.
  face?: string;
  // How each picture on this line moves, by its id.
  motions?: Record<string, Motion>;
  effects?: Effect[];
  sounds?: Sound[];
  // null is a wanted silence.
  music?: Sound | null;
  // The script named the place right before this line, even the same one again.
  placed?: boolean;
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
// The tags an author writes. Sounds are called like any other media.
const tags = {
  bg: "background",
  media: "media",
  music: "music",
  fx: "effect",
} as const;
export const tag =
  /^\{(bg|media|music|fx)::([^{}|\[\]]{1,60})(?:\|([^{}|\[\]]{1,10}))?\}/;
export function keeping(s?: string): Keep | undefined {
  const m = /^\s*(\d{1,2})\s*(턴|줄)\s*$/.exec(s ?? "");
  const n = Number(m?.[1]);
  return n ? (m![2] === "턴" ? { turns: n } : { lines: n }) : undefined;
}
export const kept = (k?: Keep) =>
  k ? ("turns" in k ? k.turns + "턴" : k.lines + "줄") : "";
// The name ends at the first _, the rest is the feeling.
export const line =
  /^(\{user\}|[^:_{}\[\]|"“`]{1,40})(?:_([^:{}\[\]|]{1,40}))?::\s*(.*)$/;
const same = (a: string, b: string) =>
  a.normalize("NFKC").toLowerCase() === b.normalize("NFKC").toLowerCase();

export function parse(text: string): Block {
  const own = tag.exec(text);
  if (own?.[2].trim() && own[0].length === text.length) {
    const keep = own[1] === "media" ? keeping(own[3]) : undefined;
    return {
      kind: tags[own[1] as keyof typeof tags],
      speaker: null,
      text: own[2].trim(),
      ...(keep ? { keep } : {}),
    };
  }
  const said = line.exec(text);
  if (said?.[1].trim()) {
    const thought = /^['‘](.*)['’]$/.exec(said[3]);
    const words = (thought ?? /^["“](.*)["”]$/.exec(said[3]))?.[1] ?? said[3];
    return said[1] === "{user}"
      ? { kind: "player", speaker: "나", text: words.trim() }
      : {
          kind: thought ? "monologue" : "dialogue",
          speaker: said[1].trim(),
          text: words.trim(),
          ...(said[2]?.trim() ? { mood: said[2].trim() } : {}),
        };
  }
  const cue =
    /^\[(배경|상황|연출|음악|효과음)\|([^|\[\]]{1,60})(?:\|([^|\[\]]{1,10}))?\]$/.exec(
      text,
    );
  if (cue?.[2].trim()) {
    const keep = cue[1] === "상황" ? keeping(cue[3]) : undefined;
    return {
      kind: cues[cue[1] as keyof typeof cues],
      speaker: null,
      text: cue[2].trim(),
      ...(keep ? { keep } : {}),
    };
  }
  const match =
    /^\[(대사|독백)\|([^|\[\]]{1,60})(?:\|([^|\[\]]{0,40}))?\]\s*(.+)$/.exec(
      text,
    );
  if (!match || !match[2].trim() || !match[4].trim())
    return { kind: "narration", speaker: null, text };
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
    // Backticks tie lines together in pasted scripts. Ours need no tie.
    .map((s) => s.replace(/^[\s`]+|[\s`]+$/g, ""))
    // Words written after a tag still deserve to be read.
    .flatMap((s) => {
      const own = tag.exec(s)?.[0];
      return own ? [own, s.slice(own.length).trim()] : [s];
    })
    .filter(Boolean)
    .map(parse)
    .filter((b) => b.text);

const flat = (b: Block) => b.text.replace(/\s*\n\s*/g, " ").trim();
export function write(b: Block) {
  const text = flat(b);
  if (b.kind === "sound") return "{media::" + text + "}";
  const own = Object.entries(tags).find(([, kind]) => kind === b.kind);
  if (own)
    return (
      "{" + own[0] + "::" + text + (b.keep ? "|" + kept(b.keep) : "") + "}"
    );
  if (b.kind === "player") return '{user}::"' + text + '"';
  if (!b.speaker || b.kind === "narration") return text;
  // A name this spelling cannot hold keeps the older one.
  if (/[:_{}"“`]/.test(b.speaker)) return bracket(b);
  const [open, close] = b.kind === "dialogue" ? '""' : "''";
  return b.speaker + (b.mood ? "_" + b.mood : "") + "::" + open + text + close;
}
// What the model reads, so that it keeps writing one format.
export const spoken = (text: string) => blocks(text).map(bracket).join("\n");
// Rewrites only the lines that an edit touches.
export const rewrite = (text: string, edit: (b: Block) => Block | null) =>
  text
    .split("\n")
    .flatMap((raw) => {
      const list = blocks(raw);
      const next = list.map(edit);
      return next.every((b, i) => b === list[i])
        ? [raw]
        : next.flatMap((b) => (b ? [write(b)] : []));
    })
    .join("\n");
export function bracket(b: Block) {
  const text = flat(b);
  const cue = Object.entries(cues).find(([, kind]) => kind === b.kind);
  if (cue) return "[" + cue[0] + "|" + text + "]";
  if (b.kind === "player") return "나: " + text;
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
// "평상시_불쾌" may be drawn for the whole name or for its last part.
export const feeling = (list: Art["expressions"], mood?: string) =>
  mood
    ? (list.find((e) => same(e.mood, mood)) ??
      list.find((e) => same(e.mood, mood.split("_").at(-1)!)))
    : undefined;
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
  let placed = false;
  // Commands written between two lines belong to the line after them.
  const show = (f: Frame) => {
    const motions = Object.fromEntries(
      [f.media, f.face, f.portrait, f.background].flatMap((id) =>
        id && look?.motions?.[id] ? [[id, look.motions[id]]] : [],
      ),
    );
    frames.push({
      ...f,
      ...(Object.keys(motions).length ? { motions } : {}),
      ...(effects.length ? { effects } : {}),
      ...(sounds.length ? { sounds } : {}),
      ...(music === undefined ? {} : { music }),
      ...(placed ? { placed } : {}),
    });
    placed = false;
    effects = [];
    sounds = [];
  };
  for (const b of list) {
    if (b.kind === "background") {
      const place = look?.places?.find((p) => same(p.name, b.text));
      if (place && place.assetId !== background)
        music = track(place.music) ?? music;
      background = place?.assetId ?? background;
      placed ||= !!place;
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
      const noise = media
        ? undefined
        : (sound(look?.sounds?.find((s) => same(s.name, b.text))) ??
          (builtin[b.text] && { id: builtin[b.text], volume: 80 }));
      if (noise) sounds.push(noise);
      if (media)
        show({ ...b, media, portrait: null, background, speaker: null });
      continue;
    }
    const who = b.speaker
      ? look?.cast?.find((c) => same(c.name, b.speaker!))
      : undefined;
    const face = feeling(
      who?.expressions ?? [],
      b.mood ?? (who === look?.cast?.[0] ? mood : undefined),
    )?.assetId;
    show({
      ...b,
      portrait: who?.portrait ?? null,
      ...(face && face !== who?.portrait ? { face } : {}),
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
    /\{user\}(?!::|_)(은|는|이|가|을|를|과|와)?(?![가-힣])|\{user\}(?!::|_)/g,
    (_, p?: string) => {
      const pair = particles.find((x) => x.includes(p ?? ""));
      return name + (pair && p ? pair[closed ? 0 : 1] : (p ?? ""));
    },
  );
}
