import { useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import { getUserPublicLabelsByUid } from "../../lib/identity/repo/firestoreUser";
import { listConnectedRiders, listSocialInboxItems } from "../../lib/social/repo/firestoreSocial";
import { sendSocialCommand } from "../../lib/social/repo/socialActionsApi";
import type { SocialInboxItem, TrailInviteTemplateId } from "../../lib/social/socialModel";
import { socialText as text } from "../../lib/social/socialStrings";
import { fetchOpenTrailsForCourse } from "../../lib/trail/repo/firestoreOpenTrailListings";
import { createRideRecordId as createRequestId } from "../../lib/ride/rideRecordId";
import type { JoinedChat } from "../../lib/social/repo/rideChatApi";
import { ChatInvitations } from "./ChatInvitations";
import "./SocialToolbar.css";

type Tab = "inbox" | "riders" | "peers";
type Props = {
  user: User;
  publicationId: string | null;
  showRelationships: boolean;
  onOpenChat?: () => void;
  onCreateChat?: () => void;
  onAcceptChat?: (joined: JoinedChat) => void;
  onPrivateChat?: (uid: string) => void;
  onJoin: (trailId: string, publicationId: string) => Promise<string | null>;
};
type Entry = {
  id: string;
  uid: string;
  inbox?: SocialInboxItem;
  rideId?: string;
};
type Cursor = Awaited<ReturnType<typeof listSocialInboxItems>>["nextCursor"];
type JoinChoice = { inviteId: string; trailId: string; full: boolean; alternatives: { id: string; number: number }[] };

export function SocialToolbar(props: Props) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div className="hud-social" ref={root}>
      <button type="button" className="hud-social__button" ref={trigger}
        aria-label={props.showRelationships ? text.title : text.openChat}
        title={props.showRelationships ? text.title : text.openChat}
        aria-expanded={props.showRelationships ? open : undefined}
        aria-controls={props.showRelationships && open ? "rider-social-window" : undefined}
        onClick={() => props.showRelationships ? setOpen((value) => !value) : props.onOpenChat?.()}>
        <span className="hud-social__bubble" aria-hidden="true">•••</span>
      </button>
      {open && props.showRelationships ? <SocialWindow {...props} onClose={() => { setOpen(false); trigger.current?.focus(); }} /> : null}
    </div>
  );
}

