import { Shelf } from "./library";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ work?: string | string[] }>;
}) {
  const { work } = await searchParams;
  return <Shelf wanted={typeof work === "string" ? work : undefined} />;
}
