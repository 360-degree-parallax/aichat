// Publishes the demo works on the local stack through the app's own APIs.
// Needs the server from `npm run local`. Running it again changes nothing;
// after an edit to demo-works.mjs it publishes a new edition of that work.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { works } from "./demo-works.mjs";

const app = process.env.SEED_APP_URL ?? "http://127.0.0.1:3000";
const config = JSON.parse(
  execFileSync("supabase", ["status", "-o", "json"], {
    encoding: "utf8",
    shell: process.platform === "win32",
  }),
);
const dbUrl = process.env.DATABASE_URL ?? config.DB_URL;
for (const url of [app, dbUrl, config.API_URL, config.DB_URL])
  if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname))
    throw Error("Demo data is for the local stack only: " + new URL(url).host);

const db = postgres(dbUrl, { max: 1, onnotice: () => {} });
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(config.API_URL, config.SERVICE_ROLE_KEY, options);

// The API fills empty fields, so compare only what the demo content sets.
function sameDraft(stored, wanted) {
  if (typeof wanted !== "object") return stored === wanted;
  if (Array.isArray(wanted) && stored?.length !== wanted.length) return false;
  return Object.entries(wanted).every(([k, v]) => sameDraft(stored?.[k], v));
}

// Demo accounts get a fresh random password on every run; none is stored.
async function login(email) {
  const password = randomUUID();
  const [found] = await db`select id from auth.users where email=${email}`;
  const { error } = found
    ? await admin.auth.admin.updateUserById(found.id, { password })
    : await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
  if (error) throw error;
  const client = createClient(config.API_URL, config.ANON_KEY, options);
  const session = await client.auth.signInWithPassword({ email, password });
  if (session.error) throw session.error;
  return {
    id: session.data.user.id,
    token: session.data.session.access_token,
  };
}

async function api(user, path, method = "GET", body, type) {
  const response = await fetch(app + "/api/" + path, {
    method,
    headers: {
      authorization: "Bearer " + user.token,
      "content-type": type ?? "application/json",
    },
    body: type ? body : body && JSON.stringify(body),
  });
  if (!response.ok)
    throw Error(method + " " + path + " failed: " + response.status);
  const text = await response.text();
  return text && JSON.parse(text);
}

async function account(email, nickname) {
  const user = await login(email);
  await api(user, "account", "PATCH", { kind: "profile", nickname });
  return user;
}

// One demo author per pen name, each with their own uploaded images.
async function studio(nickname, number) {
  const author = await account(
    "demo-author" + number + "@lucid.local",
    nickname,
  );
  const assets = new Map(
    (await api(author, "assets")).assets.map((a) => [a.name, a.id]),
  );
  async function asset(name) {
    if (!assets.has(name)) {
      const file = new URL("./seed-images/" + name + ".webp", import.meta.url);
      const kind = name.startsWith("bg") ? "background" : "portrait";
      const item = await api(
        author,
        "assets?kind=" + kind + "&name=" + name + "&alt=" + name,
        "POST",
        await readFile(file),
        "image/webp",
      );
      assets.set(name, item.id);
    }
    return assets.get(name);
  }
  // Swap image names for the uploaded ids.
  async function resolve(draft) {
    const d = structuredClone(draft);
    d.cover = await asset(d.cover);
    if (d.gallery) d.gallery = await Promise.all(d.gallery.map(asset));
    for (const t of d.teaser) if (t.asset) t.asset = await asset(t.asset);
    for (const f of d.focus ?? []) f.asset = await asset(f.asset);
    if (d.playBackground) d.playBackground = await asset(d.playBackground);
    for (const item of [...d.cast, ...d.starts])
      for (const key of ["image", "standing"])
        if (item[key]) item[key] = await asset(item[key]);
    return d;
  }
  return { ...author, resolve };
}

try {
  const names = ["달밤", "소금빵", "보리"];
  const readers = [];
  for (const [i, name] of names.entries())
    readers.push(await account("demo-reader" + (i + 1) + "@lucid.local", name));
  const studios = new Map();
  for (const name of new Set(works.map((w) => w.author)))
    studios.set(name, await studio(name, studios.size + 1));

  for (const work of works) {
    const author = studios.get(work.author);
    let [row] = await db`select id,version,draft,published from works
 where owner_id=${author.id} and draft->>'title'=${work.draft.title} limit 1`;
    const draft = await author.resolve(work.draft);
    let changed = false;
    if (!row) row = await api(author, "works", "POST", draft);
    else if (!sameDraft(row.draft, draft)) {
      row = await api(author, "works", "PATCH", {
        id: row.id,
        version: row.version,
        action: "save",
        draft,
      });
      changed = true;
    }
    if (changed || row.published === null) {
      await api(author, "works", "PATCH", {
        id: row.id,
        version: row.version,
        action: "publish",
        summary: "데모 공개",
        rightsConfirmed: true,
      });
    }
    await db`update works set lucid_only=${work.lucidOnly},shelves=${work.shelves} where id=${row.id}`;

    // Real reader rooms and likes, so the counts on screen are not made up.
    const [{ published }] =
      await db`select published from works where id=${row.id}`;
    const [{ plays }] = await db`select count(*)::int as plays from chats
 where opening->>'workId'=${row.id} and opening->>'preview'='false'`;
    for (let i = plays; i < work.plays; i++)
      await api(readers[i % 3], "works/play", "POST", {
        id: row.id,
        version: published,
        start: 0,
      });
    for (let i = 0; i < work.likes; i++)
      await api(readers[i], "social", "POST", {
        kind: "like",
        workId: row.id,
      });
    // Oldest first, so the newest ends up on top as drawn.
    for (const [name, body] of [...(work.comments ?? [])].reverse()) {
      const reader = readers[names.indexOf(name)];
      const [found] = await db`select 1 from feedback
 where work_id=${row.id} and body=${body}`;
      if (!found)
        await api(reader, "social", "POST", {
          kind: "comment",
          workId: row.id,
          body,
        });
    }
    console.log("ready: " + work.draft.title);
  }
} finally {
  await db.end();
}
