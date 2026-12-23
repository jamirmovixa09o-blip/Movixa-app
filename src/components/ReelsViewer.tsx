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
  MoreVertical,
  Trash2,
  Copy,
  Flag,
  Eye,
  EyeOff,
  Check,
  ArrowLeft,
} from 'lucide-react';
import { Reel, User } from '../types';
import { useBackHandler } from '../utils/backNavigation';
import { audioFocusManager } from '../utils/audioFocusManager';
import { getCropMediaStyle } from '../utils/cropTransform';
import confetti from 'canvas-confetti';

interface ReelsViewerProps {
  reels: Reel[];
  currentUser: User;
  followingIds: Set<string>;
  onToggleFollow: (targetUserId: string) => void;
  onViewReel?: (reelId: string) => void;
  onLikeReel: (reelId: string) => void;
  onSaveReel: (reelId: string) => void;
  onOpenComments: (reel: Reel) => void;
  onShareReel: (reel: Reel) => void;
  onCreateReel: () => void;
  onSelectLocation?: (location: { name: string; lat: number; lng: number }) => void;
  onOpenUserProfile?: (user: { id: string; username: string; name: string; avatar: string; verified?: boolean }) => void;
  onDeleteReel?: (reelId: string) => void;
  isSuspended?: boolean;
  initialReelId?: string;
  onBack?: () => void;
}

