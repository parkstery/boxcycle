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
): Promise<{ deadline: number; motionId: string | null }> {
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
  return { deadline: sentAt + body.remainingMs, motionId: body.motionId ?? null };
}
