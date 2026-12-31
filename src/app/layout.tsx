import "./style.css";
export const metadata = { title: "LUCID(루시드)" };
// "cover" lets the play screen use the safe-area insets.
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover" as const,
};
export default function Layout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body>
        {children}
        {modal}
      </body>
    </html>
  );
}
