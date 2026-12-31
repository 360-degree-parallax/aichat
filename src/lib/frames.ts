// Story text helpers shared by the server, the browser and tests. No imports.
export type Kind = "narration" | "dialogue" | "monologue" | "player";
export type Segment = { kind: Kind; speaker: string | null; text: string };

export function parseLine(line: string): Segment {
  const match = /^\[(대사|독백)\|([^|\[\]]{1,60})\]\s*(.+)$/.exec(line);
  if (!match || !match[2].trim() || !match[3].trim())
    return { kind: "narration", speaker: null, text: line };
  return {
    kind: match[1] === "대사" ? "dialogue" : "monologue",
    speaker: match[2].trim(),
    text: match[3].trim(),
  };
}

// A reply that is still arriving: never show a half-written tag or a choice.
export function parseStream(raw: string): Segment[] {
  const out: Segment[] = [];
  for (const part of raw.split(/\r?\n/)) {
    const line = part.trim();
    if (!line || line.startsWith("[선택")) continue;
    if (line.startsWith("[")) {
      const close = line.indexOf("]");
      // "[", "[선", "[대사|재" or a tag with nothing after it yet.
      if (close < 0 || !line.slice(close + 1).trim()) continue;
    }
    out.push(parseLine(line));
  }
  return out;
}

export const sentences = (text: string) =>
  (text.match(/[^.!?…。]*[.!?…。]+["”’')\]]*|[^.!?…。]+$/g) ?? [])
    .map((s) => s.trim())
    .filter(Boolean);

// Long text turns into pages at sentence ends; it never shrinks or grows.
export function paginate(text: string, max = 64): string[] {
  const pieces = sentences(text).flatMap((sentence) => {
    const parts: string[] = [];
    let rest = sentence;
    while (rest.length > max) {
      const space = rest.lastIndexOf(" ", max);
      const cut = space > max / 3 ? space : max;
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    return rest ? [...parts, rest] : parts;
  });
  const pages: string[] = [];
  for (const piece of pieces) {
    const last = pages.at(-1);
    if (last !== undefined && last.length + piece.length + 1 <= max)
      pages[pages.length - 1] = last + " " + piece;
    else pages.push(piece);
  }
  return pages.length ? pages : [text.trim()];
}
