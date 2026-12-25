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
  Comment,
  FollowRequestRecord,
  NotificationItem,
  Post,
  Reel,
  TodayVibeStory,
  User,
} from '../types';
import { formatPostTimestamp } from './postTimestamp';

export interface FollowEdge {
  id: string;
  followerId: string;
  followingId: string;
}

export interface LikeEdge {
  id: string;
  itemId: string;
  itemType: 'post' | 'reel' | 'story' | 'comment';
  userId: string;
  ownerId: string;
}

export interface ViewEdge {
  id: string;
  itemId: string;
  itemType: 'reel' | 'post' | 'story';
  viewerAccountId: string;
}

export interface StoredComment extends Comment {
  itemId: string;
  itemType: 'post' | 'reel';
  authorId: string;
  ownerId: string;
  parentCommentId?: string;
  replyToUsername?: string;
  createdAtMs: number;
}

export interface ShareEvent {
  id: string;
  itemId: string;
  itemType: 'post' | 'reel';
  senderId: string;
  channel: 'dm' | 'copy_link';
}

export interface BlockEdge {
  id: string;
  blockerId: string;
  blockedId: string;
}

export interface EngagementSnapshot {
  follows: FollowEdge[];
  followRequests: FollowRequestRecord[];
  blocks: BlockEdge[];
  likes: LikeEdge[];
  views: ViewEdge[];
  comments: StoredComment[];
  shares: ShareEvent[];
  notifications: NotificationItem[];
}

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80';

function safeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 75) || 'id';
}

function safeUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (trimmed.length > 500) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return undefined;
}

function formatRelativeTime(ts: unknown): string {
  if (!ts) return 'Just now';
  let ms = 0;
  if (ts instanceof Timestamp) {
    ms = ts.toMillis();
  } else if (typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    ms = (ts as { toMillis: () => number }).toMillis();
  } else if (typeof ts === 'number') {
    ms = ts;
  } else if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    ms = Number.isFinite(parsed) ? parsed : 0;
  }
  if (!ms) return 'Just now';
  return formatPostTimestamp(new Date(ms).toISOString());
}

function toTimestampMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'object' && ts !== null && typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function makeFollowPairId(followerId: string, followingId: string): string {
  return `${safeId(followerId)}__${safeId(followingId)}`;
}

export function makeViewPairId(itemId: string, viewerAccountId: string): string {
  return `${safeId(itemId)}__${safeId(viewerAccountId)}`;
}

export function makeLikePairId(itemId: string, userId: string): string {
  return `${safeId(itemId)}__${safeId(userId)}`;
}

const EXCLUDED_NOTIFICATION_PATTERNS = [
  'weekly recap',
  'draft reminder',
  'finish your draft',
  'trending audio',
  'poll result',
  'poll ended',
  'you started following you',
  'suggested for you',
];

/**
 * Strict allowlist & self-exclusion filter for Movixa Activity Notifications.
 * Only permits: Follow, Follow Requests, Story Likes, Comments, Replies, and Comment Likes.
 */
export function isAllowedNotification(
  notif: NotificationItem,
  currentUserId?: string,
  currentUsername?: string
): boolean {
  if (!notif || !notif.user?.id || !notif.user?.username) return false;
  const actorId = notif.user.id.trim();
  const actorUsername = notif.user.username.trim().toLowerCase();
  if (!actorId || !actorUsername) return false;

  // Never allow self or inverted notifications (e.g. "you started following you")
  if (currentUserId && actorId === currentUserId) return false;
  if (currentUsername && actorUsername === currentUsername.trim().toLowerCase()) return false;
  if (notif.recipientId && notif.recipientId === actorId) return false;

  const textBlob = `${notif.content || ''} ${notif.commentPreview || ''}`.toLowerCase();
  if (EXCLUDED_NOTIFICATION_PATTERNS.some((p) => textBlob.includes(p))) {
    return false;
  }

  if (
    notif.type === 'follow' ||
    notif.type === 'follow_request' ||
    notif.type === 'story_like' ||
    notif.type === 'comment' ||
    notif.type === 'reply' ||
    notif.type === 'comment_like'
  ) {
    return true;
  }
  if (notif.type === 'like' && notif.itemType === 'story') {
    return true;
  }
  return false;
}

