import type { User } from "firebase/auth";
import { functionsHttpUrl } from "../../firebase/functionsEmulatorUrl";

export class ActiveRideError extends Error {
  readonly status: number;
  readonly reason?: string;

  constructor(message: string, status: number, reason?: string) {
    super(message);
    this.status = status;
    this.reason = reason;
  }
}

export async function updateActiveRide(
  user: User,
  action: "acquire" | "renew" | "release",
  rideId: string,
  trailId?: string,
  observation?: { enabled?: boolean; sample?: { epoch: number; running: boolean } },
): Promise<{ deadline: number; motionId: string | null; idToken: string }> {
  const token = await user.getIdToken();
  const sentAt = performance.now();
  const unavailable = "주행 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.";
  let response: Response;
  try {
    response = await fetch(functionsHttpUrl("activeRide"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        action, rideId, trailId, rideObservationEnabled: observation?.enabled, rideObservation: observation?.sample,
      }),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new ActiveRideError(unavailable, 0);
  }
  const body = await response.json().catch(() => null) as {
    remainingMs?: number;
    motionId?: string | null;
    error?: { message?: string; details?: { reason?: string } };
  } | null;
  if (!response.ok || typeof body?.remainingMs !== "number") {
    throw new ActiveRideError(
      body?.error?.message ?? unavailable,
      response.status,
      body?.error?.details?.reason,
    );
  }
  return { deadline: sentAt + body.remainingMs, motionId: body.motionId ?? null, idToken: token };
}

/**
 * 창을 닫거나 새로고침할 때 주행 잠금을 한 번 푼다(12-11 Chief).
 * 페이지가 사라져도 전송되도록 sendBeacon 단순 요청(text/plain, 사전 확인 없음)을 쓰고,
 * 헤더를 붙일 수 없으므로 마지막으로 받은 토큰을 본문에 담는다. 응답은 기다리지 않는다.
 * 전달되지 않으면 서버 잠금은 종전처럼 90초 뒤 풀린다.
 */
export function releaseActiveRideOnExit(idToken: string, rideId: string): boolean {
  const body = JSON.stringify({ action: "release", rideId, idToken });
  const url = functionsHttpUrl("activeRide");
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function" &&
        navigator.sendBeacon(url, new Blob([body], { type: "text/plain;charset=UTF-8" }))) {
      return true;
    }
    void fetch(url, { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain;charset=UTF-8" } })
      .catch(() => {});
    return true;
  } catch {
    return false;
  }
}
