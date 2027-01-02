// Compress only the final, already visibility-filtered projection. Never mutate game state.
export function compactScene(raw: string, world: string[] = []) {
  let scene;
  try {
    scene = JSON.parse(raw);
  } catch {
    return raw;
  }
  if (!scene || typeof scene !== "object" || Array.isArray(scene)) return raw;
  const key = "확정값(소유자,항목,값)",
    dest = "확정값(소유자,값,해당항목목록)";
  const rows = scene[key];
  if (
    Array.isArray(rows) &&
    !(dest in scene) &&
    rows.every(
      (r) =>
        Array.isArray(r) &&
        r.length === 3 &&
        typeof r[0] === "string" &&
        typeof r[1] === "string" &&
        ["string", "number", "boolean"].includes(typeof r[2]),
    )
  ) {
    const groups = new Map<string, [string, unknown, string[]]>();
    const seen = new Set<string>();
    for (const [owner, id, value] of rows) {
      const item = JSON.stringify([owner, id]);
      if (seen.has(item)) return raw;
      seen.add(item);
      const k = JSON.stringify([owner, value]);
      if (!groups.has(k)) groups.set(k, [owner, value, []]);
      groups.get(k)![2].push(id);
    }
    const packed = [...groups.values()];
    if (
      JSON.stringify(packed).length + dest.length <
      JSON.stringify(rows).length + key.length
    ) {
      delete scene[key];
      scene[dest] = packed;
    }
  }
  // Keep the cached version of identical, unconditionally present author instructions.
  if (typeof scene.문체 === "string" && world.includes(scene.문체))
    delete scene.문체;
  const result = JSON.stringify(scene);
  return result.length < raw.length ? result : raw;
}

export function uniqueFacts(facts: string[], summaries: string[]) {
  const covered = new Set(
    summaries.flatMap((s) => s.split(/\r?\n/).map((l) => l.trim())),
  );
  return [...new Set(facts)].filter((f) => !covered.has(f.trim()));
}
