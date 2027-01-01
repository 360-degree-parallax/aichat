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
test("rooms, 80-turn recall, alternate histories and erasure", async () => {
  const token = await login(),
    other = await login();
  const call = (path, method = "GET", body, user = token) =>
    fetch("http://127.0.0.1:3000/api/" + path, {
      method,
      headers: {
        authorization: "Bearer " + user,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  const initial = await (await call("chat")).json();
  assert.equal(initial.mode, "로컬 모의 응답");
  const { id: chatId } = await (
    await call("chats", "POST", { title: "기억 테스트", character: "기록관" })
  ).json();
  assert.ok(chatId);
  const endpoint = "chat?chatId=" + chatId;
  const read = async () => (await call(endpoint)).json();
  const change = (head) => call("chats", "PATCH", { chatId, head });
  const send = async (data) => {
    const requestId = crypto.randomUUID();
    const res = await call("chat", "POST", { chatId, requestId, ...data });
    assert.equal(res.status, 200);
    return { requestId, answer: await res.text() };
  };
  assert.equal((await call(endpoint, "GET", undefined, other)).status, 404);
  assert.equal((await call("chats", "DELETE", { chatId }, other)).status, 404);
  const first = await send({ text: "생일 7월 5일" });
  assert.equal(
    (
      await call("chat", "POST", {
        requestId: crypto.randomUUID(),
        chatId,
        expectedHead: null,
        text: "stale",
      })
    ).status,
    409,
  );
  for (let i = 2; i <= 80; i++) await send({ text: "다음 장면 " + i });
  const last = await send({ text: "생일 언제야?" });
  assert.match(last.answer, /7월 5일/);
  const retry = await send({ regenerate: true });
  let state = await read();
  // after() runs outside the streaming response.
  for (let i = 0; i < 50 && state.memory.at(-1)?.toTurn !== 80; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    state = await read();
  }
  assert.equal(state.room.head, retry.requestId);
  assert.equal(state.turns.at(-1).parent_id, state.turns.at(-2).parent_id);
  assert.deepEqual(
    state.memory.map((m) => [m.level, m.fromTurn, m.toTurn]),
    [
      [2, 1, 30],
      [2, 31, 60],
      [1, 61, 70],
      [1, 71, 80],
    ],
  );
  await change(state.turns[31].request_id);
  assert.deepEqual(
    (await read()).memory.map((m) => [m.level, m.fromTurn, m.toTurn]),
    [[2, 1, 30]],
  );
  const query = { action: "search", chatId, text: "생일" };
  const recall = async () => (await call("memories", "POST", query)).json();
  assert.ok((await recall()).hits.some((h) => h.fact.includes("7월 5일")));
  assert.equal((await call("memories", "POST", query, other)).status, 404);
  assert.equal((await change(first.requestId)).status, 204);
  assert.deepEqual((await recall()).hits, []);
  assert.equal((await read()).memory.length, 0);
  await send({ text: "새로운 이야기" });
  assert.equal((await read()).messages.length, 4);
  assert.equal((await change(last.requestId)).status, 204);
  assert.equal((await read()).messages.at(-1).content, last.answer);
  const races = await Promise.all(
    [1, 2].map(() =>
      call("chat", "POST", {
        chatId,
        requestId: crypto.randomUUID(),
        expectedHead: last.requestId,
        text: "동시 요청",
      }),
    ),
  );
  assert.deepEqual(races.map((r) => r.status).sort(), [200, 409]);
  await Promise.all(races.map((r) => r.text()));
  assert.equal((await call("chats", "DELETE", { chatId })).status, 204);
  assert.equal((await call(endpoint)).status, 404);
});
