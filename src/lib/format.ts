import type { Card } from "./card";

export const count = (n: number) =>
  n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "K" : String(n);
export const position = (
  card: Card,
  id: string | null,
  fallback = "50% 20%",
) => {
  const at = id ? card.focus[id] : undefined;
  return at ? `${at[0]}% ${at[1]}%` : fallback;
};
// First spoken line of a stored answer, without the story tags.
export function lastLine(text: string | null) {
  const lines = (text ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("[선택]"));
  const line = lines.find((s) => s.startsWith("[대사|")) ?? lines[0] ?? "";
  return line.replace(/^\[(대사|독백)\|[^\]]*\]\s*/, "");
}
