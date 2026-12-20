/**
 * 고스트 기록 저장·조회.
 *
 * - 쓰기: 주행 종료가 `stashRideGhostForSave` 로 맡겨 두면 rides 문서를 만들 때
 *   `ghostKey`·`ghostTrack` 필드로 함께 쓴다(로컬 주행 목록에는 넣지 않는다).
 * - 읽기: 같은 `ghostKey` 의 가장 최근 주행(색인 userId·ghostKey·endedAt).
 *   방금 끝낸 주행은 서버 반영을 기다리지 않도록 메모리에 먼저 기억한다.
 * - 아직 저장하지 않은 경로의 주행은 키 없이 `ghostTrack` 만 쓴다. 결과 카드에서 그 경로를
 *   저장하면 메모리에서 새 키로 옮기고, 새로고침 뒤에는 저장 경로의 `lastRideId` 주행을 읽는다.
 */
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { getFirebaseFirestore } from "../../firebase/app";
import { ghostRouteLengthMatches, ghostTrackEndM, parseGhostTrack, type GhostTrack } from "../ghost/ghostTrack";

export type RideGhostForSave = { key: string | null; track: GhostTrack };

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

const unkeyedByRideId = new Map<string, RememberedGhost>();

/** 저장 전 경로의 주행 — 결과 카드에서 경로를 저장하면 `adoptUnkeyedRideGhost` 가 키를 붙인다 */
export function rememberUnkeyedRideGhost(rideId: string, track: GhostTrack, routeDistanceMeters: number): void {
  unkeyedByRideId.set(rideId, { track, routeDistanceMeters });
}

/**
 * @param savedDistanceMeters 저장된 경로 길이 — 간편 인터벌은 달린 만큼만 잘라 저장하므로
 *   주행 때 경로 길이와 다를 수 있다. 기록은 경로 앞에서부터라 잘린 경로에도 그대로 맞는다.
 */
export function adoptUnkeyedRideGhost(uid: string, rideId: string, key: string, savedDistanceMeters: number): void {
  const ghost = unkeyedByRideId.get(rideId);
  if (!ghost) return;
  unkeyedByRideId.delete(rideId);
  if (ghostTrackEndM(ghost.track) > savedDistanceMeters + ghost.track.stepM) return;
  latestByKey.set(`${uid}|${key}`, { track: ghost.track, routeDistanceMeters: savedDistanceMeters });
}

function trackFromRideData(
  data: Record<string, unknown> | undefined,
  uid: string,
  routeDistanceMeters: number,
  linkedRide: boolean,
): RememberedGhost | null {
  if (!data || data.userId !== uid) return null;
  const track = parseGhostTrack(data.ghostTrack);
  if (!track) return null;
  // 저장 경로가 가리키는 주행(lastRideId)은 같은 경로로 이미 묶여 있다 — 잘린 경로(간편 인터벌)여도 쓴다
  if (linkedRide) {
    return ghostTrackEndM(track) <= routeDistanceMeters + track.stepM ? { track, routeDistanceMeters } : null;
  }
  const length = Number(data.routeDistanceMeters);
  return ghostRouteLengthMatches(length, routeDistanceMeters) ? { track, routeDistanceMeters: length } : null;
}

/** 같은 키의 최근 주행을 이만큼 읽어, 내 출발 지점을 지난 가장 최근 기록을 고른다(이어 달리기) */
const GHOST_CANDIDATE_RIDES = 5;

/**
 * 같은 경로의 가장 최근 고스트 기록 — `usable`(내 출발 지점을 지났는지)을 만족하는 것 중 최신.
 * @param fallbackRideId 같은 키의 기록이 없을 때 읽을 주행(저장 경로의 `lastRideId`) —
 *   저장하기 전에 달린 첫 주행은 키 없이 저장돼 있다.
 */
export async function loadLatestRideGhost(
  uid: string,
  key: string,
  routeDistanceMeters: number,
  options: { fallbackRideId?: string | null; usable?: (track: GhostTrack) => boolean } = {},
): Promise<GhostTrack | null> {
  const usable = options.usable ?? (() => true);
  const memoKey = `${uid}|${key}`;
  const remembered = latestByKey.get(memoKey);
  if (remembered && ghostRouteLengthMatches(remembered.routeDistanceMeters, routeDistanceMeters) && usable(remembered.track)) {
    return remembered.track;
  }
  const db = getFirebaseFirestore();
  let found: RememberedGhost | null = null;
  let keyedRideExists = false;
  try {
    const q = query(
      collection(db, "rides"),
      where("userId", "==", uid),
      where("ghostKey", "==", key),
      orderBy("endedAt", "desc"),
      limit(GHOST_CANDIDATE_RIDES),
    );
    const snap = await getDocs(q);
    keyedRideExists = snap.docs.length > 0;
    for (const d of snap.docs) {
      const ghost = trackFromRideData(d.data(), uid, routeDistanceMeters, false);
      if (ghost && usable(ghost.track)) {
        found = ghost;
        break;
      }
    }
  } catch {
    /* 색인 준비 전 — 아래 lastRideId 로 */
  }
  if (!found && !keyedRideExists && options.fallbackRideId) {
    const snap = await getDoc(doc(db, "rides", options.fallbackRideId));
    const ghost = trackFromRideData(snap.data(), uid, routeDistanceMeters, true);
    if (ghost && usable(ghost.track)) found = ghost;
  }
  if (!found) return null;
  if (!remembered) latestByKey.set(memoKey, found);
  return found.track;
}
