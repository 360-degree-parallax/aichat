import assert from "node:assert/strict";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
export async function upload(token, kind = "cover", body = png) {
  const r = await fetch(
    "http://127.0.0.1:3000/api/assets?name=test&alt=test&kind=" + kind,
    {
      method: "POST",
      headers: {
        authorization: "Bearer " + token,
        "content-type": "image/png",
      },
      body,
    },
  );
  assert.equal(r.status, 201);
  return (await r.json()).id;
}
