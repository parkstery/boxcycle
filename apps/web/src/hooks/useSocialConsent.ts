import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { getSocialSettings } from "../lib/social/repo/firestoreSocial";
import { sendSocialCommand } from "../lib/social/repo/socialActionsApi";
import { socialText } from "../lib/social/socialStrings";

type State = { uid: string; enabled?: boolean; busy?: boolean; error?: string };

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
      (settings) => { if (active) setSaved({ uid, enabled: settings?.enabled === true }); },
      () => { if (active) setSaved({ uid, error: socialText.error }); },
    );
    return () => { active = false; };
  }, [uid, user, current?.enabled, current?.busy, retry]);

  async function change(enabled: boolean) {
    if (!uid || !user || current?.busy) return;
    setSaved({ uid, enabled: current?.enabled, busy: true });
    try {
      const next = await sendSocialCommand(user, enabled
        ? { action: "setSocialEnabled", enabled: true, adultConfirmed: true }
        : { action: "setSocialEnabled", enabled: false });
      setSaved((state) => state?.uid === uid ? { uid, enabled: next.enabled } : state);
    } catch {
      setSaved((state) => state?.uid === uid ? { uid, enabled: state.enabled, error: socialText.saveError } : state);
    }
  }

  return {
    enabled: current?.enabled === true,
    ready: current?.enabled !== undefined,
    busy: current?.busy === true,
    error: current?.error,
    change,
    retry: () => setRetry((value) => value + 1),
  };
}
