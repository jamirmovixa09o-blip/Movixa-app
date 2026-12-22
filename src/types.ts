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

export interface Post {
  id: string;
  userId: string;
  username: string;
  userAvatar: string;
  verified?: boolean;
  location?: LocationTag;
  images: string[];
  caption: string;
  likesCount: number;
  isLiked: boolean;
  isSaved: boolean;
  commentsCount: number;
  sharesCount?: number;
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
  taggedUsers?: string[];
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

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  text?: string;
  mediaUrl?: string;
  timestamp: string;
  isRead: boolean;
  reaction?: string;
}

export interface Conversation {
  id: string;
  participant: User;
  lastMessage: string;
  lastMessageTimestamp: string;
  unreadCount: number;
  messages: DirectMessage[];
}

export interface NotificationItem {
  id: string;
  type: 'like' | 'comment' | 'follow' | 'vibe';
  user: User;
  content: string;
  commentPreview?: string;
  itemId?: string;
  itemType?: 'post' | 'reel';
  timestamp: string;
  targetMediaUrl?: string;
  read: boolean;
}

export interface HighlightItem {
  id: string;
  title: string;
  coverImage: string;
}
