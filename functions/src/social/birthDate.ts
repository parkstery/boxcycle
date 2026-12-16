import type { DocumentSnapshot, Firestore } from "firebase-admin/firestore";
import { Timestamp } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

/**
 * 생년월일 연령 기준(Chief 2026-12-16).
 * - 가입 시 생년월일 필수. 만 16세 미만은 가입하지 못한다.
 * - 채팅 글쓰기는 만 19세 이상 회원만. 만 16~18세 회원·Guest 는 보기만 한다.
 * 생년월일은 `socialSettings/{uid}.birthDate`(본인만 읽기, 서버만 쓰기)에 "YYYY-MM-DD" 로 둔다 —
 * `users/{uid}` 는 로그인 사용자 전원이 읽으므로 두지 않는다. 나이는 매번 오늘(UTC) 기준으로 계산한다.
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
  if (year < 1900) return null;
  return { year, month, day };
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

export function isChatWriterAge(birthDate: unknown, nowMs: number): boolean {
  const age = ageOnDate(birthDate, nowMs);
  return age !== null && age >= CHAT_WRITE_MIN_AGE;
}

export function chatWriterFromSettings(settings: DocumentSnapshot | undefined, nowMs = Date.now()): boolean {
  return Boolean(settings?.exists) && isChatWriterAge(settings?.get("birthDate"), nowMs);
}

/**
 * 생년월일 저장. 가입 완료(닉네임 있음) 뒤에는 바꾸지 못한다 — 같은 값 재전송은 그대로 통과.
 * 가입 마무리 전(닉네임 없음)에는 잘못 넣은 값을 고칠 수 있다.
 */
export async function setBirthDate(db: Firestore, uid: string, input: unknown, nowMs = Date.now()) {
  const age = ageOnDate(input, nowMs);
  if (age === null) throw new HttpsError("invalid-argument", "생년월일을 확인해 주세요.");
  if (age < SIGNUP_MIN_AGE) throw new HttpsError("failed-precondition", `만 ${SIGNUP_MIN_AGE}세 이상부터 가입할 수 있습니다.`);
  const birthDate = input as string;
  const settingsRef = db.doc(`socialSettings/${uid}`);
  return db.runTransaction(async (tx) => {
    const [settings, user] = await tx.getAll(settingsRef, db.doc(`users/${uid}`));
    const saved: unknown = settings.get("birthDate");
    if (saved === birthDate) return { birthDate, chatWriter: isChatWriterAge(birthDate, nowMs) };
    const nickname: unknown = user.get("nickname");
    if (parseBirthDate(saved) && typeof nickname === "string" && nickname.length > 0) {
      throw new HttpsError("failed-precondition", "생년월일은 가입 뒤에 바꿀 수 없습니다.");
    }
    tx.set(settingsRef, { birthDate, birthDateSetAt: Timestamp.fromMillis(nowMs) }, { merge: true });
    return { birthDate, chatWriter: isChatWriterAge(birthDate, nowMs) };
  });
}
