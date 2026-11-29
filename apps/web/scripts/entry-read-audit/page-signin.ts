/**
 * 브라우저 안에서 로그인 — **계측 전용**. 앱의 Auth 인스턴스를 그대로 쓴다.
 *
 * 왜 (2026-11-30 · 07-entry-read-task A2) —
 * 조건 ③·④ 는 「기록이 있는 로그인 사용자」다. 앱에는 이메일 로그인 UI 가 없어서
 * Auth 에뮬레이터 REST 로 계정을 만든 뒤, **페이지 안에서** SDK 로그인을 수행한다.
 *
 * `getFirebaseAuth()` 가 앱과 같은 모듈 인스턴스를 돌려주므로(경로 동일) 별도 Auth 를
 * 만들지 않는다 — 두 개면 SDK 가 "이미 시작됨" 으로 죽는다.
 */

import { signInWithEmailAndPassword } from "firebase/auth";
import { getFirebaseAuth } from "../../src/lib/firebase/app";

export async function signInWithEmail(email: string, password: string): Promise<string> {
  const auth = getFirebaseAuth();
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user.uid;
}
