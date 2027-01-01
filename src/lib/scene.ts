import { rest, type Effect, type Motion, type Sound, type Spot } from "./cue";
import type { Frame } from "./script";

export type Shown = Frame & { turn: number };
// Someone standing in the place, and where their picture was last put.
export type Person = { name: string; id: string; spot: Spot };
export type Scene = {
  cg: string | null;
  back: string | null;
  cast: Person[];
  // Who spoke last. Between their lines everyone stands in shade.
  lead: string | null;
  speaking: boolean;
};
const most = 3;
const leading = (s: Scene) => s.cast.find((p) => p.name === s.lead);
// The picture that motions and screen commands are about.
export const shownIn = (s: Scene) => s.cg ?? leading(s)?.id ?? s.back;
export type Leaf = {
  turn: number;
  from: number;
  to: number;
  scene: Scene;
  lines: Shown[];
  // Where the picture stands, and whether it just came on.
  spot: Spot;
  motion?: Motion;
  first: boolean;
  // A full picture or a place came on, not just another speaker.
  turned: boolean;
  move: Extract<Effect, { kind: "move" }> | null;
  effects: Effect[];
  sounds: Sound[];
  music?: Sound | null;
};
// One line to a step. Pictures, effects and sounds come with the line after them.
// A full picture stays until someone speaks or the place changes. A new place
// starts empty. Whoever speaks steps in and stays.
export function split(frames: Shown[]) {
  const list: Leaf[] = [];
  let scene: Scene = {
    cg: null,
    back: null,
    cast: [],
    lead: null,
    speaking: false,
  };
  let spot = rest;
  let song: Sound | null | undefined;
  const motions: Record<string, Motion> = {};
  for (const [i, f] of frames.entries()) {
    const was = scene;
    let now = list.at(-1);
    scene = { ...scene, speaking: false };
    // A full picture lasts for its own turn, then the speaker returns.
    if (now && now.turn !== f.turn && (was.cast.length || was.back))
      scene.cg = null;
    if (f.background && f.background !== scene.back)
      scene = { ...scene, cg: null, back: f.background, cast: [], lead: null };
    if (f.media) scene.cg = f.media;
    else if (f.portrait && f.speaker) {
      const [name, id] = [f.speaker, f.portrait];
      const before = scene.cast.find((p) => p.name === name);
      scene.cast = before
        ? scene.cast.map((p) => (p === before ? { ...p, id } : p))
        : [...scene.cast, { name, id, spot: rest }].slice(-most);
      scene.lead = name;
      scene.speaking = true;
      // A picture written right before a line belongs to that line.
      if (!frames[i - 1]?.media || frames[i - 1].turn !== f.turn)
        scene.cg = null;
    }
    if (
      !now ||
      now.turn !== f.turn ||
      now.lines.length ||
      (f.media && now.scene.cg && scene.cg !== was.cg)
    )
      list.push(
        (now = {
          turn: f.turn,
          from: i,
          to: i,
          scene,
          lines: [],
          spot,
          motion: motions[shownIn(was) ?? ""],
          first: false,
          turned: false,
          move: null,
          effects: [],
          sounds: [],
        }),
      );
    Object.assign(motions, f.motions);
    const id = shownIn(scene);
    if (id && id !== shownIn(was)) {
      now.motion = motions[id];
      now.first = true;
      now.move = null;
      now.spot = spot = now.motion?.to ?? rest;
    }
    if (scene.cg ? scene.cg !== was.cg : scene.back !== was.back || was.cg)
      now.turned = true;
    for (const e of f.effects ?? [])
      if (e.kind === "move") {
        now.move = e;
        spot = e.to;
      } else now.effects.push(e);
    if (!scene.cg)
      scene.cast = scene.cast.map((p) =>
        p.name === scene.lead ? { ...p, spot } : p,
      );
    now.sounds.push(...(f.sounds ?? []));
    // A line that says nothing about music leaves the song playing.
    if (f.music !== undefined) song = f.music;
    now.music = song;
    now.to = i;
    now.scene = scene;
    if (!f.media) now.lines.push(f);
  }
  return list;
}
// Where a full picture comes on, for reading without a stage. Each is seen
// once, even when the script brings the same one back a few lines later.
export function arrivals(list: Leaf[]) {
  let last: string | null = null;
  return list.map(({ turn, scene: { cg } }, i) => {
    if (turn !== list[i - 1]?.turn) last = null;
    if (!cg || cg === last) return null;
    return (last = cg);
  });
}
