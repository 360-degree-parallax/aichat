import { Over } from "./over";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Over id={(await params).id} />;
}
