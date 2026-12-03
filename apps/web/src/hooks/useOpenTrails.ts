import { startTransition, useEffect, useState } from "react";
import type { FirestoreError } from "firebase/firestore";
import {
  mergeActiveOpenTrailRows,
  scheduleOpenTrailListingRefresh,
  subscribeOpenTrailListings,
} from "../lib/trail/repo/firestoreOpenTrailListings";
import { DEFAULT_TRAIL_ID, sanitizeTrailId } from "../lib/trail/repo/firestoreTrail";
import { countTrailLiveRidersFresh } from "../lib/trail/repo/firestoreTrailLivePublicationRides";
import { acquireActiveLiveRideTrailIdsSubscription } from "../lib/trail/repo/activeLiveRideTrailIdsSubscriptionHub";
import { fetchTrailInstance, type TrailInstance } from "../lib/trail/repo/firestoreTrailInstance";
import { trailHasConfiguredRoute } from "../lib/trail/trailAccessPolicy";
import type { OpenTrailsScope } from "../features/map-overlays/listenerScopePolicy";

type ListingSnapshot = { scope: OpenTrailsScope; rows: TrailInstance[]; error: string | null };
const NO_ROWS: TrailInstance[] = [];

export function useOpenTrails(scope: OpenTrailsScope) {
  const [snapshot, setSnapshot] = useState<ListingSnapshot | null>(null);
  useEffect(() => {
    if (scope === "off") {
      startTransition(() => setSnapshot(null));
      return;
    }

    let cancelled = false;
    const reportError = (err: FirestoreError) => {
      if (cancelled) return;
      startTransition(() => setSnapshot((previous) => ({
        scope,
        rows: previous?.scope === scope ? previous.rows : NO_ROWS,
        error: err.message,
      })));
    };
    if (scope === "summary") {
      const unsubscribe = subscribeOpenTrailListings((rows) => {
        if (cancelled) return;
        startTransition(() => setSnapshot({ scope, rows, error: null }));
      }, reportError, { readOnly: true });
      return () => {
        cancelled = true;
        unsubscribe();
      };
    }

    let listingRows: TrailInstance[] = [];
    let listingReceived = false;
    let activeTrailIds: string[] = [];
    const enrichedById = new Map<string, TrailInstance>();
    let enrichGen = 0;

    const emit = () => {
      if (cancelled || !listingReceived) return;
      const fromActive = activeTrailIds
        .map((id) => enrichedById.get(id))
        .filter((t): t is TrailInstance => t != null);
      const rows = mergeActiveOpenTrailRows(listingRows, fromActive);
      startTransition(() => setSnapshot({ scope, rows, error: null }));
    };

    const syncEnrichedFromActiveRides = async () => {
      const gen = ++enrichGen;
      for (const id of activeTrailIds) {
        scheduleOpenTrailListingRefresh(id);
      }

      for (const id of [...enrichedById.keys()]) {
        if (!activeTrailIds.includes(id)) enrichedById.delete(id);
      }

      const listedActive = new Set(
        listingRows
          .filter((t) => (t.liveRiderCount ?? 0) > 0)
          .map((t) => sanitizeTrailId(t.id)),
      );
      const toLoad = activeTrailIds.filter(
        (id) => {
          const tid = sanitizeTrailId(id);
          return tid !== DEFAULT_TRAIL_ID && !listedActive.has(tid);
        },
      );

      if (!toLoad.length) {
        emit();
        return;
      }

      const loaded = await Promise.all(
        toLoad.map(async (trailId) => {
          const meta = await fetchTrailInstance(trailId).catch(() => null);
          if (!meta || meta.status !== "open" || meta.visibility !== "open") return null;
          if (!trailHasConfiguredRoute(meta)) return null;
          const liveRiderCount = await countTrailLiveRidersFresh(trailId).catch(() => 0);
          if (liveRiderCount <= 0) return null;
          return { ...meta, liveRiderCount };
        }),
      );

      if (cancelled || gen !== enrichGen) return;
      for (const row of loaded) {
        if (row) enrichedById.set(row.id, row);
      }
      emit();
    };

    const unsubListings = subscribeOpenTrailListings(
      (next) => {
        listingRows = next;
        listingReceived = true;
        emit();
        void syncEnrichedFromActiveRides();
      },
      reportError,
    );

    const unsubActive = acquireActiveLiveRideTrailIdsSubscription(
      (ids) => {
        activeTrailIds = ids.map(sanitizeTrailId).filter((id) => id !== DEFAULT_TRAIL_ID);
        void syncEnrichedFromActiveRides();
      },
      reportError,
    );

    // 메뉴 열린 동안 유령 listing 재검사 — 라이더 비정상 종료 시 스냅샷이 다시 오지
    // 않아 화면에 남는 행을 재계산(삭제)으로 걷어낸다. 실행 빈도는 스케줄러 쿨다운이 제한.
    const staleSweep = window.setInterval(() => {
      for (const t of listingRows) scheduleOpenTrailListingRefresh(t.id);
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(staleSweep);
      unsubListings();
      unsubActive();
    };
  }, [scope]);

  const current = snapshot?.scope === scope && scope !== "off" ? snapshot : null;
  return {
    rows: current?.rows ?? NO_ROWS,
    ready: current != null && current.error == null,
    loading: scope !== "off" && current == null,
    error: current?.error ?? null,
  };
}
