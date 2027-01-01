import test from "node:test";
import assert from "node:assert/strict";
import { keywords, lockup, logoOf } from "../src/lib/logo.ts";

const lines = (...a) => lockup(...a).map((l) => (l.large ? "*" : "") + l.text);

test("제목은 크게 쓸 말 하나와 나머지로 나뉘고 빠지는 말이 없다", () => {
  assert.deepEqual(lines("섬"), ["*섬"]);
  assert.deepEqual(lines("비 오는 날"), ["*비 오는 날"]);
  assert.deepEqual(lines("낡은 등대와 결혼할 생각은 없었는데요"), [
    "*낡은 등대와",
    "결혼할 생각은 없었는데요",
  ]);
  assert.deepEqual(lines("낡은 등대와 결혼할 생각은 없었는데요", "결혼할"), [
    "낡은 등대와",
    "*결혼할",
    "생각은 없었는데요",
  ]);
  const title = "아주 길고 긴 제목을 가진 이야기도 하나도 빠짐없이 모두 보여요";
  for (const accent of [undefined, "이야기도", "없는 말"])
    assert.equal(
      lockup(title, accent)
        .map((l) => l.text)
        .join(" "),
      title,
    );
});
test("키워드는 세 개까지이고 대상 표시는 빠진다", () => {
  assert.deepEqual(
    keywords(["여성향", "회귀", "계약", "후회", "집착"], "판타지"),
    ["회귀", "계약", "후회"],
  );
  assert.deepEqual(keywords(["판타지"], "판타지"), ["판타지"]);
  assert.deepEqual(keywords(), []);
});
test("모르는 스타일은 기본으로 돌아간다", () => {
  assert.equal(logoOf("none"), "pearl");
  assert.equal(logoOf("gilt"), "gilt");
});
