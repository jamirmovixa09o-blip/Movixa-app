import React, { useState } from 'react';
import {
  ChevronLeft,
  Grid,
  Play,
  UserCheck,
  Link as LinkIcon,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { User, Post, Reel } from '../types';
import { getCropMediaStyle } from '../utils/cropTransform';

interface UserProfileModalProps {
  user: User;
  currentUserId: string;
  posts: Post[];
  reels: Reel[];
  isFollowing: boolean;
  followersCount: number;
  followingCount: number;
  onClose: () => void;
  onOpenPost: (post: Post) => void;
  onOpenReel: (reel: Reel) => void;
  onOpenDirectChat?: (user: User) => void;
  onToggleFollow?: (userId: string) => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  user,
  currentUserId,
  posts,
  reels,
  isFollowing,
  followersCount,
  followingCount,
  onClose,
  onOpenPost,
  onOpenReel,
  onOpenDirectChat,
  onToggleFollow,
}) => {
  const [activeTab, setActiveTab] = useState<'posts' | 'reels' | 'tagged'>('reels');

  const userPosts = posts.filter((p) => p.userId === user.id || p.username === user.username);
  const userReels = reels.filter((r) => r.userId === user.id || r.username === user.username);
  const totalReelViews = userReels.reduce((acc, r) => acc + (r.viewsCount || 0), 0);
  const isSelf = user.id === currentUserId;

  const formatCount = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return Math.round(num).toString();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col select-none overflow-hidden animate-in slide-in-from-right-8 duration-200">
      {/* TOP HEADER */}
      <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between bg-black/90 backdrop-blur-md shrink-0">
        <button
          onClick={onClose}
          className="text-white hover:text-pink-400 p-1.5 -ml-1.5 rounded-full hover:bg-zinc-900 transition-colors"
          title="Back"
        >
          <ChevronLeft size={24} />
        </button>

        <div className="flex items-center gap-1.5">
          <span className="font-bold text-sm text-white">{user.username}</span>
          {user.verified && (
            <span className="w-3.5 h-3.5 bg-blue-500 text-white rounded-full flex items-center justify-center text-[8px] font-bold">
              ✓
            </span>
          )}
        </div>

        <div className="w-8" />
      </div>

      {/* SCROLLABLE PROFILE CONTENT */}
      <div className="flex-1 overflow-y-auto no-scrollbar pb-16 px-4 py-3 space-y-4">
        {/* AVATAR & STATS */}
        <div className="flex items-center justify-between gap-4">
          <div className="relative shrink-0">
            <div className="w-20 h-20 rounded-full p-[2.5px] bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 shadow-md">
              <img
                src={user.avatar}
                alt={user.name}
                className="w-full h-full object-cover rounded-full border-2 border-black"
              />
            </div>
            {user.statusEmoji && (
              <span className="absolute -bottom-1 -right-1 text-xs bg-zinc-900 border border-zinc-700 rounded-full w-5 h-5 flex items-center justify-center shadow">
                {user.statusEmoji}
              </span>
            )}
          </div>

          <div className="flex-1 flex items-center justify-around text-center">
            <div>
              <p className="font-bold text-base text-white">{userPosts.length}</p>
              <p className="text-xs text-zinc-400">posts</p>
            </div>
            <div>
              <p className="font-bold text-base text-white">{followersCount.toLocaleString()}</p>
              <p className="text-xs text-zinc-400">followers</p>
            </div>
            <div>
              <p className="font-bold text-base text-white">{followingCount.toLocaleString()}</p>
              <p className="text-xs text-zinc-400">following</p>
            </div>
          </div>
        </div>

        {/* BIO & WEBSITE */}
        <div className="space-y-1 text-xs">
          <p className="font-bold text-sm text-white">{user.name}</p>
          <p className="text-zinc-200 whitespace-pre-line leading-relaxed">{user.bio}</p>

          {user.website && (
            <a
              href={user.website}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-pink-400 hover:underline font-medium"
            >
              <LinkIcon size={11} />
              <span>{user.website.replace(/^https?:\/\//i, '')}</span>
            </a>
          )}

          {user.todayVibeStatus && (
            <div className="pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-pink-950/60 to-purple-950/60 border border-pink-500/30 text-pink-300 text-[11px] font-medium rounded-full shadow-sm">
                <Sparkles size={11} className="text-amber-400" />
                <span>{user.todayVibeStatus}</span>
              </span>
            </div>
          )}
        </div>

        {/* ACTION BUTTONS: Follow (hidden on self) & Message */}
        {!isSelf && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={() => onToggleFollow && onToggleFollow(user.id)}
              className={`w-full py-1.5 text-xs font-semibold rounded-lg transition-all text-center ${
                isFollowing
                  ? 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                  : 'bg-gradient-to-r from-pink-500 to-purple-600 text-white hover:from-pink-600 hover:to-purple-700 shadow'
              }`}
            >
              {isFollowing ? 'Following' : 'Follow'}
            </button>

            <button
              onClick={() => onOpenDirectChat && onOpenDirectChat(user)}
              className="w-full py-1.5 bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-600 text-xs font-semibold rounded-lg text-white transition-colors text-center flex items-center justify-center gap-1.5"
            >
              <MessageCircle size={14} />
              <span>Message</span>
            </button>
          </div>
        )}

        {/* PROFILE TABS (Posts, Reels, Tagged) */}
        <div className="flex items-center justify-around text-xs font-semibold uppercase border-b border-zinc-800 pt-2">
          <button
            onClick={() => setActiveTab('reels')}
            className={`flex-1 flex justify-center py-2.5 border-b-2 transition-all ${
              activeTab === 'reels' ? 'border-white text-white' : 'border-transparent text-zinc-500'
            }`}
            title="Reels & Views"
          >
            <Play size={18} />
          </button>

          <button
            onClick={() => setActiveTab('posts')}
            className={`flex-1 flex justify-center py-2.5 border-b-2 transition-all ${
              activeTab === 'posts' ? 'border-white text-white' : 'border-transparent text-zinc-500'
            }`}
            title="Posts"
          >
            <Grid size={18} />
          </button>

          <button
            onClick={() => setActiveTab('tagged')}
            className={`flex-1 flex justify-center py-2.5 border-b-2 transition-all ${
              activeTab === 'tagged' ? 'border-white text-white' : 'border-transparent text-zinc-500'
            }`}
            title="Tagged"
          >
            <UserCheck size={18} />
          </button>
        </div>

        {/* TAB CONTENTS */}
        <div>
          {activeTab === 'reels' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1 text-[11px] text-zinc-400">
                <span className="flex items-center gap-1.5 font-semibold text-zinc-300">
                  <Play size={11} className="fill-pink-500 text-pink-500" />
                  <span>Unique Reel Views</span>
                </span>
                <span className="bg-zinc-900 border border-zinc-800 px-2.5 py-0.5 rounded-full text-zinc-300 font-mono text-[10px]">
                  {formatCount(totalReelViews)} total views
                </span>
              </div>

              {userReels.length === 0 ? (
                <div className="text-center py-10 text-xs text-zinc-500">No Reels yet.</div>
              ) : (
                <div className="grid grid-cols-3 gap-1">
                  {userReels.map((reel) => (
                    <div
                      key={reel.id}
                      onClick={() => onOpenReel(reel)}
                      className="group relative aspect-[9/16] bg-zinc-900 overflow-hidden cursor-pointer"
                    >
                      <img
                        src={reel.posterUrl}
                        alt={reel.caption}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none" />
                      <div className="absolute bottom-1.5 left-1.5 text-white flex items-center gap-1 text-[11px] font-bold drop-shadow">
                        <Play size={10} className="fill-white shrink-0" />
                        <span>{formatCount(reel.viewsCount || 0)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'posts' &&
            (userPosts.length === 0 ? (
              <div className="text-center py-10 text-xs text-zinc-500">No posts yet.</div>
            ) : (
              <div className="grid grid-cols-3 gap-1">
                {userPosts.map((post) => (
                  <div
                    key={post.id}
                    onClick={() => onOpenPost(post)}
                    className="group relative aspect-square bg-zinc-900 overflow-hidden cursor-pointer"
                  >
                    <img
                      src={post.images[0]}
                      alt={post.altText || post.caption}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      style={getCropMediaStyle(post.cropTransform, post.filterStyle)}
                    />
                    {post.images.length > 1 && (
                      <div className="absolute top-1.5 right-1.5 text-white drop-shadow">
                        <Grid size={12} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}

          {activeTab === 'tagged' && (
            <div className="text-center py-12 text-zinc-500">
              <UserCheck size={28} className="mx-auto mb-2 text-zinc-400" />
              <p className="text-xs text-white font-semibold">Photos of @{user.username}</p>
              <p className="text-[11px] text-zinc-500 mt-0.5">No tagged photos yet.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
