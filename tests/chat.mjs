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
