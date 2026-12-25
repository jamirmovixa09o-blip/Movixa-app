import React, { useEffect, useRef, useState } from 'react';
import {
  Grid,
  Bookmark,
  Film,
  Repeat2,
  Play,
  Menu,
  ChevronDown,
  Lock,
  Sparkles,
  Link as LinkIcon,
  Plus,
  PlusCircle,
  LogOut,
  Check,
  TrendingUp,
  X,
  Image as ImageIcon,
  Camera,
} from 'lucide-react';
import { User, Post, Reel, HighlightItem } from '../types';
import { FollowersListModal } from './FollowersListModal';
import { SettingsAndActivity, SettingsDetailId } from './SettingsAndActivity';
import { useBackHandler } from '../utils/backNavigation';
import { getCropMediaStyle } from '../utils/cropTransform';
import { isLikelyImageUrl, isVideoMediaUrl } from '../utils/localVideoStore';
import { isVideoPost } from '../utils/movixaReels';

interface ProfileViewProps {
  currentUser: User;
  posts: Post[];
  reels: Reel[];
  highlights: HighlightItem[];
  allUsers: User[];
  followersUsers: User[];
  followingUsers: User[];
  followingIds: Set<string>;
  totalReelViews: number;
  totalLikes: number;
  totalComments: number;
  totalShares: number;
  onToggleFollow: (userId: string) => void;
  onOpenEditProfile: () => void;
  onOpenPost: (post: Post) => void;
  onOpenReel: (reel: Reel) => void;
  onCreatePost: () => void;
  onCreateStory?: () => void;
  onCreateReel?: () => void;
  onToggleSavePost?: (postId: string) => void;
  onToggleSaveReel?: (reelId: string) => void;
  onLogout?: () => void;
  onAddAccount?: () => void;
  onUpdatePrivacy?: (isPrivate: boolean) => void;
  onOpenUserProfile?: (user: User) => void;
  onRemoveFollower?: (userId: string) => void;
  inFlightFollowIds?: Set<string>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  posts,
  reels,
  highlights,
  allUsers,
  followersUsers,
  followingUsers,
  followingIds,
  totalReelViews,
  totalLikes,
  totalComments,
  totalShares,
  onToggleFollow,
  onOpenEditProfile,
  onOpenPost,
  onOpenReel,
  onCreatePost,
  onCreateStory,
  onCreateReel,
  onToggleSavePost,
  onToggleSaveReel,
  onLogout,
  onAddAccount,
  onUpdatePrivacy,
  onOpenUserProfile,
  onRemoveFollower,
  inFlightFollowIds,
}) => {
  const [activeTab, setActiveTab] = useState<'posts' | 'exclusive' | 'reels' | 'reposts'>('posts');
  const [showSettingsScreen, setShowSettingsScreen] = useState(false);
  const [settingsInitialDetail, setSettingsInitialDetail] = useState<SettingsDetailId | null>(null);
  const [showAccountSheet, setShowAccountSheet] = useState(false);
  const [showCreateSheet, setShowCreateSheet] = useState(false);
  const [toast, setToast] = useState('');

  // Followers / Following Modal State
  const [showFollowersModal, setShowFollowersModal] = useState(false);
  const [followersModalTab, setFollowersModalTab] = useState<'followers' | 'following'>('followers');

  // Sync local privacy flag from currentUser
  const [isAccountPrivate, setIsAccountPrivate] = useState<boolean>(Boolean(currentUser.isPrivate));
  useEffect(() => {
    setIsAccountPrivate(Boolean(currentUser.isPrivate));
  }, [currentUser.isPrivate]);

  useBackHandler(showFollowersModal, () => setShowFollowersModal(false), 30);
  useBackHandler(showAccountSheet, () => setShowAccountSheet(false), 30);
  useBackHandler(showCreateSheet, () => setShowCreateSheet(false), 30);
  useBackHandler(showSettingsScreen, () => {
    setShowSettingsScreen(false);
    setSettingsInitialDetail(null);
  }, 20);

  const tabsRef = useRef<HTMLDivElement | null>(null);
  const myPosts = posts.filter((p) => p.userId === currentUser.id);
  const myPhotoPosts = myPosts.filter((p) => !isVideoPost(p));
  const isStrictVideoReel = (r: Reel) =>
    r.mediaType === 'video' || r.isReel === true || isVideoMediaUrl(r.videoUrl);
  const myReels = reels.filter((r) => r.userId === currentUser.id && isStrictVideoReel(r));
  const reelById = new Map<string, Reel>();
  reels.forEach((r) => {
    if (!isStrictVideoReel(r)) return;
    reelById.set(r.id, r);
    if (r.sourcePostId) {
      reelById.set(r.sourcePostId, r);
    }
  });
  const formatViewCount = (views: number) =>
    views >= 1000000
      ? `${(views / 1000000).toFixed(1)}M`
      : views >= 1000
      ? `${(views / 1000).toFixed(1)}K`
      : Math.round(views).toString();
  const savedPosts = posts.filter((p) => p.isSaved);
  const savedPostIdSet = new Set(savedPosts.map((p) => p.id));
  const savedReels = reels.filter(
    (r) =>
      r.isSaved &&
      isStrictVideoReel(r) &&
      !savedPostIdSet.has(r.id) &&
      !(r.sourcePostId && savedPostIdSet.has(r.sourcePostId))
  );
  const hasSavedItems = savedPosts.length > 0 || savedReels.length > 0;
  const followersList = followersUsers.map((u) => ({
    ...u,
    isFollowing: followingIds.has(u.id),
  }));
  const followingList = followingUsers.map((u) => ({
    ...u,
    isFollowing: true,
  }));

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 2000);
  };

  const openSettings = (detail: SettingsDetailId | null = null) => {
    setSettingsInitialDetail(detail);
    setShowSettingsScreen(true);
  };

  const handleUpdatePrivacy = (next: boolean) => {
    setIsAccountPrivate(next);
    if (onUpdatePrivacy) {
      onUpdatePrivacy(next);
    }
  };

  const handleOpenFollowModal = (tab: 'followers' | 'following') => {
    setFollowersModalTab(tab);
    setShowFollowersModal(true);
  };

  const handleToggleFollowUser = (userId: string) => {
    onToggleFollow(userId);
  };

  const handleShareProfile = () => {
    const profileUrl = `${window.location.origin}/?u=${encodeURIComponent(currentUser.username)}`;
    navigator.clipboard?.writeText(profileUrl).catch(() => {});
    showToast('Profile link copied to clipboard');
  };

  const autoDefaultBio = `New on Movixa | ${currentUser.name}`.trim().toLowerCase();
  const displayBio =
    currentUser.bio && currentUser.bio.trim().toLowerCase() === autoDefaultBio
      ? 'New on Movixa |'
      : currentUser.bio;

  return (
    <div className="w-full px-3 pt-0 text-white select-none pb-12">
      {/* Inline Toast Notification (replaces window.alert) */}
      {toast && (
        <div className="mb-2 px-3 py-2 rounded-xl bg-pink-500/20 border border-pink-500/40 text-pink-200 text-xs flex items-center gap-2 animate-in fade-in duration-150">
          <Check size={14} className="shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* TOP BAR: "+" LEFT, USERNAME DROPDOWN CENTER, MENU RIGHT */}
      <div className="flex items-center justify-between pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 border-b border-zinc-900 mb-3">
        <button
          type="button"
          onClick={() => setShowCreateSheet(true)}
          className="p-1.5 -ml-1 text-zinc-200 hover:text-white rounded-lg hover:bg-zinc-900 transition-colors"
          aria-label="Create"
          title="Create"
        >
          <Plus size={24} strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={() => setShowAccountSheet(true)}
          className="flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-zinc-900/80 transition-colors min-w-0 max-w-[65%]"
          title="Switch or manage account"
        >
          {isAccountPrivate && <Lock size={14} className="text-zinc-300 shrink-0" />}
          <span className="font-bold text-base text-white tracking-tight truncate">
            {currentUser.username}
          </span>
          {currentUser.verified && (
            <span className="w-3.5 h-3.5 bg-blue-500 text-white rounded-full flex items-center justify-center text-[9px] font-bold shrink-0">
              ✓
            </span>
          )}
          <ChevronDown size={16} className="text-zinc-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => openSettings(null)}
          className="p-1.5 -mr-1 text-zinc-200 hover:text-white rounded-lg hover:bg-zinc-900 transition-colors active:scale-95"
          aria-label="Settings and activity"
          title="Settings and activity"
        >
          <Menu size={24} strokeWidth={2} />
        </button>
      </div>

      {/* PROFILE HEADER */}
      <div className="space-y-3.5 pb-4 border-b border-zinc-900">
        <div className="flex items-center justify-between gap-4">
          {/* Avatar with Story/Vibe Ring */}
          <button
            type="button"
            onClick={() => (onCreateStory ? onCreateStory() : onCreatePost())}
            className="relative shrink-0 group"
            title="Add to story"
          >
            <div className="w-20 h-20 rounded-full p-[2.5px] bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 shadow-lg shadow-pink-500/15">
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                className="w-full h-full object-cover rounded-full border-2 border-black"
              />
            </div>
            {currentUser.statusEmoji ? (
              <span className="absolute -bottom-0.5 -right-0.5 text-xs bg-zinc-900 border border-zinc-700 rounded-full w-6 h-6 flex items-center justify-center shadow">
                {currentUser.statusEmoji}
              </span>
            ) : (
              <span className="absolute -bottom-0.5 -right-0.5 bg-blue-500 border-2 border-black rounded-full w-5 h-5 flex items-center justify-center text-white">
                <Plus size={12} strokeWidth={3} />
              </span>
            )}
          </button>

          {/* Display Name Above Stats + Stats Row */}
          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="font-bold text-sm text-white truncate">{currentUser.name}</p>
              {isAccountPrivate && (
                <span className="text-[10px] bg-zinc-900 text-zinc-400 px-1.5 py-0.5 rounded-full border border-zinc-800 shrink-0">
                  Private
                </span>
              )}
            </div>

            {/* Stats: Posts, Followers, Following */}
            <div className="grid grid-cols-3 gap-2 items-center text-left">
              <div>
                <p className="font-bold text-base text-white leading-tight">{myPosts.length}</p>
                <p className="text-xs text-zinc-400">posts</p>
              </div>

              <button
                type="button"
                onClick={() => handleOpenFollowModal('followers')}
                className="hover:opacity-75 active:scale-95 transition-all text-left"
              >
                <p className="font-bold text-base text-white leading-tight">
                  {followersList.length.toLocaleString()}
                </p>
                <p className="text-xs text-zinc-400">followers</p>
              </button>

              <button
                type="button"
                onClick={() => handleOpenFollowModal('following')}
                className="hover:opacity-75 active:scale-95 transition-all text-left"
              >
                <p className="font-bold text-base text-white leading-tight">
                  {followingList.length.toLocaleString()}
                </p>
                <p className="text-xs text-zinc-400">following</p>
              </button>
            </div>
          </div>
        </div>

        {/* Bio, Link, Vibe (Display name sits above the stats row) */}
        {(displayBio || currentUser.website || currentUser.todayVibeStatus) && (
          <div className="space-y-1 text-xs">
            {displayBio && (
              <p className="text-zinc-200 whitespace-pre-line leading-relaxed">{displayBio}</p>
            )}
            {currentUser.website && (
              <a
                href={currentUser.website}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-pink-400 hover:underline font-medium"
              >
                <LinkIcon size={11} />
                <span>{currentUser.website.replace(/^https?:\/\//i, '')}</span>
              </a>
            )}
            {currentUser.todayVibeStatus && (
              <div className="pt-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-zinc-900 border border-zinc-800 text-zinc-200 text-[11px] font-medium rounded-full">
                  <Sparkles size={11} className="text-pink-400" />
                  <span>{currentUser.todayVibeStatus}</span>
                </span>
              </div>
            )}
          </div>
        )}

        {/* Compact Professional Dashboard Card */}
        <button
          type="button"
          onClick={() => openSettings('professional_dashboard')}
          className="w-full p-3 rounded-xl bg-zinc-900/90 hover:bg-zinc-900 border border-zinc-800/90 text-left transition-colors flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-bold text-white">Professional dashboard</p>
            <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
              {totalReelViews.toLocaleString()} unique views across your Reels
            </p>
          </div>
          <TrendingUp size={16} className="text-pink-400 shrink-0" />
        </button>

        {/* Action Row: Edit profile, Share profile, Reels */}
        <div className="grid grid-cols-3 gap-2 pt-0.5">
          <button
            type="button"
            onClick={onOpenEditProfile}
            className="w-full py-2 bg-zinc-800/90 hover:bg-zinc-700 active:bg-zinc-600 text-xs font-semibold rounded-lg text-white transition-colors text-center"
          >
            Edit profile
          </button>
          <button
            type="button"
            onClick={handleShareProfile}
            className="w-full py-2 bg-zinc-800/90 hover:bg-zinc-700 active:bg-zinc-600 text-xs font-semibold rounded-lg text-white transition-colors text-center"
          >
            Share profile
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('reels');
              requestAnimationFrame(() => {
                tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              });
            }}
            className="w-full py-2 bg-zinc-800/90 hover:bg-zinc-700 active:bg-zinc-600 text-xs font-semibold rounded-lg text-white transition-colors text-center"
          >
            Reels
          </button>
        </div>
      </div>

      {/* STORY HIGHLIGHTS ROW */}
      <div className="py-3.5 border-b border-zinc-900 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-4 min-w-max">
          {highlights.map((h) => (
            <div key={h.id} className="flex flex-col items-center gap-1 cursor-pointer group">
              <div className="w-15 h-15 rounded-full p-[2px] bg-zinc-800 group-hover:bg-pink-500 transition-colors">
                <img
                  src={h.coverImage}
                  alt={h.title}
                  className="w-14 h-14 object-cover rounded-full border-2 border-black"
                />
              </div>
              <span className="text-[11px] text-zinc-300 group-hover:text-white font-medium">
                {h.title}
              </span>
            </div>
          ))}

          {/* "New" Highlight Tile */}
          <button
            type="button"
            onClick={() => (onCreateStory ? onCreateStory() : onCreatePost())}
            className="flex flex-col items-center gap-1 cursor-pointer group"
          >
            <div className="w-14 h-14 rounded-full border border-zinc-600 flex items-center justify-center text-zinc-200 group-hover:border-white group-hover:text-white transition-colors">
              <Plus size={22} />
            </div>
            <span className="text-[11px] text-zinc-300 group-hover:text-white font-medium">
              New
            </span>
          </button>
        </div>
      </div>

      {/* 4 CONTENT TABS: Photos/Grid, Saved, Reels, Reposts/Tagged */}
      <div ref={tabsRef} className="flex items-center justify-around border-b border-zinc-900 pt-1">
        <button
          type="button"
          onClick={() => setActiveTab('posts')}
          className={`flex-1 flex justify-center py-2.5 border-b-2 transition-all ${
            activeTab === 'posts' ? 'border-white text-white' : 'border-transparent text-zinc-500'
          }`}
          title="Photos"
          aria-label="Photos"
        >
          <Grid size={20} />
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('exclusive')}
          className={`flex-1 flex justify-center py-2.5 border-b-2 transition-all ${
            activeTab === 'exclusive'
              ? 'border-white text-white'
              : 'border-transparent text-zinc-500'
          }`}
          title="Saved"
          aria-label="Saved"
        >
          <Bookmark size={20} />
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reels')}
          className={`flex-1 flex justify-center py-2.5 border-b-2 transition-all ${
            activeTab === 'reels' ? 'border-white text-white' : 'border-transparent text-zinc-500'
          }`}
          title="Reels"
          aria-label="Reels"
        >
          <Film size={20} />
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reposts')}
          className={`flex-1 flex justify-center py-2.5 border-b-2 transition-all ${
            activeTab === 'reposts' ? 'border-white text-white' : 'border-transparent text-zinc-500'
          }`}
          title="Reposts & tagged"
          aria-label="Reposts & tagged"
        >
          <Repeat2 size={20} />
        </button>
      </div>

      {/* TAB CONTENT */}
      <div className="pt-1.5">
        {activeTab === 'posts' &&
          (myPhotoPosts.length === 0 ? (
            <div className="text-center py-12 space-y-2 text-zinc-400">
              <div className="w-14 h-14 mx-auto rounded-full border-2 border-zinc-700 flex items-center justify-center">
                <Camera size={24} className="text-zinc-300" />
              </div>
              <p className="text-sm font-bold text-white">No photos yet</p>
              <p className="text-xs text-zinc-500">
                When you share photos, they will appear here.
              </p>
              <button
                type="button"
                onClick={onCreatePost}
                className="mt-1 text-xs font-semibold text-blue-400 hover:underline"
              >
                Share your first photo
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-0.5">
              {myPhotoPosts.map((post) => {
                const imgSrc =
                  post.images.find((u) => isLikelyImageUrl(u)) ||
                  (isLikelyImageUrl(post.posterUrl) ? post.posterUrl : undefined);
                return (
                  <div
                    key={post.id}
                    onClick={() => onOpenPost(post)}
                    className="group relative aspect-square bg-zinc-900 overflow-hidden cursor-pointer"
                  >
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={post.altText || post.caption}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        style={getCropMediaStyle(post.cropTransform, post.filterStyle)}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-zinc-500">
                        <ImageIcon size={22} />
                      </div>
                    )}
                    {post.images.length > 1 && (
                      <div className="absolute top-1.5 right-1.5 text-white drop-shadow">
                        <Grid size={12} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}

        {activeTab === 'exclusive' && (
          <div className="pt-1">
            {hasSavedItems ? (
              <div className="grid grid-cols-3 gap-0.5">
                {savedReels.map((reel) => {
                  const posterSrc = isLikelyImageUrl(reel.posterUrl) ? reel.posterUrl : undefined;
                  return (
                    <div
                      key={`saved_reel_${reel.id}`}
                      onClick={() => onOpenReel(reel)}
                      className="group relative aspect-square bg-zinc-900 overflow-hidden cursor-pointer"
                    >
                      {posterSrc ? (
                        <img
                          src={posterSrc}
                          alt={reel.caption}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-zinc-500">
                          <Film size={22} />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />
                      <span className="absolute top-1.5 right-1.5 text-white drop-shadow">
                        <Film size={12} />
                      </span>
                      <div className="absolute bottom-1.5 left-1.5 text-white flex items-center gap-1 text-[11px] font-bold drop-shadow">
                        <Play size={10} className="fill-white shrink-0" />
                        <span>{formatViewCount(reel.viewsCount || 0)}</span>
                      </div>
                    </div>
                  );
                })}
                {savedPosts.map((post) => {
                  const isVideo = isVideoPost(post);
                  const posterSrc = isLikelyImageUrl(post.posterUrl)
                    ? post.posterUrl
                    : post.images.find((u) => isLikelyImageUrl(u));
                  const linkedViews = reelById.get(post.id)?.viewsCount || 0;
                  return (
                    <div
                      key={`saved_post_${post.id}`}
                      onClick={() => onOpenPost(post)}
                      className="relative aspect-square bg-zinc-900 overflow-hidden cursor-pointer"
                    >
                      {posterSrc ? (
                        <img
                          src={posterSrc}
                          alt={post.altText || post.caption}
                          className="w-full h-full object-cover"
                          style={getCropMediaStyle(post.cropTransform, post.filterStyle)}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-zinc-500">
                          {isVideo ? <Film size={22} /> : <ImageIcon size={22} />}
                        </div>
                      )}
                      {isVideo && (
                        <>
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />
                          <span className="absolute top-1.5 right-1.5 text-white drop-shadow">
                            <Film size={12} />
                          </span>
                          <div className="absolute bottom-1.5 left-1.5 text-white flex items-center gap-1 text-[11px] font-bold drop-shadow">
                            <Play size={10} className="fill-white shrink-0" />
                            <span>{formatViewCount(linkedViews)}</span>
                          </div>
                        </>
                      )}
                      {!isVideo && (
                        <span className="absolute top-1.5 right-1.5 text-white drop-shadow">
                          <Bookmark size={12} className="fill-white" />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-12 space-y-2 text-zinc-400">
                <div className="w-14 h-14 mx-auto rounded-full border-2 border-zinc-700 flex items-center justify-center">
                  <Bookmark size={22} className="text-zinc-300" />
                </div>
                <p className="text-sm font-bold text-white">No saved items yet</p>
                <p className="text-xs text-zinc-500">
                  Bookmark Reels or posts to save them here.
                </p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'reels' && (
          <div className="space-y-2">
            {myReels.length === 0 ? (
              <div className="text-center py-12 space-y-2 text-zinc-400">
                <Film size={28} className="mx-auto text-zinc-500" />
                <p className="text-sm font-bold text-white">No Reels yet</p>
                <p className="text-xs text-zinc-500">Create your first vertical Reel.</p>
                {onCreateReel && (
                  <button
                    type="button"
                    onClick={onCreateReel}
                    className="mt-1 text-xs font-semibold text-pink-400 hover:underline"
                  >
                    Open Reels Studio
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between px-1 text-[11px] text-zinc-400">
                  <span className="flex items-center gap-1.5 font-semibold text-zinc-300">
                    <Play size={11} className="fill-pink-500 text-pink-500" />
                    <span>Reels Views</span>
                  </span>
                  <span className="text-zinc-300 font-mono text-[10px]">
                    {totalReelViews.toLocaleString()} total
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-0.5">
                  {myReels.map((reel) => {
                    const posterSrc = isLikelyImageUrl(reel.posterUrl) ? reel.posterUrl : undefined;
                    return (
                      <div
                        key={reel.id}
                        onClick={() => onOpenReel(reel)}
                        className="group relative aspect-[9/16] bg-zinc-900 overflow-hidden cursor-pointer"
                      >
                        {posterSrc ? (
                          <img
                            src={posterSrc}
                            alt={reel.caption}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-zinc-500">
                            <Film size={24} />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />
                        <div className="absolute bottom-1.5 left-1.5 text-white flex items-center gap-1 text-[11px] font-bold drop-shadow">
                          <Play size={10} className="fill-white shrink-0" />
                          <span>{formatViewCount(reel.viewsCount || 0)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'reposts' && (
          <div className="text-center py-12 text-zinc-500 space-y-1.5">
            <Repeat2 size={28} className="mx-auto text-zinc-400" />
            <p className="text-sm text-white font-bold">Reposts &amp; tagged posts</p>
            <p className="text-xs text-zinc-500">
              Posts you repost or are tagged in will appear here.
            </p>
          </div>
        )}
      </div>

      {/* QUICK CREATE SHEET ("+" button on Profile top bar) */}
      {showCreateSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center"
          onClick={() => setShowCreateSheet(false)}
        >
          <div
            className="w-full max-w-sm bg-zinc-950 border-t border-zinc-800 rounded-t-3xl p-4 space-y-2 pb-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-zinc-700 rounded-full mx-auto mb-2" />
            <div className="flex items-center justify-between pb-2 border-b border-zinc-900">
              <span className="font-bold text-sm text-white">Create</span>
              <button
                type="button"
                onClick={() => setShowCreateSheet(false)}
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowCreateSheet(false);
                if (onCreateReel) onCreateReel();
                else onCreatePost();
              }}
              className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-900 text-sm text-white"
            >
              <Film size={20} className="text-pink-400" />
              <span>Reel</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCreateSheet(false);
                onCreatePost();
              }}
              className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-900 text-sm text-white"
            >
              <ImageIcon size={20} className="text-purple-400" />
              <span>Post</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCreateSheet(false);
                if (onCreateStory) onCreateStory();
                else onCreatePost();
              }}
              className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-900 text-sm text-white"
            >
              <Sparkles size={20} className="text-amber-400" />
              <span>Story</span>
            </button>
          </div>
        </div>
      )}

      {/* QUICK ACCOUNT DROPDOWN SHEET (Username header button) */}
      {showAccountSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center"
          onClick={() => setShowAccountSheet(false)}
        >
          <div
            className="w-full max-w-sm bg-zinc-950 border-t border-zinc-800 rounded-t-3xl p-4 space-y-2 pb-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-zinc-700 rounded-full mx-auto mb-2" />
            <div className="flex items-center justify-between p-2 rounded-xl bg-zinc-900/70">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={currentUser.avatar}
                  alt={currentUser.username}
                  className="w-10 h-10 rounded-full object-cover border border-pink-500/60"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{currentUser.username}</p>
                  <p className="text-[11px] text-zinc-400 truncate">{currentUser.name}</p>
                </div>
              </div>
              <Check size={18} className="text-pink-400 shrink-0" />
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAccountSheet(false);
                if (onAddAccount) onAddAccount();
                else if (onLogout) onLogout();
              }}
              className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-900 text-sm text-white"
            >
              <PlusCircle size={20} className="text-blue-400" />
              <span>Add account</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowAccountSheet(false);
                if (onLogout) onLogout();
              }}
              className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-red-950/30 text-sm font-semibold text-red-400"
            >
              <LogOut size={20} />
              <span>Log out @{currentUser.username}</span>
            </button>
          </div>
        </div>
      )}

      {/* FULL-SCREEN SETTINGS AND ACTIVITY MENU */}
      {showSettingsScreen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center md:p-4">
          <div className="relative w-full h-full md:w-[400px] md:h-[820px] md:rounded-[34px] overflow-hidden bg-black md:border md:border-zinc-800 shadow-2xl">
            <SettingsAndActivity
              currentUser={{ ...currentUser, isPrivate: isAccountPrivate }}
              allUsers={allUsers}
              posts={posts}
              reels={reels}
              realInsights={{
                views: totalReelViews,
                likes: totalLikes,
                comments: totalComments,
                shares: totalShares,
                followers: followersList.length,
                following: followingList.length,
                reelsCount: myReels.length,
                postsCount: myPosts.length,
              }}
              initialDetail={settingsInitialDetail}
              onClose={() => {
                setShowSettingsScreen(false);
                setSettingsInitialDetail(null);
              }}
              onUpdatePrivacy={handleUpdatePrivacy}
              onOpenPost={onOpenPost}
              onOpenReel={onOpenReel}
              onToggleSavePost={onToggleSavePost}
              onToggleSaveReel={onToggleSaveReel}
              onOpenEditProfile={onOpenEditProfile}
              onAddAccount={() => {
                if (onAddAccount) onAddAccount();
                else if (onLogout) onLogout();
              }}
              onLogout={() => {
                if (onLogout) onLogout();
              }}
            />
          </div>
        </div>
      )}

      {/* FOLLOWERS / FOLLOWING LIST MODAL */}
      {showFollowersModal && (
        <FollowersListModal
          initialTab={followersModalTab}
          username={currentUser.username}
          followers={followersList}
          following={followingList}
          currentUserId={currentUser.id}
          inFlightUserIds={inFlightFollowIds}
          onClose={() => setShowFollowersModal(false)}
          onToggleFollow={handleToggleFollowUser}
          onSelectUser={(target) => {
            setShowFollowersModal(false);
            onOpenUserProfile?.(target);
          }}
          onRemoveFollower={onRemoveFollower}
        />
      )}
    </div>
  );
};
