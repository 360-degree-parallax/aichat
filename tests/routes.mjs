import test from "node:test";
import assert from "node:assert/strict";
const routes = {
  account: "GET PATCH DELETE",
  safety: "GET POST",
  admin: "GET PATCH",
  "admin/operations": "GET PATCH",
  "admin/simulate": "POST",
  "admin/settings": "GET POST",
  featured: "GET",
  assets: "GET POST PATCH DELETE",
  "assets/cutout": "POST",
  characters: "GET POST PATCH DELETE",
  chat: "GET POST",
  creator: "GET",
  chats: "GET POST PATCH DELETE",
  library: "GET",
  lorebook: "POST",
  memories: "POST",
  relationships: "GET PATCH",
  social: "GET POST DELETE",
  wallet: "GET",
  payments: "GET POST",
  works: "GET POST PATCH DELETE",
  "works/play": "POST",
  "works/import": "POST",
  "works/intro": "GET",
  "works/topics": "GET",
  writers: "GET",
};
test("all API methods reject missing sessions without caching", async () => {
  for (const [route, methods] of Object.entries(routes)) {
    for (const method of methods.split(" ")) {
      const r = await fetch("http://127.0.0.1:3000/api/" + route, { method });
      assert.equal(r.status, 401, method + " " + route);
      assert.match(r.headers.get("cache-control") ?? "", /no-store/, route);
    }
  }
});
