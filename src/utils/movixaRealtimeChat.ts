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
  ChatThemeData,
  Conversation,
  DirectMessage,
  DisappearingMode,
  GroupChatItem,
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

  const rawDisappearing = data.disappearingMode;
  const disappearingMode: DisappearingMode =
    rawDisappearing === '24h' ||
    rawDisappearing === '7d' ||
    rawDisappearing === 'after_read'
      ? rawDisappearing
      : 'off';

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
    themeId: typeof data.themeId === 'string' ? data.themeId : 'default',
    nicknameA: typeof data.nicknameA === 'string' ? data.nicknameA : undefined,
    nicknameB: typeof data.nicknameB === 'string' ? data.nicknameB : undefined,
    mutedByA: Boolean(data.mutedByA),
    mutedByB: Boolean(data.mutedByB),
    disappearingMode,
    readReceiptsEnabledA:
      typeof data.readReceiptsEnabledA === 'boolean' ? data.readReceiptsEnabledA : true,
    readReceiptsEnabledB:
      typeof data.readReceiptsEnabledB === 'boolean' ? data.readReceiptsEnabledB : true,
    restrictCallsA: Boolean(data.restrictCallsA),
    restrictCallsB: Boolean(data.restrictCallsB),
    chatLockedA: Boolean(data.chatLockedA),
    chatLockedB: Boolean(data.chatLockedB),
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
          isSystem: Boolean(data.isSystem),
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

      const nextConvPayload: Record<string, unknown> = {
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
      };
      // Preserve existing chat details metadata across new messages
      const preserveKeys = [
        'themeId',
        'nicknameA',
        'nicknameB',
        'mutedByA',
        'mutedByB',
        'disappearingMode',
        'readReceiptsEnabledA',
        'readReceiptsEnabledB',
        'restrictCallsA',
        'restrictCallsB',
        'chatLockedA',
        'chatLockedB',
      ];
      preserveKeys.forEach((k) => {
        if (prevData && prevData[k] !== undefined) {
          nextConvPayload[k] = prevData[k];
        }
      });

      tx.set(msgRef, msgPayload);
      tx.set(convRef, nextConvPayload);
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
  const myFlags = getMyChatFlags(conv, me);
  // Respect Chat Controls -> Read receipts toggle
  if (!myFlags.readReceiptsEnabled) {
    if (conv.unreadCount > 0 && conv.participantAId && conv.participantBId) {
      const iAmA = conv.participantAId === me;
      try {
        await updateDoc(doc(db, 'conversations', conv.id), {
          [iAmA ? 'unreadByA' : 'unreadByB']: 0,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore non-fatal unread reset error
      }
    }
    return;
  }

  const unreadIncoming = messages.filter(
    (m) => !m.isSystem && m.senderId !== me && (m.status !== 'read' || !m.seenAt)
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

export interface ChatThemePreset {
  id: string;
  label: string;
  bgClass: string;
  previewGradient: string;
  bubbleGradient: string;
}

export const PRESET_CHAT_THEMES: ChatThemePreset[] = [
  {
    id: 'default',
    label: 'Movixa Dark',
    bgClass: 'bg-zinc-950',
    previewGradient: 'linear-gradient(135deg, #09090b 0%, #18181b 100%)',
    bubbleGradient: 'from-pink-600 to-purple-600',
  },
  {
    id: 'ocean',
    label: 'Oceanic',
    bgClass: 'bg-gradient-to-b from-slate-950 via-sky-950 to-cyan-950',
    previewGradient: 'linear-gradient(135deg, #0284c7 0%, #06b6d4 100%)',
    bubbleGradient: 'from-sky-500 to-cyan-600',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    bgClass: 'bg-gradient-to-b from-[#1f0a12] via-[#2b1019] to-[#1a0f0a]',
    previewGradient: 'linear-gradient(135deg, #f97316 0%, #ec4899 100%)',
    bubbleGradient: 'from-orange-500 to-pink-600',
  },
  {
    id: 'forest',
    label: 'Emerald',
    bgClass: 'bg-gradient-to-b from-[#04140e] via-[#071e16] to-zinc-950',
    previewGradient: 'linear-gradient(135deg, #10b981 0%, #047857 100%)',
    bubbleGradient: 'from-emerald-500 to-teal-600',
  },
  {
    id: 'rose',
    label: 'Velvet Rose',
    bgClass: 'bg-gradient-to-b from-[#1f0918] via-[#250c1f] to-zinc-950',
    previewGradient: 'linear-gradient(135deg, #f43f5e 0%, #a855f7 100%)',
    bubbleGradient: 'from-rose-500 to-fuchsia-600',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    bgClass: 'bg-gradient-to-b from-[#07081a] via-[#0f1030] to-black',
    previewGradient: 'linear-gradient(135deg, #6366f1 0%, #3b82f6 100%)',
    bubbleGradient: 'from-indigo-500 to-blue-600',
  },
];

export function getThemePreset(themeId?: string): ChatThemePreset {
  return PRESET_CHAT_THEMES.find((t) => t.id === themeId) || PRESET_CHAT_THEMES[0];
}

export function getMyChatFlags(conv: Conversation | undefined, currentUserId: string) {
  const me = safeId(currentUserId);
  const iAmA = conv?.participantAId ? conv.participantAId === me : true;
  return {
    iAmA,
    isMuted: Boolean(iAmA ? conv?.mutedByA : conv?.mutedByB),
    readReceiptsEnabled: iAmA
      ? conv?.readReceiptsEnabledA !== false
      : conv?.readReceiptsEnabledB !== false,
    restrictCalls: Boolean(iAmA ? conv?.restrictCallsA : conv?.restrictCallsB),
    chatLocked: Boolean(iAmA ? conv?.chatLockedA : conv?.chatLockedB),
    peerNickname: (iAmA ? conv?.nicknameB : conv?.nicknameA) || '',
    myNickname: (iAmA ? conv?.nicknameA : conv?.nicknameB) || '',
  };
}

export function getConversationDisplayName(conv: Conversation, currentUserId: string): string {
  const flags = getMyChatFlags(conv, currentUserId);
  return flags.peerNickname.trim() || conv.participant.name || conv.participant.username;
}

export function isDisappearingMessageExpired(
  msg: DirectMessage,
  mode: DisappearingMode | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!mode || mode === 'off' || msg.isSystem) return false;
  const createdMs = msg.createdAtMs || 0;
  if (mode === '24h' && createdMs > 0) {
    return nowMs - createdMs >= 24 * 60 * 60 * 1000;
  }
  if (mode === '7d' && createdMs > 0) {
    return nowMs - createdMs >= 7 * 24 * 60 * 60 * 1000;
  }
  if (mode === 'after_read') {
    return Boolean(msg.seenAt) && nowMs - (Date.parse(msg.seenAt || '') || nowMs) >= 60_000;
  }
  return false;
}

/**
 * Compresses a device-selected photo into a compact JPEG data URL (< 160 KB)
 * suitable for storing inside Firestore chatThemes/{threadId}.
 */
export async function compressThemeImageFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });

    const attempts = [
      { maxDim: 720, quality: 0.65 },
      { maxDim: 560, quality: 0.55 },
      { maxDim: 420, quality: 0.45 },
    ];

    for (const attempt of attempts) {
      const scale = Math.min(1, attempt.maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Image processing is not supported on this device.');
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
      if (dataUrl.length <= 185_000) {
        return dataUrl;
      }
    }

    throw new Error('Image is too large even after compression. Please pick a smaller photo.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function subscribeChatTheme(
  threadId: string,
  onUpdate: (theme: ChatThemeData | null) => void
): () => void {
  if (!threadId) return () => {};
  return onSnapshot(
    doc(db, 'chatThemes', threadId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const data = snap.data();
      onUpdate({
        threadId: snap.id,
        themeId: typeof data.themeId === 'string' ? data.themeId : 'default',
        themeImageData: typeof data.themeImageData === 'string' ? data.themeImageData : null,
        updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
      });
    },
    (err) => {
      console.warn('Chat theme listener skipped:', err instanceof Error ? err.message : String(err));
    }
  );
}

/**
 * Updates conversation details fields (nickname, mute, disappearing messages, read receipts,
 * call restrictions, lock) atomically in Firestore and posts a real system message when requested.
 */
export async function updateConversationSettings(params: {
  sender: User;
  recipient: User;
  patch: Partial<{
    themeId: string;
    nicknameA: string;
    nicknameB: string;
    mutedByA: boolean;
    mutedByB: boolean;
    disappearingMode: DisappearingMode;
    readReceiptsEnabledA: boolean;
    readReceiptsEnabledB: boolean;
    restrictCallsA: boolean;
    restrictCallsB: boolean;
    chatLockedA: boolean;
    chatLockedB: boolean;
  }>;
  systemMessageText?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const { sender, recipient, patch, systemMessageText } = params;
  const { threadId, partA, partB, aId, bId } = getSortedParticipants(sender, recipient);
  const senderId = safeId(sender.id);
  const recipientId = safeId(recipient.id);

  const convRef = doc(db, 'conversations', threadId);
  const sysMsgId = systemMessageText
    ? `sys_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    : null;

  try {
    await runTransaction(db, async (tx) => {
      const existing = await tx.get(convRef);
      const prevData = existing.exists() ? existing.data() : null;

      const basePayload: Record<string, unknown> = {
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
        lastMessage:
          systemMessageText?.slice(0, 500) ||
          (typeof prevData?.lastMessage === 'string' ? prevData.lastMessage : ''),
        lastSenderId:
          systemMessageText ? senderId : (prevData?.lastSenderId as string) || senderId,
        lastMessageId: sysMsgId || (prevData?.lastMessageId as string) || `init_${Date.now()}`,
        lastMessageStatus:
          (prevData?.lastMessageStatus as string) || 'sent',
        lastMessageAt: prevData?.lastMessageAt || serverTimestamp(),
        unreadByA: Number(prevData?.unreadByA) || 0,
        unreadByB: Number(prevData?.unreadByB) || 0,
        updatedAt: serverTimestamp(),
      };

      const preserveKeys = [
        'themeId',
        'nicknameA',
        'nicknameB',
        'mutedByA',
        'mutedByB',
        'disappearingMode',
        'readReceiptsEnabledA',
        'readReceiptsEnabledB',
        'restrictCallsA',
        'restrictCallsB',
        'chatLockedA',
        'chatLockedB',
      ];
      preserveKeys.forEach((k) => {
        if (prevData && prevData[k] !== undefined) {
          basePayload[k] = prevData[k];
        }
      });

      Object.entries(patch).forEach(([key, val]) => {
        if (val !== undefined) {
          basePayload[key] = val;
        }
      });

      if (sysMsgId && systemMessageText) {
        basePayload.lastMessageAt = serverTimestamp();
        tx.set(doc(db, 'conversations', threadId, 'messages', sysMsgId), {
          id: sysMsgId,
          conversationId: threadId,
          senderId,
          recipientId,
          text: systemMessageText.slice(0, 2000),
          status: 'sent',
          isSystem: true,
          seenAt: null,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(convRef, basePayload);
    });
    return { ok: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Unable to save chat setting.';
    console.error('updateConversationSettings failed:', error);
    return { ok: false, error };
  }
}

/**
 * Persists a preset or custom uploaded photo chat theme to Firestore
 * and posts a real system message inside the thread.
 */
export async function saveChatThemeAndPostUpdate(params: {
  sender: User;
  recipient: User;
  themeId: string;
  themeLabel: string;
  themeImageData?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const { sender, recipient, themeId, themeLabel, themeImageData } = params;
  const { threadId } = getSortedParticipants(sender, recipient);
  const actorId = safeId(sender.id);

  try {
    await setDoc(doc(db, 'chatThemes', threadId), {
      threadId,
      themeId: themeId.slice(0, 40),
      themeImageData: themeImageData ?? null,
      updatedBy: actorId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Unable to save chat theme.';
    return { ok: false, error };
  }

  return updateConversationSettings({
    sender,
    recipient,
    patch: { themeId: themeId.slice(0, 40) },
    systemMessageText: `${sender.name || sender.username} changed the chat theme to ${themeLabel}.`,
  });
}

/**
 * Persists a real group chat document in Firestore.
 */
export async function createRealGroupChat(params: {
  creator: User;
  name: string;
  memberIds: string[];
}): Promise<{ ok: boolean; group?: GroupChatItem; error?: string }> {
  const cleanName = params.name.trim().slice(0, 60);
  if (!cleanName) return { ok: false, error: 'Please enter a group name.' };
  const creatorId = safeId(params.creator.id);
  const uniqueMembers = Array.from(new Set([creatorId, ...params.memberIds.map(safeId)])).slice(
    0,
    50
  );
  if (uniqueMembers.length < 2) {
    return { ok: false, error: 'Select at least one other Movixa account.' };
  }

  const groupId = `grp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'groupChats', groupId), {
      id: groupId,
      name: cleanName,
      creatorId,
      memberIds: uniqueMembers,
      createdAt: serverTimestamp(),
    });
    return {
      ok: true,
      group: {
        id: groupId,
        name: cleanName,
        creatorId,
        memberIds: uniqueMembers,
        createdAtMs: Date.now(),
      },
    };
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Unable to create group chat.';
    return { ok: false, error };
  }
}

export function subscribeUserGroupChats(
  userId: string,
  onUpdate: (groups: GroupChatItem[]) => void
): () => void {
  const me = safeId(userId);
  if (!me) return () => {};
  return onSnapshot(
    query(collection(db, 'groupChats'), limit(50)),
    (snap) => {
      const list: GroupChatItem[] = [];
      snap.forEach((d) => {
        const data = d.data();
        const members = Array.isArray(data.memberIds) ? data.memberIds : [];
        if (members.includes(me)) {
          list.push({
            id: d.id,
            name: String(data.name || 'Group Chat'),
            creatorId: String(data.creatorId || ''),
            memberIds: members.map(String),
            createdAtMs: toMs(data.createdAt),
          });
        }
      });
      list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onUpdate(list);
    },
    (err) => {
      console.warn('groupChats listener skipped:', err instanceof Error ? err.message : String(err));
    }
  );
}
