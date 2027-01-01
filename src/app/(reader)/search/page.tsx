import { Search } from "./search";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query: Record<string, string> = {};
  for (const [k, v] of Object.entries(await searchParams))
    if (typeof v === "string" && v) query[k] = v;
  return <Search key={JSON.stringify(query)} query={query} />;
}
