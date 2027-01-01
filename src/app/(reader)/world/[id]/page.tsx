import { Home } from "./home";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Home id={(await params).id} />;
}
