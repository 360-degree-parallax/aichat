"use client";
// The last resort, when even the page around everything failed. It leans on
// nothing else, since anything else may be what broke.
export default function Down() {
  return (
    <html lang="ko">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#0A080E",
          color: "#fff",
          fontFamily: "sans-serif",
          textAlign: "center",
          wordBreak: "keep-all",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/fever.svg" alt="" width={84} height={84} />
        <h1 style={{ fontSize: 22, margin: "28px 24px 8px" }}>
          잠시 문제가 생겼어요
        </h1>
        <p
          style={{
            fontSize: 16,
            lineHeight: 1.6,
            margin: "0 24px 32px",
            color: "#CBC4D2",
          }}
        >
          피버 쪽 문제예요. 잠시 뒤에 다시 열어 주세요.
        </p>
        <button
          type="button"
          onClick={() => location.reload()}
          style={{
            width: 240,
            height: 56,
            border: 0,
            borderRadius: 18,
            background: "linear-gradient(100deg,#DC397D,#9B3BD6)",
            color: "#fff",
            fontSize: 17,
            fontWeight: 800,
          }}
        >
          다시 시도하기
        </button>
      </body>
    </html>
  );
}
