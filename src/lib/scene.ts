import { rest, type Effect, type Motion, type Sound, type Spot } from "./cue";
import type { Frame } from "./script";

export type Shown = Frame & { turn: number };
export type Person = {
  name: string;
  id: string;
  // Someone else has the word, and was never drawn.
  shade: boolean;
};
export type Leaf = {
  turn: number;
  from: number;
  to: number;
  // The full picture that is up, until someone speaks or the place changes.
  cg: string | null;
  // The place behind the words.
  back: string | null;
  // Who stands there: the last one to speak who was drawn.
  who: Person | null;
  // The turn the full picture came with, and the turn they last spoke.
  came: number;
  spoke: number;
  // The turn that last named a place.
  named: number;
  lines: Shown[];
  // Where the picture stands, and whether it just came on.
  spot: Spot;
  motion?: Motion;
  first: boolean;
  // A full picture or a place came on.
  turned: boolean;
  move: Extract<Effect, { kind: "move" }> | null;
  effects: Effect[];
  sounds: Sound[];
  music?: Sound | null;
};
// One line to a step. Pictures, effects and sounds come with the line after them.
export function split(frames: Shown[]) {
  const list: Leaf[] = [];
  let cg: string | null = null;
  let back: string | null = null;
  let who: Person | null = null;
  // What is left of a picture's own time: its last turn, or its lines to come.
  let hold: { turn?: number; lines?: number } | null = null;
  let named = -1;
  let came = -1;
  let spoke = -1;
  let spot = rest;
  let song: Sound | null | undefined;
  const motions: Record<string, Motion> = {};
  // Full pictures bring their own movement. A person keeps one place while
  // only the look on their face changes.
  const bases: Record<string, string | null> = {};
  const about = (s: { cg: string | null; who: Person | null }) =>
    s.cg ?? (s.who ? "who " + s.who.name : null);
  const moving = (s: { cg: string | null; who: Person | null }) =>
    s.cg
      ? motions[s.cg]
      : s.who
        ? (motions[s.who.id] ?? motions[bases[s.who.name] ?? ""])
        : undefined;
  for (const [i, f] of frames.entries()) {
    const was = { cg, back, who };
    let now = list.at(-1);
    const held = hold as { turn?: number; lines?: number } | null;
    // A full picture lasts for its own turn, unless its author gave it a time.
    if (now && now.turn !== f.turn && !held) cg = null;
    if (
      held &&
      (held.turn !== undefined
        ? f.turn > held.turn
        : !f.media && held.lines! <= 0)
    )
      cg = hold = null;
    if (hold?.lines !== undefined && !f.media) hold.lines--;
    if (f.background && f.background !== back)
      [cg, back, named, who] = [null, f.background, f.turn, null];
    if (f.placed) named = f.turn;
    if (!cg) hold = null;
    if (f.media) {
      cg = f.media;
      came = f.turn;
      hold = !f.keep
        ? null
        : "turns" in f.keep
          ? { turn: f.turn + f.keep.turns - 1 }
          : { lines: f.keep.lines };
    }
    // A picture written right before a line belongs to that line.
    else if (
      !hold &&
      (f.kind === "dialogue" || f.kind === "monologue") &&
      (!frames[i - 1]?.media || frames[i - 1].turn !== f.turn)
    )
      cg = null;
    if (f.speaker && (f.kind === "dialogue" || f.kind === "monologue")) {
      const id: string | null = f.face ?? f.portrait;
      bases[f.speaker] = f.portrait;
      who = id
        ? ((spoke = f.turn), { name: f.speaker, id, shade: false })
        : (who as Person | null) && { ...who!, shade: true };
    } else if (who?.shade) who = { ...who, shade: false };
    if (
      !now ||
      now.turn !== f.turn ||
      now.lines.length ||
      (f.media && now.cg && cg !== was.cg)
    )
      list.push(
        (now = {
          turn: f.turn,
          from: i,
          to: i,
          cg,
          back,
          who,
          named,
          came,
          spoke,
          lines: [],
          spot,
          motion: moving(was),
          first: false,
          turned: false,
          move: null,
          effects: [],
          sounds: [],
        }),
      );
    Object.assign(motions, f.motions);
    const own = moving({ cg, who });
    if (
      about({ cg, who }) &&
      (about({ cg, who }) !== about(was) ||
        (!cg && own && JSON.stringify(own) !== JSON.stringify(now.motion)))
    ) {
      now.motion = own;
      now.first = true;
      now.move = null;
      now.spot = spot = now.motion?.to ?? rest;
    }
    if (cg ? cg !== was.cg : back !== was.back) now.turned = true;
    for (const e of f.effects ?? [])
      if (e.kind === "move") {
        now.move = e;
        spot = e.to;
      } else now.effects.push(e);
    now.sounds.push(...(f.sounds ?? []));
    // A line that says nothing about music leaves the song playing.
    if (f.music !== undefined) song = f.music;
    now.music = song;
    now.to = i;
    now.cg = cg;
    now.back = back;
    now.who = who;
    now.named = named;
    now.came = came;
    now.spoke = spoke;
    if (!f.media) now.lines.push(f);
  }
  return list;
}
// Where a full picture comes on between the lines. Each is seen once, even
// when the script brings the same one back a few lines later.
export function arrivals(list: Leaf[]) {
  let last: string | null = null;
  return list.map(({ turn, cg, came }, i) => {
    // One told to stay does not come on again with the next answer.
    if (turn !== list[i - 1]?.turn && came === turn) last = null;
    if (!cg || cg === last) return null;
    return (last = cg);
  });
}
