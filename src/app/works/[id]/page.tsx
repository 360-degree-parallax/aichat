import Home from "../../../components/Home";
import Detail from "../../../components/Detail";

// Opened or reloaded on its own: draw the home behind the window.
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <>
      <Home behind />
      <Detail id={id} direct />
    </>
  );
}
