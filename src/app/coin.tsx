import Image from "next/image";

export function Coin({
  kind,
  size = 18,
}: {
  kind: "flare" | "ember";
  size?: number;
}) {
  return (
    <Image
      src={kind === "flare" ? "/icons/flare.svg" : "/icons/ember.svg"}
      unoptimized
      width={size}
      height={size}
      alt={kind === "flare" ? "플레어" : "엠버"}
      className="inline-block shrink-0 align-[-.18em]"
    />
  );
}
// What a talk costs. Embers go first, so the price wears their mark.
export const Price = ({ n }: { n: number }) => (
  <span className="inline-flex items-center gap-1">
    <Coin kind="ember" size={14} />
    {n.toLocaleString("ko")}
  </span>
);
