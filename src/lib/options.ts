// The model is asked for [선택] lines, yet at times it numbers them instead.
// Both become buttons, and neither stays in the story.
const tagged = /^[\s>*_•-]*\[\s*선택지?\s*\d?\s*\][\s*_:：]*(.*)$/;
const numbered = /^[\s>*_]*(?:([1-4])\s*[.)．]|([①②③④]))\s*(.+)$/;
const heading = /^[\s>*_#[]*선택지?[\s\]*_:：]*$/;
// What a reader should not see go by while an answer is still arriving.
export const option = (line: string) =>
  tagged.test(line) || numbered.test(line);
const plain = ["조금 더 이야기해 줘.", "잠시 주변을 살핀다."];
const clean = (s: string) => s.replace(/^[\s*_]+|[\s*_]+$/g, "");

// A roll is for the judge. Its number has no place in the prose.
export const quiet = (text: string) =>
  text
    .replace(/^[^\S\n]*\[(?:행동|지문)(?:\|[^\]\n]*)?\][^\S\n]*/gm, "")
    .replace(
      /(^|[\s])주사위(?:\s*(?:결과|눈|값|굴림|숫자))?(?:는|은|가|이|:)?\s*\(?\d{1,3}\)?\s*(?:(?:이|가)?\s*(?:이었다|였다|이다|다|나왔다)|(?:을|를)\s*가리켰다)\s*[.!][^\S\n]*/g,
      "$1",
    )
    .replace(
      /주사위\s*(?:결과|눈|값|굴림|숫자)?\s*\(\s*\d{1,3}\s*\)\s*(?:으로는|로는|으로|로|에 따르면|에 따라)?\s*,?[^\S\n]*/g,
      "",
    );

// Only a list that closes the answer counts: 1, 2, 3 in order, at least two.
function closing(lines: string[]) {
  let end = lines.length;
  const found: string[] = [];
  while (end) {
    const line = lines[end - 1];
    const m = numbered.exec(line);
    if (m) found.unshift(line);
    else if (line.trim()) break;
    end--;
  }
  const list = found.map((l) => numbered.exec(l)!);
  const ordered = list.every(
    (m, i) => (m[1] ? Number(m[1]) : "①②③④".indexOf(m[2]) + 1) === i + 1,
  );
  const labels = list.map((m) => clean(m[3]));
  if (
    !ordered ||
    new Set(labels).size !== labels.length ||
    labels.length < 2 ||
    labels.some((l) => !l || l.length > 200)
  )
    return null;
  if (end && heading.test(lines[end - 1])) end--;
  return { lines: lines.slice(0, end), labels };
}

export function splitStory(raw: string) {
  const options = new Set<string>();
  let body: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const m = tagged.exec(line);
    if (!m) {
      body.push(line);
      continue;
    }
    const label = clean(m[1]);
    if (label && label.length <= 200 && options.size < 4) options.add(label);
  }
  if (options.size < 2) {
    const list = closing(body);
    if (list) {
      body = list.lines;
      options.clear();
      for (const l of list.labels) options.add(l);
    }
  }
  const answer = quiet(body.join("\n")).trim();
  if (!answer) throw Error("Missing story body");
  return { answer, choices: options.size >= 2 ? [...options] : [...plain] };
}

// Answers saved before the list was understood are read the same way.
export function heal<T extends { answer: string; choices: string[] }>(
  row: T,
): T {
  if (!row.choices?.length || !row.answer) return row;
  const stock =
    row.choices.length === plain.length &&
    row.choices.every((c, i) => c === plain[i]);
  if (!stock) return { ...row, answer: quiet(row.answer).trim() || row.answer };
  try {
    return { ...row, ...splitStory(row.answer) };
  } catch {
    return row;
  }
}
