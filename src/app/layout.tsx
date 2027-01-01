import "./style.css";
export const metadata = { title: "LUCID(루시드) · 챗 · 마지막 승강장" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
