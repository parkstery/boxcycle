import { useEffect, useRef, useState, type ReactNode } from "react";
import type { User } from "firebase/auth";
import { createRideRecordId } from "../../lib/ride/rideRecordId";
import { getUserPublicLabelsByUid } from "../../lib/identity/repo/firestoreUser";
import { sendRideChat, type ChatInvite, type ChatRoom, type JoinedChat } from "../../lib/social/repo/rideChatApi";
import { socialText as text } from "../../lib/social/socialStrings";

type Row = ChatInvite & { label: string };

type Props = { user: User; onJoin: (joined: JoinedChat) => void; children?: ReactNode; emptyText?: string };

export function ChatInvitations({ user, onJoin, children, emptyText }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [sessionId] = useState(createRideRecordId);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let active = true;
    let expires: number | undefined;
    void sendRideChat<{ invites: ChatInvite[] }>(user, { action: "listInvites", sessionId }).then(async ({ invites }) => {
      if (!active) return;
      const names = await getUserPublicLabelsByUid(invites.map((invite) => invite.senderUid));
      if (!active) return;
      setRows(invites.map((invite) => ({ ...invite, label: names.get(invite.senderUid) ?? text.chatRider })));
      if (invites.length) {
        const lastExpiry = Math.min(...invites.map((invite) => invite.expiresAtMs));
        expires = window.setTimeout(() => setRefresh((value) => value + 1), Math.max(2_000, lastExpiry - Date.now()));
      }
    }).catch(() => { if (active) setError(text.error); });
    return () => { active = false; window.clearTimeout(expires); };
  }, [user, sessionId, refresh]);

  async function respond(invite: Row, response: "accept" | "decline") {
    setBusy(true);
    setError("");
    try {
      const result = await sendRideChat<{ room?: ChatRoom }>(user,
        { action: "respondInvite", sessionId, invitationId: invite.id, response });
      if (!mounted.current) {
        if (result.room) await sendRideChat(user, { action: "leave", sessionId, room: result.room }, true);
        return;
      }
      setRows((current) => current.filter((row) => row.id !== invite.id));
      if (result.room) onJoin({ room: result.room, sessionId, kind: invite.kind,
        ...(invite.kind === "private" ? { peerUid: invite.senderUid } : {}) });
    } catch (failure) {
      if (!mounted.current) return;
      setError(failure instanceof Error ? failure.message : text.error);
      setRefresh((value) => value + 1);
    } finally { if (mounted.current) setBusy(false); }
  }

  return <div className="social-chat-invites" aria-label={text.chatInvite}>
    <div className="social-window__entry">
      {children}
      {!rows.length && emptyText && <p>{emptyText}</p>}
      <button type="button" className="social-chat-invites__refresh" disabled={busy}
        aria-label={text.chatInviteRefresh} title={text.chatInviteRefresh}
        onClick={() => { setError(""); setRefresh((value) => value + 1); }}>↻</button>
    </div>
    {error && <p role="status">{error}</p>}
    <ul>{rows.map((invite) => <li key={invite.id}>
      <strong>{invite.label}</strong>{" "}
      <span>{invite.kind === "open" ? text.openChat : text.privateChat}</span>
      <div className="social-actions">
        <button type="button" disabled={busy} onClick={() => void respond(invite, "accept")}>{text.accept}</button>
        <button type="button" disabled={busy} onClick={() => void respond(invite, "decline")}>{text.decline}</button>
      </div>
    </li>)}</ul>
  </div>;
}
