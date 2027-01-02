"use client";
import { useMemo, useState } from "react";
import { kindOf } from "../../lib/bonds";
import { call, explain } from "../../lib/browser";
import { lengthOf } from "../../lib/budget";
import type { Divided } from "../../lib/divide";
import { gamePlan, applyDesign } from "../../lib/gamePlan";
import { weave } from "../../lib/plan";
import { castLimit, most } from "../../lib/stats";
import { newLore, newStat, type Full } from "../../lib/upgrade";
import { Area, Button, Dialog, Icon } from "./ui";

const cut = (s: string, n: number) => Array.from(s).slice(0, n).join("");
const join = (a: string, b: string) => [a, b].filter(Boolean).join("\n\n");
// "0~100", "시작 20" and "+3" in a rule say how the number behaves.
// A "시작값:" line may hold any text, and "형식:" asks for text as well.
const measure = (body: string) => {
  const given = /^\s*시작값\s*[:：]\s*(.+)$/m.exec(body);
  const rule = cut(body.replace(given?.[0] ?? "", "").trim(), 300);
  if (/^형식/.test(rule) || (given && !/^-?\d+$/.test(given[1].trim())))
    return { rule, type: "text" as const, start: cut(given?.[1] ?? "", 30) };
  const range = /(-?\d+)\s*[~∼]\s*(\d+)/.exec(rule);
  const start =
    given?.[1].trim() ?? /(?:시작|처음)\s*:?\s*(-?\d+)/.exec(rule)?.[1];
  const number = !!range || start !== undefined || /[+-]\s?\d/.test(rule);
  return number
    ? {
        rule,
        type: "number" as const,
        min: range ? Number(range[1]) : 0,
        max: range ? Number(range[2]) : 100,
        start: start ?? (range?.[1] || "0"),
      }
    : { rule };
};
// Adds to what is already written. Nothing the author made is replaced.
export function place(d: Full, r: Divided): string[] {
  const notes: string[] = [];
  d.world = join(d.world, join(r.world, r.unplaced));
  d.secretPrompt = join(d.secretPrompt, r.secretPrompt);
  d.style = join(d.style, r.style);
  for (const c of r.cast) {
    const known = d.cast.find((x) => x.name === c.name);
    if (known) known.description = join(known.description, c.description);
    else if (d.cast.length < castLimit)
      d.cast.push({ ...c, id: crypto.randomUUID(), examples: [] });
  }
  for (const s of r.stats)
    if (
      d.stats.player.length < most.player &&
      ![...d.stats.player, ...d.stats.cast].some((x) => x.name === s.name)
    )
      d.stats.player.push(
        newStat(crypto.randomUUID(), {
          ...s,
          ...measure(s.rule),
        }),
      );
  for (const s of r.bonds)
    if (
      d.stats.cast.length < most.cast &&
      ![...d.stats.player, ...d.stats.cast].some((x) => x.name === s.name)
    ) {
      const { start = "0", ...rest } = measure(s.rule);
      d.stats.cast.push(
        newStat(crypto.randomUUID(), {
          ...s,
          ...rest,
          members: d.cast.map((c) => ({ id: c.id, start })),
        }),
      );
    }
  for (const e of r.lore)
    if (d.lorebook.length < 50 && !d.lorebook.some((x) => x.key === e.key)) {
      if (lengthOf(e.content) > 500)
        notes.push("‘" + e.key + "’ 로어북은 500자까지만 담았어요.");
      d.lorebook.push({ ...newLore(), ...e, content: cut(e.content, 500) });
    }
  for (const s of r.starts)
    if (d.starts.length < 10) d.starts.push({ ...s, id: crypto.randomUUID() });
  if (r.gameSource) {
    const game = gamePlan(d, r.gameSource);
    applyDesign(d, game.plot);
    notes.push(...game.notes);
  } else if (r.plan.length) {
    const { plot, notes: more, rest } = weave(d, r.plan);
    if (plot) d.plot = plot;
    d.secretPrompt = join(d.secretPrompt, rest);
    notes.push(...more);
  }
  // Affection and trust are what readers look for first.
  if (!d.stats.pinned.length)
    d.stats.pinned = d.stats.cast
      .filter((s) => s.type === "number" && kindOf(s.name))
      .sort((a, b) => kindOf(a.name)!.localeCompare(kindOf(b.name)!))
      .map((s) => s.key)
      .slice(0, 2);
  return notes;
}
const plan = (r: Divided, kind: string) =>
  r.plan
    .filter((p) => p.kind === kind)
    .map((p) => p.title + (p.body ? "\n" + p.body : ""));
