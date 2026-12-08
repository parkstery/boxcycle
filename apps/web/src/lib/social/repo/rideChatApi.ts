import type { User } from "firebase/auth";
import { functionsHttpUrl } from "../../firebase/functionsEmulatorUrl";

export type ChatRoom = { id: string; generation: string };
export type ChatKind = "open" | "private";
export type ChatInvite = { id: string; senderUid: string; kind: ChatKind; expiresAtMs: number };
export type JoinedChat = { room: ChatRoom; sessionId: string; kind: ChatKind; peerUid?: string };
export type ChatMode = "online" | "offline";
export type ChatMessage = { requestId: string; uid: string; text: string; order: number };
export type ChatHistory = { messages: ChatMessage[]; hasEarlier: boolean; policyVersion: string };
export type ChatView = ChatHistory & {
  mode: ChatMode; host: boolean; viaTrail: boolean; canKeep: boolean; canSend: boolean;
  shareable: boolean; exitAtMs: number | null;
};

export function readOpenChatLink(url: URL): ChatRoom | null {
  const value = url.searchParams.get("openChat") ?? "";
  const match = /^([a-zA-Z0-9_-]{1,128})\.([a-zA-Z0-9_-]{1,128})$/u.exec(value);
  return match ? { id: match[1], generation: match[2] } : null;
}

export function openChatLink(room: ChatRoom, url: URL): string {
  const link = new URL(url.pathname, url.origin);
  link.searchParams.set("openChat", `${room.id}.${room.generation}`);
  return link.href;
}

export class RideChatError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request(user: User, payload: object, signal?: AbortSignal, keepalive = false): Promise<Response> {
  const token = await user.getIdToken();
  const response = await fetch(functionsHttpUrl("rideChat"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
    signal, keepalive,
  });
  if (response.ok) return response;
  const data = await response.json().catch(() => null);
  throw new RideChatError(data?.error?.message ?? "채팅에 연결할 수 없습니다.", response.status);
}

export async function sendRideChat<T>(user: User, payload: object, keepalive = false): Promise<T> {
  const response = await request(user, payload, AbortSignal.timeout(15_000), keepalive);
  return response.json() as Promise<T>;
}

export async function watchRideChat(
  user: User, room: ChatRoom, sessionId: string, signal: AbortSignal, onView: (view: ChatView | null) => void,
) {
  const response = await request(user, { action: "watch", room, sessionId }, signal);
  if (!response.body) throw new Error("Missing chat stream");
  const stream = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  try {
    for (;;) {
      const chunk = await stream.read();
      if (chunk.done) return;
      pending += decoder.decode(chunk.value, { stream: true });
      let end: number;
      while ((end = pending.indexOf("\n\n")) !== -1) {
        const event = pending.slice(0, end);
        pending = pending.slice(end + 2);
        if (event.startsWith("data: ")) onView(JSON.parse(event.slice(6)) as ChatView | null);
      }
    }
  } finally {
    stream.releaseLock();
  }
}
