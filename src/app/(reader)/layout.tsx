import type { ReactNode } from "react";
import { Frame } from "./frame";
export default function Layout({
  children,
  modal,
}: {
  children: ReactNode;
  modal: ReactNode;
}) {
  return (
    <Frame>
      {children}
      {modal}
    </Frame>
  );
}
