import { Start } from "./start";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ start?: string | string[]; now?: string }>;
}) {
  const query = await searchParams;
  const start = Number(query.start);
  return (
    <Start
      id={(await params).id}
      start={Number.isInteger(start) && start > 0 ? start : 0}
      direct={query.now === "1"}
    />
  );
}
