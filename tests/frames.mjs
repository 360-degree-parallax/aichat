import test from "node:test";
import assert from "node:assert/strict";
import { paginate, parseStream, parseLine } from "../src/lib/frames.ts";

test("long frames page at sentence ends without losing text", () => {
  assert.deepEqual(paginate("먼저 내리지 마세요.", 64), [
    "먼저 내리지 마세요.",
  ]);
  const text =
    "첫 번째 문장이다. 두 번째 문장이다! 세 번째 문장일까? “네 번째.”";
  const pages = paginate(text, 24);
  assert.ok(pages.length > 1);
  assert.ok(pages.every((p) => p.length <= 24 && /[.!?”]$/.test(p)));
  assert.equal(pages.join(" "), text);
  // One sentence longer than a page breaks at spaces, or hard without any.
  const long = "가나다라 ".repeat(20).trim();
  assert.ok(paginate(long, 20).every((p) => p.length <= 20));
  assert.equal(paginate(long, 20).join(" "), long);
  assert.equal(paginate("가".repeat(50), 20).join(""), "가".repeat(50));
});

test("a half-streamed reply never shows tags or choices", () => {
  const reply =
    "바람이 분다.\n[대사|재하] 가죠.\n[독백|도윤] 늦었다.\n[선택] 따라간다.\n[선택] 남는다.";
  for (let end = 0; end <= reply.length; end++)
    for (const s of parseStream(reply.slice(0, end)))
      assert.doesNotMatch(s.text, /\[|\]|선택|따라간다|남는다/, "at " + end);
  assert.deepEqual(parseStream("[대사|재"), []);
  assert.deepEqual(parseStream("[대사|재하] 가"), [
    { kind: "dialogue", speaker: "재하", text: "가" },
  ]);
  assert.deepEqual(
    parseStream(reply).map((s) => s.kind),
    ["narration", "dialogue", "monologue"],
  );
  assert.equal(parseLine("[대사|] x").kind, "narration");
});
