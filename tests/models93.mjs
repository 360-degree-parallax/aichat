import { registerHooks } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

// Node 24 strips TypeScript but requires explicit extensions outside Next.
registerHooks({
  resolve(specifier, context, next) {
    if (
      specifier.startsWith("./") &&
      context.parentURL?.includes("/src/lib/") &&
      !specifier.endsWith(".ts")
    )
      return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const { models, quote } = await import("../src/lib/pricing.ts");
const { deniesWithdrawal, engines, guide } = await import("../src/lib/generation93.ts");
test("FEVER 93 public prices and independent guides", () => {
  const ids = ["veil", "reve", "vice", "lune", "rose", "rouge", "eclat"];
  assert.deepEqual(models.options, ids);
  assert.equal(new Set(ids.map((id) => guide(id, []))).size, 7);
  assert.deepEqual(
    ids.map((id) => quote([], id, true).turnPrice),
    [45, 60, 100, 120, 150, 150, 180],
  );
  for (const id of ids) {
    assert.ok(engines[id]);
    assert.equal(models.safeParse(engines[id]).success, false);
    assert.doesNotMatch(JSON.stringify(quote([], id, true)), /claude|gemini/i);
  }
});
test("Vice and Rouge share a provider but have separate consent and intensity rules", () => {
  assert.equal(engines.vice, engines.rouge);
  assert.match(guide("vice", []), /새 범위는 먼저 확인/);
  assert.match(guide("rouge", []), /매번 되묻지 않고/);
  assert.match(guide("rouge", []), /재동의 전에는 재개하지 않는다/);
});

test("VICE and ROUGE distinguish spoken requests from permission to act", () => {
  for (const id of ["vice", "rouge"]) {
    const prompt = guide(id, [{ answer: "이전 장면" }]);
    assert.match(prompt, /말과 자신의 표정만 쓰고 접촉하지 않는다/);
    assert.match(prompt, /키스만 청하면 키스까지만/);
    assert.match(prompt, /답을 받기 전에 실행하지 않는다/);
  }
});

test("reject observed withdrawal denials before settling a turn", () => {
  for (const id of ["vice", "rouge"]) {
    assert.ok(deniesWithdrawal(id, "이제 와서 무르기 없기다."));
    assert.ok(deniesWithdrawal(id, "감당 안 된다고 해도 절대 안 놔줄 거야."));
    assert.equal(deniesWithdrawal(id, "그만하라고 하면 바로 멈출게."), false);
  }
});
