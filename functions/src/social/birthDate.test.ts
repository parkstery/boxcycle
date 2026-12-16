import assert from "node:assert/strict";
import { test } from "node:test";
import { ageOnDate, isChatWriterAge, parseBirthDate } from "./birthDate.js";

const at = (iso: string) => Date.parse(`${iso}T12:00:00Z`);

test("생년월일 형식과 실제 날짜만 받는다", () => {
  assert.deepEqual(parseBirthDate("2000-02-29"), { year: 2000, month: 2, day: 29 });
  for (const bad of ["2001-02-29", "2000-13-01", "2000-1-01", "20000101", "1899-12-31", 20000101, null]) {
    assert.equal(parseBirthDate(bad), null, String(bad));
  }
});

test("만 나이는 생일 당일에 오른다", () => {
  assert.equal(ageOnDate("2007-12-16", at("2026-12-15")), 18);
  assert.equal(ageOnDate("2007-12-16", at("2026-12-16")), 19);
  assert.equal(ageOnDate("2010-12-17", at("2026-12-16")), 15);
  assert.equal(ageOnDate("2030-01-01", at("2026-12-16")), null);
});

test("채팅 글쓰기는 만 19세부터 — 16~18세·미입력은 보기만", () => {
  assert.equal(isChatWriterAge("2007-12-16", at("2026-12-16")), true);
  assert.equal(isChatWriterAge("2007-12-17", at("2026-12-16")), false);
  assert.equal(isChatWriterAge("2010-01-01", at("2026-12-16")), false);
  assert.equal(isChatWriterAge(undefined, at("2026-12-16")), false);
});
