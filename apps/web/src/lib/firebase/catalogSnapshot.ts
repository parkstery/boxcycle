import { doc, getDoc } from "firebase/firestore";
import { getFirebaseFirestore } from "./app";

/**
 * 서버(Functions)가 묶어 두는 `catalogSnapshots/{docId}` 의 `items` 맵 읽기(2026-11-30 접속 read 절감).
 * 형식이 다르거나(schemaVersion 1·complete true 아님)·없거나·실패면 null — 호출부가 개별 조회로 돌아간다.
 */
export async function readCatalogSnapshotItems(docId: string): Promise<Map<string, Record<string, unknown>> | null> {
  try {
    const snap = await getDoc(doc(getFirebaseFirestore(), "catalogSnapshots", docId));
    const data = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
    if (!data || data.schemaVersion !== 1 || data.complete !== true || !data.items || typeof data.items !== "object") {
      return null;
    }
    const items = new Map<string, Record<string, unknown>>();
    for (const [id, v] of Object.entries(data.items as Record<string, unknown>)) {
      if (v && typeof v === "object") items.set(id, v as Record<string, unknown>);
    }
    return items;
  } catch (e) {
    console.warn(`[catalogSnapshot] ${docId} read failed, falling back to per-doc reads`, e);
    return null;
  }
}
