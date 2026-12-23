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
import { Comment, NotificationItem, Post, Reel, TodayVibeStory, User } from '../types';
import { formatPostTimestamp } from './postTimestamp';

export interface FollowEdge {
  id: string;
  followerId: string;
  followingId: string;
}

export interface LikeEdge {
  id: string;
  itemId: string;
  itemType: 'post' | 'reel' | 'story';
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
  createdAtMs: number;
}

export interface ShareEvent {
  id: string;
  itemId: string;
  itemType: 'post' | 'reel';
  senderId: string;
  channel: 'dm' | 'copy_link';
}

export interface EngagementSnapshot {
  follows: FollowEdge[];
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
      query(collection(db, 'likes'), limit(500)),
      (snap) => {
        const likes: LikeEdge[] = [];
        snap.forEach((d) => {
          const data = d.data();
          if (typeof data.itemId === 'string' && typeof data.userId === 'string') {
            likes.push({
              id: d.id,
              itemId: data.itemId,
              itemType: data.itemType === 'reel' || data.itemType === 'story' ? data.itemType : 'post',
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
        const list: Array<NotificationItem & { createdAtMs: number }> = [];
        snap.forEach((d) => {
          const data = d.data();
          const type =
            data.type === 'comment' || data.type === 'follow' ? data.type : 'like';
          const actorId = typeof data.actorId === 'string' ? data.actorId : '';
          const actorUsername =
            typeof data.actorUsername === 'string' ? data.actorUsername : 'user';
          const actorName = typeof data.actorName === 'string' ? data.actorName : actorUsername;
          const actorAvatar = safeUrl(data.actorAvatar) || DEFAULT_AVATAR;
          const commentPreview =
            typeof data.commentPreview === 'string' ? data.commentPreview : undefined;
          const content =
            type === 'follow'
              ? 'started following you.'
              : type === 'comment'
              ? `commented: "${commentPreview || ''}"`
              : data.itemType === 'reel'
              ? 'liked your reel.'
              : 'liked your post.';

          list.push({
            id: d.id,
            type,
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
            itemId: typeof data.itemId === 'string' ? data.itemId : undefined,
            itemType:
              data.itemType === 'reel' || data.itemType === 'post' ? data.itemType : undefined,
            timestamp: formatRelativeTime(data.createdAt),
            targetMediaUrl: safeUrl(data.targetMediaUrl),
            read: Boolean(data.read),
            createdAtMs: toTimestampMs(data.createdAt),
          });
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        onChange({
          notifications: list.map(({ createdAtMs: _ignored, ...rest }) => rest),
        });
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

/**
 * Atomic toggle like keyed by (itemId, userId).
 * Re-tapping removes the like and removes its corresponding notification.
 */
export async function toggleLikeRelation(
  actor: User,
  item: Post | Reel | TodayVibeStory,
  itemType: 'post' | 'reel' | 'story'
): Promise<{ isLiked: boolean }> {
  const userId = safeId(actor.id);
  const itemId = safeId(item.id);
  const ownerId = safeId(item.userId);
  const pairId = makeLikePairId(itemId, userId);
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
        if (ownerId && ownerId !== userId) {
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

      if (ownerId && ownerId !== userId) {
        const notifPayload: Record<string, unknown> = {
          recipientId: ownerId,
          actorId: userId,
          actorUsername: actor.username.slice(0, 40),
          actorName: (actor.name || actor.username).slice(0, 60),
          actorAvatar: safeUrl(actor.avatar) || DEFAULT_AVATAR,
          actorVerified: Boolean(actor.verified),
          type: 'like',
          itemId,
          itemType,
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
  }
}

/**
 * Persists a non-empty real comment and creates a comment notification for the item owner.
 */
export async function createRealComment(
  author: User,
  item: Post | Reel,
  itemType: 'post' | 'reel',
  rawText: string
): Promise<void> {
  const text = rawText.trim().slice(0, 500);
  if (!text) return;

  const authorId = safeId(author.id);
  const itemId = safeId(item.id);
  const ownerId = safeId(item.userId);
  const commentId = `c_${Date.now()}_${authorId.slice(0, 12)}`;
  const commentRef = doc(db, 'comments', commentId);
  const notifRef = doc(db, 'notifications', `comment__${commentId}`);
  const mediaUrl =
    itemType === 'reel'
      ? safeUrl((item as Reel).posterUrl)
      : safeUrl((item as Post).images[0]);

  const batch = writeBatch(db);
  batch.set(commentRef, {
    itemId,
    itemType,
    authorId,
    authorUsername: author.username.slice(0, 40),
    authorAvatar: safeUrl(author.avatar) || DEFAULT_AVATAR,
    verified: Boolean(author.verified),
    text,
    ownerId: ownerId || authorId,
    createdAt: serverTimestamp(),
  });

  if (ownerId && ownerId !== authorId) {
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
      commentPreview: text.slice(0, 200),
      read: false,
      createdAt: serverTimestamp(),
    };
    if (mediaUrl) {
      notifPayload.targetMediaUrl = mediaUrl;
    }
    batch.set(notifRef, notifPayload);
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `comments/${commentId}`);
  }
}

/**
 * Deletes a persisted comment and removes its corresponding notification atomically.
 */
export async function deleteRealComment(commentId: string): Promise<void> {
  const cleanId = safeId(commentId);
  const batch = writeBatch(db);
  batch.delete(doc(db, 'comments', cleanId));
  batch.delete(doc(db, 'notifications', `comment__${cleanId}`));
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
