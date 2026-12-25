import React, { useMemo } from 'react';
import {
  ChevronLeft,
  Heart,
  MessageCircle,
  UserPlus,
  Bell,
  Loader2,
} from 'lucide-react';
import { NotificationItem, User } from '../types';
import { isAllowedNotification } from '../utils/movixaEngagement';

interface NotificationsModalProps {
  currentUser?: User | null;
  notifications: NotificationItem[];
  followerIds: Set<string>;
  followingIds: Set<string>;
  inFlightUserIds?: Set<string>;
  onToggleFollow: (userId: string) => void;
  onAcceptFollowRequest?: (requester: User) => void;
  onDeclineFollowRequest?: (requesterId: string) => void;
  onOpenUserProfile?: (user: User) => void;
  onOpenNotificationTarget?: (notif: NotificationItem) => void;
  onMarkRead?: (notifId: string) => void;
  onClose: () => void;
  onClearAll: () => void;
}

type RecencyGroupKey = 'today' | 'last_7_days' | 'last_30_days';

interface GroupedNotifications {
  key: RecencyGroupKey;
  label: string;
  items: NotificationItem[];
}

function formatCompactRelativeTime(createdAtMs?: number, fallback?: string): string {
  if (!createdAtMs || !Number.isFinite(createdAtMs) || createdAtMs <= 0) {
    return fallback || 'Now';
  }
  const diffSec = Math.max(0, Math.floor((Date.now() - createdAtMs) / 1000));
  if (diffSec < 60) return 'Now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  const diffWeek = Math.floor(diffDay / 7);
  return `${diffWeek}w`;
}

