import { z } from "zod";
import { kinds, type Part } from "./plan";
import { castLimit } from "./stats";
// Pasted notes are never rewritten: only line ranges are labelled, then the
// original text is placed into the draft.
export const section = z.object({
  from: z.int().min(0),
  to: z.int().min(0),
  kind: z.enum([
    "world",
    "secret",
    "style",
    "character",
    "stat",
    "prologue",
    "guide",
    "bond",
    "lore",
    ...kinds,
    "skip",
  ]),
  name: z.string().max(60),
});
export type Section = z.infer<typeof section>;
const planned = (kind: string): kind is Part["kind"] =>
  (kinds as readonly string[]).includes(kind);
const heads: [RegExp, Section["kind"]][] = [
  [/^(캐릭터 상태값|인물 상태값|관계 상태값)/, "bond"],
  [/^(로어북|키워드북|키워드)/, "lore"],
  [/^(하루 일과|일과|하루|시간표)/, "slot"],
  [/^(스토리 설계|스토리|줄거리|전개|챕터)/, "chapter"],
  [/^(이벤트|사건|일정)/, "event"],
  [/^(멀티 ?엔딩|엔딩|결말)/, "ending"],
  [/^(비공개 지침|비공개|비밀 설정|비밀)/, "secret"],
  [/^(문체|말투 지침)/, "style"],
  [/^(등장인물|등장 인물|캐릭터|인물)/, "character"],
  [/^(상태값|스탯|지표|수치)/, "stat"],
  [/^(프롤로그|도입부|도입|첫 장면|오프닝)/, "prologue"],
  [/^(진행 가이드|시작 상황|상황)/, "guide"],
  [/^(세계관|배경 설정|배경|설정|규칙)/, "world"],
];
const clean = (s: string) =>
  s.replace(/^[\s#*\-•[【<]+|[\s*\]】>:：]+$/g, "").trim();

export function outline(lines: string[]): Section[] {
  const out: Section[] = [];
  let kind: Section["kind"] = "world";
  let deep = false;
  const open = (from: number, name = "") =>
    out.push({ from, to: from, kind, name });
  lines.forEach((line, i) => {
    const mark = /^\s*(#+|\[|【|<)/.test(line) || /[:：]\s*$/.test(line);
    const [title, ...rest] = clean(line).split(/[:：]/);
    const head =
      line.length <= 60 && (mark || rest.length)
        ? heads.find(([re]) => re.test(title))
        : undefined;
    // "배경이 되는 마을은" is prose, "배경:" is a heading.
    const exact =
      head &&
      // These words are common in prose. Only a real heading opens them.
      (!(planned(head[1]) || head[1] === "lore") || mark) &&
      title.replace(head[0], "").replace(/^\s*\d*/, "").length <= 4;
    if (head && exact) {
      kind = head[1];
      deep = false;
      const value = rest.join(":").trim();
      if (
        kind !== "world" &&
        kind !== "secret" &&
        kind !== "style" &&
        kind !== "guide"
      ) {
        out.push({ from: i, to: i, kind: "skip", name: "" });
        if (value && (kind === "character" || kind === "prologue"))
          out.push({ from: i, to: i, kind, name: value.slice(0, 60) });
      } else if (value) open(i);
      else out.push({ from: i, to: i, kind: "skip", name: "" });
      return;
    }
    if (kind === "character") {
      const named = /^(이름|성명)$/.test(title.trim()) && rest.join(":").trim();
      if (named || (mark && !rest.length && title.length <= 20)) {
        open(i, (named || title).slice(0, 60));
        return;
      }
    }
    if (planned(kind) || kind === "lore") {
      const hash = /^\s*(#+|\[|【)/.test(line);
      const item =
        /^\s*([-*•]|\d+[.)])\s/.test(line) ||
        (kind === "slot" && /^\s*\d{1,2}:\d{2}/.test(line));
      const title = clean(line).replace(/^\d+[.)]\s+/, "");
      // A colon inside 09:00 does not end the title.
      const cut = title
        .replace(/(\d):(\d{2})/g, "$1\0$2")
        .split(/[:：]/)[0]
        .replaceAll("\0", ":");
      // Under "## 제목" a list belongs to the text of that entry.
      if (
        title &&
        !/^(조건|시기|날짜|트리거|호출 트리거)$/.test(cut.trim()) &&
        (hash ||
          (item &&
            !deep &&
            cut.length <= 40 &&
            (cut !== title || kind === "slot")))
      ) {
        deep ||= hash;
        open(i, (hash ? title : cut).trim().slice(0, 60));
        return;
      }
    }
    if (kind === "stat" || kind === "bond") {
      if (rest.length && title.length <= 10 && title.trim() !== "시작값") {
        open(i, title.trim());
        return;
      }
    }
    const last = out.at(-1);
    if (last?.kind === kind) last.to = i;
    else open(i);
  });
  return out;
}
export function assemble(lines: string[], sections: Section[]) {
  const text: Record<string, string[]> = { world: [], secret: [], style: [] };
  const cast: { name: string; description: string }[] = [];
  const stats: { name: string; rule: string }[] = [];
  const bonds: typeof stats = [];
  const lore: { key: string; keywords: string[]; content: string }[] = [];
  const plan: Part[] = [];
  const starts: { title: string; prologue: string; scene: string }[] = [];
  const used = new Set<number>();
  for (const s of [...sections].sort((a, b) => a.from - b.from)) {
    const range = lines
      .map((line, i) => ({ line, i }))
      .slice(s.from, s.to + 1)
      .filter(({ i }) => !used.has(i));
    range.forEach(({ i }) => used.add(i));
    if (s.kind === "skip") continue;
    let body = range
      .map(({ line }) => line)
      .join("\n")
      .trim();
    const name = s.name.trim();
    // A line that only introduces the name is not repeated in the body.
    if (name) {
      const [first, ...others] = body.split("\n");
      const bare = clean(first);
      if (bare === name || bare.replace(/^[^:：]{1,12}[:：]\s*/, "") === name)
        body = others.join("\n").trim();
      else if (planned(s.kind))
        body = body
          .replace(/^[\s\-*•#]*(?:\d+[.)]\s+)?/, "")
          .replace(name, "")
          .replace(/^[\s:：*\]】]+/, "");
      else if (s.kind === "stat" || s.kind === "bond")
        body = body.replace(/^[^:：]{1,16}[:：]\s*/, "");
    }
    if (s.kind === "character") {
      const person = cast.find((c) => c.name === name);
      if (person) person.description += "\n" + body;
      else if (cast.length < castLimit)
        cast.push({
          name: (name || "이름 없음").replace(/[\r\n|\[\]]/g, "").slice(0, 40),
          description: body,
        });
    } else if (planned(s.kind)) {
      if (name || body)
        plan.push({ kind: s.kind, title: name || body.split("\n")[0], body });
    } else if (s.kind === "lore") {
      const line = /^[\s\-*•]*(?:호출\s*)?트리거\s*[:：](.*)$/m.exec(body);
      const content = body.replace(line?.[0] ?? "", "").trim();
      if (name && lore.length < 50)
        lore.push({
          key: name,
          keywords: [
            ...new Set(
              (line?.[1] ?? name)
                .split(/[,、/]/)
                .map((w) => w.trim().slice(0, 50))
                .filter(Boolean),
            ),
          ].slice(0, 10),
          content,
        });
      else text.world.push(body);
    } else if (s.kind === "stat" || s.kind === "bond") {
      const list = s.kind === "bond" ? bonds : stats;
      if (list.length < 8)
        list.push({
          name: (name || "새 상태값").slice(0, 10),
          rule: body,
        });
    } else if (s.kind === "prologue" || s.kind === "guide") {
      const key = s.kind === "guide" ? "scene" : "prologue";
      let target = starts.at(-1);
      if (!target || (key === "prologue" && target.prologue)) {
        if (starts.length >= 10) continue;
        target = {
          title: name.slice(0, 60) || "프롤로그 " + (starts.length + 1),
          prologue: "",
          scene: "",
        };
        starts.push(target);
      }
      target[key] = (target[key] + "\n" + body)
        .trim()
        .slice(0, key === "scene" ? 3000 : 5000);
    } else text[s.kind].push(body);
  }
  const rest = lines.filter((line, i) => line.trim() && !used.has(i));
  // Nothing a person pasted may silently disappear.
  const covered = new Set(
    sections.flatMap((s) =>
      Array.from({ length: s.to - s.from + 1 }, (_, i) => s.from + i),
    ),
  );
  const lost = rest.filter((line) => !covered.has(lines.indexOf(line)));
  return {
    world: text.world.join("\n\n"),
    secretPrompt: text.secret.join("\n\n"),
    style: text.style.join("\n\n"),
    cast,
    stats,
    bonds,
    lore,
    plan,
    starts,
    unplaced: lost.join("\n"),
  };
}
export type Divided = ReturnType<typeof assemble> & { gameSource?: string };
export function splitGame(lines: string[]): Divided | undefined {
  if (!lines.some((s) => /^#*\s*게임 설계\s*[:：]\s*폐급\s*용사\s*$/.test(s)))
    return;
  const body = lines.filter(
    (s) =>
      !/^\s*[-*#]*\s*(게임 설계|장소|행동|약속|일과|연락|변수|계약|선택|전투)\s*[:：]/.test(
        s,
      ),
  );
  return { ...assemble(body, outline(body)), gameSource: lines.join("\n") };
}
