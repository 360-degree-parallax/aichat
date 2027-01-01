import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
test("staging requires a spend flag, credit cap and private HTTPS origin", () => {
  const base = {
    STAGING_ORIGIN: "https://staging.example.invalid",
    STAGING_ACCESS_TOKEN: "secret-example",
    STAGING_MAX_CREDITS: "300",
  };
  for (const [args, overrides] of [
    [[], {}],
    [["--spend"], { STAGING_ORIGIN: "http://example.invalid" }],
    [["--spend"], { STAGING_MAX_CREDITS: "0" }],
  ]) {
    const r = spawnSync(process.execPath, ["scripts/staging.mjs", ...args], {
      env: { ...base, ...overrides },
      encoding: "utf8",
    });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /FAIL configuration/);
    assert.doesNotMatch(r.stderr + r.stdout, /secret-example/);
  }
});
test("deployment checks detect leaked webhook and invalid model limit without printing secrets", () => {
  const r = spawnSync(process.execPath, ["scripts/check-security.mjs"], {
    env: {
      NEXT_PUBLIC_URL: "https://discord.com/api/webhooks/1/secret-example",
      DISCORD_ALERT_WEBHOOK:
        "https://discord.com/api/webhooks/1/secret-example",
      AI_MODEL_LIMITS: '{"*":{"concurrent":0}}',
    },
    encoding: "utf8",
  });
  assert.match(r.stdout, /FAIL public environment/);
  assert.match(r.stdout, /FAIL model limits/);
  assert.doesNotMatch(r.stdout + r.stderr, /secret-example/);
});
