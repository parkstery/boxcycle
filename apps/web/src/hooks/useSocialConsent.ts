import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { isChatWriterAge } from "../lib/identity/birthDate";
import { getSocialSettings } from "../lib/social/repo/firestoreSocial";
import { sendSocialCommand } from "../lib/social/repo/socialActionsApi";
import { socialText } from "../lib/social/socialStrings";

type State = { uid: string; enabled?: boolean; birthDate?: string | null; busy?: boolean; error?: string };

export function useSocialConsent(user: User | null) {
  const uid = user && !user.isAnonymous ? user.uid : null;
  const [saved, setSaved] = useState<State | null>(null);
  const [retry, setRetry] = useState(0);
  const current = uid && saved?.uid === uid ? saved : null;

  useEffect(() => {
    if (!uid || !user || current?.enabled !== undefined || current?.busy) return;
    let active = true;
    const owner = user;
    const readFromApi = () => sendSocialCommand(owner, { action: "getSocialSettings" });
    const readSettings = () => retry > 0 ? readFromApi() : getSocialSettings(uid).catch((failure: unknown) => {
      const code = (failure as { code?: string })?.code;
      if (!["permission-denied", "unavailable", "deadline-exceeded"].includes(code ?? "")) throw failure;
      return readFromApi();
    });
    void readSettings().then(
      (settings) => {
        if (active) setSaved({ uid, enabled: settings?.enabled === true, birthDate: settings?.birthDate ?? null });
      },
      () => { if (active) setSaved({ uid, error: socialText.error }); },
    );
    return () => { active = false; };
  }, [uid, user, current?.enabled, current?.busy, retry]);

  async function change(enabled: boolean) {
    if (!uid || !user || current?.busy) return;
    setSaved({ uid, enabled: current?.enabled, birthDate: current?.birthDate, busy: true });
    try {
      const next = await sendSocialCommand(user, enabled
        ? { action: "setSocialEnabled", enabled: true, adultConfirmed: true }
        : { action: "setSocialEnabled", enabled: false });
      setSaved((state) => state?.uid === uid ? { uid, enabled: next.enabled, birthDate: state.birthDate } : state);
    } catch {
      setSaved((state) => state?.uid === uid
        ? { uid, enabled: state.enabled, birthDate: state.birthDate, error: socialText.saveError } : state);
    }
  }

  /** 생년월일 저장(가입·기존 회원 확인 카드). 실패하면 서버 안내 문구로 throw */
  async function saveBirthDate(birthDate: string) {
    if (!uid || !user) throw new Error(socialText.saveError);
    const next = await sendSocialCommand(user, { action: "setBirthDate", birthDate });
    setSaved((state) => ({ ...(state?.uid === uid ? state : { uid }), birthDate: next.birthDate }));
  }

  return {
    enabled: current?.enabled === true,
    ready: current?.enabled !== undefined,
    busy: current?.busy === true,
    error: current?.error,
    /** 읽기 전 undefined, 미입력 null */
    birthDate: current?.enabled !== undefined ? current.birthDate ?? null : undefined,
    /** 채팅 글쓰기 가능(만 19세 이상) — 화면 표시용, 정본 판정은 서버 */
    chatWriter: isChatWriterAge(current?.birthDate),
    change,
    saveBirthDate,
    retry: () => setRetry((value) => value + 1),
  };
}
