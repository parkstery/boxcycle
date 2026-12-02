import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import { ActiveRideError, updateActiveRide } from "../lib/ride/repo/activeRide";
import { createRideRecordId } from "../lib/ride/rideRecordId";

const RENEW_MS = 25_000;
const RETRY_MS = 5_000;
type Lease = { user: User; id: string; deadline: number };

export function useActiveRide(user: User | null, onLost: () => void) {
  const current = useRef<Lease | null>(null);
  const [active, setActive] = useState<{ rideId: string; motionId: string } | null>(null);
  const lostRef = useRef(onLost);
  useEffect(() => { lostRef.current = onLost; }, [onLost]);
  const uid = user?.uid;

  const release = useCallback(async (id: string) => {
    const lease = current.current;
    if (lease?.id !== id) return;
    current.current = null;
    setActive(null);
    await updateActiveRide(lease.user, "release", id).catch(() => {});
  }, []);

  const acquire = useCallback(async (owner: User, trailId: string) => {
    if (current.current) throw new Error("이 기기의 이전 주행을 정리하고 있습니다. 잠시 후 다시 시도해 주세요.");
    const id = createRideRecordId();
    const lease = { user: owner, id, deadline: 0 };
    current.current = lease;
    try {
      const { deadline, motionId } = await updateActiveRide(owner, "acquire", id, trailId);
      lease.deadline = deadline;
      if (current.current !== lease || !motionId || deadline <= performance.now()) {
        throw new Error("주행 권한을 확인할 수 없습니다. 다시 시작해 주세요.");
      }
      setActive({ rideId: id, motionId });
      return id;
    } catch (error) {
      if (error instanceof ActiveRideError && (error.status === 409 || error.reason === "trail-full") &&
          current.current === lease) {
        current.current = null;
      } else {
        void release(id);
      }
      throw error;
    }
  }, [release]);

  const owns = useCallback((id: string) => {
    const lease = current.current;
    return lease?.id === id && lease.deadline > performance.now();
  }, []);

  useEffect(() => {
    const lease = current.current;
    if (!lease || lease.user.uid === uid) return;
    void release(lease.id);
    lostRef.current();
  }, [uid, release]);

  const rideId = active?.rideId ?? null;
  useEffect(() => {
    if (!rideId) return;
    const acquired = current.current;
    if (acquired?.id !== rideId) return;
    const lease = acquired;
    const id = rideId;
    let stopped = false;
    let renewing = false;
    let timer: number;
    let expiryTimer: number;
    function expire() {
      if (stopped || current.current !== lease) return;
      void release(id);
      lostRef.current();
    }
    function scheduleExpiry() {
      window.clearTimeout(expiryTimer);
      expiryTimer = window.setTimeout(expire, Math.max(0, lease.deadline - performance.now()));
    }
    async function renew() {
      if (stopped || renewing || current.current !== lease) return;
      if (!owns(id)) return expire();
      window.clearTimeout(timer);
      renewing = true;
      let delay = RENEW_MS;
      try {
        const { deadline } = await updateActiveRide(lease.user, "renew", id);
        if (!stopped && current.current === lease) {
          lease.deadline = deadline;
          scheduleExpiry();
        }
      } catch (error) {
        if (error instanceof ActiveRideError && [400, 401, 403].includes(error.status)) {
          expire();
        }
        delay = RETRY_MS;
      } finally {
        renewing = false;
        if (!stopped && current.current === lease) timer = window.setTimeout(renew, delay);
      }
    }
    function renewWhenVisible() {
      if (document.visibilityState === "visible") void renew();
    }
    scheduleExpiry();
    timer = window.setTimeout(renew, RENEW_MS);
    document.addEventListener("visibilitychange", renewWhenVisible);
    window.addEventListener("online", renew);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.clearTimeout(expiryTimer);
      document.removeEventListener("visibilitychange", renewWhenVisible);
      window.removeEventListener("online", renew);
    };
  }, [rideId, owns, release]);

  return { rideId, motionId: active?.motionId ?? null, acquire, owns, release };
}
