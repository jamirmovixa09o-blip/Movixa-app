import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Volume2,
  VolumeX,
  Bot,
  Star,
  Users,
  Link as LinkIcon,
  Bell,
  ShoppingBag,
  BarChart2,
  MessageSquareQuote,
  UserPlus,
  CalendarClock,
  TrendingUp,
  HeartOff,
  MessageCircleOff,
  Trash2,
  X,
  Play,
  Film,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Post, User } from '../types';
import { audioFocusManager } from '../utils/audioFocusManager';
import { getCropMediaStyle } from '../utils/cropTransform';
import { useBackHandler } from '../utils/backNavigation';
import {
  evictCachedVideoUrl,
  getCachedResolvedVideoUrl,
  isBlobUrl,
  isIdbVideoUrl,
  isLikelyImageUrl,
  isVideoMediaUrl,
  resolveVideoPlaybackUrl,
} from '../utils/localVideoStore';
import {
  formatPostTimestamp,
  isPostOlderThanWeek,
  resolvePostCreatedAt,
} from '../utils/postTimestamp';
import confetti from 'canvas-confetti';

// Shared mute preference so unmuting/muting one post feels natural across the feed
let globalPostAudioMuted = false;

const POLL_VOTES_KEY = 'movixa_poll_votes_v1';
const REMINDER_SUBS_KEY = 'movixa_reminder_subs_v1';

function loadPollVote(postId: string): string | null {
  try {
    const raw = localStorage.getItem(POLL_VOTES_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw);
    return typeof map?.[postId] === 'string' ? map[postId] : null;
  } catch {
    return null;
  }
}

