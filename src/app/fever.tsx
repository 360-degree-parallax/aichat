import Image from "next/image";

export function FeverMark({ size = 26 }: { size?: number }) {
  return (
    <Image
      src="/fever.svg"
      alt=""
      width={size}
      height={size}
      unoptimized
      className="inline-block shrink-0 align-middle"
    />
  );
}

export function FeverBrand({ after }: { after?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 align-middle">
      <FeverMark />
      FEVER{after && " " + after}
    </span>
  );
}
