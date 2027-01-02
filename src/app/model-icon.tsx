import Image from "next/image";
import { FeverMark } from "./fever";

const symbols = new Map([
  ["veil", "veil"],
  ["베일", "veil"],
  ["reve", "reve"],
  ["레브", "reve"],
  ["vice", "vice"],
  ["바이스", "vice"],
  ["lune", "lune"],
  ["루네", "lune"],
  ["rose", "rose"],
  ["로제", "rose"],
  ["rouge", "rouge"],
  ["루즈", "rouge"],
  ["eclat", "eclat"],
  ["에클라", "eclat"],
]);

export function ModelIcon({
  id,
  name,
  size = 30,
}: {
  id: string;
  name: string;
  size?: number;
}) {
  const symbol = [id, name]
    .map(
      (value) =>
        value
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .normalize("NFC")
          .trim()
          .toLowerCase()
          .split(/[\s(·]/)[0],
    )
    .map((key) => symbols.get(key))
    .find(Boolean);
  return symbol ? (
    <Image
      unoptimized
      src={`/icons/${symbol}.svg`}
      width={size}
      height={size}
      className="shrink-0"
      alt=""
    />
  ) : (
    <FeverMark size={size} />
  );
}
