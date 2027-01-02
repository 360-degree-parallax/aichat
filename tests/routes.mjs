import test from "node:test";
import assert from "node:assert/strict";
const routes = {
  account: "GET PATCH DELETE",
  safety: "GET POST",
  admin: "GET PATCH",
  "admin/operations": "GET PATCH",
  "admin/simulate": "POST",
  "admin/settings": "GET POST",
  "assets/cutout": "POST",
  assets: "GET POST PATCH DELETE",
  characters: "GET POST PATCH DELETE",
  chat: "GET POST",
  creator: "GET",
  chats: "GET POST PATCH DELETE",
  library: "GET",
  realms: "GET POST PATCH DELETE PUT",
  "realms/unlock": "POST",
  sns: "GET PATCH POST PUT",
  lorebook: "POST",
  memories: "POST",
  relationships: "GET PATCH",
  social: "POST DELETE",
  wallet: "GET",
  payments: "GET POST",
  works: "GET POST PATCH DELETE",
  "works/play": "POST",
  "works/import": "POST",
};
// Published works can be read without an account. A bad account never can.
const open = [
  "featured",
  "works?scope=public",
  "works/topics",
  "writers?q=a",
  "search?q=a",
];
test("visitors read what is published, and nothing of anyone's own", async () => {
  const get = (path, headers) =>
    fetch("http://127.0.0.1:3000/api/" + path, { headers });
  for (const path of open) {
    assert.equal((await get(path)).status, 200, path);
    const bad = await get(path, { authorization: "Bearer nobody" });
    assert.equal(bad.status, 401, path);
  }
  const some = crypto.randomUUID();
  assert.equal((await get("social?workId=" + some)).status, 200);
  for (const path of ["assets?id=", "works/intro?id=", "works/prologue?id="])
    assert.equal((await get(path + some)).status, 404, path);
  for (const path of ["assets", "account", "library", "works?id=" + some])
    assert.equal((await get(path)).status, 401, path);
});
test("all API methods reject missing sessions without caching", async () => {
  for (const [route, methods] of Object.entries(routes)) {
    for (const method of methods.split(" ")) {
      const r = await fetch("http://127.0.0.1:3000/api/" + route, { method });
      assert.equal(r.status, 401, method + " " + route);
      assert.match(r.headers.get("cache-control") ?? "", /no-store/, route);
    }
  }
});