function savePollVote(postId: string, optionId: string) {
  try {
    const raw = localStorage.getItem(POLL_VOTES_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[postId] = optionId;
    localStorage.setItem(POLL_VOTES_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function loadReminderSub(postId: string): boolean {
  try {
    const raw = localStorage.getItem(REMINDER_SUBS_KEY);
    if (!raw) return false;
    const map = JSON.parse(raw);
    return Boolean(map?.[postId]);
  } catch {
    return false;
  }
}

function saveReminderSub(postId: string, active: boolean) {
  try {
    const raw = localStorage.getItem(REMINDER_SUBS_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[postId] = active;
    localStorage.setItem(REMINDER_SUBS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

interface FeedPostCardProps {
  post: Post;
  currentUser: User;
  onLike: (postId: string) => void;
  onSave: (postId: string) => void;
  onOpenComments: (post: Post) => void;
  onShare: (post: Post) => void;
  onSelectLocation?: (location: { name: string; lat: number; lng: number }) => void;
  onAddComment: (postId: string, text: string) => void;
  onUpdatePost?: (postId: string, patch: Partial<Post>) => void;
  onDeletePost?: (postId: string) => void;
  onOpenVideoPost?: (post: Post) => void;
  isSuspended?: boolean;
}

export const FeedPostCard: React.FC<FeedPostCardProps> = ({
  post,
  currentUser,
  onLike,
  onSave,
  onOpenComments,
  onShare,
  onSelectLocation,
  onAddComment,
  onUpdatePost,
  onDeletePost,
  onOpenVideoPost,
  isSuspended = false,
}) => {
  const [currentImageIdx, setCurrentImageIdx] = useState(0);
  const [showHeartPop, setShowHeartPop] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [lastTap, setLastTap] = useState(0);
  const [showTags, setShowTags] = useState(false);
  const [showPostMenu, setShowPostMenu] = useState(false);
  const [videoPlaybackUrl, setVideoPlaybackUrl] = useState('');
  const [videoLoadFailed, setVideoLoadFailed] = useState(false);
  const [videoResolving, setVideoResolving] = useState(false);
  const [videoRetryNonce, setVideoRetryNonce] = useState(0);
  const videoRetryAttemptRef = useRef(0);
  const videoRetryTimerRef = useRef<number | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const isPostOwner = post.userId === currentUser.id;
  useBackHandler(showPostMenu, () => setShowPostMenu(false), 32);

  // Audio auto-play + mute/unmute state
  const [isMuted, setIsMuted] = useState(globalPostAudioMuted);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const cardRef = useRef<HTMLElement | null>(null);
  const postAudioRef = useRef<HTMLAudioElement | null>(null);

  // Live relative timestamp computed from immutable createdAt ISO timestamp
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (isPostOlderThanWeek(post.createdAt, post.id) && (!post.scheduledAt || new Date(post.scheduledAt).getTime() <= Date.now())) {
      return;
    }
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [post.createdAt, post.id, post.scheduledAt]);

  const resolvedCreatedAt = resolvePostCreatedAt(post);
  const displayTimestamp = formatPostTimestamp(
    resolvedCreatedAt,
    nowMs,
    post.id,
    post.scheduledAt
  );

  // Real persisted poll vote & reminder subscription
  const [votedOptionId, setVotedOptionId] = useState<string | null>(() =>
    loadPollVote(post.id)
  );
  const [isReminded, setIsReminded] = useState<boolean>(() =>
    loadReminderSub(post.id)
  );

  const playerId = `feed_post_${post.id}`;

  const stopPostMusic = useCallback(() => {
    if (postAudioRef.current) {
      postAudioRef.current.pause();
    }
  }, []);

  // Register with central AudioFocusManager
  useEffect(() => {
    const unregister = audioFocusManager.register('feed', playerId, stopPostMusic);
    return () => {
      unregister();
      if (postAudioRef.current) {
        postAudioRef.current.pause();
        postAudioRef.current.removeAttribute('src');
        postAudioRef.current.load();
        postAudioRef.current = null;
      }
    };
  }, [playerId, stopPostMusic]);

  // Observe card visibility to auto-play selected post music smoothly
  useEffect(() => {
    if (!post.musicPreviewUrl || !cardRef.current) return;
    const node = cardRef.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting && entry.intersectionRatio >= 0.55);
      },
      { threshold: [0, 0.55, 0.85] }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [post.musicPreviewUrl]);

  // Auto-play post music whenever visible, unmuted, and NOT suspended by a modal/story
  useEffect(() => {
    if (!post.musicPreviewUrl) return;

    if (isSuspended || !isVisible || isMuted) {
      stopPostMusic();
      if (isSuspended) {
        audioFocusManager.releaseFocus(playerId);
      }
      return;
    }

    audioFocusManager.requestFocus('feed', playerId, stopPostMusic);

    if (!postAudioRef.current) {
      const audio = new Audio();
      audio.loop = true;
      postAudioRef.current = audio;
    }
    const audio = postAudioRef.current;
    if (audio.src !== post.musicPreviewUrl) {
      audio.src = post.musicPreviewUrl;
      audio.currentTime = 0;
    }
    audio.muted = isMuted;
    audio
      .play()
      .then(() => {
        setAutoplayBlocked(false);
      })
      .catch(() => {
        setAutoplayBlocked(true);
      });
  }, [isSuspended, isVisible, isMuted, post.musicPreviewUrl, playerId, stopPostMusic]);

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!post.musicPreviewUrl) return;

    if (autoplayBlocked) {
      globalPostAudioMuted = false;
      setIsMuted(false);
      setAutoplayBlocked(false);
      audioFocusManager.requestFocus('feed', playerId, stopPostMusic);
      if (!postAudioRef.current) {
        const audio = new Audio(post.musicPreviewUrl);
        audio.loop = true;
        postAudioRef.current = audio;
      }
      postAudioRef.current.muted = false;
      postAudioRef.current.play().catch(() => {});
      return;
    }

    const next = !isMuted;
    globalPostAudioMuted = next;
    setIsMuted(next);
  };

  const isVideoSlide = (url: string) =>
    Boolean(url) &&
    (isVideoMediaUrl(url) ||
      (post.mediaType === 'video' && currentImageIdx === 0) ||
      (post.isReel && currentImageIdx === 0));

  const activeSlideRaw = post.images[currentImageIdx] || post.videoUrl || '';
  const activeIsVideo = isVideoSlide(activeSlideRaw);
  const safePosterUrl = isLikelyImageUrl(post.posterUrl) ? post.posterUrl : undefined;

  useEffect(() => {
    if (videoRetryTimerRef.current) {
      window.clearTimeout(videoRetryTimerRef.current);
      videoRetryTimerRef.current = null;
    }
    setVideoLoadFailed(false);
    if (!activeIsVideo || !activeSlideRaw) {
      setVideoPlaybackUrl('');
      setVideoResolving(false);
      return;
    }
    if (!isIdbVideoUrl(activeSlideRaw)) {
      setVideoPlaybackUrl(activeSlideRaw);
      setVideoResolving(false);
      return;
    }
    const cached = getCachedResolvedVideoUrl(activeSlideRaw);
    if (cached && videoRetryNonce === 0) {
      setVideoPlaybackUrl(cached);
      setVideoResolving(false);
      return;
    }
    let cancelled = false;
    setVideoResolving(true);
    void resolveVideoPlaybackUrl(activeSlideRaw, {
      forceFresh: videoRetryNonce > 0,
    }).then((liveUrl) => {
      if (cancelled) return;
      setVideoResolving(false);
      if (liveUrl) {
        setVideoPlaybackUrl(liveUrl);
      } else if (videoRetryAttemptRef.current < 2) {
        const delay = videoRetryAttemptRef.current === 0 ? 500 : 1200;
        videoRetryAttemptRef.current += 1;
        videoRetryTimerRef.current = window.setTimeout(() => {
          setVideoRetryNonce((n) => n + 1);
        }, delay);
      } else {
        setVideoLoadFailed(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeIsVideo, activeSlideRaw, videoRetryNonce]);

  const handleVideoElementError = () => {
    if (videoRetryAttemptRef.current < 2) {
      const delay = videoRetryAttemptRef.current === 0 ? 450 : 1200;
      videoRetryAttemptRef.current += 1;
      if (isIdbVideoUrl(activeSlideRaw)) {
        evictCachedVideoUrl(activeSlideRaw);
      }
      if (videoRetryTimerRef.current) {
        window.clearTimeout(videoRetryTimerRef.current);
      }
      videoRetryTimerRef.current = window.setTimeout(() => {
        setVideoRetryNonce((n) => n + 1);
      }, delay);
      return;
    }
    setVideoLoadFailed(true);
  };

  const handleManualVideoRetry = (e: React.MouseEvent) => {
    e.stopPropagation();
    videoRetryAttemptRef.current = 0;
    setVideoLoadFailed(false);
    if (isIdbVideoUrl(activeSlideRaw)) {
      evictCachedVideoUrl(activeSlideRaw);
    }
    setVideoRetryNonce((n) => n + 1);
  };

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
      }
      if (videoRetryTimerRef.current) {
        window.clearTimeout(videoRetryTimerRef.current);
      }
    };
  }, []);

  const handleMediaTap = () => {
    const now = Date.now();
    if (now - lastTap < 280) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      if (!post.isLiked) {
        onLike(post.id);
      }
      setShowHeartPop(true);
      setTimeout(() => setShowHeartPop(false), 900);
      try {
        confetti({
          particleCount: 25,
          spread: 45,
          origin: { y: 0.6 },
          colors: ['#ff2d55', '#ff375f'],
        });
      } catch {
        // ignore
      }
    } else if (activeIsVideo && onOpenVideoPost) {
      singleTapTimerRef.current = window.setTimeout(() => {
        onOpenVideoPost(post);
      }, 220);
    }
    setLastTap(now);
  };

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (post.commentsDisabled || !commentInput.trim()) return;
    onAddComment(post.id, commentInput.trim());
    setCommentInput('');
  };

  const handleVotePoll = (optionId: string) => {
    if (votedOptionId) return;
    setVotedOptionId(optionId);
    savePollVote(post.id, optionId);
  };

  const handleToggleReminder = () => {
    const next = !isReminded;
    setIsReminded(next);
    saveReminderSub(post.id, next);
  };

  const nextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentImageIdx < post.images.length - 1) {
      setCurrentImageIdx((prev) => prev + 1);
    }
  };

  const prevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentImageIdx > 0) {
      setCurrentImageIdx((prev) => prev - 1);
    }
  };

  const pollTotalVotes = post.poll
    ? post.poll.options.reduce(
        (acc, opt) => acc + opt.votes + (votedOptionId === opt.id ? 1 : 0),
        0
      )
    : 0;

  return (
    <article
      ref={cardRef}
      className="w-full max-w-[500px] mx-auto bg-black border-b border-zinc-800/80 pb-4 mb-4 select-none"
    >
      {/* POST HEADER */}
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full p-[2px] bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 shrink-0">
            <img
              src={post.userAvatar}
              alt={post.username}
              className="w-full h-full object-cover rounded-full border border-black"
            />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-semibold text-sm text-white hover:opacity-80 cursor-pointer">
                {post.username}
              </span>
              {post.verified && (
                <span className="w-3.5 h-3.5 bg-blue-500 text-white rounded-full flex items-center justify-center text-[9px] font-bold">
                  ✓
                </span>
              )}
              {post.audience === 'close_friends' && (
                <span className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center" title="Close Friends">
                  <Star size={9} className="fill-white text-white" />
                </span>
              )}
              {post.audience === 'followers' && (
                <span className="text-[10px] text-zinc-400 flex items-center gap-0.5">
                  <Users size={10} />
                </span>
              )}
              <span
                className="text-zinc-500 text-xs font-normal"
                title={new Date(resolvedCreatedAt).toLocaleString()}
              >
                • {displayTimestamp}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {post.location && (
                <button
                  onClick={() => onSelectLocation && onSelectLocation(post.location!)}
                  className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-pink-400 transition-colors"
                  title="View location"
                >
                  <MapPin size={11} className="text-pink-500 shrink-0" />
                  <span className="truncate max-w-[180px]">{post.location.name}</span>
                </button>
              )}
              {post.boostPost && (
                <span className="text-[10px] text-[#0095f6] font-semibold flex items-center gap-0.5">
                  <TrendingUp size={10} />
                  Boosted
                </span>
              )}
              {post.scheduledAt && new Date(post.scheduledAt).getTime() > Date.now() && (
                <span className="text-[10px] text-amber-400 font-semibold flex items-center gap-0.5">
                  <CalendarClock size={10} />
                  Scheduled
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowPostMenu(true)}
          className="text-zinc-400 hover:text-white p-1 shrink-0"
          aria-label="Post options"
        >
          <MoreHorizontal size={18} />
        </button>
      </div>

      {/* MEDIA CAROUSEL CONTAINER */}
      <div
        className={`relative w-full bg-zinc-950 overflow-hidden cursor-pointer ${
          post.aspectRatio === 'portrait' ? 'aspect-[4/5]' : 'aspect-square'
        }`}
        onClick={handleMediaTap}
      >
        {activeIsVideo ? (
          videoLoadFailed ? (
            <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-950 px-6 text-center gap-2">
              {safePosterUrl && (
                <img
                  src={safePosterUrl}
                  alt={post.caption}
                  className="absolute inset-0 w-full h-full object-cover opacity-35"
                />
              )}
              <div className="relative z-10 flex flex-col items-center gap-2">
                <Film size={28} className="text-pink-400" />
                <p className="text-xs font-semibold text-white">
                  {isBlobUrl(activeSlideRaw)
                    ? 'Older local video expired'
                    : 'Video unavailable'}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleManualVideoRetry}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-zinc-800 hover:bg-zinc-700 text-[11px] font-semibold text-white"
                  >
                    <RefreshCw size={11} />
                    <span>Retry</span>
                  </button>
                  {isPostOwner && onDeletePost && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePost(post.id);
                      }}
                      className="px-3 py-1 rounded-full bg-red-600/90 hover:bg-red-600 text-[11px] font-semibold text-white"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {safePosterUrl && (
                <img
                  src={safePosterUrl}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  style={getCropMediaStyle(post.cropTransform, post.filterStyle)}
                />
              )}
              {videoResolving && !videoPlaybackUrl && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25 z-10">
                  <Loader2 size={22} className="text-white/80 animate-spin" />
                </div>
              )}
              {videoPlaybackUrl && (
                <video
                  key={`${videoPlaybackUrl}_${videoRetryNonce}`}
                  src={videoPlaybackUrl}
                  poster={safePosterUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  onLoadedData={() => {
                    videoRetryAttemptRef.current = 0;
                    setVideoLoadFailed(false);
                  }}
                  onError={handleVideoElementError}
                  className="relative w-full h-full object-cover select-none"
                  style={getCropMediaStyle(post.cropTransform, post.filterStyle)}
                />
              )}
              {/* Reel indicator badge inviting tap to open full-screen Reels viewer */}
              <div className="pointer-events-none absolute top-3 right-3 z-20 flex items-center gap-1 px-2 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-[10px] font-semibold text-white">
                <Play size={10} className="fill-white" />
                <span>Reel</span>
              </div>
            </>
          )
        ) : (
          <img
            src={activeSlideRaw}
            alt={post.altText || post.caption}
            className="w-full h-full object-cover select-none"
            style={getCropMediaStyle(post.cropTransform, post.filterStyle)}
          />
        )}

        {/* Saved Draw Overlay */}
        {post.drawingDataUrl && (
          <img
            src={post.drawingDataUrl}
            alt="Drawing overlay"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none z-10"
          />
        )}

        {/* AI Label Badge */}
        {post.aiLabel && (
          <span className="absolute top-3 left-3 z-20 px-2 py-0.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-[10px] font-semibold text-white flex items-center gap-1">
            <Bot size={10} />
            AI info
          </span>
        )}

        {/* Double-tap bursting heart */}
        {showHeartPop && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
            <Heart size={100} className="fill-red-500 text-red-500 animate-pop-heart drop-shadow-2xl" />
          </div>
        )}

        {/* Tagged people indicator + popover */}
        {post.taggedPeople && post.taggedPeople.length > 0 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowTags((t) => !t);
              }}
              aria-label="Show tagged people"
              className="absolute bottom-2.5 left-3 z-20 w-7 h-7 rounded-full bg-black/75 hover:bg-black border border-white/20 flex items-center justify-center text-white"
            >
              <UserPlus size={13} />
            </button>
            {showTags && (
              <div className="absolute bottom-11 left-3 z-20 flex flex-wrap gap-1.5 max-w-[80%]">
                {post.taggedPeople.map((handle) => (
                  <span
                    key={handle}
                    className="px-2 py-0.5 rounded-md bg-black/85 border border-white/20 text-[11px] font-semibold text-white"
                  >
                    @{handle}
                  </span>
                ))}
              </div>
            )}
          </>
        )}

        {/* Multi-image indicators and navigation */}
        {post.images.length > 1 && (
          <>
            <div className="absolute top-3 right-3 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded-full text-xs font-medium text-white/90 z-20">
              {currentImageIdx + 1}/{post.images.length}
            </div>

            {currentImageIdx > 0 && (
              <button
                onClick={prevImage}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm transition-all z-20"
              >
                <ChevronLeft size={18} />
              </button>
            )}

            {currentImageIdx < post.images.length - 1 && (
              <button
                onClick={nextImage}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm transition-all z-20"
              >
                <ChevronRight size={18} />
              </button>
            )}

            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10">
              {post.images.map((_, idx) => (
                <div
                  key={idx}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === currentImageIdx ? 'w-4 bg-[#0095f6]' : 'w-1.5 bg-white/50'
                  }`}
                />
              ))}
            </div>
          </>
        )}

        {/* Auto-playing Music / Original Audio Pill & Clean Mute / Unmute Toggle */}
        {(post.musicTrack || activeIsVideo) && (
          <div
            className={`absolute bottom-2.5 z-20 flex items-center gap-1.5 ${
              post.taggedPeople && post.taggedPeople.length > 0 ? 'left-12' : 'left-3'
            } right-3 justify-between pointer-events-none`}
          >
            <span className="bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-full text-[11px] text-white flex items-center gap-1.5 border border-white/10 max-w-[75%] truncate">
              <Volume2 size={11} className="text-[#0095f6] shrink-0" />
              <span className="truncate">{post.musicTrack || 'Original Audio'}</span>
            </span>

            {post.musicPreviewUrl && (
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted || autoplayBlocked ? 'Unmute post music' : 'Mute post music'}
                className="pointer-events-auto w-7 h-7 rounded-full bg-black/75 hover:bg-black border border-white/20 flex items-center justify-center text-white shrink-0"
              >
                {isMuted || autoplayBlocked ? (
                  <VolumeX size={13} className="text-zinc-200" />
                ) : (
                  <Volume2 size={13} className="text-[#0095f6]" />
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* ACTION BAR */}
      <div className="px-3 pt-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            {/* Like */}
            <button
              onClick={() => onLike(post.id)}
              className="text-white hover:opacity-75 transition-transform active:scale-125"
              title="Like"
            >
              <Heart
                size={24}
                className={post.isLiked ? 'fill-red-500 text-red-500 scale-105' : 'text-white'}
              />
            </button>

            {/* Comment (disabled state respected) */}
            {!post.commentsDisabled && (
              <button
                onClick={() => onOpenComments(post)}
                className="text-white hover:opacity-75 transition-transform active:scale-115"
                title="Comment"
              >
                <MessageCircle size={24} />
              </button>
            )}

            {/* Share (numeric share count hidden when hideShareCount is enabled) */}
            <button
              onClick={() => onShare(post)}
              className="text-white hover:opacity-75 transition-transform active:scale-115 flex items-center gap-1"
              title="Share"
            >
              <Send size={22} className="-rotate-12" />
              {!post.hideShareCount && (post.sharesCount ?? 0) > 0 && (
                <span className="text-xs font-semibold text-zinc-200">
                  {post.sharesCount}
                </span>
              )}
            </button>
          </div>

          {/* Bookmark */}
          <button
            onClick={() => onSave(post.id)}
            className="text-white hover:opacity-75 transition-transform active:scale-115"
            title="Save"
          >
            <Bookmark
              size={24}
              className={post.isSaved ? 'fill-white text-white' : 'text-white'}
            />
          </button>
        </div>

        {/* LIKES COUNT (completely hidden when hideLikeCount === true; heart button stays active) */}
        {!post.hideLikeCount && (
          <div className="mt-2.5 font-semibold text-sm text-white">
            {post.likesCount.toLocaleString()} {post.likesCount === 1 ? 'like' : 'likes'}
          </div>
        )}

        {/* CAPTION */}
        {post.caption && (
          <div className="mt-1.5 text-sm text-white leading-snug">
            <span className="font-semibold mr-2">{post.username}</span>
            <span className="text-zinc-200">
              {isExpanded || post.caption.length < 90
                ? post.caption
                : `${post.caption.slice(0, 90)}...`}
            </span>
            {post.caption.length >= 90 && (
              <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="text-zinc-500 hover:text-zinc-300 ml-1 font-medium text-xs"
              >
                {isExpanded ? 'less' : 'more'}
              </button>
            )}
          </div>
        )}

        {/* INTERACTIVE PROMPT CARD */}
        {post.prompt && (
          <div className="mt-2.5 p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquareQuote size={15} className="text-pink-400 shrink-0" />
              <span className="text-xs font-medium text-zinc-200 truncate">
                {post.prompt}
              </span>
            </div>
            {!post.commentsDisabled && (
              <button
                type="button"
                onClick={() => onOpenComments(post)}
                className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-semibold text-white shrink-0"
              >
                Reply
              </button>
            )}
          </div>
        )}

        {/* INTERACTIVE VOTABLE POLL */}
        {post.poll && post.poll.options.length >= 2 && (
          <div className="mt-2.5 p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <BarChart2 size={14} className="text-[#0095f6]" />
              <span>{post.poll.question}</span>
            </div>
            <div className="space-y-1.5">
              {post.poll.options.map((opt) => {
                const count = opt.votes + (votedOptionId === opt.id ? 1 : 0);
                const pct =
                  pollTotalVotes > 0 ? Math.round((count / pollTotalVotes) * 100) : 0;
                const isSelected = votedOptionId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleVotePoll(opt.id)}
                    className={`relative w-full text-left px-3 py-2 rounded-lg overflow-hidden border text-xs transition-colors ${
                      isSelected
                        ? 'border-[#0095f6] text-white font-semibold'
                        : 'border-zinc-800 text-zinc-200 hover:bg-zinc-900'
                    }`}
                  >
                    {votedOptionId && (
                      <div
                        className="absolute inset-y-0 left-0 bg-[#0095f6]/25 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    )}
                    <div className="relative flex items-center justify-between gap-2">
                      <span className="truncate">{opt.text}</span>
                      {votedOptionId && (
                        <span className="text-[11px] text-zinc-300 tabular-nums shrink-0">
                          {pct}%
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            {votedOptionId && (
              <p className="text-[10px] text-zinc-500">
                {pollTotalVotes} {pollTotalVotes === 1 ? 'vote' : 'votes'}
              </p>
            )}
          </div>
        )}

        {/* LINK / PRODUCT / REMINDER CHIPS */}
        {(post.linkUrl || post.productDetails || post.reminder) && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {post.linkUrl && (
              <a
                href={post.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-[#0095f6] inline-flex items-center gap-1.5"
              >
                <LinkIcon size={12} />
                <span>{post.linkLabel || post.linkUrl}</span>
              </a>
            )}

            {post.productDetails && (
              <div className="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white inline-flex items-center gap-1.5">
                <ShoppingBag size={12} className="text-emerald-400" />
                <span className="font-semibold">{post.productDetails.name}</span>
                <span className="text-zinc-400">
                  {post.productDetails.currency} {post.productDetails.price}
                </span>
              </div>
            )}

            {post.reminder && (
              <button
                type="button"
                onClick={handleToggleReminder}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  isReminded
                    ? 'bg-[#0095f6]/15 border-[#0095f6]/50 text-[#0095f6]'
                    : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-zinc-200'
                }`}
              >
                <Bell size={12} className={isReminded ? 'fill-[#0095f6]' : ''} />
                <span>
                  {isReminded ? 'Reminder set' : post.reminder.title}
                </span>
              </button>
            )}
          </div>
        )}

        {/* COMMENTS LINK / TURNED OFF NOTICE */}
        {post.commentsDisabled ? (
          <p className="mt-2.5 text-xs text-zinc-500 border-t border-zinc-900 pt-2">
            Comments are turned off for this post.
          </p>
        ) : (
          <>
            {post.commentsCount > 0 && (
              <button
                onClick={() => onOpenComments(post)}
                className="mt-1.5 text-xs text-zinc-500 hover:text-zinc-300 transition-colors block"
              >
                View all {post.commentsCount} comments
              </button>
            )}

            {/* INLINE QUICK COMMENT */}
            <form
              onSubmit={handleCommentSubmit}
              className="mt-2.5 flex items-center justify-between border-t border-zinc-900 pt-2 text-sm"
            >
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder="Add a comment..."
                className="w-full bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
              />
              {commentInput.trim() ? (
                <button
                  type="submit"
                  className="text-pink-500 hover:text-pink-400 font-semibold text-xs shrink-0 pl-2"
                >
                  Post
                </button>
              ) : (
                <div className="flex items-center gap-1.5 text-xs">
                  {['❤️', '🙌', '🔥'].map((emoji) => (
                    <button
                      type="button"
                      key={emoji}
                      onClick={() => onAddComment(post.id, emoji)}
                      className="hover:scale-125 transition-transform"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </form>
          </>
        )}
      </div>

      {/* POST OPTIONS MENU SHEET (Live hide like/share count, commenting toggle, delete) */}
      {showPostMenu && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center"
          onClick={() => setShowPostMenu(false)}
        >
          <div
            className="w-full max-w-lg bg-zinc-950 border-t border-zinc-800 rounded-t-3xl p-4 pb-[max(env(safe-area-inset-bottom),20px)] space-y-2 animate-in slide-in-from-bottom-6 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-zinc-900">
              <span className="text-sm font-bold text-white">Post options</span>
              <button
                type="button"
                onClick={() => setShowPostMenu(false)}
                className="p-1 text-zinc-400 hover:text-white rounded-full hover:bg-zinc-900"
                aria-label="Close post options"
              >
                <X size={18} />
              </button>
            </div>

            {isPostOwner && onUpdatePost && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onUpdatePost(post.id, { hideLikeCount: !post.hideLikeCount });
                    setShowPostMenu(false);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-zinc-900 text-sm text-white text-left"
                >
                  <HeartOff size={18} className="text-zinc-300 shrink-0" />
                  <span>
                    {post.hideLikeCount ? 'Unhide like count' : 'Hide like count on this post'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onUpdatePost(post.id, { hideShareCount: !post.hideShareCount });
                    setShowPostMenu(false);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-zinc-900 text-sm text-white text-left"
                >
                  <Send size={17} className="text-zinc-300 shrink-0 -rotate-12" />
                  <span>
                    {post.hideShareCount ? 'Unhide share count' : 'Hide share count on this post'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onUpdatePost(post.id, { commentsDisabled: !post.commentsDisabled });
                    setShowPostMenu(false);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-zinc-900 text-sm text-white text-left"
                >
                  <MessageCircleOff size={18} className="text-zinc-300 shrink-0" />
                  <span>
                    {post.commentsDisabled ? 'Turn on commenting' : 'Turn off commenting'}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                onSave(post.id);
                setShowPostMenu(false);
              }}
              className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-zinc-900 text-sm text-white text-left"
            >
              <Bookmark size={18} className="text-zinc-300 shrink-0" />
              <span>{post.isSaved ? 'Remove from saved' : 'Save post'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onShare(post);
                setShowPostMenu(false);
              }}
              className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-zinc-900 text-sm text-white text-left"
            >
              <Send size={17} className="text-zinc-300 shrink-0 -rotate-12" />
              <span>Share post</span>
            </button>

            {isPostOwner && onDeletePost && (
              <button
                type="button"
                onClick={() => {
                  onDeletePost(post.id);
                  setShowPostMenu(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-red-950/30 text-sm font-semibold text-red-400 text-left"
              >
                <Trash2 size={18} className="shrink-0" />
                <span>Delete post</span>
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
};
