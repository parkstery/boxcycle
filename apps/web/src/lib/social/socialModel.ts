export type RiderPair = readonly [string, string];
export type SocialResponse = "accept" | "decline";

export type ConnectionStatus = "pending" | "accepted" | "declined" | "inactive";
export type Connection = {
  participantUids: RiderPair;
  requesterUid: string;
  recipientUid: string;
  requestId: string;
  status: ConnectionStatus;
  updatedAt: number;
};

export type SocialReportReason = "abuse" | "impersonation" | "inappropriate" | "other";
export type SocialCommand =
  | { action: "getSocialSettings" }
  | { action: "requestConnection"; targetUid: string; rideId: string; requestId: string }
  | { action: "respondConnection"; targetUid: string; requestId: string; response: SocialResponse }
  | { action: "setUserBlock"; targetUid: string; blocked: boolean; requestId: string }
  | { action: "submitSocialReport"; targetUid: string; requestId: string; reasonCode: SocialReportReason }
  | ({ action: "createTrailInvite"; targetUid: string; requestId: string } & TrailInviteInput)
  | { action: "getTrailInvite"; inviteId: string }
  | { action: "respondTrailInvite"; inviteId: string; response: SocialResponse }
  | ({ action: "resolveTrailInviteJoin"; inviteId: string } & (
    | { expectedTrailId?: never; alternateTrailId?: never; newTrail?: never }
    | { expectedTrailId: string; alternateTrailId: string; newTrail?: never }
    | { expectedTrailId: string; alternateTrailId?: never; newTrail: true }
  ))
  | { action: "sendKudos"; rideId: string }
  | { action: "setSocialEnabled"; enabled: false }
  | { action: "setSocialEnabled"; enabled: true; adultConfirmed: true }
  | { action: "listSocialRidePeers" }
  | { action: "getSocialKudosRide"; targetUid: string }
  | { action: "updateSocialSettings"; showInbox: boolean; receiveTrailInvites: boolean }
  | { action: "markSocialInboxRead"; itemIds: string[] }
  | { action: "getSocialInboxUnreadCount" };

export type SocialCommandResults = {
  getSocialSettings: { enabled: boolean };
  requestConnection: { status: ConnectionStatus; requestId: string };
  respondConnection: { status: ConnectionStatus; requestId: string };
  setUserBlock: { blocked: boolean };
  submitSocialReport: { reportId: string };
  createTrailInvite: TrailInviteView;
  getTrailInvite: TrailInviteView;
  respondTrailInvite: TrailInviteView;
  resolveTrailInviteJoin: { status: "ready" | "full" | "unavailable"; trailId: string; publicationId: string };
  sendKudos: { kudosId: string };
  setSocialEnabled: { enabled: boolean };
  listSocialRidePeers: { peers: { uid: string; rideId: string }[] };
  getSocialKudosRide: { rideId: string | null };
  updateSocialSettings: { showInbox: boolean; receiveTrailInvites: boolean };
  markSocialInboxRead: { marked: number };
  getSocialInboxUnreadCount: { unreadCount: number };
};

// Stable IDs for the fixed templates. Display copy is decided with the Step 5 UI.
export const TRAIL_INVITE_TEMPLATE_IDS = ["rideTogether", "laterToday", "thisWeekend"] as const;
export type TrailInviteTemplateId = (typeof TRAIL_INVITE_TEMPLATE_IDS)[number];
export type TrailInviteInput = {
  publicationId: string;
  preferredTrailId?: string;
  scheduledAt?: number;
  templateId?: TrailInviteTemplateId;
};

export type TrailInviteStatus = "pending" | "accepted" | "declined" | "expired" | "inactive";
export type TrailInviteView = {
  inviteId: string;
  senderUid: string;
  recipientUid: string;
  publicationId: string;
  templateId: TrailInviteTemplateId | null;
  scheduledAt: number | null;
  expiresAt: number;
  status: TrailInviteStatus;
  joinUntil: number | null;
};
export type TrailInvite = TrailInviteInput & {
  participantUids: RiderPair;
  senderUid: string;
  recipientUid: string;
  status: TrailInviteStatus;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
};

export type Kudos = {
  rideId: string;
  senderUid: string;
  recipientUid: string;
  createdAt: number;
};

export type UserBlock = {
  participantUids: RiderPair;
  blockedByUids: readonly string[];
  updatedAt: number;
};

export type Report = {
  reporterUid: string;
  subjectUid: string;
  subjectType: "profile" | "trailInvite";
  subjectId: string;
  reasonCode: SocialReportReason;
  moderationStatus: "open" | "reviewed";
  createdAt: number;
  expiresAt: number;
};

export type SocialSettings = {
  enabled: boolean;
  receiveTrailInvites: boolean;
  showInbox: boolean;
  updatedAt: number;
};

export type SocialInboxItem = {
  type: "connectionRequest" | "connectionAccepted" | "trailInvite" | "trailInviteAccepted" | "kudos";
  actorUid: string;
  subjectId: string;
  requestId?: string;
  publicationId?: string;
  createdAt: number;
  readAt: number | null;
  expiresAt: number;
};
