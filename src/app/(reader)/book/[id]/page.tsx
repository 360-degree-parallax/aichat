import { Book } from "./book";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ open?: string }>;
}) {
  return (
    <Book id={(await params).id} jobs={(await searchParams).open === "jobs"} />
  );
}
