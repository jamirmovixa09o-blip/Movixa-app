import React from 'react';
import { X, Heart, MessageCircle, UserPlus, Bell } from 'lucide-react';
import { NotificationItem } from '../types';

interface NotificationsModalProps {
  notifications: NotificationItem[];
  followerIds: Set<string>;
  followingIds: Set<string>;
  onToggleFollow: (userId: string) => void;
  onMarkRead?: (notifId: string) => void;
  onClose: () => void;
  onClearAll: () => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  notifications,
  followerIds,
  followingIds,
  onToggleFollow,
  onMarkRead,
  onClose,
  onClearAll,
}) => {
  const hasUnread = notifications.some((n) => !n.read);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[80vh]">
        {/* HEADER */}
        <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-white">Activity</span>
            {hasUnread && (
              <span className="w-2 h-2 rounded-full bg-pink-500" aria-label="Unread notifications" />
            )}
          </div>

          <div className="flex items-center gap-2">
            {hasUnread && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-[11px] text-zinc-400 hover:text-white transition-colors"
              >
                Mark all as read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="text-zinc-400 hover:text-white p-1 rounded-full hover:bg-zinc-900"
              aria-label="Close notifications"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* NOTIFICATIONS LIST */}
        <div className="flex-1 overflow-y-auto divide-y divide-zinc-900 p-2">
          {notifications.length === 0 ? (
            <div className="py-14 px-6 text-center space-y-2 text-zinc-400">
              <div className="w-12 h-12 mx-auto rounded-full border border-zinc-800 bg-zinc-900/60 flex items-center justify-center">
                <Bell size={20} className="text-zinc-500" />
              </div>
              <p className="text-sm font-semibold text-white">No activity yet</p>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Real likes, comments, and new followers on your posts and Reels will show up here.
              </p>
            </div>
          ) : (
            notifications.map((notif) => {
              const otherFollowsMe = followerIds.has(notif.user.id);
              const iFollowOther = followingIds.has(notif.user.id);
              const showFollowBack = notif.type === 'follow' && otherFollowsMe && !iFollowOther;
              const showFollowing = notif.type === 'follow' && iFollowOther;

              return (
                <div
                  key={notif.id}
                  onClick={() => {
                    if (!notif.read && onMarkRead) {
                      onMarkRead(notif.id);
                    }
                  }}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl transition-colors cursor-pointer ${
                    !notif.read ? 'bg-zinc-900/70' : 'hover:bg-zinc-900/30'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="relative shrink-0">
                      <img
                        src={notif.user.avatar}
                        alt={notif.user.name}
                        className="w-10 h-10 rounded-full object-cover"
                      />
                      <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-zinc-900 border border-zinc-700 flex items-center justify-center text-[9px]">
                        {notif.type === 'like' && <Heart size={10} className="fill-red-500 text-red-500" />}
                        {notif.type === 'comment' && <MessageCircle size={10} className="text-blue-400" />}
                        {notif.type === 'follow' && <UserPlus size={10} className="text-green-400" />}
                      </span>
                    </div>

                    <div className="text-xs space-y-0.5 leading-snug min-w-0">
                      <p className="text-white break-words">
                        <span className="font-bold mr-1">{notif.user.username}</span>
                        <span className="text-zinc-300">
                          {notif.type === 'comment' && notif.commentPreview
                            ? `commented: "${notif.commentPreview}"`
                            : notif.content}
                        </span>
                      </p>
                      <span className="text-[10px] text-zinc-500 block">{notif.timestamp}</span>
                    </div>
                  </div>

                  {notif.type === 'follow' && (showFollowBack || showFollowing) ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFollow(notif.user.id);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                        showFollowing
                          ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700'
                          : 'bg-blue-500 hover:bg-blue-600 text-white'
                      }`}
                    >
                      {showFollowing ? 'Following' : 'Follow Back'}
                    </button>
                  ) : notif.targetMediaUrl ? (
                    <img
                      src={notif.targetMediaUrl}
                      alt="Activity media"
                      className="w-10 h-10 rounded-lg object-cover shrink-0 border border-zinc-800"
                    />
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
