import "@fontsource-variable/noto-sans-kr";
import "@fontsource-variable/noto-serif-kr";
import "./style.css";
export const metadata = {
  title: "피버 FEVER | AI 여성향 채팅",
  icons: { icon: "/fever.svg" },
  description: "캐릭터와 이야기를 나누며 직접 이어 가는 소설",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
