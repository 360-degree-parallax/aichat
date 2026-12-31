import "./style.css";
export const metadata = { title: "막간 · 마지막 승강장" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
