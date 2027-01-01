import { News } from "./news";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <News id={(await params).id} />;
}
