import { registerHooks } from "node:module";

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
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const { draftSample, labels, analyze, similarity, fingerprint, scopeFor } =
  await import("../src/lib/curation.ts");
const samples = JSON.parse(readFileSync(process.argv[2], "utf8"));
const rows = [];
for (const sample of samples) {
  const draft = draftSample.parse(sample.draft),
    proposal = labels.parse(sample.labels);
  assert.equal(draft.sample.text, sample.source.text);
  assert.equal(sample.state, "pending");
  assert.ok(sample.source.text.includes(sample.quote));
  for (const row of rows)
    assert.ok(
      similarity(row.draft.sample.text, draft.sample.text) < 0.85,
      "duplicate sample",
    );
  rows.push({
    draft,
    scope: scopeFor(draft.target),
    fingerprint: fingerprint(draft.sample.text),
    suggestions: {
      ...analyze(draft.sample.text),
      editor: {
        labels: proposal,
        reason: sample.reason,
        quote: sample.quote,
        rightsConfirmed: false,
      },
    },
  });
}
console.log(JSON.stringify(rows));
