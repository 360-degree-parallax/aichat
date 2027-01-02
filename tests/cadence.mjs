import { accept } from "./helpers/consent.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
async function login() {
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
  return data.session.access_token;
}
test("room cadence, immediate fifth turn, repricing and branch changes", async () => {
  const user = await login();
  async function api(path, method = "GET", body, code = 200) {
    const r = await fetch("http://127.0.0.1:3000/api/" + path, {
      method,
      headers: {
        authorization: "Bearer " + user,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    assert.equal(r.status, code, path);
    if (!r.ok || code === 204) return;
    if (path === "chat" && method === "POST") {
      assert.equal(r.headers.get("X-Turn-Credits"), "0");
      await r.text();
      return r.headers.get("X-Turn-Id");
    }
    return r.json();
  }
  assert.equal((await api("chat")).room.summary_every, 10);
  const settings = {
    title: "별",
    character: "윤",
    summaryEvery: 5,
    pinned: "별".repeat(4000),
  };
  const { id: chatId } = await api("chats", "POST", settings, 201);
  const read = () => api("chat?chatId=" + chatId);
  const send = () =>
    api("chat", "POST", {
      chatId,
      requestId: crypto.randomUUID(),
      text: "기억",
      expectedPrice: 0,
    });
  await api(
    "chat",
    "POST",
    {
      chatId,
      requestId: crypto.randomUUID(),
      text: "기억",
      expectedPrice: 200,
    },
    409,
  );
  assert.equal((await read()).turns.length, 0);
  const first = await send();
  const prices = async () =>
    (await api("chat?quote=1&chatId=" + chatId)).prices.map((p) => p.listPrice);
  assert.deepEqual(await prices(), [45, 60, 100, 120, 150, 150, 180]);
  await api("chat?model=unknown", "GET", undefined, 400);
  await api(
    "chat",
    "POST",
    {
      chatId,
      model: "unknown",
      text: "invalid",
      requestId: crypto.randomUUID(),
    },
    400,
  );
  assert.equal(
    (await api("wallet?model=eclat&chatId=" + chatId)).unsummarizedTurns,
    1,
  );
  for (let i = 1; i < 5; i++) await send();
  for (let i = 0; i < 50 && !(await read()).memory.length; i++)
    await new Promise((r) => setTimeout(r, 60));
  assert.equal((await read()).memory[0].toTurn, 5);
  assert.deepEqual(await prices(), [45, 60, 100, 120, 150, 150, 180]);
  await api("chats", "PATCH", { chatId, summaryEvery: 8 }, 400);
  await api("chats", "PATCH", { chatId, summaryEvery: 20 }, 204);
  await send();
  assert.equal((await read()).memory[0].toTurn, 5);
  await api("chats", "PATCH", { chatId, head: first }, 204);
  assert.equal((await read()).memory.length, 0);
  assert.deepEqual(await prices(), [45, 60, 100, 120, 150, 150, 180]);
  assert.equal((await read()).room.summary_every, 20);
  await api("chats", "DELETE", { chatId }, 204);
});
