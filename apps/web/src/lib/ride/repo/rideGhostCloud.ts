/**
 * 고스트 기록 저장·조회.
 *
 * - 쓰기: 주행 종료가 `stashRideGhostForSave` 로 맡겨 두면 rides 문서를 만들 때
 *   `ghostKey`·`ghostTrack` 필드로 함께 쓴다(로컬 주행 목록에는 넣지 않는다).
 * - 읽기: 같은 `ghostKey` 의 가장 최근 주행(색인 userId·ghostKey·endedAt).
 *   방금 끝낸 주행은 서버 반영을 기다리지 않도록 메모리에 먼저 기억한다.
 */
import { collection, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { getFirebaseFirestore } from "../../firebase/app";
import { ghostRouteLengthMatches, parseGhostTrack, type GhostTrack } from "../ghost/ghostTrack";

export type RideGhostForSave = { key: string; track: GhostTrack };

const pendingForSave = new Map<string, RideGhostForSave>();

export function stashRideGhostForSave(rideId: string, ghost: RideGhostForSave): void {
  pendingForSave.set(rideId, ghost);
}

/** rides 문서 쓰기 직전에 한 번 꺼낸다 */
export function takeRideGhostForSave(rideId: string): RideGhostForSave | null {
  const ghost = pendingForSave.get(rideId) ?? null;
  pendingForSave.delete(rideId);
  return ghost;
}

type RememberedGhost = { track: GhostTrack; routeDistanceMeters: number };
const latestByKey = new Map<string, RememberedGhost>();

/** 방금 끝낸 주행 — 다음 주행이 서버 조회 없이 바로 쓴다 */
export function rememberLatestRideGhost(uid: string, key: string, track: GhostTrack, routeDistanceMeters: number): void {
  latestByKey.set(`${uid}|${key}`, { track, routeDistanceMeters });
}

export async function loadLatestRideGhost(uid: string, key: string, routeDistanceMeters: number): Promise<GhostTrack | null> {
  const remembered = latestByKey.get(`${uid}|${key}`);
  if (remembered) {
    return ghostRouteLengthMatches(remembered.routeDistanceMeters, routeDistanceMeters) ? remembered.track : null;
  }
  const db = getFirebaseFirestore();
  const q = query(
    collection(db, "rides"),
    where("userId", "==", uid),
    where("ghostKey", "==", key),
    orderBy("endedAt", "desc"),
    limit(1),
  );
  const snap = await getDocs(q);
  const data = snap.docs[0]?.data();
  if (!data) return null;
  const track = parseGhostTrack(data.ghostTrack);
  if (!track || !ghostRouteLengthMatches(Number(data.routeDistanceMeters), routeDistanceMeters)) return null;
  latestByKey.set(`${uid}|${key}`, { track, routeDistanceMeters: Number(data.routeDistanceMeters) });
  return track;
}
