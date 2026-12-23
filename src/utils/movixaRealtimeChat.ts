import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Conversation,
  DirectMessage,
  MessageDeliveryStatus,
  User,
  UserPresenceState,
} from '../types';
import { getCanonicalThreadId } from './movixaMessages';

export const PRESENCE_STALE_MS = 120_000; // 2 minutes — never trust stale online flags
export const PRESENCE_HEARTBEAT_MS = 45_000; // 45s heartbeat while visible
export const OFFLINE_FOOTER_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 24 hours
export const MOVIXA_OFFLINE_FOOTER_TEXT = '𝖆𝖈𝖈𝖔𝖚𝖓𝖙 𝖇𝖞 𝖒𝖔𝖛𝖎𝖝𝖆';

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80';

function safeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 75) || 'id';
}

function safeUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return DEFAULT_AVATAR;
  const trimmed = raw.trim();
  if (trimmed.length > 500) return DEFAULT_AVATAR;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return DEFAULT_AVATAR;
}

function safeOptionalUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (trimmed.length > 500) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return undefined;
}

function toMs(ts: unknown): number {
  if (!ts) return 0;
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'object' && ts !== null && typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function formatMessageClock(ms: number): string {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function formatInboxTime(ms: number, nowMs: number = Date.now()): string {
  if (!ms) return '';
  const diff = Math.max(0, nowMs - ms);
  if (diff < 60_000) return 'Now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`;
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export interface PresenceDisplay {
  isOnline: boolean;
  showGreenDot: boolean;
  statusText: string;
  isOfflineFooter: boolean;
}

/**
 * Computes exact Movixa presence display strictly from real-time isOnline + lastActiveAt:
 * - Online (and heartbeat fresh within 2 minutes): green dot + "Active now"
 * - Offline and lastActiveAt < 24 hours ago: no green dot + relative last-seen time
 * - Offline and lastActiveAt >= 24 hours ago (or unknown): no green dot, no time + "𝖆𝖈𝖈𝖔𝖚𝖓𝖙 𝖇𝖞 𝖒𝖔𝖛𝖎𝖝𝖆"
 */
export function resolvePresenceDisplay(
  presence: UserPresenceState | null | undefined,
  nowMs: number = Date.now()
): PresenceDisplay {
  const lastMs = presence?.lastActiveAtMs || 0;
  const elapsed = lastMs > 0 ? Math.max(0, nowMs - lastMs) : Number.POSITIVE_INFINITY;

  const isFreshlyOnline =
    Boolean(presence?.isOnline) && lastMs > 0 && elapsed < PRESENCE_STALE_MS;

  if (isFreshlyOnline) {
    return {
      isOnline: true,
      showGreenDot: true,
      statusText: 'Active now',
      isOfflineFooter: false,
    };
  }

  if (lastMs > 0 && elapsed < OFFLINE_FOOTER_THRESHOLD_MS) {
    let label: string;
    if (elapsed < 60_000) {
      label = 'Last seen just now';
    } else if (elapsed < 3_600_000) {
      const mins = Math.max(1, Math.floor(elapsed / 60_000));
      label = `Last seen ${mins}m ago`;
    } else {
      const hours = Math.max(1, Math.floor(elapsed / 3_600_000));
      label = `Last seen ${hours}h ago`;
    }
    return {
      isOnline: false,
      showGreenDot: false,
      statusText: label,
      isOfflineFooter: false,
    };
  }

  return {
    isOnline: false,
    showGreenDot: false,
    statusText: MOVIXA_OFFLINE_FOOTER_TEXT,
    isOfflineFooter: true,
  };
}

/**
 * Publishes real-time online/offline state with server timestamp.
 */
export async function publishUserPresence(userId: string, isOnline: boolean): Promise<void> {
  const cleanId = safeId(userId);
  if (!cleanId) return;
  try {
    await setDoc(doc(db, 'presence', cleanId), {
      userId: cleanId,
      isOnline: Boolean(isOnline),
      lastActiveAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Presence update skipped:', err instanceof Error ? err.message : String(err));
  }
}

/**
 * Keeps the signed-in user's presence heartbeat updated in real time
 * and flips isOnline=false immediately when the tab hides or closes.
 */
export function startPresenceHeartbeat(userId: string): () => void {
  const cleanId = safeId(userId);
  if (!cleanId) return () => {};

  const goOnline = () => {
    void publishUserPresence(cleanId, true);
  };
  const goOffline = () => {
    void publishUserPresence(cleanId, false);
  };

  if (document.visibilityState === 'visible') {
    goOnline();
  }

  const timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      goOnline();
    }
  }, PRESENCE_HEARTBEAT_MS);

  const onVisibility = () => {
    if (document.visibilityState === 'visible') goOnline();
    else goOffline();
  };

  const onPageHide = () => {
    goOffline();
  };

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('beforeunload', onPageHide);

  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('beforeunload', onPageHide);
    goOffline();
  };
}

/**
 * Subscribes to live presence records across Movixa accounts.
 */
export function subscribeAllPresence(
  onChange: (presenceMap: Record<string, UserPresenceState>) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'presence'), limit(200)),
    (snap) => {
      const next: Record<string, UserPresenceState> = {};
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        const uid = typeof data.userId === 'string' ? data.userId : docSnap.id;
        next[uid] = {
          userId: uid,
          isOnline: Boolean(data.isOnline),
          lastActiveAtMs: toMs(data.lastActiveAt),
        };
      });
      onChange(next);
    },
    (err) => {
      console.warn('Presence listener error:', err instanceof Error ? err.message : String(err));
    }
  );
}

