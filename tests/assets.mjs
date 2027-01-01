import { accept } from "./helpers/consent.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { wav } from "./fixtures/image.mjs";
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
test("private visuals follow frozen character and active branch", async () => {
  const token = await login(),
    other = await login();
  const api = (
    path,
    method = "GET",
    body,
    user = token,
    type = "application/json",
  ) =>
    fetch("http://127.0.0.1:3000/api/" + path, {
      method,
      headers: { authorization: "Bearer " + user, "content-type": type },
      body: type === "application/json" ? JSON.stringify(body) : body,
    });
  async function read(...args) {
    const response = await api(...args);
    assert.ok(response.ok, args[0] + " " + response.status);
    return response.json();
  }
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  const path = "assets?name=test&alt=test&kind=";
  assert.equal(
    (
      await api(
        path + "portrait",
        "POST",
        Buffer.from("invalid"),
        token,
        "image/png",
      )
    ).status,
    415,
  );
  const sound = (body) => api(path + "audio", "POST", body, token, "audio/wav");
  const song = await sound(wav);
  assert.equal(song.status, 201);
  const heard = await api("assets?id=" + (await song.json()).id);
  assert.equal(heard.headers.get("content-type"), "audio/wav");
  assert.deepEqual(Buffer.from(await heard.arrayBuffer()), wav);
  // Bytes decide, so a renamed page or picture is refused.
  for (const body of [Buffer.from("<html><script>1</script>"), png])
    assert.equal((await sound(body)).status, 415);
  assert.equal((await sound(Buffer.alloc(4194305, 255))).status, 413);
  const upload = async (kind) =>
    (await read(path + kind, "POST", png, token, "image/png")).id;
  const portrait = await upload("portrait"),
    expression = await upload("expression"),
    background = await upload("background");
  assert.equal(
    (await api("assets?id=" + portrait, "GET", undefined, other)).status,
    404,
  );
  assert.equal(
    (await api("assets?id=" + portrait)).headers.get("content-type"),
    "image/webp",
  );
  assert.equal(
    (
      await read("assets", "PATCH", {
        id: portrait,
        name: "new",
        alt: "portrait",
      })
    ).name,
    "new",
  );
  assert.ok((await read("assets")).assets.some((a) => a.id === portrait));
  const profile = {
    name: "해원",
    description: "안내인",
    rules: [{ keywords: ["등대"], mood: "기쁨" }],
    visuals: {
      portrait,
      expressions: [{ mood: "기쁨", assetId: expression }],
      scenes: [{ keywords: ["등대"], assetId: background }],
    },
  };
  assert.equal((await api("characters", "POST", profile, other)).status, 400);
  assert.equal(
    (
      await api("characters", "POST", {
        ...profile,
        visuals: { portrait: background },
      })
    ).status,
    400,
  );
  const { id, version } = await read("characters", "POST", profile);
  const { id: chatId } = await read("chats", "POST", {
    title: "섬",
    characterId: id,
  });
  await read("characters", "PATCH", { id, version, changes: { visuals: {} } });
  const scene = async () => (await read("chat?chatId=" + chatId)).scene;
  assert.deepEqual(await scene(), { portrait, background: null });
  const requestId = crypto.randomUUID();
  const reply = await api("chat", "POST", { chatId, requestId, text: "등대" });
  assert.equal(reply.status, 200);
  await reply.text();
  assert.deepEqual(await scene(), { portrait: expression, background });
  assert.equal(
    (await api("chats", "PATCH", { chatId, head: null })).status,
    204,
  );
  assert.deepEqual(await scene(), { portrait, background: null });
  const remove = (id) => api("assets", "DELETE", { id });
  for (const asset of [portrait, expression, background])
    assert.equal((await remove(asset)).status, 409);
  assert.equal((await api("chats", "DELETE", { chatId })).status, 204);
  for (const asset of [portrait, expression, background])
    assert.equal((await remove(asset)).status, 204);
  assert.equal(
    (await api("characters", "DELETE", { id, version: 2 })).status,
    204,
  );
});
