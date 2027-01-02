import { rest, type Effect, type Motion, type Sound, type Spot } from "./cue";
import type { Frame } from "./script";

export type Shown = Frame & { turn: number };
export type Leaf = {
  turn: number;
  from: number;
  to: number;
  // The full picture that is up, until someone speaks or the place changes.
  cg: string | null;
  // The place behind the words.
  back: string | null;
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
  let named = -1;
  let spot = rest;
  let song: Sound | null | undefined;
  const motions: Record<string, Motion> = {};
  for (const [i, f] of frames.entries()) {
    const was = { cg, back };
    let now = list.at(-1);
    // A full picture lasts for its own turn.
    if (now && now.turn !== f.turn) cg = null;
    if (f.background && f.background !== back)
      [cg, back, named] = [null, f.background, f.turn];
    if (f.media) cg = f.media;
    // A picture written right before a line belongs to that line.
    else if (
      (f.kind === "dialogue" || f.kind === "monologue") &&
      (!frames[i - 1]?.media || frames[i - 1].turn !== f.turn)
    )
      cg = null;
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
          named,
          lines: [],
          spot,
          motion: motions[was.cg ?? ""],
          first: false,
          turned: false,
          move: null,
          effects: [],
          sounds: [],
        }),
      );
    Object.assign(motions, f.motions);
    if (cg && cg !== was.cg) {
      now.motion = motions[cg];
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
    now.named = named;
    if (!f.media) now.lines.push(f);
  }
  return list;
}
// Where a full picture comes on between the lines. Each is seen once, even
// when the script brings the same one back a few lines later.
export function arrivals(list: Leaf[]) {
  let last: string | null = null;
  return list.map(({ turn, cg }, i) => {
    if (turn !== list[i - 1]?.turn) last = null;
    if (!cg || cg === last) return null;
    return (last = cg);
  });
}
