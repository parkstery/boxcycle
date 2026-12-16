import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import { getUserPublicLabelsByUid } from "../../lib/identity/repo/firestoreUser";
import { createRideRecordId } from "../../lib/ride/rideRecordId";
import { listConnectedRiders } from "../../lib/social/repo/firestoreSocial";
import { sendSocialCommand } from "../../lib/social/repo/socialActionsApi";
import {
  RideChatError, openChatLink, sendRideChat, watchRideChat, type ChatHistory, type ChatMessage,
  type ChatMode, type ChatRoom, type ChatView, type JoinedChat,
} from "../../lib/social/repo/rideChatApi";
import { socialText as text } from "../../lib/social/socialStrings";

type Props = {
  user: User; trailId?: string; initial?: JoinedChat; privateTarget?: string; linkedRoom?: ChatRoom;
  runningRideId: string | null; onClose: () => void;
  onRegister?: () => void;
  restriction?: { message: string; label?: string; action?: () => void };
  /** 회원 중 글을 쓸 수 있는지(만 19세 이상, Chief 12-16). false 면 Guest 처럼 보기만 한다 */
  canWrite?: boolean;
};
type RiderCursor = Awaited<ReturnType<typeof listConnectedRiders>>["nextCursor"];

export function OpenChatWindow({ user, trailId, initial, privateTarget, linkedRoom, runningRideId, onClose, onRegister, restriction, canWrite = true }: Props) {
  const writer = !user.isAnonymous && canWrite;
  const privatePeer = privateTarget ?? initial?.peerUid;
  const privateChat = Boolean(privatePeer);
  const title = privateChat ? text.privateChat : text.openChat;
  const [sessionId] = useState(() => initial?.sessionId ?? createRideRecordId());
  const joined = useRef<ChatRoom | null>(initial?.room ?? null);
  const mounted = useRef(false);
  const [room, setRoom] = useState<ChatRoom | null>(initial?.room ?? null);
  const createRequest = useRef<string | null>(null);
  const inviteRequest = useRef<{ uid: string; id: string } | null>(null);
  const [view, setView] = useState<ChatView | null>(null);
  const [earlier, setEarlier] = useState<ChatHistory | null>(null);
  const [draft, setDraft] = useState("");
  const pendingSend = useRef<{ body: string; requestId: string } | null>(null);
  const policyVersion = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inviteOptions, setInviteOptions] = useState<{ uid: string; label: string }[] | null>(null);
  const [inviteCursor, setInviteCursor] = useState<RiderCursor>();
  const [inviteUid, setInviteUid] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [showRegistration, setShowRegistration] = useState(false);
  const [activeRiderMenu, setActiveRiderMenu] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [labels, setLabels] = useState(new Map<string, string>());
  const scroll = useRef<HTMLDivElement>(null);
  const nearEnd = useRef(true);
  const previousHeight = useRef<number | null>(null);
  // Retain every delivered message even after it scrolls out of the rolling server view.
  const [recent, setRecent] = useState<ChatMessage[]>([]);
  const messages = [...(earlier?.messages ?? []), ...recent];
  const hasEarlier = earlier?.hasEarlier ?? view?.hasEarlier;
  const labelIds = [...new Set(messages.map((message) => message.uid))].sort().join("\n");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // StrictMode can immediately reattach the same already accepted chat.
      queueMicrotask(() => {
        if (mounted.current) return;
        const current = joined.current;
        joined.current = null;
        if (current) void sendRideChat(user, { action: "leave", room: current, sessionId }, true).catch(() => {});
      });
    };
  }, [user, sessionId]);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (showRegistration) setShowRegistration(false);
      else onClose();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [onClose, showRegistration]);

  useEffect(() => {
    if (!room) return;
    const controller = new AbortController();
    let reconnect: number;
    function exit() {
      joined.current = null;
      controller.abort();
      pendingSend.current = null;
      policyVersion.current = null;
      setView(null);
      setRoom(null);
      setEarlier(null);
      setRecent([]);
      setDraft("");
      setNotice("");
      setInviteOptions(null);
      setInviteUid("");
      setShowLink(false);
      setActiveRiderMenu(null);
      setError(text.chatEnded);
    }
    async function listen(current: ChatRoom) {
      let retryMs = 100;
      try {
        await watchRideChat(user, current, sessionId, controller.signal, (next) => {
          if (controller.signal.aborted) return;
          if (!next) return exit();
          const policyChanged = policyVersion.current !== next.policyVersion;
          policyVersion.current = next.policyVersion;
          if (policyChanged) {
            setEarlier(null);
            setActiveRiderMenu(null);
          }
          setView(next);
          if (next.canSend && privateChat) setNotice("");
          setError("");
          setRecent((previous) => {
            const known = new Map((policyChanged ? [] : previous).map((message) => [message.order, message]));
            for (const message of next.messages) known.set(message.order, message);
            return [...known.values()].sort((first, second) => first.order - second.order);
          });
        });
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure instanceof RideChatError && [401, 403, 400].includes(failure.status)) return exit();
        setError(text.chatReconnect);
        retryMs = 2_000;
      }
      if (!controller.signal.aborted) reconnect = window.setTimeout(() => void listen(current), retryMs);
    }
    void listen(room);
    return () => {
      controller.abort();
      window.clearTimeout(reconnect);
    };
  }, [privateChat, room, sessionId, user]);

  const mode = view?.mode;
  const viaTrail = view?.viaTrail;
  const exitAt = view?.exitAtMs ?? null;
  useEffect(() => {
    if (!room || mode !== "online" || !viaTrail || !runningRideId || exitAt !== null) return;
    let active = true;
    let retry: number;
    async function arm() {
      const result = await sendRideChat<{ armed: boolean }>(user,
        { action: "arm", room, sessionId, rideId: runningRideId }).catch(() => null);
      if (active && !result?.armed) retry = window.setTimeout(() => void arm(), 2_000);
    }
    void arm();
    return () => {
      active = false;
      window.clearTimeout(retry);
    };
  }, [exitAt, mode, room, runningRideId, sessionId, user, viaTrail]);

  useEffect(() => {
    if (exitAt === null) return;
    const refresh = () => setSeconds(Math.max(0, Math.ceil((exitAt - Date.now()) / 1_000)));
    const first = window.setTimeout(refresh, 0);
    const timer = window.setInterval(refresh, 200);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, [exitAt]);

  useEffect(() => {
    if (!labelIds) return;
    let active = true;
    void getUserPublicLabelsByUid(labelIds.split("\n")).then((names) => {
      if (active) setLabels(names);
    }).catch(() => {});
    return () => { active = false; };
  }, [labelIds]);

  useLayoutEffect(() => {
    const list = scroll.current;
    if (!list) return;
    if (previousHeight.current !== null) {
      list.scrollTop += list.scrollHeight - previousHeight.current;
      previousHeight.current = null;
    } else if (nearEnd.current) list.scrollTop = list.scrollHeight;
  }, [recent, earlier]);

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try { await work(); }
    catch (failure) { if (mounted.current) setError(failure instanceof Error ? failure.message : text.error); }
    finally { if (mounted.current) setBusy(false); }
  }

  function enter(nextMode: ChatMode) {
    void run(async () => {
      if (room) {
        await sendRideChat(user, { action: "mode", room, sessionId, mode: nextMode });
        if (nextMode === "offline") {
          pendingSend.current = null;
          setDraft("");
        }
      } else {
        createRequest.current ??= createRideRecordId();
        const result = await sendRideChat<{ room: ChatRoom }>(user,
          linkedRoom ? { action: "joinOpenRoom", room: linkedRoom, sessionId, mode: nextMode }
            : trailId ? { action: "join", trailId, sessionId, mode: nextMode }
              : { action: privateChat ? "createPrivate" : "createOpen", sessionId,
                requestId: createRequest.current, targetUid: privatePeer });
        createRequest.current = null;
        if (!mounted.current) {
          await sendRideChat(user, { action: "leave", room: result.room, sessionId }, true);
          return;
        }
        joined.current = result.room;
        nearEnd.current = true;
        setRoom(result.room);
      }
    });
  }

  function command(action: "keep" | "close") {
    if (room) void run(async () => { await sendRideChat(user, { action, room, sessionId }); });
  }

  function loadInviteRiders(cursor?: RiderCursor) {
    void run(async () => {
      const result = await listConnectedRiders(user.uid, cursor);
      const uids = result.rows.flatMap(({ data }) => data.participantUids.filter((uid) => uid !== user.uid));
      const names = await getUserPublicLabelsByUid(uids);
      const options = uids.map((uid) => ({ uid, label: names.get(uid) ?? text.chatRider }));
      setInviteOptions((previous) => cursor ? [...(previous ?? []), ...options] : options);
      setInviteCursor(result.nextCursor);
    });
  }

  function inviteRider(targetUid = inviteUid) {
    if (!room || !targetUid) return;
    void run(async () => {
      const request = inviteRequest.current?.uid === targetUid ? inviteRequest.current : { uid: targetUid, id: createRideRecordId() };
      inviteRequest.current = request;
      await sendRideChat(user, { action: "invite", room, sessionId, targetUid, requestId: request.id });
      inviteRequest.current = null;
      setInviteOptions(null);
      setInviteUid("");
      setNotice(text.chatInviteSent);
    });
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!room || !view?.canSend || !body) return;
    void run(async () => {
      const sent = pendingSend.current?.body === body ? pendingSend.current : { body, requestId: createRideRecordId() };
      pendingSend.current = sent;
      await sendRideChat(user, { action: "send", room, sessionId, ...sent });
      pendingSend.current = null;
      nearEnd.current = true;
      setDraft((current) => current.trim() === body ? "" : current);
    });
  }

  function blockRider(uid: string) {
    if (!window.confirm(text.confirmBlock)) return;
    void run(async () => {
      await sendSocialCommand(user, { action: "setUserBlock", targetUid: uid, blocked: true, requestId: createRideRecordId() });
      setActiveRiderMenu(null);
    });
  }

  function loadEarlier() {
    const before = messages[0]?.order;
    if (!room || before === undefined) return;
    void run(async () => {
      const page = await sendRideChat<ChatHistory>(user, { action: "history", room, sessionId, before });
      if (page.policyVersion !== policyVersion.current) return;
      previousHeight.current = scroll.current?.scrollHeight ?? null;
      setEarlier((previous) => ({ ...page, messages: [...page.messages, ...(previous?.messages ?? [])] }));
    });
  }

  return <section className="social-window open-chat" role="dialog" aria-label={title}>
    <div className="social-window__head">
      <strong>{title}</strong>
      <div className="open-chat__actions">
        {!restriction && privateChat && !room && <button type="button" disabled={busy} onClick={() => enter("online")}>{text.chatInvite}</button>}
        {!restriction && !privateChat && writer && <button type="button" disabled={busy || Boolean(room && !view)}
          aria-pressed={mode === "online"} onClick={() => enter("online")}>{trailId || room || linkedRoom ? text.chatOnline : text.chatCreate}</button>}
        {!restriction && !privateChat && (trailId || room || linkedRoom) && <button type="button" disabled={busy || Boolean(room && !view)}
          aria-pressed={mode === "offline"} onClick={() => enter("offline")}>{text.chatOffline}</button>}
        {!restriction && user.isAnonymous && <button type="button" aria-expanded={showRegistration}
          onClick={() => setShowRegistration((shown) => !shown)}>{text.chatParticipate}</button>}
        <button type="button" className="social-window__close" aria-label={text.close} onClick={onClose}>×</button>
      </div>
    </div>
    <div className="open-chat__body">
      {restriction && <div className="open-chat__actions">
        <p role="status">{restriction.message}</p>
        {restriction.action && <button type="button" onClick={restriction.action}>{restriction.label}</button>}
      </div>}
      {!restriction && !user.isAnonymous && !canWrite && <p role="status">{text.chatAdultOnly}</p>}
      {showRegistration && <div className="open-chat__actions">
        <p role="status">{text.chatGuestRegistration}</p>
        {onRegister && <button type="button" className="social-primary" onClick={onRegister}>{text.chatRegister}</button>}
        <button type="button" onClick={() => setShowRegistration(false)}>{text.cancel}</button>
      </div>}
      {error && <p role="status">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {room && !view && !error && <p role="status">{text.load}</p>}
      {exitAt !== null && <div className="open-chat__actions">
        <span>{text.chatLeaving(seconds)}</span>
        {view?.canKeep && <button type="button" onClick={() => command("keep")} disabled={busy}>{text.chatKeep}</button>}
      </div>}
      {view && <div className="open-chat__log" ref={scroll} aria-label={text.chatMessages} onScroll={(event) => {
        const list = event.currentTarget;
        nearEnd.current = list.scrollHeight - list.scrollTop - list.clientHeight < 24;
      }}>
        {hasEarlier && <button type="button" onClick={loadEarlier} disabled={busy}>{text.more}</button>}
        <ul>{messages.map((message) => {
          const mine = message.uid === user.uid;
          const label = mine ? text.chatMe : labels.get(message.uid) ?? text.chatRider;
          const expanded = activeRiderMenu === message.order;
          return <li key={message.order}>
            {mine || user.isAnonymous ? <strong>{label}</strong>
              : <button className="open-chat__rider-button" type="button" aria-label={`${label} ${text.safety}`}
                aria-expanded={expanded} onClick={() => setActiveRiderMenu(expanded ? null : message.order)}>{label}</button>}{" "}
            <span>{message.text}</span>
            {expanded && <div className="social-actions">
              <button type="button" disabled={busy} onClick={() => blockRider(message.uid)}>{text.block}</button>
            </div>}
          </li>;
        })}</ul>
      </div>}
      {mode === "online" && <form className="open-chat__composer" onSubmit={send}>
        {view?.canSend && <>
          <input aria-label={text.chatMessage} placeholder={text.chatMessage} maxLength={500}
            value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" className="social-primary" disabled={busy || !draft.trim()}>{text.send}</button>
        </>}
        {view?.host && <button type="button" disabled={busy} onClick={() => {
          if (window.confirm(text.chatConfirmEnd)) command("close");
        }}>{text.chatEnd}</button>}
      </form>}
      {privateChat && view && !view.canSend && <div className="open-chat__actions">
        <span>{text.chatWaitingForPeer}</span>
        <button type="button" disabled={busy} onClick={() => inviteRider(privatePeer)}>{text.chatInvite}</button>
      </div>}
      {!privateChat && mode === "online" && exitAt === null && <div className="open-chat__actions">
        {view?.shareable && <button type="button" aria-pressed={showLink} onClick={() => setShowLink((value) => !value)}>
          {text.chatOpenLink}
        </button>}
        {inviteOptions === null
          ? <button type="button" disabled={busy} onClick={() => loadInviteRiders()}>{text.chatInvite}</button>
          : <>
            <select aria-label={text.chatSelectRider} value={inviteUid} onChange={(event) => setInviteUid(event.target.value)}>
              <option value="">{inviteOptions.length ? text.chatSelectRider : text.ridersEmpty}</option>
              {inviteOptions.map((rider) => <option key={rider.uid} value={rider.uid}>{rider.label}</option>)}
            </select>
            {inviteCursor && <button type="button" disabled={busy} onClick={() => loadInviteRiders(inviteCursor)}>{text.more}</button>}
            <button type="button" disabled={busy || !inviteUid} onClick={() => inviteRider()}>{text.send}</button>
            <button type="button" onClick={() => { setInviteOptions(null); setInviteUid(""); }}>{text.cancel}</button>
          </>}
      </div>}
      {showLink && room && view?.shareable && mode === "online" && <input className="open-chat__link" readOnly
        aria-label={text.chatOpenLink} value={openChatLink(room, new URL(window.location.href))}
        onFocus={(event) => event.currentTarget.select()} />}
    </div>
  </section>;
}
