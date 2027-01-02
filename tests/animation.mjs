import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { animate } from "../src/lib/animation.ts";

const gif = (width, height, frames, channels = 3) => {
  const raw = Buffer.alloc(width * height * frames * channels);
  for (let f = 0; f < frames; f++)
    raw.fill(
      f * 40 + 20,
      f * width * height * channels,
      (f + 1) * width * height * channels,
    );
  return sharp(raw, {
    raw: { width, height: height * frames, channels, pageHeight: height },
  })
    .gif({ loop: 0, delay: Array(frames).fill(120) })
    .toBuffer();
};
test("a gif thumbnail keeps moving as webp", async () => {
  const out = await animate(await gif(80, 100, 4));
  const meta = await sharp(out.data, { animated: true }).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.pages, 4);
  assert.deepEqual(meta.delay, [120, 120, 120, 120]);
  assert.equal(meta.loop, 0);
  assert.deepEqual(out.info, { width: 80, height: 100 });
  assert.equal(out.transparent, false);
});
test("a moving webp is accepted too", async () => {
  const webp = await sharp(await gif(80, 100, 3), { animated: true })
    .webp()
    .toBuffer();
  const meta = await sharp((await animate(webp)).data).metadata();
  assert.equal(meta.pages, 3);
});
test("a wide gif is made smaller, a single frame still works", async () => {
  const wide = await animate(await gif(1000, 1250, 2));
  assert.deepEqual(wide.info, { width: 720, height: 900 });
  assert.deepEqual((await animate(await gif(40, 50, 1))).info, {
    width: 40,
    height: 50,
  });
});
test("too long is turned away and other files are refused", async () => {
  assert.equal(await animate(await gif(4, 4, 301)), null);
  const png = await sharp(await gif(8, 8, 1))
    .png()
    .toBuffer();
  await assert.rejects(animate(png));
  await assert.rejects(animate(Buffer.from("GIF89a nope")));
});
