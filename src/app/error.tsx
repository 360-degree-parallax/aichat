"use client";
import { Notice } from "./trouble";
import { Plate } from "./mood";
import { Phone } from "./phone";

// A page that broke while it was being drawn.
export default function Broken() {
  return (
    <Phone>
      <main className="night min-h-(--tall) pb-24">
        <Notice
          title="화면을 열지 못했어요"
          note={
            "다시 열어도 그대로면 홈에서 들어와 주세요.\n읽던 이야기는 그대로 있어요."
          }
        >
          <Plate type="button" onClick={() => location.reload()}>
            다시 시도하기
          </Plate>
        </Notice>
      </main>
    </Phone>
  );
}
