// Words laid on a picture are white, or, where all of it is bright, a deep shade
// of the opposite colour. One answer serves the whole line.
const white = "#fff";
export function inkOver(img?: HTMLImageElement | null) {
  if (!img?.complete || !img.naturalWidth) return white;
  const { clientWidth: w, clientHeight: h } = img;
  const fit = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const [x = 0.5, y = 0.5] = getComputedStyle(img)
    .objectPosition.split(" ")
    .map((v) => parseFloat(v) / 100);
  const left = (img.naturalWidth * fit - w) * x;
  const top = (img.naturalHeight * fit - h) * y;
  try {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [32, 4];
    const c = canvas.getContext("2d", { willReadFrequently: true })!;
    c.drawImage(
      img,
      left / fit,
      (top + 12) / fit,
      w / fit,
      34 / fit,
      0,
      0,
      32,
      4,
    );
    const { data } = c.getImageData(0, 0, 32, 4);
    const mean = (from: number, to: number) => {
      const sum = [0, 0, 0];
      for (let i = 0; i < 128; i++)
        if (i % 32 >= from && i % 32 < to)
          sum.forEach((_, k) => (sum[k] += data[i * 4 + k]));
      return sum.map((v) => v / ((to - from) * 4));
    };
    // The brand sits on the left and the buttons on the right. One dark spot
    // under either would swallow dark letters.
    const dark = (i: number) => {
      const [r, g, b] = mean(i, i + 1);
      return 0.299 * r + 0.587 * g + 0.114 * b < 140;
    };
    for (let i = 1; i < 32; i++)
      if ((i < 12 || i > 24) && dark(i)) return white;
    const sides = [mean(1, 12), mean(25, 32)];
    const [r, g, b] = sides[0].map((v, k) => (v + sides[1][k]) / 2);
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d < 20) return "#17121d";
    const hue =
      60 *
      (max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d);
    return "hsl(" + Math.round((hue + 540) % 360) + " 55% 17%)";
  } catch {
    // A picture from another origin cannot be read.
    return white;
  }
}
