import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { deleteApp, initializeApp } from "firebase/app";
import {
  connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInAnonymously,
} from "firebase/auth";
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDocFromServer, getDocsFromServer,
  getFirestore, limit, orderBy, query, setDoc, setLogLevel, startAfter, updateDoc, where,
} from "firebase/firestore";

const PROJECT_ID = "demo-boxcycle-social";
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const FIRESTORE_HOST = process.env.FIRESTORE_EMULATOR_HOST;
for (const host of [AUTH_HOST, FIRESTORE_HOST]) {
  assert.match(host ?? "", /^(127\.0\.0\.1|localhost):[0-9]+$/, "Local Firebase emulators required");
}
// Expected write denials are asserted below; avoid duplicate SDK warnings.
setLogLevel("silent");
const [fsHost, fsPort] = FIRESTORE_HOST.split(":");
const documentsUrl = `http://${FIRESTORE_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const apps = [];
const stamp = Date.now();
const string = (stringValue) => ({ stringValue });
const timestamp = (offset) => ({ timestampValue: new Date(stamp + offset).toISOString() });
const strings = (...values) => ({ arrayValue: { values: values.map(string) } });
const ALLOW_DENIAL = { code: "permission-denied" };

async function createClient(name, kind) {
  const app = initializeApp({ projectId: PROJECT_ID, apiKey: "demo-social-api-key" }, name);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${AUTH_HOST}`, { disableWarnings: true });
  let uid;
  if (kind === "member") {
    uid = (await createUserWithEmailAndPassword(auth, `rider-${name}-${stamp}@example.test`, "demo-password")).user.uid;
  }
  if (kind === "guest") uid = (await signInAnonymously(auth)).user.uid;
  const db = getFirestore(app);
  connectFirestoreEmulator(db, fsHost, Number(fsPort));
  return { db, uid };
}

