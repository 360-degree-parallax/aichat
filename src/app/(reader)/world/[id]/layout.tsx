import type { ReactNode } from "react";
import { Social } from "./social";
export default async function Layout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  return <Social id={(await params).id}>{children}</Social>;
}
