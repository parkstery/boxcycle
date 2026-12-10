import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import { ActiveRideError, releaseActiveRideOnExit, updateActiveRide } from "../lib/ride/repo/activeRide";
import { createRideRecordId } from "../lib/ride/rideRecordId";

const RENEW_MS = 25_000;
const RETRY_MS = 5_000;
/** idToken: 마지막 요청에 쓴 토큰. 창을 닫을 때는 새 토큰을 기다릴 수 없어 이것으로 해제한다. */
type Lease = { user: User; id: string; deadline: number; epoch: number; running: boolean; observe: boolean; idToken?: string };

export function useActiveRide(user: User | null, onLost: () => void) {
  const current = useRef<Lease | null>(null);
  const requestObservation = useRef<(() => void) | null>(null);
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

  const acquire = useCallback(async (owner: User, trailId: string, observe = false) => {
    if (current.current) throw new Error("이 기기의 이전 주행을 정리하고 있습니다. 잠시 후 다시 시도해 주세요.");
    const id = createRideRecordId();
    const lease: Lease = { user: owner, id, deadline: 0, epoch: 0, running: false, observe: observe && !owner.isAnonymous };
    current.current = lease;
    try {
      const { deadline, motionId, idToken } = await updateActiveRide(owner, "acquire", id, trailId, { enabled: lease.observe });
      lease.deadline = deadline;
      lease.idToken = idToken;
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

  const setRideRunning = useCallback((running: boolean) => {
    const lease = current.current;
    if (!lease || lease.user.isAnonymous || lease.running === running) return;
    lease.running = running;
    if (running) lease.epoch += 1;
    if (lease.observe) requestObservation.current?.();
  }, []);

  const setObservationEnabled = useCallback((enabled: boolean) => {
    const lease = current.current;
    if (!lease || lease.user.isAnonymous || lease.observe === enabled) return;
    lease.observe = enabled;
    requestObservation.current?.();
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
    let observationPending = false;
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
      observationPending = false;
      let delay = RENEW_MS;
      try {
        const observation = lease.observe && !lease.user.isAnonymous && lease.epoch > 0
          ? { epoch: lease.epoch, running: lease.running } : undefined;
        const { deadline, idToken } = await updateActiveRide(lease.user, "renew", id, undefined, {
          enabled: lease.observe ? true : undefined, sample: observation,
        });
        if (!stopped && current.current === lease) {
          lease.deadline = deadline;
          lease.idToken = idToken;
          scheduleExpiry();
        }
      } catch (error) {
        if (error instanceof ActiveRideError && [400, 401, 403].includes(error.status)) {
          expire();
        }
        delay = RETRY_MS;
      } finally {
        renewing = false;
        if (!stopped && current.current === lease) timer = window.setTimeout(renew, observationPending ? 0 : delay);
      }
    }
    // 창 닫기·새로고침: 잠금을 한 번 푼다. 뒤로 가기 캐시에 보관되는 경우(persisted)는 돌아올 수 있어 두지 않는다.
    function releaseOnExit(event: PageTransitionEvent) {
      if (event.persisted || stopped || current.current !== lease || !lease.idToken) return;
      if (releaseActiveRideOnExit(lease.idToken, id)) current.current = null;
    }
    function renewWhenVisible() {
      if (document.visibilityState === "visible") void renew();
    }
    scheduleExpiry();
    timer = window.setTimeout(renew, RENEW_MS);
    requestObservation.current = () => {
      if (renewing) observationPending = true;
      else void renew();
    };
    document.addEventListener("visibilitychange", renewWhenVisible);
    window.addEventListener("online", renew);
    window.addEventListener("pagehide", releaseOnExit);
    return () => {
      stopped = true;
      requestObservation.current = null;
      window.clearTimeout(timer);
      window.clearTimeout(expiryTimer);
      document.removeEventListener("visibilitychange", renewWhenVisible);
      window.removeEventListener("online", renew);
      window.removeEventListener("pagehide", releaseOnExit);
    };
  }, [rideId, owns, release]);

  return { rideId, motionId: active?.motionId ?? null, acquire, owns, release, setRideRunning, setObservationEnabled };
}
