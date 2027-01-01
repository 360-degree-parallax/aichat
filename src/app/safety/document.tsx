import { Phone } from "../phone";
import { version } from "../../lib/policy";
import "./policy.css";
export const dynamic = "force-dynamic";
export default function Document({
  title,
  items,
}: {
  title: string;
  items: string[][];
}) {
  const operator = process.env.LEGAL_OPERATOR,
    contact = process.env.LEGAL_CONTACT,
    date = process.env.LEGAL_EFFECTIVE_DATE;
  return (
    <Phone>
      {" "}
      <main className="policy21">
        <div>
          <header>
            <a href="/safety">LUCID 이용 안내</a>
            <a href="/terms">이용약관</a>
            <a href="/privacy">개인정보 처리방침</a>
          </header>
          <h1>{title}</h1>
          <p>
            버전 {version} ·{" "}
            {date ? "시행일 " + date : "출시 전 검토안 · 시행일 미정"}
          </p>
          <p>
            운영자　{operator || "등록 예정"}
            <br />
            고객 지원 및 권리 행사　{contact || "문의처 등록 예정"}
          </p>
          {items.map(([heading, body], i) => (
            <section key={heading}>
              <h2>
                {i + 1}. {heading}
              </h2>
              <p>{body}</p>
            </section>
          ))}
          <a href="/safety">이용 확인으로 돌아가기 →</a>
        </div>
      </main>
    </Phone>
  );
}