function getSortedParticipants(userOne: User, userTwo: User): {
  threadId: string;
  partA: User;
  partB: User;
  aId: string;
  bId: string;
} {
  const idOne = safeId(userOne.id);
  const idTwo = safeId(userTwo.id);
  const threadId = getCanonicalThreadId(idOne, idTwo);
  const isOneFirst = idOne.localeCompare(idTwo) <= 0;
  return {
    threadId,
    partA: isOneFirst ? userOne : userTwo,
    partB: isOneFirst ? userTwo : userOne,
    aId: isOneFirst ? idOne : idTwo,
    bId: isOneFirst ? idTwo : idOne,
  };
}

function parseConversationDoc(
  docId: string,
  data: Record<string, unknown>,
  currentUserId: string
): Conversation | null {
  const aId = typeof data.participantAId === 'string' ? data.participantAId : '';
  const bId = typeof data.participantBId === 'string' ? data.participantBId : '';
  if (!aId || !bId || aId === bId) return null;

  const cleanMe = safeId(currentUserId);
  const iAmA = aId === cleanMe;
  const iAmB = bId === cleanMe;
  if (!iAmA && !iAmB) return null;

  const participant: User = iAmA
    ? {
        id: bId,
        username: String(data.participantBUsername || 'user'),
        name: String(data.participantBName || data.participantBUsername || 'User'),
        avatar: safeUrl(data.participantBAvatar as string),
        bio: '',
        verified: Boolean(data.participantBVerified),
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
      }
    : {
        id: aId,
        username: String(data.participantAUsername || 'user'),
        name: String(data.participantAName || data.participantAUsername || 'User'),
        avatar: safeUrl(data.participantAAvatar as string),
        bio: '',
        verified: Boolean(data.participantAVerified),
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
      };

  const unreadCount = iAmA
    ? Number(data.unreadByA) || 0
    : Number(data.unreadByB) || 0;
  const lastMs = toMs(data.lastMessageAt) || toMs(data.updatedAt);
  const rawStatus = data.lastMessageStatus;
  const lastMessageStatus: MessageDeliveryStatus =
    rawStatus === 'read' || rawStatus === 'delivered' || rawStatus === 'sent'
      ? rawStatus
      : 'sent';

  return {
    id: docId,
    participant,
    participantAId: aId,
    participantBId: bId,
    lastMessage: typeof data.lastMessage === 'string' ? data.lastMessage : '',
    lastMessageTimestamp: formatInboxTime(lastMs),
    lastSenderId: typeof data.lastSenderId === 'string' ? data.lastSenderId : undefined,
    lastMessageId: typeof data.lastMessageId === 'string' ? data.lastMessageId : undefined,
    lastMessageStatus,
    lastMessageAtMs: lastMs,
    unreadCount: Math.max(0, unreadCount),
    messages: [],
  };
}

/**
 * Real-time inbox listener subscribing to every conversation where the current user
 * is either participantAId or participantBId (single-field equality queries, zero composite index needed).
 */
