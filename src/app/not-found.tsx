import { Notice } from "./trouble";
import { PlateLink } from "./mood";
import { Phone } from "./phone";

export default function NotFound() {
  return (
    <Phone>
      <main className="night min-h-(--tall) pb-24">
        <Notice
          title="찾는 화면이 없어요"
          note="지워졌거나 주소가 바뀌었을 수 있어요."
        >
          <PlateLink href="/">홈으로 가기</PlateLink>
        </Notice>
      </main>
    </Phone>
  );
}
