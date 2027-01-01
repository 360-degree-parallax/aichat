import { Entry } from "./start";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    start?: string | string[];
    now?: string;
    resume?: string;
  }>;
}) {
  const query = await searchParams;
  const start = Number(query.start);
  return (
    <Entry
      id={(await params).id}
      start={Number.isInteger(start) && start > 0 ? start : 0}
      direct={query.now === "1"}
      resume={query.resume === "1"}
    />
  );
}
