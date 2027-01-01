import { Inside } from "./inside";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; page: string }>;
}) {
  const { id, page } = await params;
  return <Inside id={id} page={page} />;
}