/**
 * Subscribe to real database-backed social graph, views, likes, comments, shares, and
 * notifications for the active account. All counts in the UI are derived strictly from
 * these records (never from hardcoded numbers or local timers).
 */
export function subscribeEngagement(
  currentUserId: string,
  onChange: (partial: Partial<EngagementSnapshot>) => void
): () => void {
  const unsubs: Array<() => void> = [];

  unsubs.push(
    onSnapshot(
      query(collection(db, 'follows'), limit(500)),
      (snap) => {
        const follows: FollowEdge[] = [];
        snap.forEach((d) => {
          const data = d.data();
          if (typeof data.followerId === 'string' && typeof data.followingId === 'string') {
            follows.push({
              id: d.id,
              followerId: data.followerId,
              followingId: data.followingId,
            });
          }
        });
        onChange({ follows });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'follows')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'followRequests'), limit(200)),
      (snap) => {
        const followRequests: FollowRequestRecord[] = [];
        snap.forEach((d) => {
          const data = d.data();
          if (typeof data.requesterId === 'string' && typeof data.targetId === 'string') {
            followRequests.push({
              id: d.id,
              requesterId: data.requesterId,
              requesterUsername:
                typeof data.requesterUsername === 'string' ? data.requesterUsername : 'user',
              requesterName:
                typeof data.requesterName === 'string' ? data.requesterName : 'User',
              requesterAvatar: safeUrl(data.requesterAvatar) || DEFAULT_AVATAR,
              requesterVerified: Boolean(data.requesterVerified),
              targetId: data.targetId,
              status: 'pending',
              createdAtMs: toTimestampMs(data.createdAt),
            });
          }
        });
        onChange({ followRequests });
      },
      (err) => {
        console.warn('followRequests listener skipped:', err instanceof Error ? err.message : String(err));
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'blocks'), limit(200)),
      (snap) => {
        const blocks: BlockEdge[] = [];
        snap.forEach((d) => {
          const data = d.data();
          if (typeof data.blockerId === 'string' && typeof data.blockedId === 'string') {
            blocks.push({
              id: d.id,
              blockerId: data.blockerId,
              blockedId: data.blockedId,
            });
          }
        });
        onChange({ blocks });
      },
      (err) => {
        console.warn('blocks listener skipped:', err instanceof Error ? err.message : String(err));
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'likes'), limit(500)),
      (snap) => {
        const likes: LikeEdge[] = [];
        snap.forEach((d) => {
          const data = d.data();
          if (typeof data.itemId === 'string' && typeof data.userId === 'string') {
            likes.push({
              id: d.id,
              itemId: data.itemId,
              itemType:
                data.itemType === 'reel' ||
                data.itemType === 'story' ||
                data.itemType === 'comment'
                  ? data.itemType
                  : 'post',
              userId: data.userId,
              ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
            });
          }
        });
        onChange({ likes });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'likes')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'views'), limit(500)),
      (snap) => {
        const views: ViewEdge[] = [];
        snap.forEach((d) => {
          const data = d.data();
          if (typeof data.itemId === 'string' && typeof data.viewerAccountId === 'string') {
            views.push({
              id: d.id,
              itemId: data.itemId,
              itemType:
                data.itemType === 'post' || data.itemType === 'story' ? data.itemType : 'reel',
              viewerAccountId: data.viewerAccountId,
            });
          }
        });
        onChange({ views });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'views')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'comments'), limit(500)),
      (snap) => {
        const comments: StoredComment[] = [];
        snap.forEach((d) => {
          const data = d.data();
          if (typeof data.itemId === 'string' && typeof data.text === 'string' && data.text.trim()) {
            comments.push({
              id: d.id,
              itemId: data.itemId,
              itemType: data.itemType === 'reel' ? 'reel' : 'post',
              authorId: typeof data.authorId === 'string' ? data.authorId : '',
              ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
              username: typeof data.authorUsername === 'string' ? data.authorUsername : 'user',
              userAvatar: safeUrl(data.authorAvatar) || DEFAULT_AVATAR,
              verified: Boolean(data.verified),
              text: data.text,
              timestamp: formatRelativeTime(data.createdAt),
              likesCount: 0,
              isLiked: false,
              parentCommentId:
                typeof data.parentCommentId === 'string' && data.parentCommentId.trim()
                  ? data.parentCommentId
                  : undefined,
              replyToUsername:
                typeof data.replyToUsername === 'string' && data.replyToUsername.trim()
                  ? data.replyToUsername
                  : undefined,
              createdAtMs: toTimestampMs(data.createdAt),
            });
          }
        });
        comments.sort((a, b) => b.createdAtMs - a.createdAtMs);
        onChange({ comments });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'comments')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'shares'), limit(500)),
      (snap) => {
        const shares: ShareEvent[] = [];
        snap.forEach((d) => {
          const data = d.data();
          if (typeof data.itemId === 'string' && typeof data.senderId === 'string') {
            shares.push({
              id: d.id,
              itemId: data.itemId,
              itemType: data.itemType === 'reel' ? 'reel' : 'post',
              senderId: data.senderId,
              channel: data.channel === 'copy_link' ? 'copy_link' : 'dm',
            });
          }
        });
        onChange({ shares });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'shares')
    )
  );

  unsubs.push(
    onSnapshot(
      query(
        collection(db, 'notifications'),
        where('recipientId', '==', safeId(currentUserId)),
        limit(100)
      ),
      (snap) => {
        const list: NotificationItem[] = [];
        const cleanCurrentId = safeId(currentUserId);
        snap.forEach((d) => {
          const data = d.data();
          const rawType = String(data.type || '');
          const rawItemType =
            data.itemType === 'reel' || data.itemType === 'post' || data.itemType === 'story'
              ? data.itemType
              : undefined;

          // Normalize legacy story likes; strictly ignore unsupported types
          let type: NotificationItem['type'] | null = null;
          if (rawType === 'follow') type = 'follow';
          else if (rawType === 'follow_request') type = 'follow_request';
          else if (rawType === 'story_like' || (rawType === 'like' && rawItemType === 'story')) {
            type = 'story_like';
          } else if (rawType === 'comment') type = 'comment';
          else if (rawType === 'reply') type = 'reply';
          else if (rawType === 'comment_like') type = 'comment_like';

          if (!type) return;

          const actorId = typeof data.actorId === 'string' ? data.actorId : '';
          const actorUsername =
            typeof data.actorUsername === 'string' ? data.actorUsername : '';
          if (!actorId || !actorUsername || actorId === cleanCurrentId) return;

          const actorName = typeof data.actorName === 'string' ? data.actorName : actorUsername;
          const actorAvatar = safeUrl(data.actorAvatar) || DEFAULT_AVATAR;
          const commentPreview =
            typeof data.commentPreview === 'string' ? data.commentPreview : undefined;
          const content =
            type === 'follow_request'
              ? 'requested to follow you.'
              : type === 'follow'
              ? 'started following you.'
              : type === 'story_like'
              ? 'liked your story.'
              : type === 'comment_like'
              ? `liked your comment: ${commentPreview || ''}`.trim()
              : type === 'reply'
              ? `replied to your comment: ${commentPreview || ''}`.trim()
              : `commented: ${commentPreview || ''}`.trim();

          const createdAtMs = toTimestampMs(data.createdAt);
          const item: NotificationItem = {
            id: d.id,
            type,
            recipientId: typeof data.recipientId === 'string' ? data.recipientId : cleanCurrentId,
            user: {
              id: actorId,
              username: actorUsername,
              name: actorName,
              avatar: actorAvatar,
              bio: '',
              verified: Boolean(data.actorVerified),
              followersCount: 0,
              followingCount: 0,
              postsCount: 0,
            },
            content,
            commentPreview,
            commentId: typeof data.commentId === 'string' ? data.commentId : undefined,
            parentCommentId:
              typeof data.parentCommentId === 'string' ? data.parentCommentId : undefined,
            itemId: typeof data.itemId === 'string' ? data.itemId : undefined,
            itemType: type === 'story_like' ? 'story' : rawItemType,
            timestamp: formatRelativeTime(data.createdAt),
            createdAtMs,
            targetMediaUrl: safeUrl(data.targetMediaUrl),
            read: Boolean(data.read),
          };

          if (isAllowedNotification(item, cleanCurrentId)) {
            list.push(item);
          }
        });
        list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        onChange({ notifications: list });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    )
  );

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

/**
 * Atomic, deduplicated follow / unfollow. Enforces unique (followerId, followingId)
 * and prevents self-follows. Also creates/removes the real follow notification.
 */
export async function toggleFollowRelation(
  follower: User,
  targetUserId: string
): Promise<{ isFollowing: boolean }> {
  const followerId = safeId(follower.id);
  const followingId = safeId(targetUserId);
  if (!followerId || !followingId || followerId === followingId) {
    return { isFollowing: false };
  }

  const pairId = makeFollowPairId(followerId, followingId);
  const followRef = doc(db, 'follows', pairId);
  const notifRef = doc(db, 'notifications', `follow__${pairId}`);

  try {
    return await runTransaction(db, async (tx) => {
      const existingFollow = await tx.get(followRef);
      if (existingFollow.exists()) {
        tx.delete(followRef);
        tx.delete(notifRef);
        return { isFollowing: false };
      }

      tx.set(followRef, {
        followerId,
        followingId,
        createdAt: serverTimestamp(),
      });

      const avatar = safeUrl(follower.avatar) || DEFAULT_AVATAR;
      tx.set(notifRef, {
        recipientId: followingId,
        actorId: followerId,
        actorUsername: follower.username.slice(0, 40),
        actorName: (follower.name || follower.username).slice(0, 60),
        actorAvatar: avatar,
        actorVerified: Boolean(follower.verified),
        type: 'follow',
        read: false,
        createdAt: serverTimestamp(),
      });
      return { isFollowing: true };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `follows/${pairId}`);
  }
}

/**
 * Atomic single-tap follow / request / cancel / unfollow respecting private accounts.
 * - If already following -> unfollows atomically.
 * - If target is private & not following -> toggles pending follow request + notification.
 * - Otherwise -> follows directly and creates follow notification.
 */
export async function toggleFollowOrRequest(
  follower: User,
  targetUser: Pick<User, 'id' | 'isPrivate'>
): Promise<'following' | 'unfollowed' | 'requested' | 'cancelled'> {
  const followerId = safeId(follower.id);
  const targetId = safeId(targetUser.id);
  if (!followerId || !targetId || followerId === targetId) {
    return 'unfollowed';
  }

  const pairId = makeFollowPairId(followerId, targetId);
  const followRef = doc(db, 'follows', pairId);
  const reqRef = doc(db, 'followRequests', pairId);
  const followNotifRef = doc(db, 'notifications', `follow__${pairId}`);
  const reqNotifRef = doc(db, 'notifications', `follow_req__${pairId}`);
  const avatar = safeUrl(follower.avatar) || DEFAULT_AVATAR;

  try {
    return await runTransaction(db, async (tx) => {
      const existingFollow = await tx.get(followRef);
      if (existingFollow.exists()) {
        tx.delete(followRef);
        tx.delete(followNotifRef);
        return 'unfollowed';
      }

      if (targetUser.isPrivate) {
        const existingReq = await tx.get(reqRef);
        if (existingReq.exists()) {
          tx.delete(reqRef);
          tx.delete(reqNotifRef);
          return 'cancelled';
        }
        tx.set(reqRef, {
          requesterId: followerId,
          requesterUsername: follower.username.slice(0, 40),
          requesterName: (follower.name || follower.username).slice(0, 60),
          requesterAvatar: avatar,
          requesterVerified: Boolean(follower.verified),
          targetId,
          status: 'pending',
          createdAt: serverTimestamp(),
        });
        tx.set(reqNotifRef, {
          recipientId: targetId,
          actorId: followerId,
          actorUsername: follower.username.slice(0, 40),
          actorName: (follower.name || follower.username).slice(0, 60),
          actorAvatar: avatar,
          actorVerified: Boolean(follower.verified),
          type: 'follow_request',
          read: false,
          createdAt: serverTimestamp(),
        });
        return 'requested';
      }

      tx.set(followRef, {
        followerId,
        followingId: targetId,
        createdAt: serverTimestamp(),
      });
      tx.delete(reqRef);
      tx.delete(reqNotifRef);
      tx.set(followNotifRef, {
        recipientId: targetId,
        actorId: followerId,
        actorUsername: follower.username.slice(0, 40),
        actorName: (follower.name || follower.username).slice(0, 60),
        actorAvatar: avatar,
        actorVerified: Boolean(follower.verified),
        type: 'follow',
        read: false,
        createdAt: serverTimestamp(),
      });
      return 'following';
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `follows/${pairId}`);
  }
}

/**
 * Atomic idempotent accept of a pending follow request on FIRST tap.
 * Deletes request + request notification, creates real follow edge + follow notification.
 */
export async function acceptFollowRequest(
  requester: Pick<User, 'id' | 'username' | 'name' | 'avatar' | 'verified'>,
  targetUserId: string
): Promise<void> {
  const requesterId = safeId(requester.id);
  const targetId = safeId(targetUserId);
  if (!requesterId || !targetId || requesterId === targetId) return;

  const pairId = makeFollowPairId(requesterId, targetId);
  const followRef = doc(db, 'follows', pairId);
  const reqRef = doc(db, 'followRequests', pairId);
  const reqNotifRef = doc(db, 'notifications', `follow_req__${pairId}`);
  const followNotifRef = doc(db, 'notifications', `follow__${pairId}`);
  const avatar = safeUrl(requester.avatar) || DEFAULT_AVATAR;

  try {
    await runTransaction(db, async (tx) => {
      const existingFollow = await tx.get(followRef);
      tx.delete(reqRef);
      tx.delete(reqNotifRef);
      if (!existingFollow.exists()) {
        tx.set(followRef, {
          followerId: requesterId,
          followingId: targetId,
          createdAt: serverTimestamp(),
        });
      }
      tx.set(followNotifRef, {
        recipientId: targetId,
        actorId: requesterId,
        actorUsername: (requester.username || 'user').slice(0, 40),
        actorName: (requester.name || requester.username || 'User').slice(0, 60),
        actorAvatar: avatar,
        actorVerified: Boolean(requester.verified),
        type: 'follow',
        read: true,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `followRequests/${pairId}`);
  }
}

/**
 * Atomic decline/delete of a pending follow request.
 */
export async function declineFollowRequest(
  requesterIdRaw: string,
  targetUserIdRaw: string
): Promise<void> {
  const requesterId = safeId(requesterIdRaw);
  const targetId = safeId(targetUserIdRaw);
  if (!requesterId || !targetId) return;
  const pairId = makeFollowPairId(requesterId, targetId);
  const batch = writeBatch(db);
  batch.delete(doc(db, 'followRequests', pairId));
  batch.delete(doc(db, 'notifications', `follow_req__${pairId}`));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `followRequests/${pairId}`);
  }
}

/**
 * Removes a follower edge atomically.
 */
export async function removeFollowerRelation(
  ownerIdRaw: string,
  followerIdRaw: string
): Promise<void> {
  const ownerId = safeId(ownerIdRaw);
  const followerId = safeId(followerIdRaw);
  if (!ownerId || !followerId) return;
  const pairId = makeFollowPairId(followerId, ownerId);
  const batch = writeBatch(db);
  batch.delete(doc(db, 'follows', pairId));
  batch.delete(doc(db, 'notifications', `follow__${pairId}`));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `follows/${pairId}`);
  }
}

/**
 * Atomic toggle block relationship between two users.
 */
export async function toggleBlockUser(
  blockerIdRaw: string,
  blockedIdRaw: string
): Promise<boolean> {
  const blockerId = safeId(blockerIdRaw);
  const blockedId = safeId(blockedIdRaw);
  if (!blockerId || !blockedId || blockerId === blockedId) return false;
  const pairId = `${blockerId}__${blockedId}`;
  const blockRef = doc(db, 'blocks', pairId);

  try {
    return await runTransaction(db, async (tx) => {
      const existing = await tx.get(blockRef);
      if (existing.exists()) {
        tx.delete(blockRef);
        return false;
      }
      tx.set(blockRef, {
        blockerId,
        blockedId,
        createdAt: serverTimestamp(),
      });
      return true;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `blocks/${pairId}`);
  }
}

/**
 * Write-once unique view registration keyed by (itemId, viewerAccountId).
 * Repeat watches, loops, replays, or refreshes by the same account are strict no-ops.
 */
export async function recordUniqueView(
  viewerAccountId: string,
  itemId: string,
  itemType: 'reel' | 'post' | 'story'
): Promise<boolean> {
  const cleanViewer = safeId(viewerAccountId);
  const cleanItem = safeId(itemId);
  if (!cleanViewer || !cleanItem) return false;

  const pairId = makeViewPairId(cleanItem, cleanViewer);
  const viewRef = doc(db, 'views', pairId);

  try {
    return await runTransaction(db, async (tx) => {
      const existingView = await tx.get(viewRef);
      if (existingView.exists()) {
        return false;
      }
      tx.set(viewRef, {
        itemId: cleanItem,
        itemType,
        viewerAccountId: cleanViewer,
        createdAt: serverTimestamp(),
      });
      return true;
    });
  } catch (err) {
    // Gracefully ignore duplicate create races
    const message = err instanceof Error ? err.message.toLowerCase() : '';
    if (message.includes('already exists') || message.includes('permission')) {
      return false;
    }
    handleFirestoreError(err, OperationType.CREATE, `views/${pairId}`);
  }
}

const inFlightLikePairIds = new Set<string>();

/**
 * Atomic toggle like keyed by (itemId, userId).
 * Re-tapping removes the like and removes its corresponding notification (for stories only).
 * Concurrent duplicate calls for the same pairId are ignored so double-taps never collide.
 */
export async function toggleLikeRelation(
  actor: User,
  item: Post | Reel | TodayVibeStory,
  itemType: 'post' | 'reel' | 'story'
): Promise<{ isLiked: boolean }> {
  const userId = safeId(actor.id);
  const itemId = safeId(item.id);
  const ownerRaw =
    item.userId || (item as Partial<Post & Reel>).authorId || userId;
  const ownerId = safeId(ownerRaw);
  const pairId = makeLikePairId(itemId, userId);

  if (inFlightLikePairIds.has(pairId)) {
    return { isLiked: true };
  }
  inFlightLikePairIds.add(pairId);

  const likeRef = doc(db, 'likes', pairId);
  const notifRef = doc(db, 'notifications', `like__${pairId}`);
  const mediaUrl =
    itemType === 'reel'
      ? safeUrl((item as Reel).posterUrl)
      : itemType === 'story'
      ? safeUrl((item as TodayVibeStory).mediaUrl)
      : safeUrl((item as Post).images[0]);

  try {
    return await runTransaction(db, async (tx) => {
      const existingLike = await tx.get(likeRef);
      if (existingLike.exists()) {
        tx.delete(likeRef);
        // Only story likes create like__${pairId} notifications
        if (itemType === 'story' && ownerId && ownerId !== userId) {
          tx.delete(notifRef);
        }
        return { isLiked: false };
      }

      tx.set(likeRef, {
        itemId,
        itemType,
        userId,
        ownerId: ownerId || userId,
        createdAt: serverTimestamp(),
      });

      // Only story likes emit activity notifications under Movixa's strict notification allowlist
      if (itemType === 'story' && ownerId && ownerId !== userId) {
        const notifPayload: Record<string, unknown> = {
          recipientId: ownerId,
          actorId: userId,
          actorUsername: actor.username.slice(0, 40),
          actorName: (actor.name || actor.username).slice(0, 60),
          actorAvatar: safeUrl(actor.avatar) || DEFAULT_AVATAR,
          actorVerified: Boolean(actor.verified),
          type: 'story_like',
          itemId,
          itemType: 'story',
          read: false,
          createdAt: serverTimestamp(),
        };
        if (mediaUrl) {
          notifPayload.targetMediaUrl = mediaUrl;
        }
        tx.set(notifRef, notifPayload);
      }

      return { isLiked: true };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `likes/${pairId}`);
  } finally {
    inFlightLikePairIds.delete(pairId);
  }
}

/**
 * Atomic toggle like on an individual comment.
 * Creates/removes a 'comment_like' notification for the comment author with exact commentId & preview.
 */
export async function toggleCommentLikeRelation(
  actor: User,
  comment: { id: string; itemId: string; authorId?: string; text: string },
  itemType: 'post' | 'reel',
  targetMediaUrl?: string
): Promise<{ isLiked: boolean }> {
  const userId = safeId(actor.id);
  const commentId = safeId(comment.id);
  const ownerId = safeId(comment.authorId || '');
  const pairId = makeLikePairId(commentId, userId);

  if (inFlightLikePairIds.has(pairId)) {
    return { isLiked: true };
  }
  inFlightLikePairIds.add(pairId);

  const likeRef = doc(db, 'likes', pairId);
  const notifRef = doc(db, 'notifications', `comment_like__${pairId}`);
  const mediaUrl = safeUrl(targetMediaUrl);

  try {
    return await runTransaction(db, async (tx) => {
      const existingLike = await tx.get(likeRef);
      if (existingLike.exists()) {
        tx.delete(likeRef);
        if (ownerId && ownerId !== userId) {
          tx.delete(notifRef);
        }
        return { isLiked: false };
      }

      tx.set(likeRef, {
        itemId: commentId,
        itemType: 'comment',
        userId,
        ownerId: ownerId || userId,
        createdAt: serverTimestamp(),
      });

      if (ownerId && ownerId !== userId) {
        const notifPayload: Record<string, unknown> = {
          recipientId: ownerId,
          actorId: userId,
          actorUsername: actor.username.slice(0, 40),
          actorName: (actor.name || actor.username).slice(0, 60),
          actorAvatar: safeUrl(actor.avatar) || DEFAULT_AVATAR,
          actorVerified: Boolean(actor.verified),
          type: 'comment_like',
          itemId: safeId(comment.itemId),
          itemType,
          commentId,
          commentPreview: (comment.text || '').slice(0, 200),
          read: false,
          createdAt: serverTimestamp(),
        };
        if (mediaUrl) {
          notifPayload.targetMediaUrl = mediaUrl;
        }
        tx.set(notifRef, notifPayload);
      }

      return { isLiked: true };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `likes/${pairId}`);
  } finally {
    inFlightLikePairIds.delete(pairId);
  }
}

export interface CommentReplyTarget {
  commentId: string;
  parentCommentId?: string;
  authorId?: string;
  authorUsername: string;
}

/**
 * Persists a non-empty real comment or reply and creates exact comment / reply notifications
 * pointing to the post/reel and commentId.
 */
export async function createRealComment(
  author: User,
  item: Post | Reel,
  itemType: 'post' | 'reel',
  rawText: string,
  replyTarget?: CommentReplyTarget
): Promise<string | undefined> {
  const text = rawText.trim().slice(0, 500);
  if (!text) return undefined;

  const authorId = safeId(author.id);
  const itemId = safeId(item.id);
  const ownerId = safeId(item.userId);
  const commentId = `c_${Date.now()}_${authorId.slice(0, 12)}`;
  const commentRef = doc(db, 'comments', commentId);
  const mediaUrl =
    itemType === 'reel'
      ? safeUrl((item as Reel).posterUrl)
      : safeUrl((item as Post).images[0]);

  const effectiveParentId = replyTarget
    ? safeId(replyTarget.parentCommentId || replyTarget.commentId)
    : undefined;

  const commentPayload: Record<string, unknown> = {
    itemId,
    itemType,
    authorId,
    authorUsername: author.username.slice(0, 40),
    authorAvatar: safeUrl(author.avatar) || DEFAULT_AVATAR,
    verified: Boolean(author.verified),
    text,
    ownerId: ownerId || authorId,
    createdAt: serverTimestamp(),
  };
  if (effectiveParentId) {
    commentPayload.parentCommentId = effectiveParentId;
  }
  if (replyTarget?.authorUsername) {
    commentPayload.replyToUsername = replyTarget.authorUsername.slice(0, 40);
  }

  const batch = writeBatch(db);
  batch.set(commentRef, commentPayload);

  const replyRecipientId = replyTarget?.authorId ? safeId(replyTarget.authorId) : '';
  const sentReplyNotifToOwner = Boolean(
    replyTarget && replyRecipientId && replyRecipientId === ownerId
  );

  if (replyTarget && replyRecipientId && replyRecipientId !== authorId) {
    const replyNotifPayload: Record<string, unknown> = {
      recipientId: replyRecipientId,
      actorId: authorId,
      actorUsername: author.username.slice(0, 40),
      actorName: (author.name || author.username).slice(0, 60),
      actorAvatar: safeUrl(author.avatar) || DEFAULT_AVATAR,
      actorVerified: Boolean(author.verified),
      type: 'reply',
      itemId,
      itemType,
      commentId,
      parentCommentId: effectiveParentId,
      commentPreview: text.slice(0, 200),
      read: false,
      createdAt: serverTimestamp(),
    };
    if (mediaUrl) {
      replyNotifPayload.targetMediaUrl = mediaUrl;
    }
    batch.set(doc(db, 'notifications', `reply__${commentId}`), replyNotifPayload);
  }

  if (ownerId && ownerId !== authorId && !sentReplyNotifToOwner) {
    const notifPayload: Record<string, unknown> = {
      recipientId: ownerId,
      actorId: authorId,
      actorUsername: author.username.slice(0, 40),
      actorName: (author.name || author.username).slice(0, 60),
      actorAvatar: safeUrl(author.avatar) || DEFAULT_AVATAR,
      actorVerified: Boolean(author.verified),
      type: 'comment',
      itemId,
      itemType,
      commentId,
      commentPreview: text.slice(0, 200),
      read: false,
      createdAt: serverTimestamp(),
    };
    if (effectiveParentId) {
      notifPayload.parentCommentId = effectiveParentId;
    }
    if (mediaUrl) {
      notifPayload.targetMediaUrl = mediaUrl;
    }
    batch.set(doc(db, 'notifications', `comment__${commentId}`), notifPayload);
  }

  try {
    await batch.commit();
    return commentId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `comments/${commentId}`);
  }
}

/**
 * Deletes a persisted comment and removes its corresponding comment/reply notifications atomically.
 */
export async function deleteRealComment(commentId: string): Promise<void> {
  const cleanId = safeId(commentId);
  const batch = writeBatch(db);
  batch.delete(doc(db, 'comments', cleanId));
  batch.delete(doc(db, 'notifications', `comment__${cleanId}`));
  batch.delete(doc(db, 'notifications', `reply__${cleanId}`));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `comments/${cleanId}`);
  }
}

/**
 * Logs a real share action only when triggered/completed by the user.
 */
export async function recordRealShare(
  sender: User,
  item: Post | Reel,
  itemType: 'post' | 'reel',
  channel: 'dm' | 'copy_link',
  recipientId?: string
): Promise<void> {
  const senderId = safeId(sender.id);
  const itemId = safeId(item.id);
  const shareId = `s_${Date.now()}_${senderId.slice(0, 10)}`;
  const payload: Record<string, unknown> = {
    itemId,
    itemType,
    senderId,
    channel,
    createdAt: serverTimestamp(),
  };
  if (recipientId) {
    payload.recipientId = safeId(recipientId);
  }

  try {
    await setDoc(doc(db, 'shares', shareId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `shares/${shareId}`);
  }
}

/**
 * Marks a single persisted notification as read.
 */
export async function markNotificationReadInDb(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', safeId(notifId)), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

/**
 * Marks all unread notifications as read in a single batch.
 */
export async function markAllNotificationsReadInDb(notifIds: string[]): Promise<void> {
  if (notifIds.length === 0) return;
  const batch = writeBatch(db);
  notifIds.forEach((id) => {
    batch.update(doc(db, 'notifications', safeId(id)), { read: true });
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}
