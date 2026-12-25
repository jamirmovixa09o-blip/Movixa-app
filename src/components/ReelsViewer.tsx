import React, { useState, useRef, useEffect } from 'react';
import {
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  Volume2,
  VolumeX,
  Play,
  Music,
  MapPin,
  ChevronUp,
  ChevronDown,
  Camera,
  Check,
  ArrowLeft,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Reel, User } from '../types';
import { audioFocusManager } from '../utils/audioFocusManager';
import { getCropMediaStyle } from '../utils/cropTransform';
import {
  evictCachedVideoUrl,
  getCachedResolvedVideoUrl,
  isBlobUrl,
  isIdbVideoUrl,
  isLikelyImageUrl,
  resolveVideoPlaybackUrl,
} from '../utils/localVideoStore';
import confetti from 'canvas-confetti';

interface ReelsViewerProps {
  reels: Reel[];
  currentUser: User;
  followingIds: Set<string>;
  onToggleFollow: (targetUserId: string) => void;
  onViewReel?: (reelId: string) => void;
  onReelSeen?: (reel: Reel) => void;
  onLikeReel: (reelId: string) => void;
  onSaveReel: (reelId: string) => void;
  onOpenComments: (reel: Reel) => void;
  onQuickComment?: (reelId: string, text: string) => void;
  onShareReel: (reel: Reel) => void;
  onCreateReel: () => void;
  onSelectLocation?: (location: { name: string; lat: number; lng: number }) => void;
  onOpenUserProfile?: (user: { id: string; username: string; name: string; avatar: string; verified?: boolean }) => void;
  onDeleteReel?: (reelId: string) => void;
  isSuspended?: boolean;
  initialReelId?: string;
  onBack?: () => void;
  backLabel?: string;
  isLoading?: boolean;
  isRefreshing?: boolean;
  isLoadingMore?: boolean;
  hasMore?: boolean;
  onRefresh?: () => Promise<void> | void;
  onLoadMore?: () => void;
}

