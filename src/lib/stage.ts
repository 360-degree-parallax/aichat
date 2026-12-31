// Where the standing figures go for a given screen. Pure numbers, no DOM.
export type Screen = "portrait" | "wide" | "short";
export const screenOf = (w: number, h: number): Screen =>
  w <= h ? "portrait" : h < 520 ? "short" : "wide";

// The face is the top 40% of what is visible of a figure.
export const FACE = 0.4;
const HEADER = 48;

export function stage(
  w: number,
  h: number,
  panelTop: number,
  two: boolean,
  choosing: boolean,
) {
  const screen = screenOf(w, h);
  const base =
    screen === "wide"
      ? 1.04 * h
      : screen === "short"
        ? 1.2 * h
        : w < 600
          ? Math.min(2.04 * w, 1.15 * h)
          : 0.95 * h;
  const share =
    screen === "wide"
      ? 0.075
      : screen === "short"
        ? 0.14
        : choosing
          ? 0.125
          : 0.155;
  const drop = two ? 0.055 * h : 0; // the listener stands a little lower
  let top = share * h + (two ? 0.02 * h : 0);
  // Keep every face above the text: move figures up when the panel is tall.
  if (screen !== "short")
    top = Math.min(
      top,
      Math.max(HEADER, (panelTop - 4 - FACE * h) / (1 - FACE) - drop),
    );
  const place =
    screen === "short"
      ? two
        ? [w * 0.14, w * 0.32]
        : [w * 0.24]
      : two
        ? screen === "wide"
          ? [w / 2 - 190, w / 2 + 190]
          : [w * 0.22, w * 0.77]
        : [w * 0.5];
  return {
    screen,
    place,
    front: { top, height: two ? base * 0.96 : base },
    back: { top: top + drop, height: base * 0.87 },
  };
}

// Tallest the text panel may be while faces can still stay above it.
export const panelLimit = (w: number, h: number) =>
  screenOf(w, h) === "short"
    ? h - 60
    : h - ((1 - FACE) * (HEADER + 0.055 * h) + FACE * h) - 20;
