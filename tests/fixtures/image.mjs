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
// A tenth of a second of silence.
export const wav = Buffer.alloc(844);
wav.write("RIFF", 0);
wav.writeUInt32LE(836, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(4000, 24);
wav.writeUInt32LE(8000, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write("data", 36);
wav.writeUInt32LE(800, 40);