export function subscribeUserConversations(
  currentUserId: string,
  onUpdate: (conversations: Conversation[]) => void
): () => void {
  const cleanId = safeId(currentUserId);
  if (!cleanId) return () => {};

  const mapA = new Map<string, Conversation>();
  const mapB = new Map<string, Conversation>();

  const emitMerged = () => {
    const merged = new Map<string, Conversation>();
    mapA.forEach((c, id) => merged.set(id, c));
    mapB.forEach((c, id) => merged.set(id, c));
    const sorted = Array.from(merged.values()).sort(
      (x, y) => (y.lastMessageAtMs || 0) - (x.lastMessageAtMs || 0)
    );
    onUpdate(sorted);
  };

  const unsubA = onSnapshot(
    query(collection(db, 'conversations'), where('participantAId', '==', cleanId), limit(100)),
    (snap) => {
      mapA.clear();
      snap.forEach((docSnap) => {
        const parsed = parseConversationDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>,
          cleanId
        );
        if (parsed) mapA.set(parsed.id, parsed);
      });
      emitMerged();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
  );

  const unsubB = onSnapshot(
    query(collection(db, 'conversations'), where('participantBId', '==', cleanId), limit(100)),
    (snap) => {
      mapB.clear();
      snap.forEach((docSnap) => {
        const parsed = parseConversationDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>,
          cleanId
        );
        if (parsed) mapB.set(parsed.id, parsed);
      });
      emitMerged();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
  );

  return () => {
    unsubA();
    unsubB();
  };
}

/**
 * Real-time listener for messages inside the active conversation thread.
 */
export function subscribeThreadMessages(
  threadId: string,
  onUpdate: (messages: DirectMessage[]) => void,
  onError?: (message: string) => void
): () => void {
  if (!threadId) return () => {};
  const q = query(
    collection(db, 'conversations', threadId, 'messages'),
    where('conversationId', '==', threadId),
    limit(200)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: DirectMessage[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        const createdMs = toMs(data.createdAt);
        const seenMs = toMs(data.seenAt);
        const deliveredMs = toMs(data.deliveredAt);
        const rawStatus = data.status;
        const status: MessageDeliveryStatus =
          seenMs > 0 || rawStatus === 'read'
            ? 'read'
            : rawStatus === 'delivered'
            ? 'delivered'
            : 'sent';

        list.push({
          id: docSnap.id,
          conversationId: String(data.conversationId || threadId),
          senderId: String(data.senderId || ''),
          recipientId: typeof data.recipientId === 'string' ? data.recipientId : undefined,
          text: typeof data.text === 'string' ? data.text : '',
          mediaUrl: safeOptionalUrl(data.mediaUrl as string),
          timestamp: formatMessageClock(createdMs) || 'Now',
          isRead: status === 'read',
          status,
          deliveredAt: deliveredMs > 0 ? new Date(deliveredMs).toISOString() : null,
          seenAt: seenMs > 0 ? new Date(seenMs).toISOString() : null,
          createdAt: createdMs > 0 ? new Date(createdMs).toISOString() : undefined,
          createdAtMs: createdMs,
          reaction: typeof data.reaction === 'string' ? data.reaction : undefined,
        });
      });

      list.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
      onUpdate(list);
    },
    (err) => {
      const msg = err instanceof Error ? err.message : 'Unable to sync messages.';
      onError?.(msg);
      console.error('Messages listener failed:', msg);
    }
  );
}

export interface SendMessageResult {
  ok: boolean;
  threadId: string;
  messageId: string;
  error?: string;
}

/**
 * Persists a message AND updates conversation metadata atomically in Firestore
 * using a transaction so recipient receives it in real time with exact unread counts.
 * Never silently swallows failures.
 */
