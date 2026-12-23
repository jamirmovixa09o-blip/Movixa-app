import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Heart,
  Send,
  Volume2,
  VolumeX,
  MapPin,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
} from 'lucide-react';
import { TodayVibeStory, User } from '../types';
import { LikeEdge, ViewEdge } from '../utils/movixaEngagement';
import { audioFocusManager } from '../utils/audioFocusManager';
import {
  formatStoryTimestamp,
  isStoryExpired,
  resolveStoryCreatedAt,
} from '../utils/postTimestamp';
import { useBackHandler } from '../utils/backNavigation';
import confetti from 'canvas-confetti';

interface StoryViewerModalProps {
  stories: TodayVibeStory[];
  initialIndex: number;
  currentUser?: User | null;
  knownUsers?: Map<string, User>;
  likes?: LikeEdge[];
  views?: ViewEdge[];
  onClose: () => void;
  onSelectLocation?: (location: { name: string; lat: number; lng: number }) => void;
  onSendReply?: (story: TodayVibeStory, text: string) => void;
  onToggleLike?: (story: TodayVibeStory) => void;
  onViewStory?: (storyId: string) => void;
}

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80';

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  stories,
  initialIndex,
  currentUser = null,
  knownUsers,
  likes = [],
  views = [],
  onClose,
  onSelectLocation,
  onSendReply,
  onToggleLike,
  onViewStory,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const activeStories = useMemo(
    () => stories.filter((s) => !isStoryExpired(s, nowMs)),
    [stories, nowMs]
  );

  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.min(Math.max(0, initialIndex), Math.max(0, activeStories.length - 1))
  );
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [showHeartPop, setShowHeartPop] = useState(false);
  const [showInsightsDrawer, setShowInsightsDrawer] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const musicIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const recordedViewsRef = useRef<Set<string>>(new Set());

  const safeIndex = Math.min(currentIndex, Math.max(0, activeStories.length - 1));
  const currentStory = activeStories[safeIndex];

  // Refresh dynamic timestamp & enforce 24-hour auto-expiry every minute
  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(tick);
  }, []);

  // Auto-close immediately if all stories expire while viewer is open
  useEffect(() => {
    if (activeStories.length === 0) {
      onClose();
    } else if (currentIndex >= activeStories.length) {
      setCurrentIndex(activeStories.length - 1);
    }
  }, [activeStories.length, currentIndex, onClose]);

  // Android back closes insights drawer first before closing story viewer
  useBackHandler(showInsightsDrawer, () => setShowInsightsDrawer(false), 30);

  const isOwner = Boolean(currentUser && currentStory && currentStory.userId === currentUser.id);

  // Record unique view when another authenticated user opens this story
  useEffect(() => {
    if (!currentStory || !currentUser || isOwner || !onViewStory) return;
    if (recordedViewsRef.current.has(currentStory.id)) return;
    recordedViewsRef.current.add(currentStory.id);
    onViewStory(currentStory.id);
  }, [currentStory, currentUser, isOwner, onViewStory]);

  // Derive real likers and seen-only viewers strictly from Firestore engagement records
  const hasLiked = useMemo(() => {
    if (!currentStory || !currentUser) return false;
    return likes.some(
      (l) =>
        l.itemId === currentStory.id &&
        l.itemType === 'story' &&
        l.userId === currentUser.id
    );
  }, [likes, currentStory, currentUser]);

  const { likedUsers, seenOnlyUsers, totalUniqueViewers } = useMemo(() => {
    if (!currentStory) {
      return { likedUsers: [] as User[], seenOnlyUsers: [] as User[], totalUniqueViewers: 0 };
    }

    const resolveUser = (uid: string): User => {
      const found = knownUsers?.get(uid);
      if (found) return found;
      const fallbackUsername = uid.replace(/^acc_/, '') || 'user';
      return {
        id: uid,
        username: fallbackUsername,
        name: fallbackUsername,
        avatar: DEFAULT_AVATAR,
        bio: '',
        verified: false,
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
      };
    };

    const likerIds = new Set<string>();
    likes.forEach((l) => {
      if (
        l.itemId === currentStory.id &&
        l.itemType === 'story' &&
        l.userId &&
        l.userId !== currentStory.userId
      ) {
        likerIds.add(l.userId);
      }
    });

    const viewerIds = new Set<string>();
    views.forEach((v) => {
      if (
        v.itemId === currentStory.id &&
        v.itemType === 'story' &&
        v.viewerAccountId &&
        v.viewerAccountId !== currentStory.userId
      ) {
        viewerIds.add(v.viewerAccountId);
      }
    });

    const likedList: User[] = [];
    likerIds.forEach((uid) => likedList.push(resolveUser(uid)));

    const seenOnlyList: User[] = [];
    viewerIds.forEach((uid) => {
      if (!likerIds.has(uid)) {
        seenOnlyList.push(resolveUser(uid));
      }
    });

    return {
      likedUsers: likedList,
      seenOnlyUsers: seenOnlyList,
      totalUniqueViewers: likedList.length + seenOnlyList.length,
    };
  }, [currentStory, likes, views, knownUsers]);

  const stopStoryMedia = React.useCallback(() => {
    if (musicIntervalRef.current) {
      clearInterval(musicIntervalRef.current);
      musicIntervalRef.current = null;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    if (videoRef.current) {
      videoRef.current.pause();
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
      audioCtxRef.current.suspend().catch(() => {});
    }
  }, []);

  // Immediately claim exclusive 'story' focus when viewer mounts (silences Reels & Feed underneath)
  useEffect(() => {
    audioFocusManager.requestFocus('story', 'story_viewer', stopStoryMedia);
    return () => {
      if (musicIntervalRef.current) {
        clearInterval(musicIntervalRef.current);
        musicIntervalRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.removeAttribute('src');
        videoRef.current.load();
      }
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
      audioFocusManager.releaseFocus('story_viewer');
    };
  }, [stopStoryMedia]);

  // Play real music preview URL in the background when attached
  useEffect(() => {
    const previewUrl = currentStory?.musicPreviewUrl;
    if (!previewUrl || isMuted || isPaused || showInsightsDrawer) {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      return;
    }

    audioFocusManager.requestFocus('story', 'story_viewer', stopStoryMedia);

    if (!previewAudioRef.current) {
      previewAudioRef.current = new Audio();
      previewAudioRef.current.loop = true;
    }
    if (previewAudioRef.current.src !== previewUrl) {
      previewAudioRef.current.src = previewUrl;
      previewAudioRef.current.currentTime = 0;
    }
    previewAudioRef.current.play().catch(() => {});

    return () => {
      previewAudioRef.current?.pause();
    };
  }, [safeIndex, isMuted, isPaused, showInsightsDrawer, currentStory?.musicPreviewUrl, stopStoryMedia]);

  // Fallback audio synthesis for legacy stories with musicTrack but no preview URL
  useEffect(() => {
    if (
      !currentStory ||
      isMuted ||
      isPaused ||
      showInsightsDrawer ||
      !currentStory.musicTrack ||
      currentStory.musicPreviewUrl
    ) {
      if (musicIntervalRef.current) {
        clearInterval(musicIntervalRef.current);
        musicIntervalRef.current = null;
      }
      return;
    }

    audioFocusManager.requestFocus('story', 'story_viewer', stopStoryMedia);

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const chordNotes = [
        [261.63, 329.63, 392.0],
        [220.0, 261.63, 329.63],
        [174.61, 220.0, 261.63],
        [196.0, 246.94, 293.66],
      ];
      let chordIndex = 0;

      const playChord = () => {
        if (!ctx || ctx.state !== 'running' || isMuted || isPaused || showInsightsDrawer) return;
        const notes = chordNotes[chordIndex % chordNotes.length];
        chordIndex++;

        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = i === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(freq, ctx.currentTime);
          gain.gain.setValueAtTime(0.04, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.8);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + i * 0.08);
          osc.stop(ctx.currentTime + 2.0);
        });
      };

      playChord();
      musicIntervalRef.current = setInterval(playChord, 1200);
    } catch {
      // AudioContext not allowed before user gesture
    }

    return () => {
      if (musicIntervalRef.current) {
        clearInterval(musicIntervalRef.current);
        musicIntervalRef.current = null;
      }
    };
  }, [
    safeIndex,
    isMuted,
    isPaused,
    showInsightsDrawer,
    currentStory,
    stopStoryMedia,
  ]);

  // Keep Story video element strictly synced with pause/mute state
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !currentStory) return;
    vid.muted = isMuted || Boolean(currentStory.musicPreviewUrl);
    if (isPaused || showInsightsDrawer) vid.pause();
    else vid.play().catch(() => {});
  }, [isPaused, showInsightsDrawer, isMuted, safeIndex, currentStory]);

  useEffect(() => {
    setProgress(0);
    setShowInsightsDrawer(false);
  }, [safeIndex]);

  const handleNext = () => {
    if (safeIndex < activeStories.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (safeIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      setProgress(0);
    } else {
      setProgress(0);
    }
  };

  useEffect(() => {
    if (isPaused || showInsightsDrawer || activeStories.length === 0) return;

    const interval = 50;
    const totalDuration = 5500;
    const step = (interval / totalDuration) * 100;

    timerRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          handleNext();
          return 0;
        }
        return prev + step;
      });
    }, interval);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [safeIndex, isPaused, showInsightsDrawer, activeStories.length]);

  if (!currentStory) return null;

  const resolvedCreatedAt = resolveStoryCreatedAt(currentStory);
  const displayTimestamp = formatStoryTimestamp(resolvedCreatedAt, nowMs, currentStory.id);
  const previewAvatarUser = likedUsers[0] || seenOnlyUsers[0] || null;

  const handleLike = () => {
    if (isOwner) return;
    const nextState = !hasLiked;
    if (onToggleLike) {
      onToggleLike(currentStory);
    }
    if (nextState) {
      setShowHeartPop(true);
      setTimeout(() => setShowHeartPop(false), 800);
      try {
        confetti({
          particleCount: 30,
          spread: 60,
          origin: { y: 0.8 },
          colors: ['#ff2d55', '#ff375f', '#ff7a00'],
        });
      } catch {
        // ignore
      }
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (isOwner || !replyText.trim()) return;
    if (onSendReply) {
      onSendReply(currentStory, replyText.trim());
    }
    setReplyText('');
    setIsPaused(false);
  };

  const sendQuickReaction = (emoji: string) => {
    if (isOwner) return;
    if (onSendReply) {
      onSendReply(currentStory, emoji);
    }
    try {
      confetti({
        particleCount: 20,
        spread: 50,
        origin: { y: 0.7 },
      });
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex items-center justify-center select-none"
      onKeyDown={(e) => {
        if (showInsightsDrawer) {
          if (e.key === 'Escape') setShowInsightsDrawer(false);
          return;
        }
        if (e.key === 'ArrowRight') handleNext();
        if (e.key === 'ArrowLeft') handlePrev();
        if (e.key === 'Escape') onClose();
      }}
      tabIndex={0}
    >
      {/* Desktop close button */}
      <button
        type="button"
        onClick={onClose}
        className="hidden md:flex absolute top-5 right-5 z-50 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all"
        title="Close (Esc)"
        aria-label="Close story"
      >
        <X size={24} />
      </button>

      {/* Navigation Arrows for desktop */}
      <button
        type="button"
        onClick={handlePrev}
        disabled={safeIndex === 0}
        className="hidden md:flex absolute left-8 z-40 p-3 bg-white/10 hover:bg-white/25 text-white rounded-full transition-all disabled:opacity-30 disabled:pointer-events-none"
        aria-label="Previous story"
      >
        <ChevronLeft size={28} />
      </button>

      <button
        type="button"
        onClick={handleNext}
        className="hidden md:flex absolute right-8 z-40 p-3 bg-white/10 hover:bg-white/25 text-white rounded-full transition-all"
        aria-label="Next story"
      >
        <ChevronRight size={28} />
      </button>

      {/* Main Story Container - True full-screen edge-to-edge on mobile, framed on desktop */}
      <div
        className="relative w-full h-[100dvh] md:max-w-[420px] md:h-[92vh] md:max-h-[820px] bg-zinc-950 md:rounded-3xl overflow-hidden shadow-2xl md:border md:border-white/10 flex flex-col justify-between"
        style={{ background: currentStory.background || '#000000' }}
        onMouseDown={() => !showInsightsDrawer && setIsPaused(true)}
        onMouseUp={() => !showInsightsDrawer && setIsPaused(false)}
        onTouchStart={() => !showInsightsDrawer && setIsPaused(true)}
        onTouchEnd={() => !showInsightsDrawer && setIsPaused(false)}
      >
        {/* Story Background Media */}
        {currentStory.mediaType === 'video' ? (
          <video
            ref={videoRef}
            data-audio-player-id="story_viewer"
            src={currentStory.mediaUrl}
            autoPlay
            loop
            muted={isMuted || Boolean(currentStory.musicPreviewUrl)}
            playsInline
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
              currentStory.filter || ''
            }`}
          />
        ) : (
          <img
            src={currentStory.mediaUrl}
            alt={currentStory.username}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
              currentStory.filter || ''
            }`}
          />
        )}

        {/* Freehand Drawing Overlay */}
        {currentStory.drawingDataUrl && (
          <img
            src={currentStory.drawingDataUrl}
            alt="Story drawing"
            className="absolute inset-0 w-full h-full object-contain pointer-events-none z-10"
          />
        )}

        {/* Editor Text, Sticker, Mention & AI Label Overlays */}
        {(currentStory.aiLabel ||
          currentStory.textOverlays?.length ||
          currentStory.stickers?.length ||
          currentStory.mentions?.length) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-10 pointer-events-none z-15">
            {currentStory.aiLabel && (
              <span className="bg-black/75 border border-white/25 backdrop-blur-md text-white text-[11px] font-semibold px-3 py-1 rounded-full shadow-lg">
                AI info • Made with AI
              </span>
            )}

            {currentStory.textOverlays?.map((ov) => (
              <span
                key={ov.id}
                style={{
                  color: ov.color,
                  backgroundColor: ov.bg || 'transparent',
                }}
                className={`${ov.font} text-xl font-bold px-3 py-1 rounded-xl drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)] max-w-[260px] break-words text-center`}
              >
                {ov.text}
              </span>
            ))}

            {currentStory.stickers && currentStory.stickers.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {currentStory.stickers.map((st) => (
                  <span
                    key={st.id}
                    className={`drop-shadow-xl ${
                      st.content.length <= 2
                        ? 'text-4xl'
                        : 'px-3 py-1 rounded-full bg-white text-black text-xs font-extrabold tracking-wide shadow-lg'
                    }`}
                  >
                    {st.content}
                  </span>
                ))}
              </div>
            )}

            {currentStory.mentions && currentStory.mentions.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {currentStory.mentions.map((handle) => (
                  <span
                    key={handle}
                    className="px-3 py-1 rounded-full bg-gradient-to-r from-pink-500 to-amber-400 text-white text-xs font-bold shadow-lg"
                  >
                    @{handle}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Gradient overlays */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-transparent to-black/85 pointer-events-none" />

        {/* Heart pop animation */}
        {showHeartPop && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
            <Heart size={90} className="fill-red-500 text-red-500 animate-pop-heart drop-shadow-2xl" />
          </div>
        )}

        {/* Tap area left/right for story navigation */}
        <div className="absolute inset-0 flex z-10 pointer-events-auto">
          <div className="w-1/3 h-full cursor-pointer" onClick={handlePrev} />
          <div className="w-1/3 h-full" />
          <div className="w-1/3 h-full cursor-pointer" onClick={handleNext} />
        </div>

        {/* TOP OVERLAYS (Progress, user info, timestamp, mute/unmute, close — NO song banner pills) */}
        <div className="relative z-20 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2 space-y-3 pointer-events-auto">
          {/* Progress Bars for all active stories */}
          <div className="flex gap-1.5 w-full">
            {activeStories.map((st, idx) => (
              <div key={st.id} className="h-0.5 flex-1 bg-white/30 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-75"
                  style={{
                    width:
                      idx < safeIndex
                        ? '100%'
                        : idx === safeIndex
                        ? `${progress}%`
                        : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          {/* User Info Bar */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full p-[2px] bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 shrink-0">
                <img
                  src={currentStory.userAvatar}
                  alt={currentStory.username}
                  className="w-full h-full object-cover rounded-full border-2 border-black"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-white font-semibold text-sm">
                  <span className="truncate">{currentStory.username}</span>
                  {currentStory.verified && (
                    <span className="w-3.5 h-3.5 bg-blue-500 text-white rounded-full flex items-center justify-center text-[9px] font-bold shrink-0">
                      ✓
                    </span>
                  )}
                  <span
                    className="text-white/70 text-xs font-normal shrink-0"
                    title={new Date(resolvedCreatedAt).toLocaleString()}
                  >
                    • {displayTimestamp}
                  </span>
                </div>

                {currentStory.location && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onSelectLocation && currentStory.location) {
                        onSelectLocation(currentStory.location);
                        onClose();
                      }
                    }}
                    className="flex items-center gap-1 text-[11px] text-pink-300 hover:text-pink-200 transition-colors"
                  >
                    <MapPin size={11} className="text-pink-400 shrink-0" />
                    <span className="truncate max-w-[180px]">{currentStory.location.name}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Sound Mute/Unmute & Mobile Close Button */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsMuted(!isMuted);
                }}
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className="p-2 rounded-full bg-black/50 backdrop-blur-md text-white hover:bg-black/70 border border-white/15 transition-colors"
                title={isMuted ? 'Unmute audio' : 'Mute audio'}
                aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              >
                {isMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className="md:hidden p-2 rounded-full bg-black/50 backdrop-blur-md text-white hover:bg-black/70 border border-white/15 transition-colors"
                title="Close"
                aria-label="Close story"
              >
                <X size={17} />
              </button>
            </div>
          </div>
        </div>

        {/* BOTTOM OVERLAYS & INTERACTIONS */}
        <div
          className="relative z-20 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3 pointer-events-auto"
          onMouseDown={(e) => e.stopPropagation()}
          onMouseUp={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
        >
          {/* Story Status Text Caption */}
          {currentStory.statusText && (
            <div className="p-3 rounded-xl bg-black/60 backdrop-blur-md border border-white/15 text-white text-sm shadow-xl leading-relaxed">
              <p className="font-medium text-white/95">{currentStory.statusText}</p>
            </div>
          )}

          {isOwner ? (
            /* OWN STORY: Hide reply/like/emoji bar completely; show bottom-left viewers/likes avatar + up arrow */
            <div className="flex items-end justify-start pt-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowInsightsDrawer(true);
                }}
                className="group flex flex-col items-center gap-0.5 py-1 pr-3 text-white active:scale-95 transition-transform"
                aria-label="View story likes and viewers"
                title="Activity"
              >
                <ChevronUp
                  size={18}
                  className="text-white/90 group-hover:-translate-y-0.5 transition-transform drop-shadow"
                />
                <div className="flex items-center gap-2">
                  <div className="relative">
                    {previewAvatarUser ? (
                      <img
                        src={previewAvatarUser.avatar}
                        alt={previewAvatarUser.username}
                        className="w-8 h-8 rounded-full object-cover border-2 border-white shadow-lg"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-white/15 border border-white/30 backdrop-blur-md flex items-center justify-center">
                        <Eye size={14} className="text-white/90" />
                      </div>
                    )}
                    {likedUsers.length > 0 && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-red-500 border border-black flex items-center justify-center">
                        <Heart size={8} className="fill-white text-white" />
                      </span>
                    )}
                  </div>
                  <div className="text-left">
                    <p className="text-xs font-semibold text-white leading-tight drop-shadow">
                      {totalUniqueViewers === 0
                        ? 'Activity'
                        : `${totalUniqueViewers} ${totalUniqueViewers === 1 ? 'viewer' : 'viewers'}`}
                    </p>
                    {likedUsers.length > 0 && (
                      <p className="text-[10px] text-white/75 leading-tight">
                        {likedUsers.length} {likedUsers.length === 1 ? 'like' : 'likes'}
                      </p>
                    )}
                  </div>
                </div>
              </button>
            </div>
          ) : (
            /* VIEWING SOMEONE ELSE'S STORY: Quick emojis, Reply box, and Like heart */
            <>
              <div className="flex justify-between items-center px-1">
                {['❤️', '🔥', '✨', '😂', '👏', '😍'].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sendQuickReaction(emoji);
                    }}
                    className="text-xl hover:scale-125 transition-transform active:scale-95 p-1"
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSend} className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onFocus={() => setIsPaused(true)}
                    onBlur={() => setIsPaused(false)}
                    placeholder={`Reply to ${currentStory.username}...`}
                    className="w-full bg-white/15 text-white placeholder-white/60 text-sm px-4 py-2.5 rounded-full border border-white/20 focus:outline-none focus:border-white focus:bg-white/25 transition-all"
                  />
                  {replyText.trim() && (
                    <button
                      type="submit"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-pink-400 hover:text-pink-300 p-1 font-semibold text-xs"
                      aria-label="Send reply"
                    >
                      <Send size={15} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleLike}
                  className="p-2.5 rounded-full bg-white/15 hover:bg-white/25 transition-colors border border-white/20 text-white"
                  aria-label={hasLiked ? 'Unlike story' : 'Like story'}
                >
                  <Heart
                    size={22}
                    className={
                      hasLiked
                        ? 'fill-red-500 text-red-500 scale-110 transition-transform'
                        : 'text-white'
                    }
                  />
                </button>
              </form>
            </>
          )}
        </div>

        {/* OWN STORY INSIGHTS / VIEWERS & LIKES BOTTOM SHEET */}
        {isOwner && showInsightsDrawer && (
          <div
            className="absolute inset-0 z-40 bg-black/60 backdrop-blur-xs flex flex-col justify-end"
            onClick={() => setShowInsightsDrawer(false)}
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            <div
              className="w-full max-h-[72%] bg-zinc-950 border-t border-zinc-800 rounded-t-3xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-6 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Grab handle */}
              <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                <div className="w-10 h-1 rounded-full bg-zinc-700" />
              </div>

              {/* Drawer Header */}
              <div className="px-4 py-2.5 border-b border-zinc-800/80 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-white">
                    <Eye size={16} className="text-zinc-300" />
                    <span className="text-sm font-bold">{totalUniqueViewers}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-red-400">
                    <Heart size={15} className="fill-red-500 text-red-500" />
                    <span className="text-sm font-bold text-white">{likedUsers.length}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowInsightsDrawer(false)}
                  className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors"
                  aria-label="Close viewers drawer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5">
                {totalUniqueViewers === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <div className="w-12 h-12 mx-auto rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400">
                      <Eye size={20} />
                    </div>
                    <p className="text-sm font-semibold text-white">No viewers yet</p>
                    <p className="text-xs text-zinc-500 max-w-[230px] mx-auto leading-relaxed">
                      Real accounts that view or like your story will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Top Section: Users who LIKED the story */}
                    <section className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        <Heart size={12} className="fill-red-500 text-red-500" />
                        <span>Liked ({likedUsers.length})</span>
                      </div>

                      {likedUsers.length === 0 ? (
                        <p className="text-xs text-zinc-500 py-1">No likes yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {likedUsers.map((u) => (
                            <div
                              key={u.id}
                              className="flex items-center justify-between gap-3 py-1"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="relative shrink-0">
                                  <img
                                    src={u.avatar}
                                    alt={u.username}
                                    className="w-10 h-10 rounded-full object-cover border border-zinc-800"
                                  />
                                  <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-red-500 border-2 border-zinc-950 flex items-center justify-center">
                                    <Heart size={8} className="fill-white text-white" />
                                  </span>
                                </div>
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-white truncate">
                                    {u.username}
                                  </p>
                                  <p className="text-[11px] text-zinc-400 truncate">{u.name}</p>
                                </div>
                              </div>
                              <Heart size={16} className="fill-red-500 text-red-500 shrink-0" />
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    {/* Second Section: Viewers who SAW the story but have NOT liked it */}
                    <section className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        <Eye size={12} className="text-zinc-400" />
                        <span>Viewed ({seenOnlyUsers.length})</span>
                      </div>

                      {seenOnlyUsers.length === 0 ? (
                        <p className="text-xs text-zinc-500 py-1">No other viewers yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {seenOnlyUsers.map((u) => (
                            <div
                              key={u.id}
                              className="flex items-center justify-between gap-3 py-1"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <img
                                  src={u.avatar}
                                  alt={u.username}
                                  className="w-10 h-10 rounded-full object-cover border border-zinc-800 shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-white truncate">
                                    {u.username}
                                  </p>
                                  <p className="text-[11px] text-zinc-400 truncate">{u.name}</p>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
