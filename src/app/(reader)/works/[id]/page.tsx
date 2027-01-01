import { Detail } from "../../detail";
import { Home } from "../../home";
// Opened directly, a work sits over the home page, like when it is tapped there.
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <>
      <Home />
      <Detail id={(await params).id} direct />
    </>
  );
}
