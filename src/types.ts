export type NoteAudience = 'mutual_followers' | 'close_friends';

export interface UserNote {
  id: string;
  userId: string;
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  musicTrackId?: string;
  musicTrack?: string;
  musicArtist?: string;
  musicPreviewUrl?: string;
  musicCoverUrl?: string;
  location?: string;
  gifUrl?: string;
  gifLabel?: string;
  gifEmoji?: string;
  gifBg?: string;
  audience: NoteAudience;
  createdAt: string; // immutable ISO timestamp; auto-expires after 24 hours
}

export interface User {
  id: string;
  username: string;
  name: string;
  avatar: string;
  bio: string;
  website?: string;
  verified: boolean;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  todayVibeStatus?: string; // e.g. "Chilling with coffee ☕"
  statusEmoji?: string;
  note?: UserNote;
  isFollowing?: boolean;
  isPrivate?: boolean;
}

export interface LocationTag {
  name: string;
  city?: string;
  lat: number;
  lng: number;
  placeId?: string;
}

export interface TodayVibeStory {
  id: string;
  userId: string;
  username: string;
  userAvatar: string;
  verified?: boolean;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  statusText?: string;
  statusMood?: string; // e.g. "Vibe ✨", "Mood 🎧", "Night Drive 🚗"
  musicTrackId?: string;
  musicTrack?: string;
  musicArtist?: string;
  musicPreviewUrl?: string;
  musicCoverUrl?: string;
  filter?: string;
  background?: string;
  restyle?: 'none' | 'frame' | 'polaroid' | 'neon' | 'cinema';
  aiLabel?: boolean;
  textOverlays?: {
    id: string;
    text: string;
    color: string;
    bg?: string;
    font: string;
  }[];
  stickers?: { id: string; content: string }[];
  mentions?: string[];
  drawingDataUrl?: string;
  location?: LocationTag;
  createdAt: string;
  viewed: boolean;
  likesCount: number;
  isLiked?: boolean;
  audience?: 'everyone' | 'close_friends';
}

export interface Comment {
  id: string;
  authorId?: string;
  username: string;
  userAvatar: string;
  verified?: boolean;
  text: string;
  timestamp: string;
  likesCount: number;
  isLiked?: boolean;
  parentCommentId?: string;
  replyToUsername?: string;
}

export interface PostPollOption {
  id: string;
  text: string;
  votes: number;
}

export interface PostPoll {
  question: string;
  options: PostPollOption[];
}

export interface PostReminder {
  title: string;
  dateTime: string;
}

export interface PostProductDetails {
  name: string;
  price: string;
  currency: string;
  url?: string;
}

export interface PostCropTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  aspectRatio: 'square' | 'portrait' | 'landscape';
  fitMode: 'fill' | 'fit';
}

export interface Post {
  id: string;
  userId: string;
  username: string;
  userAvatar: string;
  verified?: boolean;
  location?: LocationTag;
  images: string[];
  authorId?: string;
  isPrivate?: boolean;
  mediaType?: 'image' | 'video';
  isReel?: boolean;
  videoUrl?: string;
  posterUrl?: string;
  caption: string;
  likesCount: number;
  isLiked: boolean;
  isSaved: boolean;
  commentsCount: number;
  sharesCount?: number;
  createdAt?: string;
  timestamp: string;
  comments: Comment[];
  musicTrackId?: string;
  musicTrack?: string;
  musicArtist?: string;
  musicPreviewUrl?: string;
  musicCoverUrl?: string;
  aspectRatio?: 'square' | 'portrait' | 'landscape';
  audience?: 'everyone' | 'followers' | 'close_friends';
  filterStyle?: string;
  drawingDataUrl?: string;
  poll?: PostPoll;
  prompt?: string;
  taggedPeople?: string[];
  mentions?: string[];
  linkUrl?: string;
  linkLabel?: string;
  aiLabel?: boolean;
  postOnlyToProfile?: boolean;
  alsoShareOn?: ('story' | 'reels_feed')[];
  reminder?: PostReminder;
  boostPost?: boolean;
  boostGoal?: 'profile_visits' | 'likes' | 'messages';
  productDetails?: PostProductDetails;
  scheduledAt?: string;
  commentsDisabled?: boolean;
  hideLikeCount?: boolean;
  hideShareCount?: boolean;
  cropTransform?: PostCropTransform;
  altText?: string;
}

