/**
 * 생년월일 연령 기준(Chief 2026-12-16) — 서버 functions/src/social/birthDate.ts 와 같은 계산.
 * 가입은 만 16세 이상, 채팅 글쓰기는 만 19세 이상. 판정의 정본은 서버이고 여기는 화면 표시용이다.
 */
export const SIGNUP_MIN_AGE = 16;
export const CHAT_WRITE_MIN_AGE = 19;

const BIRTH_DATE = /^(\d{4})-(\d{2})-(\d{2})$/u;

export function parseBirthDate(value: unknown): { year: number; month: number; day: number } | null {
  if (typeof value !== "string") return null;
  const match = BIRTH_DATE.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return year < 1900 ? null : { year, month, day };
}

/** 만 나이(UTC 날짜 기준). 형식이 틀리거나 미래 날짜면 null */
export function ageOnDate(birthDate: unknown, nowMs: number): number | null {
  const birth = parseBirthDate(birthDate);
  if (!birth) return null;
  const now = new Date(nowMs);
  const [year, month, day] = [now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate()];
  const age = year - birth.year - (month < birth.month || (month === birth.month && day < birth.day) ? 1 : 0);
  return age < 0 ? null : age;
}

export function isChatWriterAge(birthDate: unknown, nowMs = Date.now()): boolean {
  const age = ageOnDate(birthDate, nowMs);
  return age !== null && age >= CHAT_WRITE_MIN_AGE;
}

/** 입력 검사 — 통과하면 null, 아니면 안내 문구 */
export function birthDateInputError(value: string, nowMs = Date.now()): string | null {
  if (!value.trim()) return "생년월일을 입력해 주세요.";
  const age = ageOnDate(value.trim(), nowMs);
  if (age === null) return "생년월일을 확인해 주세요.";
  if (age < SIGNUP_MIN_AGE) return `만 ${SIGNUP_MIN_AGE}세 이상부터 가입할 수 있습니다.`;
  return null;
}