async function seed(path, fields) {
  const result = await fetch(`${documentsUrl}/${path}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: "Bearer owner" },
    body: JSON.stringify({ fields }),
  });
  assert.equal(result.status, 200, await result.text());
}

let a, b, c, guest, signedOut;
const connection = "socialConnections/pair-ab";
const guestPair = "socialConnections/pair-guest";
const serverOnlyDocs = [
  "trailInvites/inv", "kudos/ride-a-b", "userBlocks/pair-ab", "socialReports/report",
  "socialRideEvidence/ride", "socialInvitePairs/pair-ab", "socialRateLimits/window", "socialOutbox/event",
  "socialBlockChanges/change",
];
const get = (client, path) => getDocFromServer(doc(client.db, path));
const inbox = (uid) => `socialInbox/${uid}`;

before(async () => {
  [a, b, c, guest, signedOut] = await Promise.all([
    createClient("a", "member"), createClient("b", "member"), createClient("c", "member"),
    createClient("guest", "guest"), createClient("signed-out", "signedOut"),
  ]);
  await Promise.all([
    seed(connection, { participantUids: strings(a.uid, b.uid), status: string("accepted"), updatedAt: timestamp(0) }),
    seed(guestPair, { participantUids: strings(a.uid, guest.uid), status: string("accepted"), updatedAt: timestamp(0) }),
    seed(`socialSettings/${a.uid}`, { showInbox: { booleanValue: true } }),
    seed(`socialSettings/${guest.uid}`, { showInbox: { booleanValue: true } }),
    seed(`users/${a.uid}`, { nickname: string("rider-a") }),
    seed(inbox(a.uid), { unreadCount: { integerValue: "2" } }),
    seed(inbox(guest.uid), { unreadCount: { integerValue: "1" } }),
    seed(`${inbox(guest.uid)}/items/guest-item`, { createdAt: timestamp(0) }),
    seed(`${inbox(a.uid)}/items/first`, { createdAt: timestamp(2), readAt: { nullValue: null } }),
    seed(`${inbox(a.uid)}/items/second`, { createdAt: timestamp(1), readAt: { nullValue: null } }),
    ...serverOnlyDocs.map((path) => seed(path, {
      participantUids: strings(a.uid, b.uid), reporterUid: string(a.uid), senderUid: string(a.uid),
    })),
  ]);
});

after(async () => {
  await Promise.all(apps.map(deleteApp));
});

test("only signed-in member participants can read connection documents", async () => {
  assert.equal((await get(a, connection)).exists(), true);
  assert.equal((await get(b, connection)).exists(), true);
  await assert.rejects(get(c, connection), ALLOW_DENIAL);
  await assert.rejects(get(signedOut, connection), ALLOW_DENIAL);
  await assert.rejects(get(guest, guestPair), ALLOW_DENIAL);
});

test("connection queries require the caller's participant constraint and a bounded page", async () => {
  const connections = collection(a.db, "socialConnections");
  const mine = where("participantUids", "array-contains", a.uid);
  const accepted = where("status", "==", "accepted");
  const own = query(connections, mine, accepted, orderBy("updatedAt", "desc"), limit(20));
  assert.equal((await getDocsFromServer(own)).size, 2);
  await assert.rejects(getDocsFromServer(query(connections, limit(20))), ALLOW_DENIAL);
  await assert.rejects(getDocsFromServer(query(connections, mine, limit(21))), ALLOW_DENIAL);
  await assert.rejects(getDocsFromServer(query(connections, mine)), ALLOW_DENIAL);
  const targeted = query(connections, where("participantUids", "array-contains", b.uid), limit(1));
  await assert.rejects(getDocsFromServer(targeted), ALLOW_DENIAL);
});

test("private data is limited to member owners while public profiles remain readable by Guest", async () => {
  for (const path of [`socialSettings/${a.uid}`, inbox(a.uid), `${inbox(a.uid)}/items/first`]) {
    assert.equal((await get(a, path)).exists(), true);
    await assert.rejects(get(b, path), ALLOW_DENIAL);
    await assert.rejects(get(signedOut, path), ALLOW_DENIAL);
  }
  for (const path of [`socialSettings/${guest.uid}`, inbox(guest.uid), `${inbox(guest.uid)}/items/guest-item`]) {
    await assert.rejects(get(guest, path), ALLOW_DENIAL);
  }
  assert.equal((await get(guest, `users/${a.uid}`)).data().nickname, "rider-a");
});

test("inbox pagination works for the owner and cannot be used against another user", async () => {
  const items = collection(a.db, inbox(a.uid), "items");
  const first = await getDocsFromServer(query(items, orderBy("createdAt", "desc"), limit(1)));
  assert.equal(first.docs[0].id, "first");
  const next = query(items, orderBy("createdAt", "desc"), startAfter(first.docs[0]), limit(1));
  assert.equal((await getDocsFromServer(next)).docs[0].id, "second");
  await assert.rejects(getDocsFromServer(items), ALLOW_DENIAL);
  const other = query(collection(b.db, inbox(a.uid), "items"), limit(1));
  await assert.rejects(getDocsFromServer(other), ALLOW_DENIAL);
});

test("clients cannot forge social state or read server-only documents", async () => {
  for (const path of serverOnlyDocs) {
    await assert.rejects(get(a, path), ALLOW_DENIAL);
    await assert.rejects(setDoc(doc(a.db, path), { recipientUid: a.uid }), ALLOW_DENIAL);
  }
  await assert.rejects(setDoc(doc(a.db, "socialConnections/new"), { participantUids: [a.uid, b.uid] }), ALLOW_DENIAL);
  await assert.rejects(updateDoc(doc(b.db, connection), { status: "declined", requesterUid: b.uid }), ALLOW_DENIAL);
  await assert.rejects(deleteDoc(doc(a.db, connection)), ALLOW_DENIAL);
  await assert.rejects(setDoc(doc(guest.db, "socialConnections/forged"), { participantUids: [guest.uid, b.uid] }), ALLOW_DENIAL);
  await assert.rejects(updateDoc(doc(a.db, `socialSettings/${a.uid}`), { showInbox: false }), ALLOW_DENIAL);
  await assert.rejects(updateDoc(doc(a.db, inbox(a.uid)), { unreadCount: 0 }), ALLOW_DENIAL);
  await assert.rejects(updateDoc(doc(a.db, `${inbox(a.uid)}/items/first`), { readAt: new Date() }), ALLOW_DENIAL);
});

test("clients can create and touch ordinary Trails but cannot forge or change invite bindings", async () => {
  const fields = {
    hostUid: a.uid, displayNumber: 17, visibility: "private", status: "open", motionInstance: "default",
    createdAt: new Date(), lastActivityAt: new Date(),
  };
  const ordinary = doc(a.db, "trails/client-ordinary");
  await setDoc(ordinary, fields);
  await updateDoc(ordinary, { lastActivityAt: new Date() });
  await assert.rejects(updateDoc(ordinary, { socialInviteBinding: ordinary.id }), ALLOW_DENIAL);
  await assert.rejects(setDoc(doc(a.db, "trails/client-forged"), { ...fields, socialInviteBinding: "client-forged" }), ALLOW_DENIAL);
  await seed("trails/server-invite", {
    hostUid: string(a.uid), displayNumber: { integerValue: "17" }, visibility: string("private"),
    status: string("open"), motionInstance: string("default"), createdAt: timestamp(0), lastActivityAt: timestamp(0),
    socialInviteBinding: string("server-invite"),
  });
  const server = doc(a.db, "trails/server-invite");
  await updateDoc(server, { lastActivityAt: new Date() });
  await assert.rejects(updateDoc(server, { socialInviteBinding: "another" }), ALLOW_DENIAL);
});