function groupByRecency(items: NotificationItem[]): GroupedNotifications[] {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const thirtyDaysAgo = now.getTime() - 30 * 24 * 60 * 60 * 1000;

  const today: NotificationItem[] = [];
  const last7Days: NotificationItem[] = [];
  const last30Days: NotificationItem[] = [];

  items.forEach((item) => {
    const ts = item.createdAtMs && Number.isFinite(item.createdAtMs) ? item.createdAtMs : 0;
    if (!ts || ts >= startOfToday) {
      today.push(item);
    } else if (ts >= sevenDaysAgo) {
      last7Days.push(item);
    } else if (ts >= thirtyDaysAgo) {
      last30Days.push(item);
    }
  });

  const groups: GroupedNotifications[] = [];
  if (today.length > 0) groups.push({ key: 'today', label: 'Today', items: today });
  if (last7Days.length > 0) {
    groups.push({ key: 'last_7_days', label: 'Last 7 days', items: last7Days });
  }
  if (last30Days.length > 0) {
    groups.push({ key: 'last_30_days', label: 'Last 30 days', items: last30Days });
  }
  return groups;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  currentUser,
  notifications,
  followerIds,
  followingIds,
  inFlightUserIds,
  onToggleFollow,
  onAcceptFollowRequest,
  onDeclineFollowRequest,
  onOpenUserProfile,
  onOpenNotificationTarget,
  onMarkRead,
  onClose,
  onClearAll,
}) => {
  // Double-enforce strict allowlist & self-exclusion at render time
  const allowedNotifications = useMemo(() => {
    return notifications
      .filter((n) => isAllowedNotification(n, currentUser?.id, currentUser?.username))
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }, [notifications, currentUser?.id, currentUser?.username]);

  const groupedSections = useMemo(
    () => groupByRecency(allowedNotifications),
    [allowedNotifications]
  );

  const hasUnread = allowedNotifications.some((n) => !n.read);

  const handleRowActivate = (notif: NotificationItem) => {
    if (!notif.read && onMarkRead) {
      onMarkRead(notif.id);
    }
    if (notif.type === 'follow' || notif.type === 'follow_request') {
      onOpenUserProfile?.(notif.user);
      return;
    }
    if (onOpenNotificationTarget) {
      onOpenNotificationTarget(notif);
    } else {
      onOpenUserProfile?.(notif.user);
    }
  };

  const renderActionText = (notif: NotificationItem) => {
    if (notif.type === 'follow_request') {
      return 'requested to follow you.';
    }
    if (notif.type === 'follow') {
      return 'started following you.';
    }
    if (notif.type === 'story_like' || (notif.type === 'like' && notif.itemType === 'story')) {
      return 'liked your story.';
    }
    if (notif.type === 'comment_like') {
      return notif.commentPreview
        ? `liked your comment: ${notif.commentPreview}`
        : 'liked your comment.';
    }
    if (notif.type === 'reply') {
      return notif.commentPreview
        ? `replied to your comment: ${notif.commentPreview}`
        : 'replied to your comment.';
    }
    return notif.commentPreview ? `commented: ${notif.commentPreview}` : 'commented.';
  };

  const renderTypeBadge = (notif: NotificationItem) => {
    const isStoryLike =
      notif.type === 'story_like' || (notif.type === 'like' && notif.itemType === 'story');
    const isCommentLike = notif.type === 'comment_like';
    const isCommentOrReply = notif.type === 'comment' || notif.type === 'reply';
    const isFollowOrRequest = notif.type === 'follow' || notif.type === 'follow_request';

    if (isStoryLike || isCommentLike) {
      return <Heart size={10} className="fill-pink-500 text-pink-500" />;
    }
    if (isCommentOrReply) {
      return <MessageCircle size={10} className="text-sky-400" />;
    }
    if (isFollowOrRequest) {
      return <UserPlus size={10} className="text-emerald-400" />;
    }
    return null;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex flex-col w-full h-[100dvh] select-none overflow-hidden animate-in slide-in-from-right-6 duration-200"
      role="dialog"
      aria-label="Notifications"
    >
      {/* FULL-SCREEN INSTAGRAM-STYLE TOP HEADER */}
      <header className="px-2 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-zinc-900 bg-black/95 backdrop-blur-md flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-white hover:bg-zinc-900 rounded-full transition-colors"
            aria-label="Back"
          >
            <ChevronLeft size={24} />
          </button>
          <h1 className="text-lg font-bold text-white tracking-tight">Notifications</h1>
          {hasUnread && (
            <span className="ml-1.5 w-2 h-2 rounded-full bg-pink-500 shrink-0" aria-label="Unread notifications" />
          )}
        </div>

        {hasUnread && (
          <button
            type="button"
            onClick={onClearAll}
            className="px-3 py-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 transition-colors"
          >
            Mark all read
          </button>
        )}
      </header>

      {/* SCROLLABLE NOTIFICATIONS FEED */}
      <div className="flex-1 overflow-y-auto no-scrollbar pb-[max(2rem,env(safe-area-inset-bottom))]">
        {groupedSections.length === 0 ? (
          <div className="h-full min-h-[380px] flex flex-col items-center justify-center px-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-full border border-zinc-800 bg-zinc-950 flex items-center justify-center">
              <Bell size={26} className="text-zinc-500" />
            </div>
            <p className="text-base font-bold text-white">No notifications yet</p>
            <p className="text-xs text-zinc-500 max-w-xs leading-relaxed">
              Follows, follow requests, story likes, comments, replies, and comment likes will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-900/60">
            {groupedSections.map((section) => (
              <section key={section.key} className="py-2">
                <h2 className="px-4 pt-2 pb-1.5 text-sm font-bold text-white">
                  {section.label}
                </h2>
                <div className="space-y-0.5">
                  {section.items.map((notif) => {
                    const otherFollowsMe = followerIds.has(notif.user.id);
                    const iFollowOther = followingIds.has(notif.user.id);
                    const isBusy = Boolean(inFlightUserIds?.has(notif.user.id));
                    const isFollowRequest = notif.type === 'follow_request';
                    const isFollow = notif.type === 'follow';
                    const relTime = formatCompactRelativeTime(notif.createdAtMs, notif.timestamp);

                    return (
                      <div
                        key={notif.id}
                        onClick={() => handleRowActivate(notif)}
                        className={`flex items-center justify-between gap-3 px-4 py-2.5 transition-colors cursor-pointer ${
                          !notif.read ? 'bg-zinc-900/55 hover:bg-zinc-900/75' : 'hover:bg-zinc-950'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!notif.read && onMarkRead) onMarkRead(notif.id);
                              onOpenUserProfile?.(notif.user);
                            }}
                            className="relative shrink-0"
                            aria-label={`Open ${notif.user.username}'s profile`}
                          >
                            <img
                              src={notif.user.avatar}
                              alt={notif.user.username}
                              className="w-11 h-11 rounded-full object-cover border border-zinc-800"
                            />
                            <span className="absolute -bottom-0.5 -right-0.5 w-[18px] h-[18px] rounded-full bg-zinc-950 border border-zinc-800 flex items-center justify-center">
                              {renderTypeBadge(notif)}
                            </span>
                          </button>

                          <div className="text-[13px] leading-snug min-w-0 flex-1">
                            <p className="text-white break-words line-clamp-3">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!notif.read && onMarkRead) onMarkRead(notif.id);
                                  onOpenUserProfile?.(notif.user);
                                }}
                                className="font-bold text-white hover:underline mr-1"
                              >
                                {notif.user.username}
                              </button>
                              <span className="text-zinc-200">{renderActionText(notif)}</span>
                              <span className="text-zinc-500 ml-1.5 text-xs font-normal whitespace-nowrap">
                                {relTime}
                              </span>
                            </p>
                          </div>
                        </div>

                        {/* RIGHT-SIDE ACTION / THUMBNAIL */}
                        <div className="flex items-center gap-2 shrink-0">
                          {!notif.read && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0"
                              aria-label="Unread"
                            />
                          )}

                          {isFollowRequest ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!notif.read && onMarkRead) onMarkRead(notif.id);
                                  onAcceptFollowRequest?.(notif.user);
                                }}
                                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-600 text-white disabled:opacity-60 flex items-center gap-1 transition-colors"
                              >
                                {isBusy && <Loader2 size={12} className="animate-spin" />}
                                <span>Accept</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeclineFollowRequest?.(notif.user.id);
                                }}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 disabled:opacity-60 transition-colors"
                              >
                                Decline
                              </button>
                            </div>
                          ) : isFollow && (otherFollowsMe || iFollowOther) ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!notif.read && onMarkRead) onMarkRead(notif.id);
                                onToggleFollow(notif.user.id);
                              }}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 flex items-center gap-1 ${
                                iFollowOther
                                  ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700'
                                  : 'bg-sky-500 hover:bg-sky-600 text-white'
                              }`}
                            >
                              {isBusy && <Loader2 size={12} className="animate-spin" />}
                              <span>{iFollowOther ? 'Following' : 'Follow back'}</span>
                            </button>
                          ) : notif.targetMediaUrl ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRowActivate(notif);
                              }}
                              className="w-11 h-11 rounded-lg overflow-hidden border border-zinc-800 shrink-0 block"
                              aria-label="Open media"
                            >
                              <img
                                src={notif.targetMediaUrl}
                                alt="Preview"
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