const parts: [string, (r: Divided) => string[]][] = [
  ["세계관", (r) => [join(r.world, r.unplaced)]],
  ["비공개 지침", (r) => [r.secretPrompt]],
  ["문체", (r) => [r.style]],
  ["캐릭터", (r) => r.cast.map((c) => c.name + "\n" + c.description)],
  ["상태값", (r) => r.stats.map((s) => s.name + ": " + s.rule)],
  ["프롤로그", (r) => r.starts.map((s) => s.title + "\n" + s.prologue)],
  ["캐릭터 상태값", (r) => r.bonds.map((s) => s.name + ": " + s.rule)],
  [
    "로어북",
    (r) => r.lore.map((e) => e.key + " (" + e.keywords.join(", ") + ")"),
  ],
  ["하루 일과", (r) => plan(r, "slot")],
  ["장", (r) => plan(r, "chapter")],
  ["사건", (r) => plan(r, "event")],
  ["결말", (r) => plan(r, "ending")],
  ["진행 가이드", (r) => r.starts.map((s) => s.scene)],
];
export function ImportDialog({
  d,
  onClose,
  onApply,
  action,
}: {
  // What the plan is added to.
  d: Full;
  onClose: () => void;
  onApply: (r: Divided) => void | Promise<void>;
  action: string;
}) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<Divided | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Tried on a copy first, so that every doubt is told before it is kept.
  const { notes, invalid } = useMemo(() => {
    try {
      return {
        notes: result ? place(structuredClone(d), result) : [],
        invalid: false,
      };
    } catch (e) {
      return { notes: [String(e).slice(0, 400)], invalid: true };
    }
  }, [d, result]);
  const read = async (file?: File) => {
    if (!file) return;
    if (!/\.(txt|md)$/i.test(file.name) || file.size > 400000)
      return setError("글만 담긴 TXT나 MD 파일을 골라 주세요.");
    setError("");
    setText((await file.text()).replace(/^\uFEFF/, ""));
  };
  async function run(job: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await job();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title="기획서 불러오기" onClose={onClose} wide>
      {result ? (
        <>
          <p className="text-[#71717A]">
            이렇게 나눴어요. 담은 뒤에도 자유롭게 고칠 수 있어요.
            {d.plot &&
              (result.gameSource || result.plan.length > 0) &&
              " 지금 있는 스토리 설계는 새 것으로 바뀌어요."}
          </p>
          <ul className="flex flex-wrap gap-x-5 gap-y-1">
            {parts.slice(3).map(([name, pick]) => {
              const n = pick(result).filter((s) => s.trim()).length;
              return (
                n > 0 && (
                  <li key={name}>
                    {name}{" "}
                    <b className="text-[18px] tabular-nums text-[#C42C6B]">
                      {n}
                    </b>
                  </li>
                )
              );
            })}
          </ul>
          {notes.length > 0 && (
            <ul className="flex flex-col gap-1 rounded-xl bg-[#FCE7F0] px-4 py-3 text-[13px] text-[#9D1F54]">
              {notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          <dl className="st-scroll flex max-h-[50vh] flex-col gap-4 overflow-auto rounded-xl border border-[#E4E4E7] p-4">
            {parts.map(([name, pick]) => {
              const items = pick(result).filter((s) => s.trim());
              return (
                items.length > 0 && (
                  <div key={name}>
                    <dt className="font-bold">
                      {name}
                      {items.length > 1 && (
                        <span className="ml-1.5 font-normal text-[#71717A]">
                          {items.length}
                        </span>
                      )}
                    </dt>
                    {items.map((s, i) => (
                      <dd
                        key={i}
                        className="mt-1 whitespace-pre-wrap text-[13px] text-[#3F3F46]"
                      >
                        {cut(s, 240)}
                        {lengthOf(s) > 240 && "…"}
                      </dd>
                    ))}
                  </div>
                )
              );
            })}
          </dl>
        </>
      ) : (
        <Area
          label="기획서"
          hint="제목을 보고 알맞은 곳에 나눠 담아요. 폐급 용사 규칙은 첫 줄에 # 게임 설계: 폐급 용사 를 적어 주세요."
          placeholder={
            "# 세계관\n비가 그치지 않는 도시…\n\n# 캐릭터\n## 재하\n말수가 적은 경호원…\n\n# 캐릭터 상태값\n- 호감도: 0~100, 시작 20. 다정하면 +3\n\n# 하루 일과\n- 09:00 아침 점검\n- 21:00 자유 시간\n\n# 스토리 설계\n## 첫 만남 (DAY 1~30)\n…\n\n# 사건\n## 월말 심사 (DAY 30·60·90)\n…\n\n# 결말\n## 재하와 떠난다\n조건: 재하 호감 80\n…"
          }
          value={text}
          onChange={setText}
          max={40000}
          rows={14}
        />
      )}
      {error && (
        <p role="alert" className="text-[#9D1F54]">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {!result && (
          <label className="mr-auto flex h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#E4E4E7] px-3.5 font-semibold hover:bg-[#F8F8FA] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#C42C6B]">
            <input
              type="file"
              accept=".txt,.md"
              className="sr-only"
              onChange={(e) => {
                void read(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Icon name="book" />
            파일에서 가져오기
          </label>
        )}
        {result && (
          <Button onClick={() => setResult(null)} disabled={busy}>
            다시 붙여 넣기
          </Button>
        )}
        <Button
          look="main"
          disabled={busy || (!result && (!text.trim() || text.length > 40000))}
          onClick={() =>
            run(async () => {
              if (invalid) throw Error(notes[0]);
              if (result) await onApply(result);
              else setResult(await call("works/import", "POST", { text }));
            })
          }
        >
          {busy ? "잠시만요" : result ? action : "나누기"}
        </Button>
      </div>
    </Dialog>
  );
}
