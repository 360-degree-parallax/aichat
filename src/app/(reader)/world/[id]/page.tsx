import { Door } from "./door";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Door id={(await params).id} />;
}
