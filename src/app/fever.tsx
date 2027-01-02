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

// Plain: the mark takes the colour of the words beside it.
export function FeverBrand({
  after,
  plain,
}: {
  after?: string;
  plain?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 align-middle">
      {plain ? (
        <span className="h-[26px] w-[26px] shrink-0 bg-current [mask:url(/fever.svg)_center/contain_no-repeat]" />
      ) : (
        <FeverMark />
      )}
      FEVER{after && " " + after}
    </span>
  );
}
