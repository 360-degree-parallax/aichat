import { useId } from "react";

// Flares are bought and burn bright. Embers are given and glow small.
export function Coin({
  kind,
  size = 18,
}: {
  kind: "flare" | "ember";
  size?: number;
}) {
  const id = useId();
  const flare = kind === "flare";
  const [a, b, c] = flare
    ? ["#FF8CBC", "#E8418A", "#9B3BD6"]
    : ["#FFE0A3", "#FF9A5C", "#DE4A63"];
  return (
    <svg
      role="img"
      aria-label={flare ? "플레어" : "엠버"}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="inline-block shrink-0 align-[-.18em]"
    >
      <linearGradient id={id} x1=".2" y1="0" x2=".8" y2="1">
        <stop stopColor={a} />
        <stop offset=".48" stopColor={b} />
        <stop offset="1" stopColor={c} />
      </linearGradient>
      {flare ? (
        <>
          <path
            fill={`url(#${id})`}
            d="M35 3C36 16 52 23 52 41c0 12-9 20-20 20S12 53 12 41c0-9 7-13 9-23 5 3 7 7 7 12 6-7 9-16 7-27Z"
          />
          <path
            fill="#FFE3F0"
            d="M33 56c-7 0-11-5-10-11 1-6 8-8 9-16 5 6 10 10 10 17 0 6-4 10-9 10Z"
          />
        </>
      ) : (
        <>
          <path
            fill={`url(#${id})`}
            d="M30 15c2 13 19 17 19 31 0 9-7 15-17 15s-17-6-17-15c0-12 14-16 15-31Z"
          />
          <path
            fill="#FFF0CC"
            d="M32 56c-5 0-9-3-9-8 0-6 7-8 8-15 3 6 10 9 10 15 0 5-4 8-9 8Z"
          />
          <path
            fill="#FFD08A"
            d="M47 11c.7 4 2 5.3 6 6-4 .7-5.3 2-6 6-.7-4-2-5.3-6-6 4-.7 5.3-2 6-6Z"
          />
        </>
      )}
    </svg>
  );
}
// What a talk costs. Embers go first, so the price wears their mark.
export const Price = ({ n }: { n: number }) => (
  <span className="inline-flex items-center gap-1">
    <Coin kind="ember" size={14} />
    {n.toLocaleString("ko")}
  </span>
);
