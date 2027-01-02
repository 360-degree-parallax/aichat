import { spoken } from "./script";
// Extractive selection only. The frozen source and manually authored lore stay separate.
type Source = {
  world: string;
  lead: { name: string; description: string };
  mains?: { name: string; description: string }[];
  style: string;
  examples: string[];
  secretPrompt: string;
};
type Card = { field: string; content: string };
const length = (s: string) => Array.from(s).length;
function chunks(source: string) {
  const out: string[] = [];
  for (const paragraph of source.split(/\r?\n/)) {
    if (paragraph.trim().startsWith("[고정]")) {
      out.push(paragraph.trim());
      continue;
    }
    let chars = Array.from(paragraph.trim());
    while (chars.length > 500) {
      let n = 500;
      for (let i = 499; i >= 250; i--)
        if (/[.!?。]/u.test(chars[i])) {
          n = i + 1;
          break;
        }
      out.push(chars.slice(0, n).join(""));
      chars = chars.slice(n);
    }
    if (chars.length) out.push(chars.join(""));
  }
  return out;
}
const terms = (s: string) =>
  new Set(
    (
      s
        .normalize("NFKC")
        .toLowerCase()
        .match(/[\p{L}\p{N}]+/gu) ?? []
    ).flatMap((word) => {
      const stem = word.replace(
        /(?<=[가-힣]{2})(?:에서|으로|에게|부터|까지|처럼|은|는|이|가|을|를|의|에|로|와|과|도|만)$/u,
        "",
      );
      return length(stem) >= 2 ? [stem] : [];
    }),
  );
export function brief(
  base: Source,
  opening: { prologue: string; scenario: { scene: string } },
  text: string,
  scene: string,
  recent: string,
) {
  const core: Card[] = [],
    pool: Card[] = [];
  let source = length(base.secretPrompt);
  function collect(field: string, value: string, cap: number) {
    source += length(value);
    let remaining = cap;
    const paragraphs =
      field === "세계관"
        ? value
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line, i, lines) => line !== lines[i - 1])
            .join("\n")
        : value;
    for (const content of chunks(paragraphs)) {
      const size = length(content);
      if (size <= remaining || content.startsWith("[고정]")) {
        core.push({ field, content });
        remaining = Math.max(0, remaining - size);
      } else {
        remaining = 0;
        pool.push({ field, content });
      }
    }
  }
  collect("주인공", base.lead.description, 1000);
  // The other main characters share the room, and what does not fit is still
  // found when the scene is about it.
  const others = base.mains ?? [];
  for (const c of others)
    collect(
      c.name,
      c.description,
      Math.max(300, Math.min(1000, Math.floor(4000 / others.length))),
    );
  collect("세계관", base.world, 1000);
  collect("문체", base.style, 500);
  collect("서문", spoken(opening.prologue), 500);
  collect("시작", opening.scenario.scene, 500);
  for (const example of base.examples) collect("예문", example, 0);
  const queries = [terms(text), terms(scene), terms(recent)];
  const scored = pool
    .map((card) => {
      const words = terms(card.content);
      const score = queries.reduce(
        (sum, q, i) =>
          sum + [...words].filter((w) => q.has(w)).length * [5, 3, 1][i],
        0,
      );
      return { card, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const selected: Card[] = [];
  for (const { card } of scored) {
    if (!selected.some((c) => c.content === card.content)) selected.push(card);
    if (selected.length === 3) break;
  }
  const fixed =
    length(base.secretPrompt) + core.reduce((n, c) => n + length(c.content), 0);
  return {
    core: {
      name: base.lead.name,
      secretPrompt: base.secretPrompt,
      settings: core,
    },
    selected,
    stats: () => ({
      source,
      fixed,
      available: pool.length,
      active: selected.length,
      sent: fixed + selected.reduce((n, c) => n + length(c.content), 0),
    }),
  };
}
