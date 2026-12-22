import React, { useState, useEffect, useRef } from 'react';
import { X, Heart, Send, Volume2, VolumeX, MapPin, Music, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { TodayVibeStory } from '../types';
import { audioFocusManager } from '../utils/audioFocusManager';
import confetti from 'canvas-confetti';

interface StoryViewerModalProps {
  stories: TodayVibeStory[];
  initialIndex: number;
  onClose: () => void;
  onSelectLocation?: (location: { name: string; lat: number; lng: number }) => void;
  onSendReply?: (story: TodayVibeStory, text: string) => void;
}

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  stories,
  initialIndex,
  onClose,
  onSelectLocation,
  onSendReply,
}) => {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [hasLiked, setHasLiked] = useState(false);
  const [showHeartPop, setShowHeartPop] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const musicIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const currentStory = stories[currentIndex] || stories[0];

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

  // PLAY REAL MUSIC PREVIEW URL WHEN AVAILABLE, FALLBACK TO SYNTH FOR LEGACY STORIES
  useEffect(() => {
    const previewUrl = currentStory.musicPreviewUrl;
    if (!previewUrl || isMuted || isPaused) {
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
  }, [currentIndex, isMuted, isPaused, currentStory.musicPreviewUrl, stopStoryMedia]);

  // REAL AUDIO SYNTHESIS FOR LEGACY TODAY VIBE MUSIC PLAYBACK (only when no musicPreviewUrl)
  useEffect(() => {
    if (isMuted || isPaused || !currentStory.musicTrack || currentStory.musicPreviewUrl) {
      if (musicIntervalRef.current) {
        clearInterval(musicIntervalRef.current);
        musicIntervalRef.current = null;
      }
      return;
    }

    audioFocusManager.requestFocus('story', 'story_viewer', stopStoryMedia);

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const chordNotes = [
        [261.63, 329.63, 392.00],
        [220.00, 261.63, 329.63],
        [174.61, 220.00, 261.63],
        [196.00, 246.94, 293.66],
      ];
      let chordIndex = 0;

      const playChord = () => {
        if (!ctx || ctx.state !== 'running' || isMuted || isPaused) return;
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
  }, [currentIndex, isMuted, isPaused, currentStory.musicTrack, currentStory.musicPreviewUrl, stopStoryMedia]);

  // Keep Story video element strictly synced with pause/mute state
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = isMuted || Boolean(currentStory.musicPreviewUrl);
    if (isPaused) vid.pause();
    else vid.play().catch(() => {});
  }, [isPaused, isMuted, currentIndex, currentStory.musicPreviewUrl]);

  useEffect(() => {
    setProgress(0);
    setHasLiked(currentStory.isLiked || false);
  }, [currentIndex, currentStory]);

  useEffect(() => {
    if (isPaused) return;

    const interval = 50; // 50ms tick
    const totalDuration = 5500; // 5.5 seconds per story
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
  }, [currentIndex, isPaused, stories.length]);

  const handleNext = () => {
    if (currentIndex < stories.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      setProgress(0);
    } else {
      setProgress(0);
    }
  };

  const handleLike = () => {
    const nextState = !hasLiked;
    setHasLiked(nextState);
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
    if (!replyText.trim()) return;
    if (onSendReply) {
      onSendReply(currentStory, replyText.trim());
    }
    setReplyText('');
    setIsPaused(false);
  };

  const sendQuickReaction = (emoji: string) => {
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
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex items-center justify-center select-none"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') handleNext();
        if (e.key === 'ArrowLeft') handlePrev();
        if (e.key === 'Escape') onClose();
      }}
      tabIndex={0}
    >
      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-5 right-5 z-50 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all"
        title="Close (Esc)"
      >
        <X size={24} />
      </button>

      {/* Navigation Arrows for desktop */}
      <button
        onClick={handlePrev}
        disabled={currentIndex === 0}
        className="hidden md:flex absolute left-8 z-40 p-3 bg-white/10 hover:bg-white/25 text-white rounded-full transition-all disabled:opacity-30 disabled:pointer-events-none"
      >
        <ChevronLeft size={28} />
      </button>

      <button
        onClick={handleNext}
        className="hidden md:flex absolute right-8 z-40 p-3 bg-white/10 hover:bg-white/25 text-white rounded-full transition-all"
      >
        <ChevronRight size={28} />
      </button>

      {/* Main Story Container - Instagram Phone aspect ratio */}
      <div
        className="relative w-full max-w-[420px] h-[92vh] max-h-[820px] bg-zinc-950 rounded-3xl overflow-hidden shadow-2xl border border-white/10 flex flex-col justify-between"
        style={{ background: currentStory.background || '#000000' }}
        onMouseDown={() => setIsPaused(true)}
        onMouseUp={() => setIsPaused(false)}
        onTouchStart={() => setIsPaused(true)}
        onTouchEnd={() => setIsPaused(false)}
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
        <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-transparent to-black/90 pointer-events-none" />

        {/* Double-tap heart pop animation */}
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

        {/* TOP OVERLAYS */}
        <div className="relative z-20 p-4 space-y-3 pointer-events-auto">
          {/* Progress Bars for all stories */}
          <div className="flex gap-1.5 w-full">
            {stories.map((st, idx) => (
              <div key={st.id} className="h-1 flex-1 bg-white/30 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-75"
                  style={{
                    width:
                      idx < currentIndex
                        ? '100%'
                        : idx === currentIndex
                        ? `${progress}%`
                        : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          {/* User Info Bar */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full p-[2px] bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600">
                <img
                  src={currentStory.userAvatar}
                  alt={currentStory.username}
                  className="w-full h-full object-cover rounded-full border-2 border-black"
                />
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-white font-semibold text-sm">
                  <span>{currentStory.username}</span>
                  {currentStory.verified && (
                    <span className="w-3.5 h-3.5 bg-blue-500 text-white rounded-full flex items-center justify-center text-[9px] font-bold">
                      ✓
                    </span>
                  )}
                  <span className="text-white/60 text-xs font-normal">
                    • {currentStory.createdAt}
                  </span>
                </div>

                {currentStory.location && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onSelectLocation && currentStory.location) {
                        onSelectLocation(currentStory.location);
                        onClose();
                      }
                    }}
                    className="flex items-center gap-1 text-[11px] text-pink-300 hover:text-pink-200 transition-colors"
                  >
                    <MapPin size={11} className="text-pink-400" />
                    <span className="truncate max-w-[180px]">{currentStory.location.name}</span>
                  </button>
                )}
              </div>
            </div>

            {/* SOUND MUTE / UNMUTE BUTTON (Plays real Today Vibe song) */}
            <div className="flex items-center gap-2">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsMuted(!isMuted);
                }}
                className={`p-2 rounded-full backdrop-blur-md transition-all ${
                  isMuted ? 'bg-black/60 text-white/60' : 'bg-pink-600 text-white shadow-lg animate-pulse'
                }`}
                title={isMuted ? 'Play Music' : 'Mute Music'}
              >
                {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
            </div>
          </div>

          {/* TODAY VIBE BADGE & ACTIVE MUSIC STICKER */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-gradient-to-r from-fuchsia-600/90 to-pink-600/90 text-white shadow-lg backdrop-blur-md border border-white/20 animate-pulse">
              <Sparkles size={12} className="text-amber-300" />
              <span>{currentStory.statusMood || 'Today Vibe ✨'}</span>
            </span>

            {/* Interactive Music Track Sticker with Bouncing Sound Bars */}
            {currentStory.musicTrack && (
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs bg-black/65 text-white/95 backdrop-blur-md border border-purple-500/40 shadow-md">
                <Music size={12} className="text-purple-300 animate-spin" />
                <span className="truncate max-w-[140px] font-medium">{currentStory.musicTrack}</span>
                {/* Equalizer Sound Wave Animation */}
                {!isMuted && !isPaused && (
                  <span className="flex items-center gap-0.5 h-3 ml-1">
                    <span className="w-0.5 h-full bg-pink-400 animate-pulse" />
                    <span className="w-0.5 h-2 bg-purple-400 animate-bounce" />
                    <span className="w-0.5 h-full bg-amber-400 animate-pulse" />
                  </span>
                )}
              </span>
            )}
          </div>
        </div>

        {/* BOTTOM OVERLAYS & INTERACTIONS */}
        <div className="relative z-20 p-4 space-y-3 pointer-events-auto">
          {/* Story Status Text Caption */}
          {currentStory.statusText && (
            <div className="p-3 rounded-xl bg-black/60 backdrop-blur-md border border-white/15 text-white text-sm shadow-xl leading-relaxed">
              <p className="font-medium text-white/95">{currentStory.statusText}</p>
            </div>
          )}

          {/* Quick Emoji Reactions */}
          <div className="flex justify-between items-center px-1">
            {['❤️', '🔥', '✨', '😂', '👏', '😍'].map((emoji) => (
              <button
                key={emoji}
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

          {/* Message Input & Actions */}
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
                >
                  <Send size={15} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleLike}
              className="p-2.5 rounded-full bg-white/15 hover:bg-white/25 transition-colors border border-white/20 text-white"
            >
              <Heart
                size={22}
                className={hasLiked ? 'fill-red-500 text-red-500 scale-110 transition-transform' : 'text-white'}
              />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
