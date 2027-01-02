import sharp from "sharp";

// Hosted functions pass about 4.5 MB at most, both ways.
const limit = 4 * 1024 * 1024;
// Every frame counts: 480x600 for 200 frames comes to about 58 million.
const pixelLimit = 60000000;
const frameLimit = 300;

// A moving thumbnail is kept as an animated WebP, so everything that shows a
// picture stays as it is. Null means the picture is too long or too heavy.
export async function animate(source: Uint8Array) {
  const read = {
    animated: true,
    limitInputPixels: false,
    failOn: "warning" as const,
  };
  const meta = await sharp(source, read).metadata();
  if (meta.format !== "gif" && meta.format !== "webp")
    throw Error("not a moving picture");
  const frames = meta.pages ?? 1;
  const height = meta.pageHeight ?? meta.height;
  if (frames > frameLimit || meta.width * height * frames > pixelLimit)
    return null;
  // Smaller only when the first try does not fit.
  for (const [width, quality] of [
    [720, 78],
    [480, 65],
  ]) {
    const { data, info } = await sharp(source, read)
      .resize({ width, withoutEnlargement: true })
      .webp({ quality, effort: 2 })
      .toBuffer({ resolveWithObject: true });
    if (data.length <= limit)
      return {
        data,
        info: { width: info.width, height: info.pageHeight ?? info.height },
        transparent: meta.hasAlpha && !(await sharp(data).stats()).isOpaque,
      };
  }
  return null;
}
