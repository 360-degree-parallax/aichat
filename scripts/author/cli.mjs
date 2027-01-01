import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { generateText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { author, spec } from "./engine.mjs";
const [mode, file, out] = process.argv.slice(2);
const calls = [];
async function ask(prompt, repair = false) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey)
    throw Error(
      "ANTHROPIC_API_KEY 필요. 외부 호출 없이 사용하려면 prompt 후 compile 사용",
    );
  if (calls.length >= 6) throw Error("호출 상한 초과");
  const model =
    process.env.AUTHOR_MODEL ||
    process.env.ANTHROPIC_MODEL ||
    "claude-sonnet-5-5";
  const result = await generateText({
    model: createAnthropic({ apiKey })(model),
    system:
      spec +
      (repair
        ? '\n수정 모드. path로 지정한 필드 하나만 고쳐서 {"value":수정값} 형식으로 출력. 다른 필드 금지.'
        : ""),
    prompt: JSON.stringify(prompt),
    maxOutputTokens: 5000,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(120000),
  });
  calls.push({ model, usage: result.usage });
  const json = JSON.parse(
    result.text
      .trim()
      .replace(/^\x60{3}(json)?\s*/, "")
      .replace(/\x60{3}$/, ""),
  );
  if (repair && !Object.hasOwn(json, "value")) throw Error("수정값 누락");
  return repair ? json.value : json;
}
try {
  if (
    !["prompt", "create", "compile", "repair"].includes(mode) ||
    !file ||
    (!out && mode !== "prompt")
  )
    throw Error("author <prompt|create|compile|repair> file [new-directory]");
  const input = readFileSync(file, "utf8").trim();
  if (!input || input.length > 50000) throw Error("입력 길이 1~50000");
  if (mode === "prompt") console.log(spec, JSON.stringify({ brief: input }));
  else {
    mkdirSync(out, { mode: 0o700 });
    const save = (name, obj) =>
      writeFileSync(
        join(out, name + ".json"),
        JSON.stringify(obj, null, 2) + "\n",
        { flag: "wx", mode: 0o600 },
      );
    const brief = mode === "create" ? input : "";
    const raw = brief ? await ask({ brief }) : JSON.parse(input);
    save("source", raw);
    const { work, blueprint, ...report } = await author(
      raw,
      mode === "compile" ? null : (p) => ask(p, true),
      brief,
    );
    save("blueprint", blueprint);
    save("review", { ...report, calls });
    if (report.warnings.length)
      throw Error("미검증 결말이 있어 work 출력을 보류함");
    save("work", work);
    console.log(
      JSON.stringify({
        out,
        changes: report.changes.length,
        verified: report.witnesses.length,
        calls: calls.length,
      }),
    );
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
