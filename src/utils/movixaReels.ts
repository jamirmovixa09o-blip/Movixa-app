import {
  collection,
  deleteDoc,
  doc,
  documentId,
  DocumentSnapshot,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import { Post, Reel } from '../types';
import { isFakeAccountId, isFakeUsername } from './movixaMessages';
import { isLikelyImageUrl, isVideoMediaUrl } from './localVideoStore';

const REELS_COLLECTION = 'reels';
const POSTS_COLLECTION = 'posts';
export const DEFAULT_REELS_PAGE_SIZE = 12;

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80';

function safeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || `reel_${Date.now()}`;
}

function isHttpUrl(raw?: string | null, maxLen = 1000): raw is string {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return trimmed.length <= maxLen && /^https?:\/\//i.test(trimmed);
}

function toTimestampMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (
    typeof ts === 'object' &&
    ts !== null &&
    typeof (ts as { toMillis?: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function parseIdTimestampMs(id?: string): number {
  if (!id) return 0;
  const digits = id.replace(/\D/g, '');
  if (digits.length >= 13) {
    const parsed = Number(digits.slice(0, 13));
    if (Number.isFinite(parsed) && parsed > 1_000_000_000_000) return parsed;
  }
  return 0;
}

export function sanitizePosterUrl(raw?: string | null, fallback?: string | null): string {
  if (isLikelyImageUrl(raw)) return raw;
  if (isLikelyImageUrl(fallback)) return fallback;
  return '';
}

export function extractVideoUrlFromPost(post: Partial<Post>): string {
  if (post.videoUrl && typeof post.videoUrl === 'string' && post.videoUrl.trim()) {
    return post.videoUrl.trim();
  }
  if (Array.isArray(post.images)) {
    const found = post.images.find((u) => isVideoMediaUrl(u));
    if (found) return found.trim();
  }
  return '';
}

export function isVideoPost(post?: Partial<Post> | null): boolean {
  if (!post) return false;
  if (post.mediaType === 'video') return true;
  if (post.isReel === true) return true;
  if (typeof post.videoUrl === 'string' && post.videoUrl.trim().length > 0) return true;
  if (Array.isArray(post.images) && post.images.some((u) => isVideoMediaUrl(u))) return true;
  return false;
}

export function postToReel(post: Post): StoredReelRecord | null {
  if (!isVideoPost(post)) return null;
  const videoUrl = extractVideoUrlFromPost(post);
  if (!videoUrl) return null;

  const imageFallback = Array.isArray(post.images)
    ? post.images.find((u) => isLikelyImageUrl(u))
    : undefined;
  const posterUrl = sanitizePosterUrl(post.posterUrl, imageFallback);

  const createdAtMs =
    (post.createdAt ? Date.parse(post.createdAt) : 0) ||
    parseIdTimestampMs(post.id) ||
    0;

  const privacy: Reel['privacy'] =
    post.audience === 'close_friends'
      ? 'close_friends'
      : post.audience === 'followers'
        ? 'followers'
        : 'public';

  return {
    id: post.id,
    sourcePostId: post.id,
    userId: post.userId,
    username: post.username,
    userAvatar: post.userAvatar || DEFAULT_AVATAR,
    verified: Boolean(post.verified),
    videoUrl,
    posterUrl,
    caption: post.caption || '',
    likesCount: post.likesCount || 0,
    isLiked: Boolean(post.isLiked),
    commentsCount: post.commentsCount || 0,
    sharesCount: post.sharesCount || 0,
    isSaved: Boolean(post.isSaved),
    viewsCount: 0,
    musicTrackId: post.musicTrackId,
    musicTrack: post.musicTrack || 'Original Audio',
    musicArtist: post.musicArtist || post.username,
    musicPreviewUrl: post.musicPreviewUrl,
    musicCoverUrl: post.musicCoverUrl,
    filter: post.filterStyle,
    privacy,
    authorId: post.authorId || post.userId,
    isPrivate: Boolean(post.isPrivate),
    mediaType: 'video',
    isReel: true,
    createdAt: post.createdAt || new Date(createdAtMs || Date.now()).toISOString(),
    location: post.location,
    comments: post.comments || [],
    cropTransform: post.cropTransform,
    createdAtMs,
  };
}

/**
 * Converts a Reel created in ReelCreationStudio into a unified video Post card
 * so it immediately appears in the Home feed, Reels tab, and author Profile.
 */
export function reelToPost(reel: Reel): Post {
  const createdAtIso =
    reel.createdAt ||
    new Date(parseIdTimestampMs(reel.id) || Date.now()).toISOString();
  const safePoster = sanitizePosterUrl(reel.posterUrl);

  return {
    id: reel.sourcePostId || reel.id,
    userId: reel.userId,
    authorId: reel.authorId || reel.userId,
    isPrivate: Boolean(reel.isPrivate),
    username: reel.username,
    userAvatar: reel.userAvatar || DEFAULT_AVATAR,
    verified: Boolean(reel.verified),
    location: reel.location,
    images: [reel.videoUrl],
    mediaType: 'video',
    isReel: true,
    videoUrl: reel.videoUrl,
    posterUrl: safePoster || undefined,
    caption: reel.caption || '',
    likesCount: reel.likesCount || 0,
    isLiked: Boolean(reel.isLiked),
    isSaved: Boolean(reel.isSaved),
    commentsCount: reel.commentsCount || 0,
    sharesCount: reel.sharesCount || 0,
    createdAt: createdAtIso,
    timestamp: createdAtIso,
    comments: reel.comments || [],
    musicTrackId: reel.musicTrackId,
    musicTrack: reel.musicTrack || 'Original Audio',
    musicArtist: reel.musicArtist || reel.username,
    musicPreviewUrl: reel.musicPreviewUrl,
    musicCoverUrl: reel.musicCoverUrl,
    aspectRatio: 'portrait',
    audience:
      reel.privacy === 'close_friends'
        ? 'close_friends'
        : reel.privacy === 'followers'
          ? 'followers'
          : 'everyone',
    filterStyle: reel.filter,
    cropTransform: reel.cropTransform,
  };
}

export interface StoredReelRecord extends Reel {
  createdAtMs: number;
}

function mapDocToReel(id: string, data: Record<string, unknown>): StoredReelRecord | null {
  const userId = typeof data.userId === 'string' ? data.userId : '';
  const username = typeof data.username === 'string' ? data.username : '';
  const videoUrl = typeof data.videoUrl === 'string' ? data.videoUrl.trim() : '';

  if (!userId || !username || !isHttpUrl(videoUrl)) {
    return null;
  }
  if (isFakeAccountId(userId) || isFakeUsername(username)) {
    return null;
  }

  const rawPoster = typeof data.posterUrl === 'string' ? data.posterUrl : '';
  const posterUrl = sanitizePosterUrl(rawPoster);

  const privacy =
    data.privacy === 'close_friends' || data.privacy === 'followers'
      ? data.privacy
      : 'public';

  const hasLocation =
    typeof data.locationName === 'string' &&
    data.locationName.trim().length > 0 &&
    typeof data.locationLat === 'number' &&
    typeof data.locationLng === 'number';

  return {
    id,
    sourcePostId:
      typeof data.sourcePostId === 'string' ? data.sourcePostId : undefined,
    userId,
    username,
    userAvatar: isHttpUrl(data.userAvatar as string, 500)
      ? (data.userAvatar as string)
      : DEFAULT_AVATAR,
    verified: Boolean(data.verified),
    videoUrl,
    posterUrl,
    caption: typeof data.caption === 'string' ? data.caption : '',
    likesCount: 0,
    isLiked: false,
    commentsCount: 0,
    sharesCount: 0,
    isSaved: false,
    viewsCount: 0,
    musicTrackId:
      typeof data.musicTrackId === 'string' ? data.musicTrackId : undefined,
    musicTrack:
      typeof data.musicTrack === 'string' && data.musicTrack.trim()
        ? data.musicTrack
        : 'Original Audio',
    musicArtist:
      typeof data.musicArtist === 'string' && data.musicArtist.trim()
        ? data.musicArtist
        : username,
    musicPreviewUrl: isHttpUrl(data.musicPreviewUrl as string)
      ? (data.musicPreviewUrl as string)
      : undefined,
    musicCoverUrl: isHttpUrl(data.musicCoverUrl as string)
      ? (data.musicCoverUrl as string)
      : undefined,
    filter: typeof data.filter === 'string' ? data.filter : undefined,
    privacy,
    authorId:
      typeof data.authorId === 'string' && data.authorId.trim()
        ? data.authorId.trim()
        : userId,
    isPrivate: Boolean(data.isPrivate),
    mediaType: 'video',
    isReel: true,
    createdAt:
      toTimestampMs(data.createdAt) > 0
        ? new Date(toTimestampMs(data.createdAt)).toISOString()
        : undefined,
    location: hasLocation
      ? {
          name: data.locationName as string,
          lat: data.locationLat as number,
          lng: data.locationLng as number,
        }
      : undefined,
    comments: [],
    createdAtMs: toTimestampMs(data.createdAt) || parseIdTimestampMs(id),
  };
}

function mapPostDocToReel(id: string, data: Record<string, unknown>): StoredReelRecord | null {
  const userId = typeof data.userId === 'string' ? data.userId : '';
  const username = typeof data.username === 'string' ? data.username : '';
  if (!userId || !username) return null;
  if (isFakeAccountId(userId) || isFakeUsername(username)) return null;

  const images = Array.isArray(data.images)
    ? data.images.filter((u): u is string => typeof u === 'string')
    : [];
  const explicitVideo = typeof data.videoUrl === 'string' ? data.videoUrl.trim() : '';
  const videoFromImages = images.find((u) => isVideoMediaUrl(u)) || '';
  const isVideo =
    data.mediaType === 'video' ||
    data.isReel === true ||
    explicitVideo.length > 0 ||
    videoFromImages.length > 0;

  if (!isVideo) return null;

  const videoUrl = explicitVideo || videoFromImages;
  if (!isHttpUrl(videoUrl)) return null;

  const imageFallback = images.find((u) => isLikelyImageUrl(u));
  const posterUrl = sanitizePosterUrl(
    typeof data.posterUrl === 'string' ? data.posterUrl : '',
    imageFallback
  );

  const privacy: Reel['privacy'] =
    data.audience === 'close_friends'
      ? 'close_friends'
      : data.audience === 'followers'
        ? 'followers'
        : 'public';

  const hasLocation =
    typeof data.locationName === 'string' &&
    data.locationName.trim().length > 0 &&
    typeof data.locationLat === 'number' &&
    typeof data.locationLng === 'number';

  return {
    id,
    sourcePostId: id,
    userId,
    username,
    userAvatar: isHttpUrl(data.userAvatar as string, 500)
      ? (data.userAvatar as string)
      : DEFAULT_AVATAR,
    verified: Boolean(data.verified),
    videoUrl,
    posterUrl,
    caption: typeof data.caption === 'string' ? data.caption : '',
    likesCount: 0,
    isLiked: false,
    commentsCount: 0,
    sharesCount: 0,
    isSaved: false,
    viewsCount: 0,
    musicTrackId:
      typeof data.musicTrackId === 'string' ? data.musicTrackId : undefined,
    musicTrack:
      typeof data.musicTrack === 'string' && data.musicTrack.trim()
        ? data.musicTrack
        : 'Original Audio',
    musicArtist:
      typeof data.musicArtist === 'string' && data.musicArtist.trim()
        ? data.musicArtist
        : username,
    musicPreviewUrl: isHttpUrl(data.musicPreviewUrl as string)
      ? (data.musicPreviewUrl as string)
      : undefined,
    musicCoverUrl: isHttpUrl(data.musicCoverUrl as string)
      ? (data.musicCoverUrl as string)
      : undefined,
    privacy,
    authorId:
      typeof data.authorId === 'string' && data.authorId.trim()
        ? data.authorId.trim()
        : userId,
    isPrivate: Boolean(data.isPrivate),
    mediaType: 'video',
    isReel: true,
    createdAt:
      toTimestampMs(data.createdAt) > 0
        ? new Date(toTimestampMs(data.createdAt)).toISOString()
        : undefined,
    location: hasLocation
      ? {
          name: data.locationName as string,
          lat: data.locationLat as number,
          lng: data.locationLng as number,
        }
      : undefined,
    comments: [],
    createdAtMs: toTimestampMs(data.createdAt) || parseIdTimestampMs(id),
  };
}

/**
 * Publishes a real Reel to the shared Firestore /reels collection so all
 * eligible users can discover it in the Reels tab and Explore grid.
 */
export async function publishReelToDb(reel: Reel): Promise<boolean> {
  if (!reel || !reel.id || !reel.userId || !reel.username) return false;
  if (isFakeAccountId(reel.userId) || isFakeUsername(reel.username)) return false;
  if (!isHttpUrl(reel.videoUrl)) {
    return false;
  }

  const reelId = safeId(reel.id);
  const ref = doc(db, REELS_COLLECTION, reelId);

  const safePoster = isHttpUrl(reel.posterUrl)
    ? reel.posterUrl.trim().slice(0, 1000)
    : isHttpUrl(reel.userAvatar, 500)
      ? reel.userAvatar.trim().slice(0, 500)
      : DEFAULT_AVATAR;

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      return true;
    }

    const payload: Record<string, unknown> = {
      id: reelId,
      userId: safeId(reel.userId),
      username: reel.username.slice(0, 40),
      userAvatar: isHttpUrl(reel.userAvatar, 500) ? reel.userAvatar : DEFAULT_AVATAR,
      verified: Boolean(reel.verified),
      videoUrl: reel.videoUrl.trim().slice(0, 1000),
      posterUrl: safePoster,
      caption: (reel.caption || '').slice(0, 2000),
      musicTrack: (reel.musicTrack || 'Original Audio').slice(0, 120),
      musicArtist: (reel.musicArtist || reel.username).slice(0, 120),
      privacy:
        reel.privacy === 'close_friends' || reel.privacy === 'followers'
          ? reel.privacy
          : 'public',
      authorId: safeId(reel.authorId || reel.userId),
      isPrivate: Boolean(reel.isPrivate),
      mediaType: 'video',
      isReel: true,
      createdAt: serverTimestamp(),
    };

    if (reel.sourcePostId) {
      payload.sourcePostId = safeId(reel.sourcePostId);
    }
    if (reel.musicTrackId) {
      payload.musicTrackId = reel.musicTrackId.slice(0, 120);
    }
    if (isHttpUrl(reel.musicPreviewUrl)) {
      payload.musicPreviewUrl = reel.musicPreviewUrl.trim().slice(0, 1000);
    }
    if (isHttpUrl(reel.musicCoverUrl)) {
      payload.musicCoverUrl = reel.musicCoverUrl.trim().slice(0, 1000);
    }
    if (reel.filter) {
      payload.filter = reel.filter.slice(0, 120);
    }
    if (
      reel.location?.name &&
      typeof reel.location.lat === 'number' &&
      typeof reel.location.lng === 'number'
    ) {
      payload.locationName = reel.location.name.slice(0, 120);
      payload.locationLat = reel.location.lat;
      payload.locationLng = reel.location.lng;
    }

    await setDoc(ref, payload);
    return true;
  } catch (err) {
    console.warn('publishReelToDb skipped:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

/**
 * Publishes a video/photo post to the shared Firestore /posts collection
 * (only when hosted http(s) URLs exist) so video posts are discoverable by
 * all eligible users in both Home and Reels.
 */
export async function publishPostToDb(post: Post): Promise<boolean> {
  if (!post || !post.id || !post.userId || !post.username) return false;
  if (isFakeAccountId(post.userId) || isFakeUsername(post.username)) return false;

  const safeImages = (Array.isArray(post.images) ? post.images : [])
    .filter((u): u is string => isHttpUrl(u))
    .slice(0, 10);
  const videoUrl = extractVideoUrlFromPost(post);
  const hasHttpVideo = isHttpUrl(videoUrl);

  if (safeImages.length === 0 && !hasHttpVideo) {
    return false;
  }

  const postId = safeId(post.id);
  const ref = doc(db, POSTS_COLLECTION, postId);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      const payload: Record<string, unknown> = {
        id: postId,
        userId: safeId(post.userId),
        username: post.username.slice(0, 40),
        userAvatar: isHttpUrl(post.userAvatar, 500) ? post.userAvatar : DEFAULT_AVATAR,
        verified: Boolean(post.verified),
        images: safeImages.length > 0 ? safeImages : [videoUrl],
        caption: (post.caption || '').slice(0, 2000),
        audience:
          post.audience === 'close_friends' || post.audience === 'followers'
            ? post.audience
            : 'everyone',
        authorId: safeId(post.authorId || post.userId),
        isPrivate: Boolean(post.isPrivate),
        aspectRatio:
          post.aspectRatio === 'portrait' || post.aspectRatio === 'landscape'
            ? post.aspectRatio
            : 'square',
        createdAt: serverTimestamp(),
      };

      if (hasHttpVideo) {
        payload.mediaType = 'video';
        payload.isReel = true;
        payload.videoUrl = videoUrl.slice(0, 1000);
        const poster = sanitizePosterUrl(
          post.posterUrl,
          safeImages.find((u) => isLikelyImageUrl(u))
        );
        if (isHttpUrl(poster)) {
          payload.posterUrl = poster.slice(0, 1000);
        }
      } else {
        payload.mediaType = 'image';
        payload.isReel = false;
      }

      if (post.musicTrackId) {
        payload.musicTrackId = post.musicTrackId.slice(0, 120);
      }
      if (post.musicTrack) {
        payload.musicTrack = post.musicTrack.slice(0, 120);
      }
      if (post.musicArtist) {
        payload.musicArtist = post.musicArtist.slice(0, 120);
      }
      if (isHttpUrl(post.musicPreviewUrl)) {
        payload.musicPreviewUrl = post.musicPreviewUrl.trim().slice(0, 1000);
      }
      if (isHttpUrl(post.musicCoverUrl)) {
        payload.musicCoverUrl = post.musicCoverUrl.trim().slice(0, 1000);
      }
      if (
        post.location?.name &&
        typeof post.location.lat === 'number' &&
        typeof post.location.lng === 'number'
      ) {
        payload.locationName = post.location.name.slice(0, 120);
        payload.locationLat = post.location.lat;
        payload.locationLng = post.location.lng;
      }

      await setDoc(ref, payload);
    }

    if (hasHttpVideo) {
      const converted = postToReel(post);
      if (converted) {
        await publishReelToDb(converted);
      }
    }
    return true;
  } catch (err) {
    console.warn('publishPostToDb skipped:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

export async function deleteReelFromDb(reelId: string): Promise<void> {
  if (!reelId) return;
  try {
    await deleteDoc(doc(db, REELS_COLLECTION, safeId(reelId)));
  } catch (err) {
    console.warn('deleteReelFromDb skipped:', err instanceof Error ? err.message : String(err));
  }
}

export async function deletePostFromDb(postId: string): Promise<void> {
  if (!postId) return;
  try {
    await deleteDoc(doc(db, POSTS_COLLECTION, safeId(postId)));
  } catch (err) {
    console.warn('deletePostFromDb skipped:', err instanceof Error ? err.message : String(err));
  }
}

/**
 * One-time backfill helper so previously created localStorage reels and video posts
 * with hosted URLs immediately appear in the shared Reels feed for all eligible users.
 */
export async function syncLocalReelsToDb(
  localReels: Reel[],
  localPosts: Post[] = []
): Promise<void> {
  if (Array.isArray(localReels)) {
    for (const reel of localReels.slice(0, 10)) {
      await publishReelToDb(reel);
    }
  }
  if (Array.isArray(localPosts)) {
    for (const post of localPosts.slice(0, 10)) {
      if (isVideoPost(post)) {
        await publishPostToDb(post);
      }
    }
  }
}

export function isReelEligibleForUser(
  reel: Reel,
  params: {
    currentUserId: string;
    followingIds: Set<string>;
    privateUserIds: Set<string>;
    blockedIds?: Set<string>;
  }
): boolean {
  const { currentUserId, followingIds, privateUserIds, blockedIds } = params;
  if (!reel || !reel.id || !reel.videoUrl) return false;
  if (isFakeAccountId(reel.userId) || isFakeUsername(reel.username)) return false;
  if (blockedIds?.has(reel.userId)) return false;

  const isOwn = reel.userId === currentUserId || reel.authorId === currentUserId;
  if (isOwn) return true;

  // Exclude reels/videos from private accounts unless the current user is an approved follower
  const ownerId = reel.authorId || reel.userId;
  if ((reel.isPrivate === true || privateUserIds.has(ownerId)) && !followingIds.has(ownerId)) {
    return false;
  }
  if (reel.privacy === 'close_friends') {
    return false;
  }
  if (reel.privacy === 'followers' && !followingIds.has(ownerId)) {
    return false;
  }
  return true;
}

/**
 * Fetches published posts (including video posts/reels) from the shared /posts
 * collection so Home feed and Reels tab stay synchronized across all accounts.
 */
export async function fetchSharedPosts(pageSize = 30): Promise<Post[]> {
  const boundedLimit = Math.min(Math.max(pageSize, 1), 50);
  try {
    const postsCol = collection(db, POSTS_COLLECTION);
    const q = query(postsCol, orderBy('createdAt', 'desc'), limit(boundedLimit));
    const snap = await getDocs(q);
    const results: Post[] = [];

    snap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const userId = typeof data.userId === 'string' ? data.userId : '';
      const username = typeof data.username === 'string' ? data.username : '';
      if (!userId || !username) return;
      if (isFakeAccountId(userId) || isFakeUsername(username)) return;

      const images = Array.isArray(data.images)
        ? data.images.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
        : [];
      const videoUrl =
        typeof data.videoUrl === 'string' && data.videoUrl.trim()
          ? data.videoUrl.trim()
          : images.find((u) => isVideoMediaUrl(u)) || '';
      const isVid =
        data.mediaType === 'video' || data.isReel === true || Boolean(videoUrl);

      if (images.length === 0 && !videoUrl) return;

      const createdAtMs = toTimestampMs(data.createdAt) || parseIdTimestampMs(docSnap.id);
      const createdAtIso =
        createdAtMs > 0 ? new Date(createdAtMs).toISOString() : new Date().toISOString();

      const hasLocation =
        typeof data.locationName === 'string' &&
        data.locationName.trim().length > 0 &&
        typeof data.locationLat === 'number' &&
        typeof data.locationLng === 'number';

      const imageFallback = images.find((u) => isLikelyImageUrl(u));
      const posterUrl = sanitizePosterUrl(
        typeof data.posterUrl === 'string' ? data.posterUrl : '',
        imageFallback
      );

      results.push({
        id: docSnap.id,
        userId,
        authorId:
          typeof data.authorId === 'string' && data.authorId.trim()
            ? data.authorId.trim()
            : userId,
        isPrivate: Boolean(data.isPrivate),
        username,
        userAvatar: isHttpUrl(data.userAvatar as string, 500)
          ? (data.userAvatar as string)
          : DEFAULT_AVATAR,
        verified: Boolean(data.verified),
        images: images.length > 0 ? images : [videoUrl],
        mediaType: isVid ? 'video' : 'image',
        isReel: isVid ? true : Boolean(data.isReel),
        videoUrl: isVid ? videoUrl : undefined,
        posterUrl: posterUrl || undefined,
        caption: typeof data.caption === 'string' ? data.caption : '',
        likesCount: 0,
        isLiked: false,
        isSaved: false,
        commentsCount: 0,
        sharesCount: 0,
        createdAt: createdAtIso,
        timestamp: createdAtIso,
        comments: [],
        musicTrackId:
          typeof data.musicTrackId === 'string' ? data.musicTrackId : undefined,
        musicTrack:
          typeof data.musicTrack === 'string' && data.musicTrack.trim()
            ? data.musicTrack
            : isVid
              ? 'Original Audio'
              : undefined,
        musicArtist:
          typeof data.musicArtist === 'string' && data.musicArtist.trim()
            ? data.musicArtist
            : undefined,
        musicPreviewUrl: isHttpUrl(data.musicPreviewUrl as string)
          ? (data.musicPreviewUrl as string)
          : undefined,
        musicCoverUrl: isHttpUrl(data.musicCoverUrl as string)
          ? (data.musicCoverUrl as string)
          : undefined,
        audience:
          data.audience === 'close_friends' || data.audience === 'followers'
            ? data.audience
            : 'everyone',
        aspectRatio:
          data.aspectRatio === 'portrait' || data.aspectRatio === 'landscape'
            ? data.aspectRatio
            : isVid
              ? 'portrait'
              : 'square',
        location: hasLocation
          ? {
              name: data.locationName as string,
              lat: data.locationLat as number,
              lng: data.locationLng as number,
            }
          : undefined,
      });
    });

    return results;
  } catch (err) {
    console.warn('fetchSharedPosts skipped:', err instanceof Error ? err.message : String(err));
    return [];
  }
}

export interface ReelsPageResult {
  reels: StoredReelRecord[];
  nextCursor: DocumentSnapshot | null;
  hasMore: boolean;
}

/**
 * Fetches a bounded cursor-paginated page of published video reels from /reels,
 * AND on the first page (cursor === null) also checks /posts for any video posts
 * where mediaType === 'video' || isReel === true || videoUrl exists.
 */
export async function fetchEligibleReelsPage(params: {
  currentUserId: string;
  followingIds: Set<string>;
  privateUserIds: Set<string>;
  blockedIds?: Set<string>;
  cursor?: DocumentSnapshot | null;
  pageSize?: number;
}): Promise<ReelsPageResult> {
  const {
    currentUserId,
    followingIds,
    privateUserIds,
    blockedIds,
    cursor = null,
    pageSize = DEFAULT_REELS_PAGE_SIZE,
  } = params;
  const boundedLimit = Math.min(Math.max(pageSize, 1), 50);
  const reelsCol = collection(db, REELS_COLLECTION);

  let snap;
  try {
    const q = cursor
      ? query(
          reelsCol,
          orderBy('createdAt', 'desc'),
          orderBy(documentId(), 'desc'),
          startAfter(cursor),
          limit(boundedLimit)
        )
      : query(
          reelsCol,
          orderBy('createdAt', 'desc'),
          orderBy(documentId(), 'desc'),
          limit(boundedLimit)
        );
    snap = await getDocs(q);
  } catch {
    const fallbackQ = cursor
      ? query(reelsCol, orderBy('createdAt', 'desc'), startAfter(cursor), limit(boundedLimit))
      : query(reelsCol, orderBy('createdAt', 'desc'), limit(boundedLimit));
    snap = await getDocs(fallbackQ);
  }

  const eligible: StoredReelRecord[] = [];
  const seenIds = new Set<string>();
  const pushIfEligible = (mapped: StoredReelRecord | null) => {
    if (!mapped || seenIds.has(mapped.id)) return;
    if (
      !isReelEligibleForUser(mapped, {
        currentUserId,
        followingIds,
        privateUserIds,
        blockedIds,
      })
    ) {
      return;
    }
    seenIds.add(mapped.id);
    eligible.push(mapped);
  };

  snap.forEach((docSnap) => {
    pushIfEligible(mapDocToReel(docSnap.id, docSnap.data() as Record<string, unknown>));
  });

  // Also include published video posts from /posts on initial/refresh load
  if (!cursor) {
    try {
      const postsCol = collection(db, POSTS_COLLECTION);
      const postsQ = query(postsCol, orderBy('createdAt', 'desc'), limit(30));
      const postsSnap = await getDocs(postsQ);
      postsSnap.forEach((docSnap) => {
        pushIfEligible(mapPostDocToReel(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
    } catch (err) {
      console.warn('fetch posts for reels skipped:', err instanceof Error ? err.message : String(err));
    }
  }

  const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
  const hasMore = snap.docs.length >= boundedLimit;

  return {
    reels: eligible,
    nextCursor: lastDoc,
    hasMore,
  };
}

/**
 * Merges shared remote reels, local reels, AND all local video posts into a
 * deduplicated, privacy-filtered feed where:
 * - No reel ID or identical (userId + videoUrl) duplicate is ever repeated.
 * - Both current user's videos and other users' videos appear cleanly.
 * - Other users' reels are prioritized ahead of own reels, and own reels appear
 *   at most ONCE per cycle when other reels exist.
 */
export function buildOrderedReelsFeed(params: {
  remoteReels: StoredReelRecord[];
  localReels: Reel[];
  localPosts?: Post[];
  currentUserId: string;
  followingIds: Set<string>;
  privateUserIds: Set<string>;
  blockedIds?: Set<string>;
  seenOwnReelIds?: Set<string>;
  priorityReelId?: string | null;
}): Reel[] {
  const {
    remoteReels,
    localReels,
    localPosts = [],
    currentUserId,
    followingIds,
    privateUserIds,
    blockedIds,
    seenOwnReelIds,
    priorityReelId,
  } = params;

  const byId = new Map<string, StoredReelRecord>();
  const seenUserVideoKey = new Set<string>();

  const register = (candidate: StoredReelRecord) => {
    if (!candidate || !candidate.id || !candidate.videoUrl) return;
    if (byId.has(candidate.id)) return;
    if (candidate.sourcePostId && byId.has(candidate.sourcePostId)) return;

    const dedupeKey = `${candidate.userId}::${candidate.videoUrl}`;
    if (candidate.id !== priorityReelId && seenUserVideoKey.has(dedupeKey)) {
      return;
    }

    byId.set(candidate.id, {
      ...candidate,
      posterUrl: sanitizePosterUrl(candidate.posterUrl),
    });
    seenUserVideoKey.add(dedupeKey);
  };

  remoteReels.forEach((r) => register(r));

  localReels.forEach((r) => {
    register({
      ...r,
      createdAtMs: parseIdTimestampMs(r.id),
    });
  });

  localPosts.forEach((p) => {
    const converted = postToReel(p);
    if (converted) {
      register(converted);
    }
  });

  const othersReels: StoredReelRecord[] = [];
  const ownReels: StoredReelRecord[] = [];
  const seenOwnInCycle = new Set<string>();

  byId.forEach((reel) => {
    if (
      !isReelEligibleForUser(reel, {
        currentUserId,
        followingIds,
        privateUserIds,
        blockedIds,
      })
    ) {
      return;
    }

    if (reel.userId === currentUserId) {
      if (!seenOwnInCycle.has(reel.id)) {
        seenOwnInCycle.add(reel.id);
        ownReels.push(reel);
      }
    } else {
      othersReels.push(reel);
    }
  });

  othersReels.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  ownReels.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

  const unseenOwn = seenOwnReelIds
    ? ownReels.filter((r) => !seenOwnReelIds.has(r.id) || r.id === priorityReelId)
    : ownReels;

  const combined =
    othersReels.length > 0
      ? [...othersReels, ...unseenOwn]
      : unseenOwn.length > 0
        ? unseenOwn
        : ownReels;

  if (priorityReelId) {
    const idx = combined.findIndex((r) => r.id === priorityReelId);
    if (idx > 0) {
      const [picked] = combined.splice(idx, 1);
      combined.unshift(picked);
    }
  }

  return combined;
}
