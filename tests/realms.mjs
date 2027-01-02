import { accept } from "./helpers/consent.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { upload } from "./fixtures/image.mjs";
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
  await accept(data.session.access_token);
  return { token: data.session.access_token, id: data.user.id };
}
async function api(who, path, method = "GET", body, code = 200) {
  const r = await fetch("http://127.0.0.1:3000/api/" + path, {
    method,
    headers: {
      authorization: "Bearer " + who.token,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  assert.equal(r.status, code, method + " " + path + " " + text.slice(0, 200));
  return text ? JSON.parse(text) : undefined;
}
test("a page of a world opens at its turn or with flares", async (t) => {
  const db = postgres(config.DB_URL, { max: 1 });
  const [author, reader, other] = await Promise.all([
    login(),
    login(),
    login(),
  ]);
  t.after(async () => {
    await db`delete from admin_access where id=${author.id}`;
    await db.end();
  });
  const cover = await upload(author.token);
  const face = await upload(author.token, "portrait");
  const { id } = await api(
    author,
    "works",
    "POST",
    {
      title: "섬",
      world: "섬",
      cover,
      cast: [
        {
          name: "윤",
          description: "학생",
          visuals: { portrait: face, expressions: [] },
        },
      ],
      starts: [{ title: "학교", scene: "교실" }],
    },
    201,
  );
  await api(author, "works", "PATCH", {
    id,
    version: 1,
    action: "publish",
    rightsConfirmed: true,
    summary: "처음",
  });
  const sheet = {
    name: "소식통",
    note: "",
    color: "#1d9a8a",
    icon: "chat",
    source: "export default () => <b>{1 as number}</b>;",
  };
  await api(other, "realms", "POST", { workId: id, sheet }, 404);
  const made = await api(author, "realms", "POST", { workId: id, sheet }, 201);
  assert.match(made.built.code, /React\.createElement/);
  assert.deepEqual([made.live, made.changed], [false, false]);
  const edit = (version, more, code = 200, who = author) =>
    api(who, "realms", "PATCH", { id: made.id, version, ...more }, code);
  await edit(1, { action: "save", sheet }, 404, other);
  await edit(9, { action: "save", sheet }, 409);
  const typo = { ...sheet, source: "export default () =>\n <b>" };
  const bad = await edit(1, { action: "save", sheet: typo });
  assert.equal(bad.built.line, 2);
  // Only an operator opens code to readers, and never code that cannot run.
  const release = { action: "release", checked: true };
  await edit(2, release, 403);
  await db`insert into admin_access(id,control) values(${author.id},true)`;
  await edit(2, release, 422);
  await edit(2, { action: "save", sheet });
  await edit(3, { action: "release" }, 400);
  assert.equal((await edit(3, release)).live, true);
  const talk = async () =>
    (
      await api(
        reader,
        "works/play",
        "POST",
        { id, version: 1, name: "하루" },
        201,
      )
    ).id;
  const [first, second] = [await talk(), await talk()];
  const turns = (chat, n) => db`insert into chat_turns(chat_id,owner_id,
    request_id,question,answer,status) select ${chat},${reader.id},
    gen_random_uuid(),'안녕','그래','complete' from generate_series(1,${n}::int)`;
  const look = (chat, code = 200, who = reader) =>
    api(who, "realms?chatId=" + chat, "GET", undefined, code);
  const keep = (chat, data, code = 204, who = reader) =>
    api(who, "realms", "PUT", { chatId: chat, id: made.id, data }, code);
  // The first page of a work opens at once unless its author says later.
  assert.equal(made.opensAt, 0);
  assert.equal((await look(first)).pages.length, 1);
  await db`update realms set opens_at=100,live=live||'{"opensAt":100}' where id=${made.id}`;
  await turns(first, 99);
  const shut = await look(first);
  assert.deepEqual([shut.turns, shut.pages], [99, []]);
  // Its name and picture show. What is inside, and its note, do not.
  assert.deepEqual(shut.places, [
    {
      id: made.id,
      name: "소식통",
      note: "",
      picture: cover,
      opensAt: 100,
      price: 2000,
      open: false,
    },
  ]);
  assert.ok(!JSON.stringify(shut).includes("createElement"));
  await keep(first, { n: 1 }, 404);
  await turns(first, 1);
  await turns(second, 120);
  const open = await look(first);
  assert.equal(open.pages[0].name, "소식통");
  assert.ok(!("source" in open.pages[0]));
  assert.equal(open.images["윤"], face);
  assert.deepEqual(
    [open.story.player, open.story.round, open.story.cast],
    ["하루", 1, [{ name: "윤" }]],
  );
  await keep(first, { n: 1 });
  await keep(first, { n: 2 });
  assert.deepEqual((await look(first)).pages[0].data, { n: 2 });
  assert.equal((await look(second)).pages[0].data, null);
  await look(first, 404, other);
  await keep(first, { n: 3 }, 404, other);
  await keep(first, "가".repeat(70000), 413);
  const { sessions } = await api(reader, "library");
  assert.deepEqual(
    sessions.map((s) => [s.worlds, s.opened, s.next]),
    [
      [1, 1, null],
      [1, 1, null],
    ],
  );
  // Readers keep what was opened until the edit is opened too.
  const next = await edit(4, {
    action: "save",
    sheet: { ...sheet, name: "새 이름" },
  });
  assert.deepEqual([next.live, next.changed], [true, true]);
  assert.equal((await look(first)).pages[0].name, "소식통");
  // Flares open it early, once, in every talk of this work.
  const [third, fourth] = [await talk(), await talk()];
  const buy = (code, price = 2000, who = reader) =>
    api(
      who,
      "realms/unlock",
      "POST",
      { chatId: third, id: made.id, price },
      code,
    );
  assert.equal((await look(third)).places[0].open, false);
  await buy(404, 2000, other);
  await buy(409, 1);
  // Embers alone cannot, however many there are.
  await db`select grant_credits(${reader.id},3000,${"t" + reader.id})`.catch(
    async () => {
      await api(reader, "wallet");
      await db`select grant_credits(${reader.id},3000,${"t" + reader.id})`;
    },
  );
  await buy(402);
  const before = await api(reader, "wallet");
  assert.deepEqual([before.flare, before.ember], [0, before.available]);
  const order = crypto.randomUUID();
  await db.begin(async (tx) => {
    await tx`insert into payment_orders(id,owner_id,request_id,mode,state,amount,remaining,approved_at,vat) values(${order},${reader.id},gen_random_uuid(),'test','paid',5000,5000,now(),455)`;
    await tx`update wallets set balance=balance+5000 where owner_id=${reader.id}`;
    await tx`insert into ledger(owner_id,external_key,kind,delta,balance_after) select owner_id,${"topup:" + order},'topup',5000,balance from wallets where owner_id=${reader.id}`;
  });
  // Two taps at once pay once.
  await Promise.all([buy(204), buy(204)]);
  await buy(204);
  const after = await api(reader, "wallet");
  assert.deepEqual([after.flare, after.ember], [3000, before.ember]);
  assert.deepEqual(
    after.ledger.filter((l) => l.kind === "unlock").map((l) => l.delta),
    [-2000],
  );
  for (const chat of [third, fourth])
    assert.equal((await look(chat)).pages[0].name, "소식통");
  await api(author, "realms", "DELETE", { id: made.id, version: 5 }, 423);
  await edit(5, { action: "close" });
  assert.deepEqual((await look(first)).pages, []);
  await keep(first, { n: 4 }, 404);
  await buy(404);
});
test("an author's page runs where it can reach nothing", async () => {
  const r = await fetch("http://127.0.0.1:3000/frame.html");
  const policy = r.headers.get("content-security-policy");
  for (const rule of [
    "sandbox allow-scripts;",
    "default-src 'none'",
    "connect-src 'none'",
    "frame-src 'none'",
    "form-action 'none'",
    "frame-ancestors 'self'",
  ])
    assert.ok(policy.includes(rule), rule);
  assert.ok(!policy.includes("allow-same-origin"));
});