export const ReelsViewer: React.FC<ReelsViewerProps> = ({
  reels,
  currentUser,
  followingIds,
  onToggleFollow,
  onViewReel,
  onLikeReel,
  onSaveReel,
  onOpenComments,
  onShareReel,
  onCreateReel,
  onSelectLocation,
  onOpenUserProfile,
  onDeleteReel,
  isSuspended = false,
  initialReelId,
  onBack,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [activeThreeDotReel, setActiveThreeDotReel] = useState<Reel | null>(null);
  const [actionNotice, setActionNotice] = useState('');
  const [showHeartPop, setShowHeartPop] = useState(false);
  const [hiddenReelIds, setHiddenReelIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`movixa_reel_prefs_v1_${currentUser.id}`);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed?.hidden) ? parsed.hidden : [];
    } catch {
      return [];
    }
  });
  const [reportedReelIds, setReportedReelIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`movixa_reel_prefs_v1_${currentUser.id}`);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed?.reported) ? parsed.reported : [];
    } catch {
      return [];
    }
  });
  const sessionViewedRef = useRef<Set<string>>(new Set());

  const saveReelPrefs = React.useCallback(
    (hidden: string[], reported: string[]) => {
      try {
        localStorage.setItem(
          `movixa_reel_prefs_v1_${currentUser.id}`,
          JSON.stringify({ hidden, reported })
        );
      } catch {
        // Ignore storage errors
      }
    },
    [currentUser.id]
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`movixa_reel_prefs_v1_${currentUser.id}`);
      const parsed = raw ? JSON.parse(raw) : null;
      setHiddenReelIds(Array.isArray(parsed?.hidden) ? parsed.hidden : []);
      setReportedReelIds(Array.isArray(parsed?.reported) ? parsed.reported : []);
    } catch {
      setHiddenReelIds([]);
      setReportedReelIds([]);
    }
  }, [currentUser.id]);

  const visibleReels = React.useMemo(
    () => reels.filter((r) => !hiddenReelIds.includes(r.id)),
    [reels, hiddenReelIds]
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, visibleReels.length - 1));
  const activeReel = visibleReels[safeActiveIndex] || visibleReels[0];
  const appliedInitialReelRef = useRef<string | undefined>(undefined);

  // When launched from Explore grid, jump directly to the tapped Reel
  useEffect(() => {
    if (!initialReelId || appliedInitialReelRef.current === initialReelId) return;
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

  useBackHandler(activeThreeDotReel !== null, () => setActiveThreeDotReel(null), 30);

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
  useEffect(() => {
    videoRefs.current.forEach((video, idx) => {
      if (!video) return;
      if (isSuspended || !isPlaying || idx !== activeIndex) {
        video.pause();
        video.muted = true;
      } else {
        video.muted = isMuted;
        video.play().catch(() => {});
      }
    });

    if (!isSuspended) {
      const current = visibleReels[safeActiveIndex];
      if (current && onViewReel && !sessionViewedRef.current.has(current.id)) {
        sessionViewedRef.current.add(current.id);
        onViewReel(current.id);
      }
    }
  }, [safeActiveIndex, activeIndex, isSuspended, isPlaying, isMuted, visibleReels, onViewReel]);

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

  if (visibleReels.length === 0) {
    return (
      <div className="w-full h-full bg-black flex flex-col items-center justify-center px-6 text-center space-y-3 select-none">
        <div className="w-14 h-14 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-pink-400">
          <Camera size={24} />
        </div>
        <h3 className="text-base font-bold text-white">
          {reels.length > 0 ? 'All current Reels are hidden' : 'No Reels yet'}
        </h3>
        <p className="text-xs text-zinc-400 max-w-xs leading-relaxed">
          {reels.length > 0
            ? 'You marked the available Reels as Not Interested. Reset preferences or create a new Reel.'
            : 'Create your first vertical video Reel with music and effects.'}
        </p>
        <div className="flex items-center gap-2">
          {reels.length > 0 && hiddenReelIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setHiddenReelIds([]);
                saveReelPrefs([], reportedReelIds);
              }}
              className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold rounded-xl transition-all"
            >
              Show hidden Reels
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
        className="w-full h-full overflow-y-scroll snap-y snap-mandatory no-scrollbar relative"
      >
        {visibleReels.map((reel, index) => {
          const isActive = index === safeActiveIndex;

          return (
            <div
              key={reel.id}
              className="w-full h-full snap-start shrink-0 relative flex flex-col justify-between overflow-hidden bg-zinc-950"
            >
              {/* VIDEO BACKGROUND (100% Screen Fill, Edge-to-Edge) */}
              <video
                ref={(el) => {
                  videoRefs.current[index] = el;
                }}
                data-audio-player-id="reels_viewer"
                src={reel.videoUrl}
                poster={reel.posterUrl}
                loop
                playsInline
                muted={isMuted || isSuspended || !isActive}
                onClick={() => handleVideoTap(index, reel)}
                onDoubleClick={() => handleLike(reel)}
                style={getCropMediaStyle(reel.cropTransform)}
                className="absolute inset-0 w-full h-full object-cover cursor-pointer"
              />

              {/* GRADIENT SHADOW OVERLAYS */}
              <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/80 pointer-events-none" />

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
                      aria-label="Back to Explore"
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

                {/* Unique Account Views */}
                <div className="flex flex-col items-center gap-0.5 text-white/90" title="Unique account views">
                  <Eye size={18} />
                  <span className="text-[10px] font-semibold drop-shadow">
                    {(reel.viewsCount || 0).toLocaleString()}
                  </span>
                </div>

                {/* Bookmark Button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onSaveReel(reel.id);
                  }}
                  className="p-2.5 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md text-white transition-transform active:scale-115"
                  title={reel.isSaved ? 'Saved' : 'Save Reel'}
                >
                  <Bookmark
                    size={22}
                    className={reel.isSaved ? 'fill-white text-white' : 'text-white'}
                  />
                </button>

                {/* Three-Dot Menu Button (Instagram Style) */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveThreeDotReel(reel);
                  }}
                  className="p-2.5 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md text-white transition-transform active:scale-115"
                  title="More options"
                >
                  <MoreVertical size={20} className="text-white" />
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
              </div>
            </div>
          );
        })}
      </div>

      {/* 3-DOTS INSTAGRAM ACTION SHEET MODAL */}
      {activeThreeDotReel && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end justify-center p-3 sm:p-4"
          onClick={() => setActiveThreeDotReel(null)}
        >
          <div
            className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl animate-in slide-in-from-bottom-5 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Grab handle */}
            <div className="w-10 h-1 bg-zinc-700 rounded-full mx-auto my-3" />

            <div className="divide-y divide-zinc-800 text-sm font-semibold">
              {/* If owner, show Delete Reel option */}
              {(activeThreeDotReel.userId === currentUser.id ||
                activeThreeDotReel.username === currentUser.username) && (
                <button
                  onClick={() => {
                    if (onDeleteReel) {
                      onDeleteReel(activeThreeDotReel.id);
                      setActionNotice('Reel deleted successfully');
                      setTimeout(() => setActionNotice(''), 3000);
                    }
                    setActiveThreeDotReel(null);
                  }}
                  className="w-full py-3.5 px-4 flex items-center justify-center gap-2 text-red-500 hover:bg-zinc-800/60 active:bg-zinc-800 transition-colors"
                >
                  <Trash2 size={18} />
                  <span>Delete Reel</span>
                </button>
              )}

              {/* Report (persisted per account) */}
              <button
                onClick={() => {
                  const id = activeThreeDotReel.id;
                  const alreadyReported = reportedReelIds.includes(id);
                  if (!alreadyReported) {
                    const nextReported = [...reportedReelIds, id];
                    setReportedReelIds(nextReported);
                    saveReelPrefs(hiddenReelIds, nextReported);
                    setActionNotice('Reel reported and saved for review.');
                  } else {
                    setActionNotice('You already reported this Reel.');
                  }
                  setTimeout(() => setActionNotice(''), 3000);
                  setActiveThreeDotReel(null);
                }}
                className="w-full py-3.5 px-4 flex items-center justify-center gap-2 text-red-400 hover:bg-zinc-800/60 active:bg-zinc-800 transition-colors"
              >
                <Flag size={18} />
                <span>
                  {reportedReelIds.includes(activeThreeDotReel.id)
                    ? 'Reported'
                    : 'Report Reel'}
                </span>
              </button>

              {/* Not Interested (persisted hide per account) */}
              <button
                onClick={() => {
                  const id = activeThreeDotReel.id;
                  if (!hiddenReelIds.includes(id)) {
                    const nextHidden = [...hiddenReelIds, id];
                    setHiddenReelIds(nextHidden);
                    saveReelPrefs(nextHidden, reportedReelIds);
                  }
                  setActiveIndex((idx) => Math.max(0, idx - 1));
                  setActionNotice('Hidden from your Reels feed.');
                  setTimeout(() => setActionNotice(''), 3000);
                  setActiveThreeDotReel(null);
                }}
                className="w-full py-3.5 px-4 flex items-center justify-center gap-2 text-zinc-300 hover:bg-zinc-800/60 active:bg-zinc-800 transition-colors"
              >
                <EyeOff size={18} />
                <span>Not Interested</span>
              </button>

              {/* Copy Link */}
              <button
                onClick={() => {
                  try {
                    navigator.clipboard?.writeText(
                      `https://movixa.app/reel/${activeThreeDotReel.id}`
                    );
                  } catch {
                    // ignore
                  }
                  setActionNotice('Link copied to clipboard! 📋');
                  setTimeout(() => setActionNotice(''), 3000);
                  setActiveThreeDotReel(null);
                }}
                className="w-full py-3.5 px-4 flex items-center justify-center gap-2 text-zinc-200 hover:bg-zinc-800/60 active:bg-zinc-800 transition-colors"
              >
                <Copy size={18} />
                <span>Copy Link</span>
              </button>

              {/* Save / Bookmark toggle */}
              <button
                onClick={() => {
                  onSaveReel(activeThreeDotReel.id);
                  setActionNotice(
                    activeThreeDotReel.isSaved ? 'Removed from Saved' : 'Saved to collection'
                  );
                  setTimeout(() => setActionNotice(''), 3000);
                  setActiveThreeDotReel(null);
                }}
                className="w-full py-3.5 px-4 flex items-center justify-center gap-2 text-zinc-200 hover:bg-zinc-800/60 active:bg-zinc-800 transition-colors"
              >
                <Bookmark size={18} />
                <span>{activeThreeDotReel.isSaved ? 'Remove from Saved' : 'Save Reel'}</span>
              </button>

              {/* Cancel Button */}
              <button
                onClick={() => setActiveThreeDotReel(null)}
                className="w-full py-3.5 px-4 text-center text-zinc-400 hover:bg-zinc-800/60 active:bg-zinc-800 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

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