export interface Reel {
  id: string;
  userId: string;
  username: string;
  userAvatar: string;
  verified?: boolean;
  videoUrl: string;
  posterUrl: string;
  caption: string;
  likesCount: number;
  isLiked: boolean;
  commentsCount: number;
  sharesCount: number;
  isSaved: boolean;
  musicTrackId?: string;
  musicTrack: string;
  musicArtist: string;
  musicPreviewUrl?: string;
  musicCoverUrl?: string;
  viewsCount?: number;
  location?: LocationTag;
  comments: Comment[];
  audioVolume?: number; // 0 - 100
  videoVolume?: number; // 0 - 100
  filter?: string;
  speed?: number;
  textOverlays?: { text: string; color: string; font: string }[];
  stickers?: string[];
  privacy?: 'public' | 'close_friends' | 'followers';
  authorId?: string;
  isPrivate?: boolean;
  mediaType?: 'image' | 'video';
  isReel?: boolean;
  sourcePostId?: string;
  createdAt?: string;
  taggedUsers?: string[];
  cropTransform?: PostCropTransform;
}

export interface ReelDraft {
  id: string;
  title: string;
  updatedAt: string;
  videoClips: { id: string; url: string; duration: number }[];
  caption: string;
  musicTrack: string;
  musicArtist: string;
  musicVolume: number;
  videoVolume: number;
  filter: string;
  speed: number;
  textOverlays: { text: string; color: string; font: string }[];
  stickers: string[];
  privacy: 'public' | 'close_friends' | 'followers';
  location?: LocationTag;
}

export type MessageDeliveryStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
export type DisappearingMode = 'off' | '24h' | '7d' | 'after_read';

export interface UserPresenceState {
  userId: string;
  isOnline: boolean;
  lastActiveAtMs: number;
}

export interface ChatThemeData {
  threadId: string;
  themeId: string;
  themeImageData?: string | null;
  updatedBy?: string;
}

export interface GroupChatItem {
  id: string;
  name: string;
  creatorId: string;
  memberIds: string[];
  createdAtMs?: number;
}

export interface FollowRequestRecord {
  id: string;
  requesterId: string;
  requesterUsername: string;
  requesterName: string;
  requesterAvatar: string;
  requesterVerified: boolean;
  targetId: string;
  status: 'pending';
  createdAtMs?: number;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId?: string;
  text?: string;
  mediaUrl?: string;
  timestamp: string;
  isRead: boolean;
  status?: MessageDeliveryStatus;
  deliveredAt?: string | null;
  seenAt?: string | null;
  createdAt?: string;
  createdAtMs?: number;
  errorMessage?: string;
  reaction?: string;
  isSystem?: boolean;
}

export interface Conversation {
  id: string;
  participant: User;
  participantAId?: string;
  participantBId?: string;
  lastMessage: string;
  lastMessageTimestamp: string;
  lastSenderId?: string;
  lastMessageId?: string;
  lastMessageStatus?: MessageDeliveryStatus;
  lastMessageAtMs?: number;
  unreadCount: number;
  themeId?: string;
  nicknameA?: string;
  nicknameB?: string;
  mutedByA?: boolean;
  mutedByB?: boolean;
  disappearingMode?: DisappearingMode;
  readReceiptsEnabledA?: boolean;
  readReceiptsEnabledB?: boolean;
  restrictCallsA?: boolean;
  restrictCallsB?: boolean;
  chatLockedA?: boolean;
  chatLockedB?: boolean;
  messages: DirectMessage[];
}

export type AllowedNotificationType =
  | 'follow'
  | 'follow_request'
  | 'story_like'
  | 'comment'
  | 'reply'
  | 'comment_like';

export interface NotificationItem {
  id: string;
  type: AllowedNotificationType | 'like' | 'vibe';
  recipientId?: string;
  user: User;
  content: string;
  commentPreview?: string;
  commentId?: string;
  parentCommentId?: string;
  itemId?: string;
  itemType?: 'post' | 'reel' | 'story';
  timestamp: string;
  createdAtMs?: number;
  targetMediaUrl?: string;
  read: boolean;
}

export interface HighlightItem {
  id: string;
  title: string;
  coverImage: string;
}
