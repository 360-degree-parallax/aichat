import { Chat } from "./chat";
export default async function Page({
  params,
}: {
  params: Promise<{ who: string }>;
}) {
  return <Chat who={decodeURIComponent((await params).who)} />;
}
