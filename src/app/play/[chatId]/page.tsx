import Play from "../../../components/Play";
export default async function Page({
  params,
}: {
  params: Promise<{ chatId: string }>;
}) {
  const { chatId } = await params;
  return <Play key={chatId} chatId={chatId} />;
}
