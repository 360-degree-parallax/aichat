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
test("story projections share ids and choices fork at the expected head", async () => {
  const token = await login(),
    other = await login();
  const api = (path, method = "GET", body, user = token) =>
    fetch("http://127.0.0.1:3000/api/" + path, {
      method,
      headers: {
        authorization: "Bearer " + user,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
  const { id: chatId } = await (
    await api("chats", "POST", { title: "창가", character: "윤", story: true })
  ).json();
  assert.ok(chatId);
  const url = "chat?chatId=" + chatId;
  const read = async (mode) =>
    (await (await api(url + "&mode=" + mode)).json()).reader;
  const send = async (data) => {
    const requestId = crypto.randomUUID();
    const result = await api("chat", "POST", { chatId, requestId, ...data });
    assert.equal(result.status, 200);
    await result.text();
    return requestId;
  };
  assert.equal((await api(url, "GET", undefined, other)).status, 404);
  const root = await send({ text: "안녕" });
  const vn = await read("vn"),
    novel = await read("novel");
  assert.deepEqual(
    vn.turns[0].frames.map((b) => b.kind),
    ["player", "narration", "dialogue", "monologue"],
  );
  assert.deepEqual(
    vn.turns[0].frames.map((b) => b.id),
    novel.turns[0].paragraphs.map((b) => b.id),
  );
  assert.equal(vn.turns[0].frames[2].speaker, "윤");
  assert.equal(vn.choices.length, 2);
  assert.ok(!JSON.stringify(vn.turns).includes("[선택]"));
  const first = await send({ choice: 0, expectedHead: root });
  const stale = await api("chat", "POST", {
    chatId,
    requestId: crypto.randomUUID(),
    choice: 1,
    expectedHead: root,
  });
  assert.equal(stale.status, 409);
  const rewind = async (head) =>
    assert.equal((await api("chats", "PATCH", { chatId, head })).status, 204);
  await rewind(root);
  const second = await send({ choice: 1, expectedHead: root });
  const branch = await read("novel");
  assert.deepEqual(
    branch.turns.map((t) => t.turnId),
    [root, second],
  );
  assert.equal(branch.turns[1].paragraphs[0].text, vn.choices[1]);
  await rewind(first);
  assert.equal((await read("vn")).turns[1].frames[0].text, vn.choices[0]);
  assert.equal((await api("chats", "DELETE", { chatId })).status, 204);
});