function SocialWindow(props: Props & { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("inbox");
  return (
    <section className="social-window" id="rider-social-window" role="dialog" aria-label={text.title}>
      <div className="social-window__head">
        <nav className="social-window__tabs" aria-label={text.title}>
          {(["inbox", "riders", "peers"] as const).map((choice) => (
            <button key={choice} type="button" aria-pressed={tab === choice} onClick={() => setTab(choice)}>{text[choice]}</button>
          ))}
        </nav>
        <button type="button" className="social-window__close" aria-label={text.close} onClick={props.onClose}>×</button>
      </div>
      <SocialEntries key={tab} {...props} tab={tab} />
    </section>
  );
}

function SocialEntries({ user, publicationId, onJoin, onClose, onOpenChat, onCreateChat, onAcceptChat, onPrivateChat, tab }: Props & { tab: Tab; onClose: () => void }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [labels, setLabels] = useState(new Map<string, string>());
  const [next, setNext] = useState<Cursor>();
  const [page, setPage] = useState<Cursor>();
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [inviteFor, setInviteFor] = useState<string | null>(null);
  const [template, setTemplate] = useState<TrailInviteTemplateId>("rideTogether");
  const [acceptedInvite, setAcceptedInvite] = useState<string | null>(null);
  const [alternative, setAlternative] = useState<JoinChoice | null>(null);

  useEffect(() => {
    let current = true;
    async function read() {
      if (tab === "peers") {
        const { peers } = await sendSocialCommand(user, { action: "listSocialRidePeers" });
        return { rows: peers.map((peer) => ({ id: peer.uid, ...peer })), nextCursor: undefined };
      }
      if (tab === "riders") {
        const result = await listConnectedRiders(user.uid, page);
        return { rows: result.rows.flatMap(({ id, data }) => data.participantUids
          .filter((uid) => uid !== user.uid).map((uid) => ({ id, uid }))), nextCursor: result.nextCursor };
      }
      const result = await listSocialInboxItems(user.uid, page);
      return {
        rows: result.rows.map(({ id, data }) => ({ id, uid: data.actorUid, inbox: data })), nextCursor: result.nextCursor,
      };
    }
    void read().then(async ({ rows, nextCursor }) => {
      const names = await getUserPublicLabelsByUid([...new Set(rows.map((item) => item.uid))]);
      if (!current) return;
      setEntries((previous) => page ? [...previous, ...rows] : rows);
      setLabels((previous) => new Map([...previous, ...names]));
      setNext(nextCursor);
    }).catch(() => { if (current) setError(text.error); }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [user, tab, page, refresh]);

  function reload() {
    setLoading(true);
    setError("");
    setPage(undefined);
    setRefresh((value) => value + 1);
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try { await action(); }
    catch { setError(text.error); }
    finally { setBusy(false); }
  }

  async function join(inviteId: string, choice?: { expectedTrailId: string; alternateTrailId: string } | { expectedTrailId: string; newTrail: true }) {
    const result = await sendSocialCommand(user, { action: "resolveTrailInviteJoin", inviteId, ...choice });
    if (result.status === "ready") {
      const failure = await onJoin(result.trailId, result.publicationId);
      if (failure) setError(failure);
      else onClose();
    } else {
      const alternatives = await fetchOpenTrailsForCourse(result.publicationId);
      setAlternative({ inviteId, trailId: result.trailId, full: result.status === "full",
        alternatives: alternatives.filter((trail) => trail.id !== result.trailId)
          .map((trail) => ({ id: trail.id, number: trail.displayNumber })) });
    }
  }

  function action(label: string, work: () => Promise<void>, primary = false) {
    return <button type="button" className={primary ? "social-primary" : undefined} disabled={busy} onClick={() => void run(work)}>{label}</button>;
  }

  function reply(entry: Entry, response: "accept" | "decline") {
    const item = entry.inbox;
    if (!item) return;
    if (item.type === "trailInvite") {
      return sendSocialCommand(user, { action: "respondTrailInvite", inviteId: item.subjectId, response }).then((result) => {
        if (result.status === "accepted") {
          setAcceptedInvite(item.subjectId);
          setStatus(text.acceptedInvite);
        } else setStatus(text.completed);
        reload();
      });
    }
    if (item.requestId) {
      return sendSocialCommand(user, {
        action: "respondConnection", targetUid: entry.uid, requestId: item.requestId, response,
      }).then(() => { setStatus(text.completed); reload(); });
    }
  }

  const empty = !loading && !error && entries.length === 0 && !next;
  return (
    <div className="social-window__body" aria-busy={loading}>
      {tab === "inbox" && onAcceptChat && <ChatInvitations user={user}
        emptyText={empty ? text.inboxEmpty : undefined} onJoin={(joined) => { onClose(); onAcceptChat(joined); }}>
        {onOpenChat && <button type="button" onClick={() => { onClose(); onOpenChat(); }}>{text.openChat}</button>}
        {onCreateChat && <button type="button" onClick={() => { onClose(); onCreateChat(); }}>{text.chatNewRoom}</button>}
      </ChatInvitations>}
      {error ? <p role="alert">{error} <button type="button" onClick={reload}>{text.retry}</button></p> : null}
      {status ? <p role="status">{status}</p> : null}
      {acceptedInvite ? action(text.join, () => join(acceptedInvite), true) : null}
      {alternative ? (
        <div className="social-actions">
          <p>{alternative.full ? text.full : text.unavailable}</p>
          {alternative.alternatives.map((trail) => <span key={trail.id}>{action(`Trail ${trail.number}`,
            () => join(alternative.inviteId, { expectedTrailId: alternative.trailId, alternateTrailId: trail.id }))}</span>)}
          {action(text.newTrail, () => join(alternative.inviteId, { expectedTrailId: alternative.trailId, newTrail: true }))}
        </div>
      ) : null}
      {loading ? <p role="status">{text.load}</p> : null}
      {empty && (tab !== "inbox" || !onAcceptChat)
        ? <p>{tab === "inbox" ? text.inboxEmpty : tab === "riders" ? text.ridersEmpty : text.peersEmpty}</p> : null}
      <ul>
        {entries.map((entry) => (
          <li key={entry.id}>
            <strong>{labels.get(entry.uid) ?? ""}</strong>
            {entry.inbox ? <span className="social-window__event">{text.event[entry.inbox.type]}</span> : null}
            <div className="social-actions">
              {entry.inbox?.type === "connectionRequest" || entry.inbox?.type === "trailInvite" ? <>
                {action(text.accept, async () => { await reply(entry, "accept"); }, true)}
                {action(text.decline, async () => { await reply(entry, "decline"); })}
              </> : null}
              {entry.inbox?.type === "trailInviteAccepted" ? action(text.join, () => join(entry.inbox!.subjectId), true) : null}
              {entry.inbox?.readAt === null ? action(text.mark, async () => {
                await sendSocialCommand(user, { action: "markSocialInboxRead", itemIds: [entry.id] });
                reload();
              }, true) : null}
              {entry.rideId ? action(text.event.connectionRequest, async () => {
                await sendSocialCommand(user, {
                  action: "requestConnection", targetUid: entry.uid, rideId: entry.rideId!, requestId: createRequestId(),
                });
                setStatus(text.requestSent);
                setEntries((rows) => rows.filter((row) => row.id !== entry.id));
              }) : null}
              {tab === "riders" ? <>
                {onPrivateChat && <button type="button" disabled={busy} onClick={() => { onClose(); onPrivateChat(entry.uid); }}>
                  {text.privateChat}
                </button>}
                <button type="button" disabled={busy} onClick={() => setInviteFor(entry.uid)}>{text.invite}</button>
                {action(text.kudos, async () => {
                  const { rideId } = await sendSocialCommand(user, { action: "getSocialKudosRide", targetUid: entry.uid });
                  if (!rideId) { setStatus(text.noRide); return; }
                  await sendSocialCommand(user, { action: "sendKudos", rideId });
                  setStatus(text.sentKudos);
                })}
              </> : null}
              <details><summary aria-label={text.safety}>⋯</summary>
                {action(text.block, async () => {
                  if (!window.confirm(text.confirmBlock)) return;
                  await sendSocialCommand(user, { action: "setUserBlock", targetUid: entry.uid, blocked: true, requestId: createRequestId() });
                  reload();
                })}
                {action(text.report, async () => {
                  if (!window.confirm(text.confirmReport)) return;
                  await sendSocialCommand(user, {
                    action: "submitSocialReport", targetUid: entry.uid, reasonCode: "inappropriate", requestId: createRequestId(),
                  });
                  setStatus(text.completed);
                })}
              </details>
            </div>
            {inviteFor === entry.uid ? (
              <div className="social-actions">
                {publicationId ? <>
                  <select aria-label={text.invite} value={template} onChange={(event) => setTemplate(event.target.value as TrailInviteTemplateId)}>
                    {Object.entries(text.templates).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                  {action(text.send, async () => {
                    await sendSocialCommand(user, {
                      action: "createTrailInvite", targetUid: entry.uid, publicationId, templateId: template, requestId: createRequestId(),
                    });
                    setInviteFor(null);
                    setStatus(text.sentInvite);
                  }, true)}
                </> : <p>{text.selectCourse}</p>}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {next ? <button type="button" disabled={loading} onClick={() => { setLoading(true); setPage(next); }}>{text.more}</button> : null}
    </div>
  );
}