export async function sendRealtimeMessage(params: {
  sender: User;
  recipient: User;
  text: string;
  mediaUrl?: string;
  messageId?: string;
}): Promise<SendMessageResult> {
  const { sender, recipient } = params;
  const cleanText = (params.text || '').trim().slice(0, 2000);
  const safeMedia = safeOptionalUrl(params.mediaUrl);
  if (!cleanText && !safeMedia) {
    return { ok: false, threadId: '', messageId: '', error: 'Message cannot be empty.' };
  }

  const { threadId, partA, partB, aId, bId } = getSortedParticipants(sender, recipient);
  const senderId = safeId(sender.id);
  const recipientId = safeId(recipient.id);
  if (senderId === recipientId) {
    return { ok: false, threadId, messageId: '', error: 'Cannot message yourself.' };
  }

  const messageId =
    params.messageId ||
    `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const convRef = doc(db, 'conversations', threadId);
  const msgRef = doc(db, 'conversations', threadId, 'messages', messageId);

  const msgPayload: Record<string, unknown> = {
    id: messageId,
    conversationId: threadId,
    senderId,
    recipientId,
    text: cleanText,
    status: 'sent',
    seenAt: null,
    createdAt: serverTimestamp(),
  };
  if (safeMedia) {
    msgPayload.mediaUrl = safeMedia;
  }

  const previewText = (cleanText || 'Sent a photo').slice(0, 500);

  try {
    await runTransaction(db, async (tx) => {
      const existingConv = await tx.get(convRef);
      const prevData = existingConv.exists() ? existingConv.data() : null;
      const prevUnreadA = Number(prevData?.unreadByA) || 0;
      const prevUnreadB = Number(prevData?.unreadByB) || 0;

      const senderIsA = senderId === aId;
      const unreadByA = senderIsA ? 0 : prevUnreadA + 1;
      const unreadByB = senderIsA ? prevUnreadB + 1 : 0;

      tx.set(msgRef, msgPayload);
      tx.set(convRef, {
        threadId,
        participantAId: aId,
        participantBId: bId,
        participantAUsername: (partA.username || 'user').slice(0, 40),
        participantAName: (partA.name || partA.username || 'User').slice(0, 60),
        participantAAvatar: safeUrl(partA.avatar),
        participantAVerified: Boolean(partA.verified),
        participantBUsername: (partB.username || 'user').slice(0, 40),
        participantBName: (partB.name || partB.username || 'User').slice(0, 60),
        participantBAvatar: safeUrl(partB.avatar),
        participantBVerified: Boolean(partB.verified),
        lastMessage: previewText,
        lastSenderId: senderId,
        lastMessageId: messageId,
        lastMessageStatus: 'sent',
        lastMessageAt: serverTimestamp(),
        unreadByA,
        unreadByB,
        updatedAt: serverTimestamp(),
      });
    });

    return { ok: true, threadId, messageId };
  } catch (err) {
    const errorMsg =
      err instanceof Error ? err.message : 'Failed to deliver message. Check connection.';
    console.error('sendRealtimeMessage failed:', errorMsg);
    return { ok: false, threadId, messageId, error: errorMsg };
  }
}

/**
 * Marks the latest incoming message in an unopened inbox conversation as 'delivered'.
 */
export async function markConversationDelivered(
  conv: Conversation,
  currentUserId: string
): Promise<void> {
  const me = safeId(currentUserId);
  if (!conv.lastMessageId || !conv.lastSenderId || conv.lastSenderId === me) return;
  if (conv.lastMessageStatus !== 'sent') return;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'conversations', conv.id, 'messages', conv.lastMessageId), {
      status: 'delivered',
      deliveredAt: serverTimestamp(),
    });
    batch.update(doc(db, 'conversations', conv.id), {
      lastMessageStatus: 'delivered',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // Non-fatal; will retry on next snapshot or thread open
  }
}

/**
 * Marks all unread incoming messages in an open thread as 'read' with seenAt timestamp,
 * resets the current user's unread count to 0, and syncs lastMessageStatus='read'.
 */
export async function markThreadMessagesRead(
  conv: Conversation,
  currentUserId: string,
  messages: DirectMessage[]
): Promise<void> {
  const me = safeId(currentUserId);
  const unreadIncoming = messages.filter(
    (m) => m.senderId !== me && (m.status !== 'read' || !m.seenAt)
  );
  const needConvReset =
    conv.unreadCount > 0 ||
    (conv.lastSenderId !== me && conv.lastMessageStatus !== 'read');

  if (unreadIncoming.length === 0 && !needConvReset) return;

  try {
    const batch = writeBatch(db);
    unreadIncoming.slice(-50).forEach((m) => {
      batch.update(doc(db, 'conversations', conv.id, 'messages', m.id), {
        status: 'read',
        deliveredAt: serverTimestamp(),
        seenAt: serverTimestamp(),
      });
    });

    if (conv.participantAId && conv.participantBId) {
      const iAmA = conv.participantAId === me;
      const convPatch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (iAmA) convPatch.unreadByA = 0;
      else convPatch.unreadByB = 0;
      if (conv.lastSenderId && conv.lastSenderId !== me) {
        convPatch.lastMessageStatus = 'read';
      }
      batch.update(doc(db, 'conversations', conv.id), convPatch);
    }

    await batch.commit();
  } catch (err) {
    console.warn('markThreadMessagesRead skipped:', err instanceof Error ? err.message : String(err));
  }
}

/**
 * Persists emoji reaction toggle on a message in real time.
 */
export async function reactToRealtimeMessage(
  threadId: string,
  messageId: string,
  emoji: string
): Promise<void> {
  if (!threadId || !messageId) return;
  try {
    await updateDoc(doc(db, 'conversations', threadId, 'messages', messageId), {
      reaction: emoji.slice(0, 16),
    });
  } catch (err) {
    console.warn('Message reaction failed:', err instanceof Error ? err.message : String(err));
  }
}
