import assert from "node:assert/strict";
import { test } from "node:test";
import { TRAIL_INVITE_TEMPLATE_IDS } from "../../src/lib/social/socialModel.ts";
import {
  expireTrailInvite, isTrailInviteInput, respondToConnection, respondToTrailInvite, riderPair,
} from "../../src/lib/social/socialPolicy.ts";

const connection = {
  participantUids: ["a", "b"], requesterUid: "a", recipientUid: "b",
  requestId: "request", status: "pending", updatedAt: 1000,
};
const invite = {
  participantUids: ["a", "b"], senderUid: "a", recipientUid: "b", publicationId: "pub",
  status: "pending", createdAt: 1000, updatedAt: 1000, expiresAt: 2000,
};

test("pair order is stable and excludes self-connections", () => {
  assert.deepEqual(riderPair("b", "a"), ["a", "b"]);
  assert.deepEqual(riderPair("a", "b"), ["a", "b"]);
  assert.equal(riderPair("a", "a"), null);
  assert.equal(riderPair("", "a"), null);
});

test("an invite accepts a publication and optional fixed template, date and Trail", () => {
  assert.equal(isTrailInviteInput({ publicationId: "pub" }), true);
  for (const templateId of TRAIL_INVITE_TEMPLATE_IDS) {
    assert.equal(isTrailInviteInput({
      publicationId: "pub", preferredTrailId: "trail-23", scheduledAt: 1000, templateId,
    }), true);
  }
});

test("an invite rejects free text, forged fields and invalid references", () => {
  for (const value of [
    null, [], {}, { publicationId: "" }, { publicationId: "a/b" },
    { publicationId: "__reserved__" }, { publicationId: "코".repeat(501) },
    { publicationId: "pub", message: "free text" }, { publicationId: "pub", senderUid: "x" },
    { publicationId: "pub", templateId: "hello" }, { publicationId: "pub", preferredTrailId: "default" },
    { publicationId: "pub", scheduledAt: NaN }, { publicationId: "pub", scheduledAt: 1.5 },
  ]) assert.equal(isTrailInviteInput(value), false);
});

test("only the recipient may respond once to a pending connection", () => {
  const accepted = respondToConnection(connection, "b", "accept", 1200);
  assert.deepEqual(accepted, { ...connection, status: "accepted", updatedAt: 1200 });
  assert.equal(respondToConnection(connection, "b", "decline", 1200)?.status, "declined");
  assert.equal(respondToConnection(connection, "a", "accept", 1200), null);
  assert.equal(respondToConnection(connection, "c", "accept", 1200), null);
  assert.equal(respondToConnection(connection, "b", "accept", 999), null);
  assert.equal(respondToConnection(connection, "b", "cancel", 1200), null);
  assert.equal(respondToConnection(accepted, "b", "decline", 1300), null);
});

test("only the recipient may respond to an unexpired pending Trail invite", () => {
  const accepted = respondToTrailInvite(invite, "b", "accept", 1999);
  assert.deepEqual(accepted, { ...invite, status: "accepted", updatedAt: 1999 });
  assert.equal(respondToTrailInvite(invite, "b", "decline", 1999)?.status, "declined");
  assert.equal(respondToTrailInvite(invite, "a", "accept", 1500), null);
  assert.equal(respondToTrailInvite(invite, "b", "accept", 2000), null);
  assert.equal(respondToTrailInvite(accepted, "b", "decline", 1999), null);
});

test("only a pending Trail invite expires, including at the deadline", () => {
  assert.equal(expireTrailInvite(invite, 1999), null);
  const expired = expireTrailInvite(invite, 2000);
  assert.deepEqual(expired, { ...invite, status: "expired", updatedAt: 2000 });
  assert.equal(respondToTrailInvite(expired, "b", "accept", 2100), null);
  const accepted = respondToTrailInvite(invite, "b", "accept", 1500);
  assert.equal(expireTrailInvite(accepted, 2000), null);
});
