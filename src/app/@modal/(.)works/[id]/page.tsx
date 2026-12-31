import Detail from "../../../../components/Detail";

// Opened from inside the app: the page underneath stays as it is.
export default async function Modal({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <Detail key={id} id={id} />;
}
