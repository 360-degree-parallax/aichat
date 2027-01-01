import type { createWorld, world } from "./world";
import type { z } from "zod";
type Beat = NonNullable<z.infer<typeof world>["beats"]>[number];
type State = ReturnType<typeof createWorld>;

// Room, beat and eligible attempt determine the roll. Replaying a branch
// never consumes a new random value, including after summary compaction.
export function roll(seed: string, id: string, attempt: number) {
  let h = 2166136261;
  for (const c of JSON.stringify([seed, id, attempt]))
    h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) % 100;
}
export function narrative(beats: Beat[], state: State, seed: string) {
  const fired = new Set<string>(),
    groups = new Set<string>(),
    attempts = new Map<string, number>();
  const events: string[] = [],
    routes: { actor: string; title: string }[] = [];
  const quests = new Map<
    string,
    { title: string; status: "active" | "complete" | "fail" }
  >();
  let ending: string | undefined;
  function step(
    scene: string,
    action: string | undefined,
    relation: { affinity: number; trust: number } | null,
    onBeat?: (id: string) => void,
    bondOf?: (
      actor: string,
    ) => { affinity: number; trust: number } | null | undefined,
  ) {
    const cues: string[] = [];
    let event = false;
    for (const b of beats) {
      const bond = bondOf && b.actor ? bondOf(b.actor) : relation;
      if (
        fired.has(b.id) ||
        (b.group && groups.has(b.group)) ||
        (b.scene && scene !== b.scene) ||
        (b.action && action !== b.action) ||
        (state.paused() && (!b.action || b.kind === "ending")) ||
        (event && b.kind === "event") ||
        Math.max(0, (bond?.affinity ?? 0) + state.giftAffinity(b.actor)) <
          b.affinity ||
        (bond?.trust ?? 0) < b.trust ||
        (b.quest && quests.get(b.quest)?.status !== "active") ||
        !b.requires.every((k) => fired.has(k)) ||
        !state.matches(b)
      )
        continue;
      if (b.chance < 100) {
        const n = (attempts.get(b.id) ?? 0) + 1;
        attempts.set(b.id, n);
        if (roll(seed, b.id, n) >= b.chance) continue;
      }
      fired.add(b.id);
      onBeat?.(b.id);
      if (b.group) groups.add(b.group);
      state.update(b.changes);
      cues.push(b.cue);
      switch (b.kind) {
        case "event":
          event = true;
          events.push(b.title);
          break;
        case "quest":
          quests.set(b.id, { title: b.title, status: "active" });
          break;
        case "complete":
        case "fail":
          quests.get(b.quest!)!.status = b.kind;
          break;
        case "route":
          routes.push({ actor: b.actor!, title: b.title });
          break;
        case "ending":
          ending = b.title;
          return cues;
      }
    }
    return cues;
  }
  function view() {
    return {
      free: state.paused(),
      events,
      quests: [...quests.values()],
      routes,
      ending,
    };
  }
  return {
    step,
    view,
    has: (id: string) => fired.has(id),
    finished: () => !!ending,
  };
}
