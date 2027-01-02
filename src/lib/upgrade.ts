import { publicModel } from "./models";
import type { Draft } from "./studio";
import type { Stat } from "./stats";
import { rewrite } from "./script";
// Every optional part filled in, as the editor works on it.
type Member = Draft["cast"][number] & { id: string };
export type Full = Omit<Draft, "cast"> &
  Required<
    Pick<
      Draft,
      "ai" | "direction" | "stats" | "media" | "emotions" | "motions" | "sounds"
    >
  > & {
    cast: Member[];
  };
export const newStat = (key: string, rest: Partial<Stat> = {}): Stat => ({
  key,
  name: "",
  type: "text",
  format: "standard",
  unit: "",
  min: null,
  max: null,
  rule: "",
  start: "",
  members: [],
  visible: true,
  ...rest,
});
export const newLore = (key = ""): Full["lorebook"][number] => ({
  key,
  keywords: [],
  content: "",
  hold: 0,
  exclude: [],
  require: [],
  enabled: true,
  priority: 50,
  minAffinity: 0,
  minTrust: 0,
  conditions: [],
});
export const fresh = (view: "vn" | "novel" = "vn", title = ""): Draft => ({
  title,
  intro: "",
  genre: "",
  tags: [],
  world: "",
  secretPrompt: "",
  style: "",
  examples: [],
  lorebook: [],
  events: [],
  cast: [],
  emotions: [],
  backgrounds: [],
  prologue: "",
  starts: [],
  direction: { view, stage: "solo", announce: true, effects: true },
});
const legacy = [
  ["minAffinity", "affinity", "호감도", "20"],
  ["minTrust", "trust", "신뢰도", "20"],
] as const;
export function upgrade(source: Draft, id: () => string): Full {
  const d = structuredClone(source);
  const cast = d.cast.map((c) => ({ ...c, id: c.id ?? id() }));
  // Sample lines used to sit beside the cast. They always meant the lead.
  const lines = [...(cast[0]?.examples ?? []), ...(d.examples ?? [])];
  const fits = lines.length <= 10 && lines.every((s) => s.length <= 300);
  if (cast[0] && fits) cast[0].examples = lines;
  let stats = d.stats ?? {
    player: [newStat("time", { name: "시간", type: "time" })],
    cast: [] as Stat[],
    pinned: ["time"],
    lead: null,
  };
  let { lorebook = [], events = [] } = d;
  const used = d.stats
    ? []
    : legacy.filter(([min]) => [...lorebook, ...events].some((e) => e[min]));
  if (used.length && cast[0]) {
    stats = {
      ...stats,
      cast: used.map(([, key, name, start]) =>
        newStat(key, {
          name,
          type: "number",
          min: 0,
          max: 100,
          rule: "주인공의 말과 행동에 따라 -3에서 +3까지 바뀐다.",
          members: [{ id: cast[0].id, start }],
        }),
      ),
    };
    const convert = <T extends Draft["lorebook"][number]>(e: T): T => ({
      ...e,
      minAffinity: 0,
      minTrust: 0,
      conditions: [
        ...(e.conditions ?? []),
        ...used
          .filter(([min]) => e[min])
          .map(([min, key]) => ({
            stat: key + ":" + cast[0].id,
            op: "gte" as const,
            value: e[min],
          })),
      ],
    });
    lorebook = lorebook.map(convert);
    events = events.map(convert);
  }
  // Each start owns its opening now. What readers used to see stays visible.
  const starts = d.starts.map((s) => {
    if (s.prologue !== undefined) return { ...s, id: s.id ?? id() };
    const text = [d.prologue, s.scene].filter(Boolean).join("\n");
    return text.length <= 5000
      ? { ...s, id: s.id ?? id(), prologue: text, scene: "" }
      : { ...s, id: s.id ?? id(), prologue: d.prologue };
  });
  // Openings written before the present spelling are shown in it.
  for (const s of starts)
    if (s.prologue) s.prologue = rewrite(s.prologue, (b) => ({ ...b }));
  return {
    ...d,
    cast,
    examples: cast[0] && fits ? [] : (d.examples ?? []),
    stats,
    lorebook,
    events,
    starts,
    prologue: starts.length ? "" : d.prologue,
    emotions: d.emotions ?? [],
    backgrounds: d.backgrounds ?? [],
    media: d.media ?? { folders: [], items: [] },
    motions: d.motions ?? {},
    sounds: d.sounds ?? { items: [] },
    ai: d.ai
      ? { ...d.ai, model: publicModel(d.ai.model) }
      : { model: "veil", minimal: true, dice: null },
    direction: d.direction ?? { view: "vn", stage: "solo", announce: true },
  };
}