export const ReelsViewer: React.FC<ReelsViewerProps> = ({
  reels,
  currentUser,
  followingIds,
  onToggleFollow,
  onViewReel,
  onReelSeen,
  onLikeReel,
  onSaveReel,
  onOpenComments,
  onQuickComment,
  onShareReel,
  onCreateReel,
  onSelectLocation,
  onOpenUserProfile,
  onDeleteReel,
  isSuspended = false,
  initialReelId,
  onBack,
  backLabel = 'Back',
  isLoading = false,
  isRefreshing = false,
  isLoadingMore = false,
  hasMore = false,
  onRefresh,
  onLoadMore,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [actionNotice, setActionNotice] = useState('');
  const [showHeartPop, setShowHeartPop] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
  const [failedReelIds, setFailedReelIds] = useState<Set<string>>(() => new Set());
  const [resolvingReelIds, setResolvingReelIds] = useState<Set<string>>(() => new Set());
  const [retryNonceById, setRetryNonceById] = useState<Record<string, number>>({});
  const [quickCommentDraft, setQuickCommentDraft] = useState('');
  const resolvingIdsRef = useRef<Set<string>>(new Set());
  const resolvedUrlsRef = useRef<Record<string, string>>({});
  resolvedUrlsRef.current = resolvedUrls;
  const retryAttemptsRef = useRef<Record<string, number>>({});
  const retryTimersRef = useRef<Record<string, number>>({});
  const noticeTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const touchStartYRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const refreshInFlightRef = useRef(false);
  const refreshing = isRefreshing || localRefreshing;
  const sessionViewedRef = useRef<Set<string>>(new Set());

  const showToast = React.useCallback((message: string) => {
    setActionNotice(message);
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setActionNotice('');
      noticeTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      Object.values(retryTimersRef.current).forEach((t) => window.clearTimeout(t));
      retryTimersRef.current = {};
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  // Strictly deduplicate by reel.id so the same reel never appears twice in the vertical feed
  const visibleReels = React.useMemo(() => {
    const seen = new Set<string>();
    const out: Reel[] = [];
    for (const r of reels) {
      if (!r || !r.id || seen.has(r.id)) continue;
      seen.add(r.id);
      out.push(r);
    }
    return out;
  }, [reels]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, visibleReels.length - 1));
  const activeReel = visibleReels[safeActiveIndex] || visibleReels[0];
  const appliedInitialReelRef = useRef<string | undefined>(undefined);

  const resolveReelVideoWithRetry = React.useCallback(
    (reel: Reel, opts?: { forceFresh?: boolean }) => {
      if (!isIdbVideoUrl(reel.videoUrl)) return;
      if (!opts?.forceFresh) {
        if (resolvedUrlsRef.current[reel.id] || resolvingIdsRef.current.has(reel.id)) return;
        const cached = getCachedResolvedVideoUrl(reel.videoUrl);
        if (cached) {
          setResolvedUrls((prev) => (prev[reel.id] ? prev : { ...prev, [reel.id]: cached }));
          return;
        }
      }

      resolvingIdsRef.current.add(reel.id);
      setResolvingReelIds((prev) => {
        if (prev.has(reel.id)) return prev;
        const next = new Set(prev);
        next.add(reel.id);
        return next;
      });

      void resolveVideoPlaybackUrl(reel.videoUrl, opts).then((liveUrl) => {
        resolvingIdsRef.current.delete(reel.id);
        if (!isMountedRef.current) return;
        setResolvingReelIds((prev) => {
          if (!prev.has(reel.id)) return prev;
          const next = new Set(prev);
          next.delete(reel.id);
          return next;
        });

        if (liveUrl) {
          retryAttemptsRef.current[reel.id] = 0;
          setFailedReelIds((prev) => {
            if (!prev.has(reel.id)) return prev;
            const next = new Set(prev);
            next.delete(reel.id);
            return next;
          });
          setResolvedUrls((prev) => ({ ...prev, [reel.id]: liveUrl }));
          return;
        }

        const attempt = retryAttemptsRef.current[reel.id] ?? 0;
        const backoffMs = [450, 1100, 2200];
        if (attempt < backoffMs.length) {
          retryAttemptsRef.current[reel.id] = attempt + 1;
          if (retryTimersRef.current[reel.id]) {
            window.clearTimeout(retryTimersRef.current[reel.id]);
          }
          retryTimersRef.current[reel.id] = window.setTimeout(() => {
            delete retryTimersRef.current[reel.id];
            if (!isMountedRef.current) return;
            resolveReelVideoWithRetry(reel, { forceFresh: true });
          }, backoffMs[attempt]);
        } else {
          setFailedReelIds((prev) => {
            if (prev.has(reel.id)) return prev;
            const next = new Set(prev);
            next.add(reel.id);
            return next;
          });
        }
      });
    },
    []
  );

  // Resolve durable IndexedDB video URLs (idb://video/...) without canceling sibling resolutions
  useEffect(() => {
    visibleReels.forEach((r) => {
      if (!isIdbVideoUrl(r.videoUrl)) return;
      if (failedReelIds.has(r.id)) return;
      resolveReelVideoWithRetry(r);
    });
  }, [visibleReels, failedReelIds, resolveReelVideoWithRetry]);

  const handleVideoElementError = React.useCallback(
    (reel: Reel) => {
      const attempt = retryAttemptsRef.current[reel.id] ?? 0;
      const backoffMs = [400, 1000, 2200];
      if (attempt < backoffMs.length) {
        retryAttemptsRef.current[reel.id] = attempt + 1;
        if (retryTimersRef.current[reel.id]) {
          window.clearTimeout(retryTimersRef.current[reel.id]);
        }
        retryTimersRef.current[reel.id] = window.setTimeout(() => {
          delete retryTimersRef.current[reel.id];
          if (!isMountedRef.current) return;
          if (isIdbVideoUrl(reel.videoUrl)) {
            evictCachedVideoUrl(reel.videoUrl);
            setResolvedUrls((prev) => {
              const next = { ...prev };
              delete next[reel.id];
              return next;
            });
            resolveReelVideoWithRetry(reel, { forceFresh: true });
          }
          setRetryNonceById((prev) => ({ ...prev, [reel.id]: (prev[reel.id] || 0) + 1 }));
        }, backoffMs[attempt]);
        return;
      }
      setFailedReelIds((prev) => {
        if (prev.has(reel.id)) return prev;
        const next = new Set(prev);
        next.add(reel.id);
        return next;
      });
    },
    [resolveReelVideoWithRetry]
  );

  const handleManualRetry = React.useCallback(
    (reel: Reel) => {
      if (retryTimersRef.current[reel.id]) {
        window.clearTimeout(retryTimersRef.current[reel.id]);
        delete retryTimersRef.current[reel.id];
      }
      retryAttemptsRef.current[reel.id] = 0;
      setFailedReelIds((prev) => {
        if (!prev.has(reel.id)) return prev;
        const next = new Set(prev);
        next.delete(reel.id);
        return next;
      });
      if (isIdbVideoUrl(reel.videoUrl)) {
        evictCachedVideoUrl(reel.videoUrl);
        setResolvedUrls((prev) => {
          const next = { ...prev };
          delete next[reel.id];
          return next;
        });
        resolveReelVideoWithRetry(reel, { forceFresh: true });
      }
      setRetryNonceById((prev) => ({ ...prev, [reel.id]: (prev[reel.id] || 0) + 1 }));
    },
    [resolveReelVideoWithRetry]
  );

  // Reset initial reel tracker whenever caller opens a different target reel
  useEffect(() => {
    if (!initialReelId) {
      appliedInitialReelRef.current = undefined;
      return;
    }
    if (appliedInitialReelRef.current === initialReelId) return;
    const idx = visibleReels.findIndex((r) => r.id === initialReelId);
    if (idx === -1) return;
    appliedInitialReelRef.current = initialReelId;
    setActiveIndex(idx);
    requestAnimationFrame(() => {
      if (containerRef.current) {
        const h = containerRef.current.clientHeight;
        if (h > 0) {
          containerRef.current.scrollTo({ top: idx * h, behavior: 'auto' });
        }
      }
    });
  }, [initialReelId, visibleReels]);

  const stopReelsAudioOnly = React.useCallback(() => {
    if (musicIntervalRef.current) {
      clearInterval(musicIntervalRef.current);
      musicIntervalRef.current = null;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
      audioCtxRef.current.suspend().catch(() => {});
    }
  }, []);

  const hardStopAllReelsMedia = React.useCallback(() => {
    stopReelsAudioOnly();
    videoRefs.current.forEach((video) => {
      if (video) {
        video.pause();
        video.muted = true;
      }
    });
  }, [stopReelsAudioOnly]);

  // Register Reels player with central AudioFocusManager
  useEffect(() => {
    const unregister = audioFocusManager.register(
      'reels',
      'reels_viewer',
      hardStopAllReelsMedia
    );
    return () => {
      unregister();
      hardStopAllReelsMedia();
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.removeAttribute('src');
        previewAudioRef.current.load();
        previewAudioRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [hardStopAllReelsMedia]);

  // PLAY REAL TRACK PREVIEW OR SYNTH AUDIO (strictly respecting central audio focus & suspension)
  useEffect(() => {
    if (isSuspended || isMuted || !isPlaying || !activeReel) {
      stopReelsAudioOnly();
      if (isSuspended || !isPlaying) {
        audioFocusManager.releaseFocus('reels_viewer');
      }
      return;
    }

    audioFocusManager.requestFocus('reels', 'reels_viewer', hardStopAllReelsMedia);

    // Prefer real preview URL when attached to the reel
    if (activeReel.musicPreviewUrl) {
      if (musicIntervalRef.current) {
        clearInterval(musicIntervalRef.current);
        musicIntervalRef.current = null;
      }
      if (!previewAudioRef.current) {
        const audio = new Audio();
        audio.loop = true;
        previewAudioRef.current = audio;
      }
      const audio = previewAudioRef.current;
      if (audio.src !== activeReel.musicPreviewUrl) {
        audio.src = activeReel.musicPreviewUrl;
        audio.currentTime = 0;
      }
      audio.muted = false;
      audio.play().catch(() => {});
      return () => {
        audio.pause();
      };
    }

    // Fallback subtle synth chords only when no previewUrl exists
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const chordSets = [
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [261.63, 329.63, 392.0, 523.25],
        [196.0, 246.94, 293.66, 392.0],
      ];
      let step = 0;

      const playChord = () => {
        if (!ctx || ctx.state !== 'running' || isMuted || !isPlaying || isSuspended) return;
        const notes = chordSets[step % chordSets.length];
        step++;

        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = i === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(freq, ctx.currentTime);
          gain.gain.setValueAtTime(0.035, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.8);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + i * 0.07);
          osc.stop(ctx.currentTime + 2.0);
        });
      };

      playChord();
      musicIntervalRef.current = setInterval(playChord, 1200);
    } catch {
      // AudioContext unavailable or autoplay blocked
    }

    return () => {
      if (musicIntervalRef.current) {
        clearInterval(musicIntervalRef.current);
        musicIntervalRef.current = null;
      }
    };
  }, [
    activeIndex,
    isMuted,
    isPlaying,
    isSuspended,
    activeReel,
    stopReelsAudioOnly,
    hardStopAllReelsMedia,
  ]);

  // When active reel changes or suspension toggles, strictly pause inactive/suspended videos
  // and fall back to muted autoplay if the browser blocks unmuted playback (prevents black stall)
  useEffect(() => {
    videoRefs.current.forEach((video, idx) => {
      if (!video) return;
      if (isSuspended || !isPlaying || idx !== safeActiveIndex) {
        video.pause();
        video.muted = true;
      } else {
        video.muted = isMuted;
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            if (!video.muted) {
              video.muted = true;
              video.play().catch(() => {});
            }
          });
        }
      }
    });

    if (!isSuspended) {
      const current = visibleReels[safeActiveIndex];
      if (current) {
        onReelSeen?.(current);
        if (onViewReel && !sessionViewedRef.current.has(current.id)) {
          sessionViewedRef.current.add(current.id);
          onViewReel(current.id);
        }
      }
      // Smooth infinite scroll trigger when approaching the end of loaded reels
      if (
        onLoadMore &&
        hasMore &&
        !isLoadingMore &&
        visibleReels.length > 0 &&
        safeActiveIndex >= visibleReels.length - 2
      ) {
        onLoadMore();
      }
    }
  }, [
    safeActiveIndex,
    activeIndex,
    isSuspended,
    isPlaying,
    isMuted,
    visibleReels,
    onViewReel,
    onReelSeen,
    onLoadMore,
    hasMore,
    isLoadingMore,
  ]);

  // Reset playing state on reel swipe
  useEffect(() => {
    if (!isSuspended) {
      setIsPlaying(true);
    }
  }, [activeIndex, isSuspended]);

  // Track scroll position to update activeIndex on vertical swipe/scroll
  const handleScroll = () => {
    if (!containerRef.current) return;
    const height = containerRef.current.clientHeight;
    if (height > 0) {
      const scrollPos = containerRef.current.scrollTop;
      const newIndex = Math.round(scrollPos / height);
      if (newIndex !== activeIndex && newIndex >= 0 && newIndex < visibleReels.length) {
        setActiveIndex(newIndex);
      }
    }
  };

  // Real Instagram-style pull-to-refresh at the top of the Reels stack
  const PULL_THRESHOLD = 62;
  const triggerRefresh = React.useCallback(async () => {
    if (!onRefresh || refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    setLocalRefreshing(true);
    try {
      await onRefresh();
      sessionViewedRef.current.clear();
      setActiveIndex(0);
      if (containerRef.current) {
        containerRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
    } finally {
      refreshInFlightRef.current = false;
      setLocalRefreshing(false);
      setPullDistance(0);
    }
  }, [onRefresh]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!onRefresh || refreshing) return;
    const scrollTop = containerRef.current?.scrollTop ?? 0;
    if (scrollTop <= 2 && e.touches.length === 1) {
      touchStartYRef.current = e.touches[0].clientY;
      pullingRef.current = false;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!onRefresh || refreshing || touchStartYRef.current === null) return;
    const scrollTop = containerRef.current?.scrollTop ?? 0;
    if (scrollTop > 2) {
      touchStartYRef.current = null;
      if (pullingRef.current) {
        pullingRef.current = false;
        setPullDistance(0);
      }
      return;
    }
    const deltaY = e.touches[0].clientY - touchStartYRef.current;
    if (deltaY > 8) {
      pullingRef.current = true;
      const damped = Math.min(92, (deltaY - 8) * 0.55);
      setPullDistance(damped);
    } else if (pullingRef.current) {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (!pullingRef.current) {
      touchStartYRef.current = null;
      return;
    }
    const shouldRefresh = pullDistance >= PULL_THRESHOLD;
    touchStartYRef.current = null;
    pullingRef.current = false;
    if (shouldRefresh) {
      void triggerRefresh();
    } else {
      setPullDistance(0);
    }
  };

  const scrollToReel = (index: number) => {
    if (!containerRef.current) return;
    const height = containerRef.current.clientHeight;
    containerRef.current.scrollTo({
      top: index * height,
      behavior: 'smooth',
    });
    setActiveIndex(index);
  };

  const lastTapRef = useRef<number>(0);
  const singleTapTimeoutRef = useRef<any>(null);

  const handleVideoTap = (index: number, reel: Reel) => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      if (singleTapTimeoutRef.current) {
        clearTimeout(singleTapTimeoutRef.current);
        singleTapTimeoutRef.current = null;
      }
      if (!reel.isLiked) {
        handleLike(reel);
      } else {
        setShowHeartPop(true);
        setTimeout(() => setShowHeartPop(false), 800);
      }
    } else {
      singleTapTimeoutRef.current = setTimeout(() => {
        togglePlay(index);
      }, 220);
    }
    lastTapRef.current = now;
  };

  const togglePlay = (index: number) => {
    const video = videoRefs.current[index];
    if (video) {
      if (video.paused) {
        video.play().catch(() => {});
        setIsPlaying(true);
      } else {
        video.pause();
        setIsPlaying(false);
      }
    }
  };

  const handleLike = (reel: Reel) => {
    onLikeReel(reel.id);
    if (!reel.isLiked) {
      setShowHeartPop(true);
      setTimeout(() => setShowHeartPop(false), 800);
      try {
        confetti({
          particleCount: 30,
          spread: 60,
          origin: { y: 0.65 },
          colors: ['#ff2d55', '#ff375f', '#ff7a00'],
        });
      } catch {
        // ignore
      }
    }
  };

  const handleFollowToggle = (targetUserId: string) => {
    if (!targetUserId || targetUserId === currentUser.id) return;
    onToggleFollow(targetUserId);
  };

  if (isLoading && visibleReels.length === 0) {
    return (
      <div className="w-full h-full bg-black flex flex-col items-center justify-center gap-3 select-none">
        <Loader2 size={28} className="text-pink-500 animate-spin" />
        <p className="text-xs text-zinc-400">Loading Reels...</p>
      </div>
    );
  }

  if (visibleReels.length === 0) {
    return (
      <div
        className="w-full h-full bg-black flex flex-col items-center justify-center px-6 text-center space-y-3 select-none"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        <div className="w-14 h-14 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-pink-400">
          {refreshing ? (
            <Loader2 size={24} className="animate-spin" />
          ) : (
            <Camera size={24} />
          )}
        </div>
        <h3 className="text-base font-bold text-white">No Reels yet</h3>
        <p className="text-xs text-zinc-400 max-w-xs leading-relaxed">
          Create your first vertical video Reel with music and effects, or refresh to check for new Reels.
        </p>
        <div className="flex items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void triggerRefresh()}
              className="px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCreateReel}
            className="px-4 py-2 bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white text-xs font-semibold rounded-xl shadow transition-all"
          >
            Create Reel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-black select-none overflow-hidden">
      {/* INSTAGRAM-STYLE PULL-TO-REFRESH INDICATOR */}
      {(pullDistance > 4 || refreshing) && (
        <div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-50 transition-transform duration-150"
          style={{
            top: `${Math.max(12, Math.min(pullDistance, 76))}px`,
          }}
        >
          <div className="w-9 h-9 rounded-full bg-zinc-900/95 border border-zinc-700 shadow-xl flex items-center justify-center">
            {refreshing ? (
              <Loader2 size={18} className="text-pink-400 animate-spin" />
            ) : (
              <RefreshCw
                size={17}
                className={pullDistance >= PULL_THRESHOLD ? 'text-pink-400' : 'text-zinc-300'}
                style={{
                  transform: `rotate(${Math.min(360, pullDistance * 5)}deg)`,
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* QUICK VERTICAL NAVIGATION BUTTONS */}
      <div className="flex flex-col gap-2 absolute right-3 top-4 z-40">
        <button
          onClick={() => scrollToReel(safeActiveIndex - 1)}
          disabled={safeActiveIndex === 0}
          className="p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-all disabled:opacity-20 disabled:pointer-events-none backdrop-blur-md border border-white/10"
          title="Previous Reel"
        >
          <ChevronUp size={16} />
        </button>

        <button
          onClick={() => scrollToReel(safeActiveIndex + 1)}
          disabled={safeActiveIndex === visibleReels.length - 1}
          className="p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-all disabled:opacity-20 disabled:pointer-events-none backdrop-blur-md border border-white/10"
          title="Next Reel"
        >
          <ChevronDown size={16} />
        </button>
      </div>

      {/* REELS VERTICAL SNAP-SCROLL CONTAINER (Fills 100% of Phone Screen) */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={
          pullDistance > 0 && !refreshing
            ? { transform: `translateY(${pullDistance * 0.45}px)` }
            : undefined
        }
        className={`w-full h-full overflow-y-scroll snap-y snap-mandatory no-scrollbar relative ${
          pullDistance === 0 ? 'transition-transform duration-200' : ''
        }`}
      >
        {visibleReels.map((reel, index) => {
          const isActive = index === safeActiveIndex;
          const shouldPreload = Math.abs(index - safeActiveIndex) <= 1;
          const playableSrc = isIdbVideoUrl(reel.videoUrl)
            ? resolvedUrls[reel.id] || getCachedResolvedVideoUrl(reel.videoUrl)
            : reel.videoUrl;
          const safePoster = isLikelyImageUrl(reel.posterUrl) ? reel.posterUrl : undefined;
          const isResolving = isIdbVideoUrl(reel.videoUrl) && !playableSrc && resolvingReelIds.has(reel.id);
          const isFailed = failedReelIds.has(reel.id);
          const isExpiredLocalBlob = isFailed && isBlobUrl(reel.videoUrl);
          const retryNonce = retryNonceById[reel.id] || 0;

          return (
            <div
              key={reel.id}
              className="w-full h-full snap-start shrink-0 relative flex flex-col justify-between overflow-hidden bg-zinc-950"
            >
              {/* SAFE POSTER BACKDROP (prevents black flash while video buffers) */}
              {safePoster && (
                <img
                  src={safePoster}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  style={getCropMediaStyle(reel.cropTransform)}
                />
              )}

              {/* Subtle buffering indicator while resolving local/retried video */}
              {isResolving && !isFailed && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/25">
                  <Loader2 size={28} className="text-white/80 animate-spin" />
                </div>
              )}

              {/* VIDEO BACKGROUND (100% Screen Fill, Edge-to-Edge) */}
              {playableSrc && !isFailed && (
                <video
                  key={`${reel.id}_${playableSrc}_${retryNonce}`}
                  ref={(el) => {
                    videoRefs.current[index] = el;
                  }}
                  data-audio-player-id="reels_viewer"
                  src={playableSrc}
                  poster={safePoster}
                  preload={shouldPreload ? 'auto' : 'none'}
                  loop
                  playsInline
                  muted={isMuted || isSuspended || !isActive}
                  onLoadedData={() => {
                    retryAttemptsRef.current[reel.id] = 0;
                    setFailedReelIds((prev) => {
                      if (!prev.has(reel.id)) return prev;
                      const next = new Set(prev);
                      next.delete(reel.id);
                      return next;
                    });
                  }}
                  onCanPlay={() => {
                    retryAttemptsRef.current[reel.id] = 0;
                    setFailedReelIds((prev) => {
                      if (!prev.has(reel.id)) return prev;
                      const next = new Set(prev);
                      next.delete(reel.id);
                      return next;
                    });
                  }}
                  onError={() => handleVideoElementError(reel)}
                  onClick={() => handleVideoTap(index, reel)}
                  style={getCropMediaStyle(reel.cropTransform)}
                  className="absolute inset-0 w-full h-full object-cover cursor-pointer"
                />
              )}

              {/* CLEAR FALLBACK ONLY AFTER RETRIES EXHAUSTED */}
              {isFailed && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-zinc-950/90 px-6 text-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-zinc-900 border border-zinc-700 flex items-center justify-center text-pink-400">
                    <Camera size={22} />
                  </div>
                  <p className="text-sm font-semibold text-white">
                    {isExpiredLocalBlob ? 'Older local video expired' : 'Video unavailable'}
                  </p>
                  <p className="text-xs text-zinc-400 max-w-xs leading-relaxed">
                    {isExpiredLocalBlob
                      ? 'This older video was stored as a temporary browser link before reload. Re-upload it so it stays saved.'
                      : 'Could not play this video after retrying. Check your connection or try again.'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleManualRetry(reel);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white"
                    >
                      <RefreshCw size={13} />
                      <span>Retry</span>
                    </button>
                    {reel.userId === currentUser.id && onDeleteReel && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteReel(reel.id);
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-red-600/90 hover:bg-red-600 text-xs font-semibold text-white"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* SUBTLE GRADIENT OVERLAYS (lighter so videos stay vivid) */}
              <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/70 pointer-events-none" />

              {/* PLAY / PAUSE OVERLAY ICON ON TAP */}
              {!isPlaying && isActive && (
                <div
                  onClick={() => togglePlay(index)}
                  className="absolute inset-0 flex items-center justify-center bg-black/30 z-20 cursor-pointer pointer-events-auto"
                >
                  <div className="w-14 h-14 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white shadow-xl">
                    <Play size={24} className="ml-1 fill-white" />
                  </div>
                </div>
              )}

              {/* POPPING HEART ON DOUBLE TAP / LIKE */}
              {showHeartPop && isActive && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
                  <Heart size={90} className="fill-red-500 text-red-500 animate-pop-heart drop-shadow-2xl" />
                </div>
              )}

              {/* TOP HEADER OVERLAY (Back button when opened from Explore, Reels Tag & Camera & Audio Mute) */}
              <div className="relative z-20 p-4 pt-[max(env(safe-area-inset-top),14px)] flex items-center justify-between pointer-events-auto">
                <div className="flex items-center gap-2">
                  {onBack && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        hardStopAllReelsMedia();
                        onBack();
                      }}
                      aria-label={backLabel}
                      className="p-1.5 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md border border-white/10 text-white active:scale-95 transition-all"
                    >
                      <ArrowLeft size={18} />
                    </button>
                  )}
                  <span className="font-bold text-white text-base tracking-wide flex items-center gap-1.5 drop-shadow">
                    Reels
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {/* Camera icon to upload / create Reel (Identical to Instagram Reels) */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onCreateReel();
                    }}
                    className="p-2 text-white/90 hover:text-white bg-black/40 hover:bg-black/60 rounded-full backdrop-blur-md transition-all border border-white/10 active:scale-95"
                    title="Create / Upload Reel"
                  >
                    <Camera size={16} />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsMuted(!isMuted);
                    }}
                    className="p-2 text-white/90 hover:text-white bg-black/40 hover:bg-black/60 rounded-full backdrop-blur-md transition-all border border-white/10"
                    title={isMuted ? 'Unmute' : 'Mute'}
                  >
                    {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                  </button>
                </div>
              </div>

              {/* RIGHT-SIDE ACTION RAIL */}
              <div className="absolute right-2.5 bottom-6 z-30 flex flex-col items-center gap-4 pointer-events-auto">
                {/* Like Button */}
                <div className="flex flex-col items-center gap-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleLike(reel);
                    }}
                    className="p-2.5 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md text-white transition-transform active:scale-125"
                  >
                    <Heart
                      size={24}
                      className={reel.isLiked ? 'fill-red-500 text-red-500 scale-105' : 'text-white'}
                    />
                  </button>
                  <span className="text-white text-[11px] font-semibold drop-shadow">
                    {reel.likesCount.toLocaleString()}
                  </span>
                </div>

                {/* Comment Button */}
                <div className="flex flex-col items-center gap-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenComments(reel);
                    }}
                    className="p-2.5 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md text-white transition-transform active:scale-115"
                  >
                    <MessageCircle size={24} />
                  </button>
                  <span className="text-white text-[11px] font-semibold drop-shadow">
                    {reel.commentsCount.toLocaleString()}
                  </span>
                </div>

                {/* Share Button */}
                <div className="flex flex-col items-center gap-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onShareReel(reel);
                    }}
                    className="p-2.5 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md text-white transition-transform active:scale-115"
                  >
                    <Send size={22} className="-rotate-12" />
                  </button>
                  <span className="text-white text-[11px] font-semibold drop-shadow">
                    {reel.sharesCount.toLocaleString()}
                  </span>
                </div>

                {/* Square Bookmark / Save Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSaveReel(reel.id);
                    showToast(reel.isSaved ? 'Removed from Saved' : 'Saved to collection');
                  }}
                  className="p-2.5 rounded-xl bg-black/40 hover:bg-black/60 backdrop-blur-md text-white transition-transform active:scale-115"
                  aria-label={reel.isSaved ? 'Remove from Saved' : 'Save Reel'}
                  title={reel.isSaved ? 'Saved' : 'Save Reel'}
                >
                  <Bookmark
                    size={22}
                    className={reel.isSaved ? 'fill-white text-white' : 'text-white'}
                  />
                </button>

                {/* Spinning Music Vinyl Disc */}
                <div className="relative mt-1">
                  <div className="w-8 h-8 rounded-full border border-zinc-400 bg-black flex items-center justify-center animate-spin">
                    <img
                      src={reel.userAvatar}
                      alt={reel.username}
                      className="w-4.5 h-4.5 rounded-full object-cover"
                    />
                  </div>
                  <Music size={10} className="absolute -top-1 -left-1 text-pink-400 animate-bounce" />
                </div>
              </div>

              {/* BOTTOM METADATA OVERLAY (Creator Info, Caption, Audio Tag) */}
              <div className="relative z-20 p-4 pb-6 bg-gradient-to-t from-black/90 via-black/40 to-transparent pr-14 space-y-2 pointer-events-auto">
                {/* Creator Avatar & Username - CLICKABLE TO OPEN CREATOR PROFILE */}
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onOpenUserProfile) {
                      onOpenUserProfile({
                        id: reel.userId,
                        username: reel.username,
                        name: reel.musicArtist || reel.username,
                        avatar: reel.userAvatar,
                        verified: reel.verified,
                      });
                    }
                  }}
                  className="flex items-center gap-2 cursor-pointer group pointer-events-auto"
                  title={`View @${reel.username}'s profile`}
                >
                  <img
                    src={reel.userAvatar}
                    alt={reel.username}
                    className="w-8 h-8 rounded-full object-cover border border-white group-hover:scale-105 transition-transform"
                  />
                  <span className="font-semibold text-white text-xs drop-shadow group-hover:underline">
                    {reel.username}
                  </span>
                  {reel.verified && (
                    <span className="w-3 h-3 bg-blue-500 text-white rounded-full flex items-center justify-center text-[8px] font-bold">
                      ✓
                    </span>
                  )}
                  {reel.userId !== currentUser.id && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleFollowToggle(reel.userId);
                      }}
                      className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold border transition-all ${
                        followingIds.has(reel.userId)
                          ? 'border-zinc-500 bg-black/40 text-white'
                          : 'border-white bg-white text-black hover:bg-zinc-200'
                      }`}
                    >
                      {followingIds.has(reel.userId) ? 'Following' : 'Follow'}
                    </button>
                  )}
                </div>

                {/* Caption */}
                <p className="text-white text-xs leading-relaxed line-clamp-2 hover:line-clamp-none transition-all drop-shadow">
                  {reel.caption}
                </p>

                {/* Location Tag */}
                {reel.location && (
                  <button
                    onClick={() => onSelectLocation && onSelectLocation(reel.location!)}
                    className="flex items-center gap-1 text-[11px] text-pink-300 hover:text-pink-200"
                  >
                    <MapPin size={11} className="text-pink-400" />
                    <span className="truncate max-w-[200px]">{reel.location.name}</span>
                  </button>
                )}

                {/* Music Track Marquee & Soundbars */}
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsMuted(!isMuted);
                  }}
                  className="flex items-center gap-2 text-white/90 hover:text-white text-[11px] drop-shadow cursor-pointer transition-colors"
                  title="Toggle Reel Sound"
                >
                  <Music size={12} className="text-pink-400 shrink-0 animate-pulse" />
                  <div className="overflow-hidden whitespace-nowrap">
                    <span className="font-medium">{reel.musicTrack} • {reel.musicArtist} 🎵</span>
                  </div>
                  {!isMuted && isPlaying && (
                    <div className="flex items-center gap-0.5 h-3 ml-1 shrink-0">
                      <span className="w-0.5 h-2.5 bg-pink-400 rounded-full animate-bounce" style={{ animationDelay: '0s' }} />
                      <span className="w-0.5 h-3 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: '0.15s' }} />
                      <span className="w-0.5 h-1.5 bg-amber-400 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }} />
                    </div>
                  )}
                </div>

                {/* INSTAGRAM-STYLE "ADD COMMENT..." BAR */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const text = quickCommentDraft.trim();
                    if (!text) {
                      onOpenComments(reel);
                      return;
                    }
                    if (onQuickComment) {
                      onQuickComment(reel.id, text);
                      setQuickCommentDraft('');
                    } else {
                      onOpenComments(reel);
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="pt-1 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={quickCommentDraft}
                    onChange={(e) => setQuickCommentDraft(e.target.value)}
                    placeholder="Add comment..."
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-xs text-white placeholder-zinc-300 focus:outline-none focus:border-white/50"
                  />
                  {quickCommentDraft.trim() && (
                    <button
                      type="submit"
                      className="px-3 py-2 rounded-full bg-pink-500 hover:bg-pink-600 text-xs font-semibold text-white shrink-0"
                    >
                      Post
                    </button>
                  )}
                </form>
              </div>
            </div>
          );
        })}

        {/* INFINITE SCROLL LOADING INDICATOR / END-OF-FEED FOOTER */}
        {isLoadingMore && (
          <div className="w-full py-5 bg-black flex items-center justify-center gap-2 text-xs text-zinc-400 snap-end shrink-0">
            <Loader2 size={14} className="animate-spin text-pink-400" />
            <span>Loading more Reels...</span>
          </div>
        )}
        {!hasMore && !isLoadingMore && visibleReels.length > 0 && onRefresh && (
          <div className="w-full py-4 bg-black flex items-center justify-center text-[11px] text-zinc-500 snap-end shrink-0">
            You&apos;re all caught up — pull down to refresh
          </div>
        )}
      </div>

      {/* FLOATING ACTION NOTICE TOAST */}
      {actionNotice && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 bg-zinc-900/95 border border-zinc-700 text-white text-xs px-4 py-2 rounded-full shadow-2xl backdrop-blur-md flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-200">
          <Check size={14} className="text-emerald-400" />
          <span>{actionNotice}</span>
        </div>
      )}
    </div>
  );
};
