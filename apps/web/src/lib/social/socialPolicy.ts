import {
  TRAIL_INVITE_TEMPLATE_IDS,
  type Connection,
  type RiderPair,
  type SocialResponse,
  type TrailInvite,
  type TrailInviteInput,
} from "./socialModel.ts";

const INVITE_INPUT_FIELDS = new Set(["publicationId", "preferredTrailId", "scheduledAt", "templateId"]);
const INVITE_TEMPLATES: ReadonlySet<unknown> = new Set(TRAIL_INVITE_TEMPLATE_IDS);

export function riderPair(firstUid: string, secondUid: string): RiderPair | null {
  if (!firstUid || !secondUid || firstUid === secondUid) return null;
  return firstUid < secondUid ? [firstUid, secondUid] : [secondUid, firstUid];
}

function isDocumentId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value === value.trim()
    && !value.includes("/") && value !== "." && value !== ".."
    && !/^__.*__$/u.test(value) && new TextEncoder().encode(value).length <= 1500;
}

export function isTrailInviteInput(value: unknown): value is TrailInviteInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return Object.keys(input).every((field) => INVITE_INPUT_FIELDS.has(field))
    && Object.hasOwn(input, "publicationId") && isDocumentId(input.publicationId)
    && (!Object.hasOwn(input, "preferredTrailId")
      || (typeof input.preferredTrailId === "string" && /^[a-zA-Z0-9_-]{1,64}$/u.test(input.preferredTrailId)
        && input.preferredTrailId !== "default"))
    && (!Object.hasOwn(input, "scheduledAt")
      || (typeof input.scheduledAt === "number" && Number.isSafeInteger(input.scheduledAt) && input.scheduledAt > 0))
    && (!Object.hasOwn(input, "templateId") || INVITE_TEMPLATES.has(input.templateId));
}

function responseStatus(response: SocialResponse): "accepted" | "declined" | null {
  if (response === "accept") return "accepted";
  if (response === "decline") return "declined";
  return null;
}

export function respondToConnection(
  connection: Connection, actorUid: string, response: SocialResponse, now: number,
): Connection | null {
  const status = responseStatus(response);
  if (connection.status !== "pending" || connection.recipientUid !== actorUid || !status
    || !Number.isSafeInteger(now) || now < connection.updatedAt) return null;
  return { ...connection, status, updatedAt: now };
}

export function respondToTrailInvite(
  invite: TrailInvite, actorUid: string, response: SocialResponse, now: number,
): TrailInvite | null {
  const status = responseStatus(response);
  if (invite.status !== "pending" || invite.recipientUid !== actorUid || !status
    || !Number.isSafeInteger(now) || now < invite.updatedAt || now >= invite.expiresAt) return null;
  return { ...invite, status, updatedAt: now };
}

export function expireTrailInvite(invite: TrailInvite, now: number): TrailInvite | null {
  if (invite.status !== "pending" || !Number.isSafeInteger(now)
    || now < invite.updatedAt || now < invite.expiresAt) return null;
  return { ...invite, status: "expired", updatedAt: now };
}
