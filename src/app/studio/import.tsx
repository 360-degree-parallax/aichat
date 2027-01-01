"use client";
import { useState } from "react";
import { call, explain } from "../../lib/browser";
import { lengthOf } from "../../lib/budget";
import type { Divided } from "../../lib/divide";
import { newStat, type Full } from "../../lib/upgrade";
import { Area, Button, Dialog } from "./ui";

const cut = (s: string, n: number) => Array.from(s).slice(0, n).join("");
const join = (a: string, b: string) => [a, b].filter(Boolean).join("\n\n");
// Adds to what is already written. Nothing the author made is replaced.
export function place(d: Full, r: Divided) {
  d.world = join(d.world, join(r.world, r.unplaced));
  d.secretPrompt = join(d.secretPrompt, r.secretPrompt);
  d.style = join(d.style, r.style);
  for (const c of r.cast) {
    const known = d.cast.find((x) => x.name === c.name);
    if (known) known.description = join(known.description, c.description);
    else if (d.cast.length < 21)
      d.cast.push({ ...c, id: crypto.randomUUID(), examples: [] });
  }
  for (const s of r.stats)
    if (
      d.stats.player.length < 5 &&
      ![...d.stats.player, ...d.stats.cast].some((x) => x.name === s.name)
    )
      d.stats.player.push(
        newStat(crypto.randomUUID(), {
          ...s,
          ...(/[+-]\s?\d/.test(s.rule)
            ? { type: "number" as const, min: 0, max: 100, start: "0" }
            : {}),
        }),
      );
  for (const s of r.starts)
    if (d.starts.length < 10) d.starts.push({ ...s, id: crypto.randomUUID() });
}
const parts: [string, (r: Divided) => string[]][] = [
  ["세계관", (r) => [join(r.world, r.unplaced)]],
  ["비공개 지침", (r) => [r.secretPrompt]],
  ["문체", (r) => [r.style]],
  ["캐릭터", (r) => r.cast.map((c) => c.name + "\n" + c.description)],
  ["상태값", (r) => r.stats.map((s) => s.name + ": " + s.rule)],
  ["프롤로그", (r) => r.starts.map((s) => s.title + "\n" + s.prologue)],
  ["진행 가이드", (r) => r.starts.map((s) => s.scene)],
];
export function ImportDialog({
  onClose,
  onApply,
  action,
}: {
  onClose: () => void;
  onApply: (r: Divided) => void | Promise<void>;
  action: string;
}) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<Divided | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
    <Dialog title="프롬프트 불러오기" onClose={onClose} wide>
      {result ? (
        <>
          <p className="text-[#71717A]">
            이렇게 나눴어요. 담은 뒤에도 자유롭게 고칠 수 있어요.
          </p>
          <dl className="st-scroll flex max-h-[50vh] flex-col gap-4 overflow-auto rounded-xl border border-[#E4E4E7] p-4">
            {parts.map(([name, pick]) => {
              const items = pick(result).filter((s) => s.trim());
              return (
                items.length > 0 && (
                  <div key={name}>
                    <dt className="font-bold">{name}</dt>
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
          label="써 둔 설정"
          hint="세계관, 캐릭터, 상태값, 프롤로그로 나눠 드려요. 글은 바꾸지 않아요."
          placeholder={
            "세계관:\n비가 그치지 않는 도시…\n\n캐릭터:\n이름: 재하\n…"
          }
          value={text}
          onChange={setText}
          max={20000}
          rows={12}
        />
      )}
      {error && (
        <p role="alert" className="text-[#9D1F54]">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {result && (
          <Button onClick={() => setResult(null)} disabled={busy}>
            다시 붙여 넣기
          </Button>
        )}
        <Button
          look="main"
          disabled={busy || (!result && (!text.trim() || text.length > 20000))}
          onClick={() =>
            run(async () => {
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
