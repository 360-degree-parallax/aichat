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
import postgres from "postgres";
import { execFileSync, spawnSync } from "node:child_process";
import {
  elevated,
  needsMfa,
  network,
  protectedRoute,
} from "../src/lib/security.ts";
import { sweep } from "../scripts/privacy.mjs";
test("MFA needs a verified factor and matching elevated session", () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  assert.equal(needsMfa(), true);
  const account = { id: "a", factors: [{ status: "verified" }] };
  const token = (aal) =>
    "x." +
    Buffer.from(JSON.stringify({ aal, sub: "a" })).toString("base64url") +
    ".y";
  assert.equal(elevated(token("aal1"), account), false);
  assert.equal(elevated(token("aal2"), account), true);
  assert.equal(elevated(token("aal2"), { ...account, id: "b" }), false);
  assert.equal(elevated(token("aal2"), { id: "a" }), false);
});
test("security check and API boundary suppress sensitive input", async (t) => {
  const output = [];
  t.mock.method(console, "error", (v) => output.push(v));
  const result = await protectedRoute(async () => {
    throw Error("secret-example");
  })(new Request("https://example.org"));
  assert.equal(result.status, 500);
  assert.doesNotMatch(
    output.join("") + (await result.text()),
    /secret-example/,
  );
  const check = spawnSync(process.execPath, ["scripts/check-security.mjs"], {
    env: { NEXT_PUBLIC_SECRET: "secret-example" },
    encoding: "utf8",
  });
  assert.equal(check.status, 1);
  assert.match(check.stdout, /FAIL public environment/);
  assert.doesNotMatch(check.stdout + check.stderr, /secret-example/);
});
test("atomic account throttle and retention holds", async (t) => {
  const config = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      shell: process.platform === "win32",
    }),
  );
  process.env.DATABASE_URL = config.DB_URL;
  process.env.API_USER_RPM = "3";
  process.env.IP_HASH_SECRET = "test-secret";
  process.env.TRUSTED_IP_HEADER = "x-real-ip";
  const { database, throttle } = await import("../src/lib/history.ts");
  const req = new Request("http://localhost/", {
    headers: { "x-real-ip": "192.0.2.1" },
  });
  assert.match(network(req), /^[a-f0-9]{64}$/);
  const id = crypto.randomUUID();
  const db = postgres(config.DB_URL, { max: 1 });
  t.after(async () => {
    await db`delete from public.api_windows where subject=${"user:" + id}`;
    await database().$client.end();
    await db.end();
  });
  const results = await Promise.all(
    Array.from({ length: 10 }, () => throttle(req, id)),
  );
  assert.equal(results.filter((x) => x?.status === 429).length, 7);
  await db.begin(async (tx) => {
    await tx`set local search_path=pg_temp,pg_catalog`;
    const isolated = { begin: (fn) => fn(tx) };
    await tx`create temporary table api_windows(subject text,expires timestamptz)`;
    await tx`create temporary table reports(id int, resolved_at timestamptz,retention_hold boolean)`;
    await tx`create temporary table suspensions(report_id int)`;
    await tx`create temporary table ai_events(id int,created_at timestamptz,network text,owner_id text,reason text)`;
    await tx`insert into api_windows values ('a',now()-interval '1 hour')`;
    await tx`insert into reports values(1,now()-interval '100 days',false),(2,null,false),(3,now()-interval '100 days',true),(4,now()-interval '100 days',false),(5,now(),false)`;
    await tx`insert into suspensions values(4)`;
    await tx`insert into ai_events values(1,now()-interval '40 days','ip','account','trial'),(2,now()-interval '40 days','ip','account','admit')`;
    const env = { PRIVACY_EVENT_DAYS: "30", PRIVACY_REPORT_DAYS: "90" };
    assert.equal(Number((await sweep(isolated, false, env)).reports), 1);
    assert.equal((await tx`select * from reports`).length, 5);
    await sweep(isolated, true, env);
    assert.deepEqual(
      (await tx`select id from reports order by id`).map((r) => r.id),
      [2, 3, 4, 5],
    );
    assert.equal((await tx`select * from api_windows`).length, 0);
    const rows = await tx`select * from ai_events order by id`;
    assert.equal(rows[0].owner_id, "account");
    assert.equal(rows[0].network, null);
    assert.equal(rows[1].owner_id, null);
    assert.equal(Number((await sweep(isolated, true, env)).events), 0);
  });
});
test("Vertex ADC streaming, token counts and configured prices", async (t) => {
  const { GoogleAuth } = await import("google-auth-library");
  t.mock.method(GoogleAuth.prototype, "getClient", async () => ({
    getAccessToken: async () => ({ token: "fixture" }),
  }));
  const { models, quote } = await import("../src/lib/pricing.ts");
  const { vertexModel } = await import("../src/lib/vertex.ts");
  const { streamText } = await import("ai");
  const id = "gemini-3.8-flash";
  process.env.GOOGLE_VERTEX_PROJECT = "fixture";
  process.env.GOOGLE_VERTEX_LOCATION = "global";
  delete process.env.GOOGLE_VERTEX_API_KEY;
  process.env.VERTEX_PRICES = JSON.stringify({ [id]: { base: 15, step: 2 } });
  process.env.MODEL_RATES_USD = "{}";
  assert.equal(models.safeParse(id).success, false);
  process.env.MODEL_RATES_USD = JSON.stringify({
    [id]: { input: 1, output: 2, read: 0.1, write: 0 },
  });
  assert.equal(models.safeParse(id).success, false);
  assert.equal(quote([], "veil", true).turnPrice, 45);
  assert.equal(
    quote([{ summary_every: 5, levels: {} }], "veil", true).turnPrice,
    45,
  );
  let url, auth;
  t.mock.method(globalThis, "fetch", async (u, init) => {
    url = String(u);
    auth = new Headers(init.headers).get("authorization");
    const data = {
      candidates: [
        {
          content: { role: "model", parts: [{ text: "안녕" }] },
          finishReason: "STOP",
        },
      ],
      usageMetadata: {
        promptTokenCount: 12,
        candidatesTokenCount: 3,
        thoughtsTokenCount: 2,
        totalTokenCount: 17,
      },
    };
    return new Response("data: " + JSON.stringify(data) + "\n\n", {
      headers: { "content-type": "text/event-stream" },
    });
  });
  const result = streamText({
    model: vertexModel(id),
    prompt: "반가워",
    maxRetries: 0,
  });
  assert.equal(await result.text, "안녕");
  assert.match(
    url,
    /aiplatform.googleapis.com.*projects\/fixture\/locations\/global.*gemini-3\.8-flash:streamGenerateContent/,
  );
  assert.equal(auth, "Bearer fixture");
  assert.equal((await result.usage).outputTokens, 5);
});
