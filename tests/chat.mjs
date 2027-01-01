import { accept } from "./helpers/consent.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
const endpoint = "http://127.0.0.1:3000/api/chat";
test("local mock: auth, validation, save, duplicate prevention and isolation", async () => {
  const config = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      shell: process.platform === "win32",
    }),
  );
  async function login() {
    const client = createClient(config.API_URL, config.ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.auth.signInAnonymously();
    if (data.session) await accept(data.session.access_token);
    assert.ifError(error);
    return {
      authorization: "Bearer " + data.session.access_token,
      "content-type": "application/json",
    };
  }
  const get = async (headers) => (await fetch(endpoint, { headers })).json();
  assert.equal((await fetch(endpoint)).status, 401);
  const headers = await login();
  assert.equal(
    (await get(headers)).mode,
    "로컬 모의 응답",
    "Use CHAT_MODE=mock",
  );
  const body = { text: "서울역", requestId: crypto.randomUUID() };
  const post = (obj) =>
    fetch(endpoint, { method: "POST", headers, body: JSON.stringify(obj) });
  assert.equal((await post({})).status, 400);
  const response = await post(body);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /서울역/);
  assert.equal((await post(body)).status, 429);
  assert.equal((await get(headers)).messages.length, 2);
  assert.deepEqual((await get(await login())).messages, []);
});

test("mock guest has only trial credit and no public credit write endpoint", async () => {
  const config = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      shell: process.platform === "win32",
    }),
  );
  const client = createClient(config.API_URL, config.ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInAnonymously();
  if (data.session) await accept(data.session.access_token);
  assert.ifError(error);
  const headers = { authorization: "Bearer " + data.session.access_token };
  const url = endpoint.replace("/chat", "/wallet");
  assert.equal((await fetch(url)).status, 401);
  const [a, b] = await Promise.all(
    [1, 2].map(async () => (await fetch(url, { headers })).json()),
  );
  assert.deepEqual(a, b);
  assert.equal(a.ledger.length, 1);
  assert.equal(a.available, 120);
  assert.equal(a.ledger[0].kind, "grant");
  assert.equal(a.ledger[0].delta, a.available);
  assert.equal(a.turnPrice, 0);
  assert.equal(
    (await fetch(url, { method: "POST", headers, body: "{}" })).status,
    405,
  );
});
