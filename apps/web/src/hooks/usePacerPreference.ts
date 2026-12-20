import type { User } from "firebase/auth";
import { useCallback, useSyncExternalStore } from "react";
import { subscribeStorageEntry } from "../lib/storage/storageEntrySubscription";

/**
 * uid 별 켜짐/꺼짐 설정(페이서·고스트). 기본은 켜짐.
 * 인증 전 write 금지 — 인증 전에는 기본 true 로 읽기만. storage 예외도 true.
 */
type Entry = {
  enabled: boolean;
  listeners: Set<() => void>;
};

function createUidOnOffPreference(keyPrefix: string): (user: User | null) => {
  enabled: boolean;
  setEnabled: (enabled: boolean) => boolean;
} {
  const entries = new Map<string, Entry>();
  const storageKey = (uid: string): string => `${keyPrefix}${uid}`;

  function readEnabled(uid: string): boolean {
    try {
      if (typeof localStorage === "undefined") return true;
      return localStorage.getItem(storageKey(uid)) !== "0";
    } catch {
      return true;
    }
  }

  function ensureEntry(uid: string): Entry {
    let entry = entries.get(uid);
    if (!entry) {
      entry = { enabled: readEnabled(uid), listeners: new Set() };
      entries.set(uid, entry);
    }
    return entry;
  }

  function subscribe(uid: string | null, onStoreChange: () => void): () => void {
    if (!uid) return () => {};
    const entry = ensureEntry(uid);
    return subscribeStorageEntry(entry.listeners, onStoreChange, storageKey(uid), () => {
      entry.enabled = readEnabled(uid);
    });
  }

  function write(user: User | null, enabled: boolean): boolean {
    if (!user || typeof localStorage === "undefined") return false;
    try {
      localStorage.setItem(storageKey(user.uid), enabled ? "1" : "0");
    } catch {
      return false;
    }
    const entry = ensureEntry(user.uid);
    entry.enabled = enabled;
    for (const listener of entry.listeners) listener();
    return true;
  }

  return function useUidOnOffPreference(user: User | null) {
    const uid = user?.uid ?? null;
    const enabled = useSyncExternalStore(
      (onStoreChange) => subscribe(uid, onStoreChange),
      () => (uid ? ensureEntry(uid).enabled : true),
      () => true,
    );
    const setEnabled = useCallback((next: boolean): boolean => write(user, next), [user]);
    return { enabled, setEnabled };
  };
}

export const usePacerPreference = createUidOnOffPreference("rtw_pacer_enabled_v1:");

/** 고스트(지난번의 나) 표시 — 페이서와 같은 방식, 기본 켜짐 */
export const useGhostPreference = createUidOnOffPreference("rtw_ghost_enabled_v1:");
