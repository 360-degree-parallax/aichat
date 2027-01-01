import test from "node:test";
import assert from "node:assert/strict";
import { aimed, byTaste, genderLine } from "../src/lib/taste.ts";

const works = [
  { id: 1, tags: ["남성향"] },
  { id: 2, tags: [] },
  { id: 3, tags: ["회귀", "여성향"] },
  { id: 4, tags: ["여성향"] },
];
const ids = (taste) => byTaste(works, taste).map((w) => w.id);

test("취향에 맞는 작품이 앞에 오고 아무것도 빠지지 않는다", () => {
  assert.deepEqual(ids("여성향"), [3, 4, 2, 1]);
  assert.deepEqual(ids("남성향"), [1, 2, 3, 4]);
  assert.deepEqual(ids("둘 다"), [1, 2, 3, 4]);
  assert.deepEqual(ids(""), [1, 2, 3, 4]);
});
test("성별은 밝힌 경우에만 주인공 정보에 붙는다", () => {
  assert.equal("이안" + genderLine("여성"), "이안\n성별: 여성");
  assert.equal(genderLine("안 밝힘"), "");
  assert.equal(genderLine(), "");
});
test("작품의 대상은 하나만 남는다", () => {
  assert.deepEqual(aimed(["여성향", "회귀"], "남성향"), ["남성향", "회귀"]);
  assert.deepEqual(aimed(["여성향", "회귀"], ""), ["회귀"]);
});
