import { Book } from "./book";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Book id={(await params).id} />;
}
