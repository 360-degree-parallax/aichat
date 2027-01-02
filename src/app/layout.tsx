import { Analytics } from "@vercel/analytics/next";
import "@fontsource-variable/noto-sans-kr";
import "@fontsource-variable/noto-serif-kr";
import "./style.css";
export const metadata = {
  title: "피버 FEVER | 나의 선택으로 달라지는 AI 비주얼노벨",
  icons: { icon: "/fever.svg" },
  description: "캐릭터와 이야기를 나누며 직접 이어 가는 소설",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
