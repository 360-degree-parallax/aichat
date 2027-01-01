import type { ReactNode } from "react";
import { Phone } from "../phone";
import { Session } from "../session";
import { ToastHost } from "../studio/ui";
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Phone>
      <ToastHost>
        <Session>{children}</Session>
      </ToastHost>
    </Phone>
  );
}
