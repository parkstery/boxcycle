/**
 * 주행 미션 저장 — userPrivate/{uid}.rideMissions(본인만 읽기·쓰기, firestore.rules). 기기를 바꿔도 이어진다.
 * 같은 문서의 체중·강도와 섞이지 않게 병합(merge)으로만 쓴다. 이 기기에도 사본을 둬 서버 응답 전에 보인다.
 */
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { getFirebaseFirestore } from "../../firebase/app";
import { parseRideMissionState, serializeRideMissionState, type RideMissionState } from "../rideMission";
import { USER_PRIVATE_COLLECTION } from "./calorieProfileCloud";

const LOCAL_KEY = "rtw.rideMissions.v1";

function localKey(uid: string | null): string {
  return `${LOCAL_KEY}:${uid ?? "local"}`;
}

export function readRideMissionsLocal(uid: string | null): RideMissionState {
  try {
    const raw = window.localStorage.getItem(localKey(uid));
    return parseRideMissionState(raw ? JSON.parse(raw) : null);
  } catch {
    return parseRideMissionState(null);
  }
}

export function writeRideMissionsLocal(uid: string | null, state: RideMissionState): void {
  try {
    window.localStorage.setItem(localKey(uid), JSON.stringify(serializeRideMissionState(state)));
  } catch {
    /* 저장소가 막힌 브라우저 — 서버 사본만 쓴다 */
  }
}

/** 서버 응답만 넘긴다(캐시만 본 단계는 건너뜀) — 빈 캐시가 다른 기기에서 고른 미션을 지우지 않게 */
export function subscribeRideMissionsCloud(
  uid: string,
  cb: (state: RideMissionState | null) => void,
  onError?: (err: Error) => void,
): () => void {
  if (!uid) return () => {};
  const ref = doc(getFirebaseFirestore(), USER_PRIVATE_COLLECTION, uid);
  return onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (snap) => {
      if (snap.metadata.fromCache && !snap.exists()) return;
      const raw = snap.exists() ? (snap.data() as { rideMissions?: unknown }).rideMissions : undefined;
      cb(raw === undefined ? null : parseRideMissionState(raw));
    },
    (err) => onError?.(err instanceof Error ? err : new Error(String(err))),
  );
}

export async function writeRideMissionsCloud(uid: string, state: RideMissionState): Promise<void> {
  if (!uid) return;
  await setDoc(
    doc(getFirebaseFirestore(), USER_PRIVATE_COLLECTION, uid),
    { rideMissions: serializeRideMissionState(state), updatedAt: serverTimestamp() },
    { merge: true },
  );
}
