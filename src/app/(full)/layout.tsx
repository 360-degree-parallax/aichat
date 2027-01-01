import type { ReactNode } from "react";
import { Session } from "../session";
import { ToastHost } from "../studio/ui";
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <ToastHost>
      <Session>{children}</Session>
    </ToastHost>
  );
}
