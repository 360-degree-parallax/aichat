import sharp from "sharp";
// Removes a plain backdrop that touches the edges. Returns null when the image
// has no such backdrop, so a busy picture is never damaged.
export async function cutout(content: Buffer) {
  const { data, info } = await sharp(content)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info,
    size = width * height;
  // A figure usually leaves through the bottom, so sample the other three sides.
  const edge: number[] = [];
  for (let x = 0; x < width; x++) edge.push(x);
  for (let y = 0; y < height * 0.6; y++)
    edge.push(y * width, y * width + width - 1);
  const middle = (c: number) =>
    edge.map((i) => data[i * 4 + c]).sort((a, b) => a - b)[edge.length >> 1];
  const key = [middle(0), middle(1), middle(2)];
  const distance = (i: number) =>
    Math.max(
      Math.abs(data[i * 4] - key[0]),
      Math.abs(data[i * 4 + 1] - key[1]),
      Math.abs(data[i * 4 + 2] - key[2]),
    );
  const near = 28,
    far = 60;
  if (edge.filter((i) => distance(i) <= near).length < edge.length * 0.7)
    return null;
  const gone = new Uint8Array(size);
  const stack: number[] = [];
  const visit = (i: number) => {
    if (!gone[i] && distance(i) <= near) {
      gone[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  let removed = 0;
  while (stack.length) {
    const i = stack.pop()!,
      x = i % width;
    removed++;
    if (x) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < size - width) visit(i + width);
  }
  if (removed < size * 0.03 || removed > size * 0.97) return null;
  for (let i = 0; i < size; i++) {
    if (gone[i]) data[i * 4 + 3] = 0;
    else {
      const x = i % width;
      const border =
        (x && gone[i - 1]) ||
        (x < width - 1 && gone[i + 1]) ||
        (i >= width && gone[i - width]) ||
        (i < size - width && gone[i + width]);
      // Soften the single row of pixels blended with the backdrop.
      if (border)
        data[i * 4 + 3] = Math.round(
          data[i * 4 + 3] *
            Math.min(1, Math.max(0.25, (distance(i) - near) / (far - near))),
        );
    }
  }
  return sharp(data, { raw: { width, height, channels: 4 } })
    .webp({ quality: 90 })
    .toBuffer({ resolveWithObject: true });
}
