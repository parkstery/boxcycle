import type { User } from "firebase/auth";
import { functionsHttpUrl } from "../../firebase/functionsEmulatorUrl";

export class PublicRouteTitleConflict extends Error {
  readonly currentTitle: string;

  constructor(message: string, currentTitle: string) {
    super(message);
    this.currentTitle = currentTitle;
  }
}

type RenameResponse = {
  result?: { title?: string };
  error?: { message?: string; details?: { currentTitle?: string } };
};

export async function renamePublicRoute(
  user: User,
  publicationId: string,
  expectedTitle: string,
  title: string,
): Promise<string> {
  const token = await user.getIdToken();
  const response = await fetch(functionsHttpUrl("renamePublicRoute"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ data: { publicationId, expectedTitle, title } }),
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await response.json().catch(() => null)) as RenameResponse | null;
  if (response.ok && typeof body?.result?.title === "string") return body.result.title;
  const message = body?.error?.message ?? "공개 이름을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.";
  const currentTitle = body?.error?.details?.currentTitle;
  if (response.status === 409 && typeof currentTitle === "string") {
    throw new PublicRouteTitleConflict(message, currentTitle);
  }
  throw new Error(message);
}
