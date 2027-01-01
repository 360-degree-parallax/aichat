import { Talk } from "./play";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <Talk key={id} id={id} />;
}
