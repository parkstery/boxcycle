import type { User } from "firebase/auth";
import { functionsHttpUrl } from "../../firebase/functionsEmulatorUrl";
import type { SocialCommand, SocialCommandResults } from "../socialModel";

export async function sendSocialCommand<T extends SocialCommand>(
  user: User, command: T,
): Promise<SocialCommandResults[T["action"]]> {
  const token = await user.getIdToken();
  const response = await fetch(functionsHttpUrl("riderSocial"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ data: command }),
    signal: AbortSignal.timeout(15_000),
  });
  const payload = await response.json().catch(() => null) as {
    result?: SocialCommandResults[T["action"]];
    error?: { message?: string };
  } | null;
  if (!response.ok || !payload?.result) {
    throw new Error(payload?.error?.message || "라이더 소통에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
  }
  return payload.result;
}
