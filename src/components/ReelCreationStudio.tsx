import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Camera,
  Upload,
  Music,
  Sliders,
  Type,
  Smile,
  Sparkles,
  Play,
  Pause,
  RotateCcw,
  Check,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Mic,
  Clock,
  Gauge,
  Layers,
  MapPin,
  Tag,
  Globe,
  Lock,
  Users,
  Trash2,
  Bookmark,
  Share2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { LocationTag, Reel, ReelDraft, User } from '../types';
import { musicTrackLibrary, MusicTrackItem, popularLocations } from '../data/mockData';
import { StoryMusicPickerModal } from './StoryMusicPickerModal';
import { useBackHandler } from '../utils/backNavigation';
import { audioFocusManager } from '../utils/audioFocusManager';
import {
  CameraErrorDiagnosis,
  diagnoseCameraError,
  getSettingsGuidanceText,
  openSafeCameraStream,
  queryBrowserPermissionStatus,
} from '../utils/movixaPermissions';
import confetti from 'canvas-confetti';
import {
  captureVideoPosterDataUrl,
  persistLocalVideoFile,
} from '../utils/localVideoStore';

interface ReelCreationStudioProps {
  currentUser: User;
  onClose: () => void;
  onPublishReel: (reel: Reel) => void;
  savedDrafts: ReelDraft[];
  onSaveDraft: (draft: ReelDraft) => void;
  onDeleteDraft: (draftId: string) => void;
  onSwitchMode?: (mode: 'post' | 'story' | 'instant' | 'reel') => void;
}

const defaultVideoClips = [
  {
    name: 'Cox’s Bazar Ocean Waves',
    url: 'https://assets.mixkit.co/videos/preview/mixkit-waves-coming-to-the-beach-5016-large.mp4',
    poster: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80',
    duration: 15,
  },
  {
    name: 'Cyber Smartphone Flow',
    url: 'https://assets.mixkit.co/videos/preview/mixkit-hands-holding-a-smartphone-with-a-green-screen-40742-large.mp4',
    poster: 'https://images.unsplash.com/photo-1520045892732-304bc3ac5d8e?auto=format&fit=crop&w=600&q=80',
    duration: 12,
  },
  {
    name: 'Espresso Barista Brew',
    url: 'https://assets.mixkit.co/videos/preview/mixkit-coffee-maker-pouring-espresso-in-a-cup-42861-large.mp4',
    poster: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=600&q=80',
    duration: 10,
  },
  {
    name: 'Alpine Mountain Clouds',
    url: 'https://assets.mixkit.co/videos/preview/mixkit-aerial-view-of-a-winding-mountain-road-42654-large.mp4',
    poster: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=600&q=80',
    duration: 14,
  },
];

const filterPresets = [
  { name: 'Normal', class: '', icon: '✨' },
  { name: 'Clarendon', class: 'contrast-125 saturate-125', icon: '💎' },
  { name: 'Juno', class: 'contrast-115 hue-rotate-[-10deg] saturate-150', icon: '🎨' },
  { name: 'Valencia', class: 'sepia-25 contrast-110 brightness-105', icon: '🌅' },
  { name: 'Cyber Neon', class: 'hue-rotate-90 saturate-200 contrast-125', icon: '⚡' },
  { name: 'Vintage B&W', class: 'grayscale contrast-125', icon: '📼' },
];

const fontFamilies = [
  { id: 'classic', name: 'Classic', style: 'font-sans font-bold' },
  { id: 'modern', name: 'Modern', style: 'font-instagram font-semibold text-2xl' },
  { id: 'neon', name: 'Neon', style: 'font-mono font-bold tracking-widest uppercase drop-shadow-[0_0_8px_rgba(236,72,153,0.8)]' },
  { id: 'bold', name: 'Headline', style: 'font-extrabold uppercase tracking-tight' },
];

export const ReelCreationStudio: React.FC<ReelCreationStudioProps> = ({
  currentUser,
  onClose,
  onPublishReel,
  savedDrafts,
  onSaveDraft,
  onDeleteDraft,
  onSwitchMode,
}) => {
  // Studio Screen Phase: 'record' -> 'edit' -> 'share'
  const [phase, setPhase] = useState<'record' | 'edit' | 'share'>('edit');

  // Video Clips & Playback
  const [clips, setClips] = useState<{ id: string; url: string; previewUrl?: string; poster: string; duration: number }[]>([
    {
      id: 'clip_1',
      url: defaultVideoClips[0].url,
      poster: defaultVideoClips[0].poster,
      duration: 15,
    },
  ]);
  const [activeClipIndex, setActiveClipIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);

  // Camera Recording States
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraDiagnosis, setCameraDiagnosis] = useState<CameraErrorDiagnosis | null>(null);
  const [showCameraSettingsHelp, setShowCameraSettingsHelp] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [selectedTimerOption, setSelectedTimerOption] = useState<0 | 3 | 10>(0);

  // Speed & Audio
  const [speed, setSpeed] = useState<number>(1);
  const [selectedMusic, setSelectedMusic] = useState<MusicTrackItem>(musicTrackLibrary[0]);
  const [selectedMusicTrackId, setSelectedMusicTrackId] = useState<string | undefined>(undefined);
  const [selectedMusicPreviewUrl, setSelectedMusicPreviewUrl] = useState<string | undefined>(undefined);
  const [musicVolume, setMusicVolume] = useState<number>(80);
  const [videoVolume, setVideoVolume] = useState<number>(100);
  const [isMuted, setIsMuted] = useState(false);

  // Overlays & Aesthetics
  const [selectedFilter, setSelectedFilter] = useState(filterPresets[0]);
  const [textOverlays, setTextOverlays] = useState<{ id: string; text: string; color: string; font: string; x: number; y: number }[]>([]);
  const [newText, setNewText] = useState('');
  const [selectedTextColor, setSelectedTextColor] = useState('#ffffff');
  const [selectedFont, setSelectedFont] = useState(fontFamilies[0]);
  const [showTextModal, setShowTextModal] = useState(false);
  const [stickers, setStickers] = useState<{ id: string; emoji: string; x: number; y: number }[]>([]);

  // Sub-Modals
  const [showMusicModal, setShowMusicModal] = useState(false);
  const [showVolumeModal, setShowVolumeModal] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [showStickerModal, setShowStickerModal] = useState(false);
  const [showDraftsModal, setShowDraftsModal] = useState(false);
  const [musicSearchQuery, setMusicSearchQuery] = useState('');
  const [previewingMusicId, setPreviewingMusicId] = useState<string | null>(null);

  // Sharing & Final Metadata
  const [caption, setCaption] = useState('');
  const [selectedLocation, setSelectedLocation] = useState<LocationTag>(popularLocations[0]);
  const [taggedPeople, setTaggedPeople] = useState<string[]>([]);
  const [privacy, setPrivacy] = useState<'public' | 'close_friends' | 'followers'>('public');
  const [shareToFeed, setShareToFeed] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  useBackHandler(showMusicModal, () => setShowMusicModal(false), 30);
  useBackHandler(showVolumeModal, () => setShowVolumeModal(false), 30);
  useBackHandler(showFilterModal, () => setShowFilterModal(false), 30);
  useBackHandler(showStickerModal, () => setShowStickerModal(false), 30);
  useBackHandler(showTextModal, () => setShowTextModal(false), 30);
  useBackHandler(showDraftsModal, () => setShowDraftsModal(false), 30);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const musicIntervalRef = useRef<any>(null);

  const currentClip = clips[activeClipIndex] || clips[0];

  const stopStudioAudio = React.useCallback(() => {
    if (musicIntervalRef.current) {
      clearInterval(musicIntervalRef.current);
      musicIntervalRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
      audioCtxRef.current.suspend().catch(() => {});
    }
    if (videoRef.current) {
      videoRef.current.pause();
    }
  }, []);

  useEffect(() => {
    const unregister = audioFocusManager.register('reels', 'reel_studio_audio', stopStudioAudio);
    return () => {
      unregister();
      stopStudioAudio();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [stopStudioAudio]);

  // REAL AUDIO SYNTHESIS FOR REELS STUDIO PREVIEW (respects AudioFocusManager & pauses when Music modal is open)
  useEffect(() => {
    if (isMuted || !isPlaying || musicVolume === 0 || showMusicModal) {
      if (musicIntervalRef.current) {
        clearInterval(musicIntervalRef.current);
        musicIntervalRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
        audioCtxRef.current.suspend().catch(() => {});
      }
      if (isMuted || !isPlaying) {
        audioFocusManager.releaseFocus('reel_studio_audio');
      }
      return;
    }

    audioFocusManager.requestFocus('reels', 'reel_studio_audio', stopStudioAudio);

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const chordNotes = [
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [261.63, 329.63, 392.0, 523.25],
        [196.0, 246.94, 293.66, 392.0],
      ];
      let step = 0;

      const playChord = () => {
        if (!ctx || ctx.state !== 'running' || isMuted || !isPlaying || showMusicModal) return;
        const notes = chordNotes[step % chordNotes.length];
        step++;

        const baseGain = (musicVolume / 100) * 0.04;

        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = i === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(freq, ctx.currentTime);
          gain.gain.setValueAtTime(baseGain, ctx.currentTime);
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
      // AudioContext unavailable
    }

    return () => {
      if (musicIntervalRef.current) {
        clearInterval(musicIntervalRef.current);
        musicIntervalRef.current = null;
      }
    };
  }, [isPlaying, isMuted, selectedMusic, musicVolume, showMusicModal, stopStudioAudio]);

  // Handle Camera initialization (never locks on stale permissions.query denied state)
  const startCamera = async () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setCameraDiagnosis(null);
    setShowCameraSettingsHelp(false);
    void queryBrowserPermissionStatus('camera');

    try {
      const stream = await openSafeCameraStream('user', true);
      mediaStreamRef.current = stream;
      setIsCameraActive(true);
      requestAnimationFrame(() => {
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          cameraVideoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setIsCameraActive(false);
      setCameraDiagnosis(diagnoseCameraError(err));
    }
  };

  // Auto-retry when returning from Settings while Reel camera error is visible
  useEffect(() => {
    if (!cameraDiagnosis) return;
    const retry = () => {
      void startCamera();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') retry();
    };
    window.addEventListener('focus', retry);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', retry);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [cameraDiagnosis]);

  const stopCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setIsCameraActive(false);
    setCameraDiagnosis(null);
    setShowCameraSettingsHelp(false);
  };

  // Recording Simulation
  const handleStartRecording = () => {
    if (selectedTimerOption > 0) {
      setCountdown(selectedTimerOption);
      const cdTimer = setInterval(() => {
        setCountdown((c) => {
          if (c && c > 1) return c - 1;
          clearInterval(cdTimer);
          setIsRecording(true);
          return null;
        });
      }, 1000);
    } else {
      setIsRecording(true);
    }
  };

  const handleStopRecording = () => {
    setIsRecording(false);
    // Add recorded clip
    const newClip = {
      id: `clip_${Date.now()}`,
      url: defaultVideoClips[clips.length % defaultVideoClips.length].url,
      poster: defaultVideoClips[clips.length % defaultVideoClips.length].poster,
      duration: recordingSeconds || 8,
    };
    setClips((prev) => [...prev, newClip]);
    setRecordingSeconds(0);
    stopCamera();
    setPhase('edit');
  };

  // Gallery Video Upload (persisted in IndexedDB with captured JPEG poster thumbnail)
  const handleGalleryUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const livePreview = URL.createObjectURL(file);
    void Promise.all([
      persistLocalVideoFile(file),
      captureVideoPosterDataUrl(file),
    ]).then(([durableUrl, posterDataUrl]) => {
      const newClip = {
        id: `uploaded_${Date.now()}`,
        url: durableUrl,
        previewUrl: livePreview,
        poster:
          posterDataUrl ||
          'https://images.unsplash.com/photo-1520045892732-304bc3ac5d8e?auto=format&fit=crop&w=600&q=80',
        duration: 15,
      };
      setClips((prev) => {
        const next = [...prev, newClip];
        setActiveClipIndex(next.length - 1);
        return next;
      });
      setPhase('edit');
    });
    e.target.value = '';
  };

  // Add Text Overlay
  const handleAddText = () => {
    if (!newText.trim()) return;
    setTextOverlays((prev) => [
      ...prev,
      {
        id: `txt_${Date.now()}`,
        text: newText.trim(),
        color: selectedTextColor,
        font: selectedFont.style,
        x: 50,
        y: 40 + prev.length * 10,
      },
    ]);
    setNewText('');
    setShowTextModal(false);
  };

  // Add Sticker
  const handleAddSticker = (emoji: string) => {
    setStickers((prev) => [
      ...prev,
      {
        id: `stk_${Date.now()}`,
        emoji,
        x: 35 + Math.random() * 30,
        y: 35 + Math.random() * 30,
      },
    ]);
    setShowStickerModal(false);
  };

  // Save to Drafts
  const handleSaveToDrafts = () => {
    const draft: ReelDraft = {
      id: `draft_${Date.now()}`,
      title: caption.slice(0, 25) || `Reel draft (${new Date().toLocaleDateString()})`,
      updatedAt: 'Just now',
      videoClips: clips.map((c) => ({ id: c.id, url: c.url, duration: c.duration })),
      caption,
      musicTrack: selectedMusic.title,
      musicArtist: selectedMusic.artist,
      musicVolume,
      videoVolume,
      filter: selectedFilter.name,
      speed,
      textOverlays: textOverlays.map((t) => ({ text: t.text, color: t.color, font: t.font })),
      stickers: stickers.map((s) => s.emoji),
      privacy,
      location: selectedLocation,
    };
    onSaveDraft(draft);
    onClose();
  };

  // Load from Draft
  const handleLoadDraft = (draft: ReelDraft) => {
    setCaption(draft.caption || '');
    setMusicVolume(draft.musicVolume || 80);
    setVideoVolume(draft.videoVolume || 100);
    const matchedMusic = musicTrackLibrary.find((m) => m.title === draft.musicTrack) || musicTrackLibrary[0];
    setSelectedMusic(matchedMusic);
    const matchedFilter = filterPresets.find((f) => f.name === draft.filter) || filterPresets[0];
    setSelectedFilter(matchedFilter);
    setPrivacy(draft.privacy || 'public');
    if (draft.location) setSelectedLocation(draft.location);
    setShowDraftsModal(false);
  };

  // Final Publish with Upload Progress
  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    setIsUploading(true);
    setUploadProgress(100);

    const newReel: Reel = {
      id: `reel_${Date.now()}`,
      userId: currentUser.id,
      username: currentUser.username,
      userAvatar: currentUser.avatar,
      verified: Boolean(currentUser.verified),
      videoUrl: currentClip.url,
      posterUrl: currentClip.poster,
      caption: caption.trim() || 'Testing out the new Movixa Reels vibe ⚡ #Reels #Movixa',
      likesCount: 0,
      isLiked: false,
      commentsCount: 0,
      sharesCount: 0,
      isSaved: false,
      viewsCount: 0,
      musicTrackId: selectedMusicTrackId,
      musicTrack: selectedMusic.title,
      musicArtist: selectedMusic.artist,
      musicPreviewUrl: selectedMusicPreviewUrl,
      musicCoverUrl: selectedMusic.coverUrl,
      audioVolume: musicVolume,
      videoVolume,
      filter: selectedFilter.class,
      speed,
      textOverlays: textOverlays.map((t) => ({ text: t.text, color: t.color, font: t.font })),
      stickers: stickers.map((s) => s.emoji),
      privacy,
      mediaType: 'video',
      isReel: true,
      location: selectedLocation,
      comments: [],
    };

    try {
      confetti({
        particleCount: 60,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#ec4899', '#8b5cf6', '#eab308'],
      });
    } catch {
      // ignore
    }

    setIsUploading(false);
    onPublishReel(newReel);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-full bg-black flex flex-col justify-between select-none overflow-hidden animate-in fade-in duration-200">
      {/* 1. TOP CONTROL BAR */}
      <div className="relative z-30 px-4 pt-[max(env(safe-area-inset-top),10px)] pb-2 flex items-center justify-between text-white bg-gradient-to-b from-black/80 to-transparent shrink-0">
        <button
          onClick={() => {
            if (phase === 'share') setPhase('edit');
            else if (phase === 'edit' && isCameraActive) setPhase('record');
            else onClose();
          }}
          className="p-2 text-white hover:text-pink-400 rounded-full hover:bg-black/40 transition-colors"
          title="Back"
        >
          <X size={24} />
        </button>

        {/* Studio Title & Mode Switcher */}
        <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider">
          {(['post', 'story', 'reel'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                if (m === 'reel') return;
                if (onSwitchMode) onSwitchMode(m);
              }}
              className={
                m === 'reel'
                  ? 'text-white font-bold'
                  : 'text-zinc-500 font-medium hover:text-zinc-300'
              }
            >
              {m}
            </button>
          ))}
        </div>

        {/* Right Action: Next / Drafts */}
        <div className="flex items-center gap-2">
          {savedDrafts.length > 0 && phase !== 'share' && (
            <button
              onClick={() => setShowDraftsModal(true)}
              className="px-2.5 py-1 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-900 border border-zinc-800 rounded-full"
            >
              Drafts ({savedDrafts.length})
            </button>
          )}

          {phase === 'edit' && (
            <button
              onClick={() => setPhase('share')}
              className="px-4 py-1.5 bg-[#0095f6] hover:bg-sky-500 text-white font-bold text-xs rounded-full shadow-md flex items-center gap-1 active:scale-95 transition-all"
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>

      {/* 2. MAIN CENTER VIDEO STAGE (Edge-to-Edge Full Screen) */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden bg-black flex items-center justify-center">
        {/* Countdown Overlay */}
        {countdown !== null && (
          <div className="absolute inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center">
            <span className="text-8xl font-black text-pink-500 animate-ping">
              {countdown}
            </span>
          </div>
        )}

        {/* Video Player / Camera Feed */}
        {isCameraActive ? (
          <video
            ref={cameraVideoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${selectedFilter.class}`}
          />
        ) : (
          <video
            ref={videoRef}
            src={currentClip.previewUrl || currentClip.url}
            poster={currentClip.poster}
            autoPlay
            loop
            playsInline
            muted={isMuted || videoVolume === 0}
            onClick={() => setIsPlaying(!isPlaying)}
            className={`w-full h-full object-cover cursor-pointer ${selectedFilter.class}`}
            style={{ filter: `contrast(${100 * speed}%)` }}
          />
        )}

        {/* Calm camera permission / embedded / unavailable notice */}
        {cameraDiagnosis && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 px-6 text-center bg-black/90 backdrop-blur-sm">
            <div className="w-14 h-14 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400">
              <Camera size={24} />
            </div>
            <p className="text-sm font-semibold text-white">{cameraDiagnosis.title}</p>
            <p className="text-xs text-zinc-400 max-w-xs leading-relaxed">
              {cameraDiagnosis.kind === 'denied' && showCameraSettingsHelp
                ? getSettingsGuidanceText('camera')
                : cameraDiagnosis.message}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {cameraDiagnosis.kind === 'denied' && (
                <button
                  type="button"
                  onClick={() => setShowCameraSettingsHelp(true)}
                  className="px-4 py-2 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold"
                >
                  Open Settings
                </button>
              )}
              <button
                type="button"
                onClick={() => void startCamera()}
                className="px-4 py-2 rounded-full bg-blue-500 hover:bg-blue-600 text-white text-xs font-bold"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => {
                  setCameraDiagnosis(null);
                  setShowCameraSettingsHelp(false);
                }}
                className="px-4 py-2 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold"
              >
                Continue editing
              </button>
            </div>
          </div>
        )}

        {/* Play/Pause Center Indicator */}
        {!isPlaying && !isCameraActive && (
          <div
            onClick={() => setIsPlaying(true)}
            className="absolute inset-0 flex items-center justify-center bg-black/30 z-20 cursor-pointer"
          >
            <div className="w-16 h-16 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white shadow-xl">
              <Play size={28} className="fill-white ml-1" />
            </div>
          </div>
        )}

        {/* Overlaid Texts */}
        <div className="absolute inset-0 pointer-events-none z-20 p-6 flex flex-col justify-center items-center">
          {textOverlays.map((txt) => (
            <div
              key={txt.id}
              className={`px-3 py-1.5 rounded-xl bg-black/50 backdrop-blur-sm shadow-lg mb-3 ${txt.font}`}
              style={{ color: txt.color }}
            >
              {txt.text}
            </div>
          ))}

          {stickers.map((stk) => (
            <span key={stk.id} className="text-5xl drop-shadow-lg animate-bounce">
              {stk.emoji}
            </span>
          ))}
        </div>

        {/* Active Audio Tag Header Pill */}
        <div
          onClick={() => setShowMusicModal(true)}
          className="absolute top-4 left-4 z-20 flex items-center gap-1.5 px-3 py-1 bg-black/60 hover:bg-black/80 backdrop-blur-md rounded-full border border-white/20 text-xs text-white cursor-pointer transition-all"
        >
          <Music size={12} className="text-pink-400 animate-pulse" />
          <span className="truncate max-w-[150px] font-medium">{selectedMusic.title}</span>
        </div>

        {/* 3. RIGHT-SIDE CREATIVE EDITING TOOLBAR (Instagram-Identical Tools) */}
        {phase === 'edit' && (
          <div className="absolute right-3 top-16 z-30 flex flex-col items-center gap-3 bg-black/40 backdrop-blur-md p-2 rounded-2xl border border-white/10">
            {/* Audio & Music */}
            <button
              onClick={() => setShowMusicModal(true)}
              className="p-2 text-white hover:text-pink-400 active:scale-90 transition-transform"
              title="Add Music Track"
            >
              <Music size={20} />
            </button>

            {/* Audio Volume Mixer */}
            <button
              onClick={() => setShowVolumeModal(true)}
              className="p-2 text-white hover:text-purple-400 active:scale-90 transition-transform"
              title="Volume Controls"
            >
              <Sliders size={20} />
            </button>

            {/* Text Overlay */}
            <button
              onClick={() => setShowTextModal(true)}
              className="p-2 text-white hover:text-amber-400 active:scale-90 transition-transform"
              title="Add Text"
            >
              <Type size={20} />
            </button>

            {/* Stickers / Emojis */}
            <button
              onClick={() => setShowStickerModal(true)}
              className="p-2 text-white hover:text-yellow-400 active:scale-90 transition-transform"
              title="Add Stickers"
            >
              <Smile size={20} />
            </button>

            {/* Visual Filters */}
            <button
              onClick={() => setShowFilterModal(true)}
              className="p-2 text-white hover:text-rose-400 active:scale-90 transition-transform"
              title="Filters & Effects"
            >
              <Sparkles size={20} />
            </button>

            {/* Speed Control Toggle */}
            <button
              onClick={() => {
                const next = speed === 1 ? 2 : speed === 2 ? 0.5 : 1;
                setSpeed(next);
              }}
              className="p-2 text-white hover:text-emerald-400 active:scale-90 transition-transform font-bold text-xs"
              title="Video Speed"
            >
              {speed}x
            </button>
          </div>
        )}
      </div>

      {/* 4. BOTTOM RECORD / CLIP CONTROLS */}
      {phase === 'record' || phase === 'edit' ? (
        <div className="relative z-30 px-6 py-4 bg-gradient-to-t from-black via-black/80 to-transparent flex flex-col gap-3">
          {/* Clips Timeline Carousel */}
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-semibold text-white">Clips ({clips.length})</span>
            <label className="text-pink-400 hover:text-pink-300 font-semibold cursor-pointer flex items-center gap-1">
              <Upload size={13} />
              <span>Upload Video</span>
              <input
                type="file"
                accept="video/*"
                onChange={handleGalleryUpload}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
            {clips.map((clip, idx) => (
              <div
                key={clip.id}
                onClick={() => setActiveClipIndex(idx)}
                className={`relative w-14 h-20 rounded-xl overflow-hidden border-2 cursor-pointer shrink-0 transition-all ${
                  idx === activeClipIndex ? 'border-pink-500 scale-105 shadow-md' : 'border-zinc-800 opacity-60'
                }`}
              >
                <img src={clip.poster} alt={`Clip ${idx + 1}`} className="w-full h-full object-cover" />
                <span className="absolute bottom-1 right-1 text-[9px] bg-black/70 px-1 rounded text-white font-mono">
                  {clip.duration}s
                </span>
              </div>
            ))}

            {/* Record New Clip Button */}
            <button
              onClick={() => {
                startCamera();
                setPhase('record');
              }}
              className="w-14 h-20 rounded-xl border-2 border-dashed border-zinc-700 hover:border-pink-500 flex flex-col items-center justify-center text-zinc-400 hover:text-white shrink-0 transition-colors"
              title="Record Clip"
            >
              <Camera size={18} />
              <span className="text-[10px] mt-1 font-semibold">Record</span>
            </button>
          </div>

          {/* Record Control Bar (When Camera is Active) */}
          {isCameraActive && (
            <div className="flex items-center justify-around py-3">
              <button
                onClick={() => setSelectedTimerOption(selectedTimerOption === 0 ? 3 : selectedTimerOption === 3 ? 10 : 0)}
                className="p-3 rounded-full bg-zinc-900 border border-zinc-800 text-xs font-semibold text-white flex items-center gap-1"
              >
                <Clock size={16} className="text-amber-400" />
                <span>{selectedTimerOption ? `${selectedTimerOption}s` : 'Off'}</span>
              </button>

              {/* Big Red Recording Shutter */}
              <button
                onClick={isRecording ? handleStopRecording : handleStartRecording}
                className={`w-18 h-18 rounded-full border-4 flex items-center justify-center transition-all ${
                  isRecording ? 'border-red-500 bg-red-600 animate-pulse' : 'border-white bg-red-500 hover:scale-105 active:scale-95'
                }`}
              >
                <div className={`rounded-full bg-white transition-all ${isRecording ? 'w-6 h-6 rounded-md' : 'w-14 h-14'}`} />
              </button>

              <button
                onClick={stopCamera}
                className="p-3 rounded-full bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      ) : null}

      {/* 5. SHARE & PUBLISH SCREEN (Phase === 'share') */}
      {phase === 'share' && (
        <div className="relative z-30 flex-1 overflow-y-auto px-5 py-4 max-w-sm mx-auto w-full space-y-4 no-scrollbar">
          {/* Header Preview & Caption Box */}
          <div className="flex gap-3 bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3">
            <div className="w-20 h-28 rounded-xl overflow-hidden bg-black shrink-0 relative border border-zinc-700">
              <video src={currentClip.previewUrl || currentClip.url} poster={currentClip.poster} className="w-full h-full object-cover" />
              <span className="absolute bottom-1 left-1 text-[9px] bg-black/70 px-1 rounded text-white font-mono">
                Cover
              </span>
            </div>

            <div className="flex-1 space-y-1.5">
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write a caption... #movixa #reels #viral"
                rows={4}
                className="w-full bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none resize-none leading-relaxed"
              />
              <div className="flex items-center gap-1 flex-wrap">
                {['#reels', '#movixa', '#vibe', '#viral'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setCaption((prev) => `${prev} ${tag}`.trim())}
                    className="text-[10px] bg-zinc-800 hover:bg-zinc-700 text-pink-400 px-2 py-0.5 rounded-full"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Audio Information */}
          <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-2xl flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl overflow-hidden bg-zinc-800 shrink-0">
                <img src={selectedMusic.coverUrl} alt={selectedMusic.title} className="w-full h-full object-cover" />
              </div>
              <div>
                <p className="text-xs font-semibold text-white">{selectedMusic.title}</p>
                <p className="text-[11px] text-zinc-400">{selectedMusic.artist}</p>
              </div>
            </div>
            <button
              onClick={() => setShowMusicModal(true)}
              className="text-xs text-pink-400 hover:underline font-semibold"
            >
              Change
            </button>
          </div>

          {/* Location Tag */}
          <div className="space-y-1">
            <label className="text-xs text-zinc-400 font-medium flex items-center gap-1">
              <MapPin size={13} className="text-pink-400" />
              <span>Location Tag</span>
            </label>
            <select
              value={selectedLocation.name}
              onChange={(e) => {
                const match = popularLocations.find((l) => l.name === e.target.value);
                if (match) setSelectedLocation(match);
              }}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
            >
              {popularLocations.map((loc) => (
                <option key={loc.name} value={loc.name}>
                  📍 {loc.name}
                </option>
              ))}
            </select>
          </div>

          {/* Privacy & Audience */}
          <div className="space-y-1">
            <label className="text-xs text-zinc-400 font-medium flex items-center gap-1">
              <Globe size={13} className="text-purple-400" />
              <span>Audience</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'public', label: 'Everyone', icon: Globe },
                { id: 'close_friends', label: 'Close Friends', icon: Users },
                { id: 'followers', label: 'Followers Only', icon: Lock },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPrivacy(opt.id as any)}
                  className={`py-2 px-2 rounded-xl border text-[11px] font-semibold flex flex-col items-center gap-1 transition-all ${
                    privacy === opt.id
                      ? 'border-pink-500 bg-pink-500/10 text-white shadow-sm'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
                  }`}
                >
                  <opt.icon size={14} className={privacy === opt.id ? 'text-pink-400' : ''} />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Also Share to Feed Toggle */}
          <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-2xl flex items-center justify-between">
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-white">Also share to Feed</span>
              <span className="text-[11px] text-zinc-400">Reel will appear in your home feed grid</span>
            </div>
            <button
              type="button"
              onClick={() => setShareToFeed(!shareToFeed)}
              className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${
                shareToFeed ? 'bg-pink-600 justify-end' : 'bg-zinc-700 justify-start'
              }`}
            >
              <span className="w-4 h-4 bg-white rounded-full shadow" />
            </button>
          </div>

          {/* Upload Progress Bar */}
          {isUploading && (
            <div className="p-3 bg-zinc-900/90 border border-pink-500/40 rounded-2xl space-y-2">
              <div className="flex justify-between text-xs text-zinc-300">
                <span className="font-semibold text-pink-400">Publishing your Reel to Movixa...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full bg-zinc-800 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-pink-500 to-purple-600 h-full transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Action Buttons: Save Draft & Publish */}
          <div className="pt-2 flex gap-2">
            <button
              type="button"
              disabled={isUploading}
              onClick={handleSaveToDrafts}
              className="flex-1 py-3 bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-50"
            >
              <Bookmark size={15} />
              <span>Save Draft</span>
            </button>

            <button
              type="button"
              disabled={isUploading}
              onClick={handlePublish}
              className="flex-[2] py-3 bg-gradient-to-r from-pink-500 via-rose-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-pink-500/25 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
            >
              <Sparkles size={16} />
              <span>{isUploading ? 'Uploading Reel...' : 'Share Reel'}</span>
            </button>
          </div>
        </div>
      )}

      {/* 6. FULL PAGINATED MUSIC PICKER */}
      {showMusicModal && (
        <StoryMusicPickerModal
          title="Add music to Reel"
          selectedTrackId={selectedMusic.id}
          onSelectTrack={(track) => {
            setSelectedMusic({
              id: track.id,
              title: track.title,
              artist: track.artist,
              coverUrl: track.artworkUrl || track.coverUrl,
              duration: track.durationLabel,
              genre: 'Catalog',
              chordType: 'synth_pop',
            });
            setSelectedMusicTrackId(track.trackId);
            setSelectedMusicPreviewUrl(track.previewUrl);
            setShowMusicModal(false);
          }}
          onClose={() => setShowMusicModal(false)}
        />
      )}

      {/* 7. VOLUME SLIDERS MODAL */}
      {showVolumeModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-end justify-center">
          <div className="w-full max-w-sm bg-zinc-950 border-t border-zinc-800 rounded-t-3xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
              <span className="font-bold text-sm text-white">Audio Volume Controls</span>
              <button onClick={() => setShowVolumeModal(false)} className="text-zinc-400 hover:text-white p-1">
                <Check size={18} />
              </button>
            </div>

            {/* Original Video Volume */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-zinc-300">
                <span>Original Video Audio</span>
                <span className="font-mono text-zinc-400">{videoVolume}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={videoVolume}
                onChange={(e) => setVideoVolume(Number(e.target.value))}
                className="w-full accent-pink-500"
              />
            </div>

            {/* Music Track Volume */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-zinc-300">
                <span>Added Music ({selectedMusic.title})</span>
                <span className="font-mono text-zinc-400">{musicVolume}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={musicVolume}
                onChange={(e) => setMusicVolume(Number(e.target.value))}
                className="w-full accent-purple-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* 8. TEXT OVERLAY MODAL */}
      {showTextModal && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-white">Add Text to Reel</span>
              <button onClick={() => setShowTextModal(false)} className="text-zinc-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <input
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="Type your message..."
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-pink-500"
            />

            {/* Font styles */}
            <div className="flex gap-2">
              {fontFamilies.map((font) => (
                <button
                  key={font.id}
                  onClick={() => setSelectedFont(font)}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border transition-all ${
                    selectedFont.id === font.id ? 'border-pink-500 text-pink-400 bg-pink-500/10' : 'border-zinc-800 text-zinc-400'
                  }`}
                >
                  {font.name}
                </button>
              ))}
            </div>

            {/* Colors */}
            <div className="flex items-center justify-around py-1">
              {['#ffffff', '#ec4899', '#a855f7', '#eab308', '#22c55e', '#3b82f6'].map((color) => (
                <button
                  key={color}
                  onClick={() => setSelectedTextColor(color)}
                  className={`w-7 h-7 rounded-full border-2 transition-transform ${
                    selectedTextColor === color ? 'scale-125 border-white shadow' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>

            <button
              onClick={handleAddText}
              className="w-full py-2 bg-gradient-to-r from-pink-500 to-purple-600 text-white font-bold text-xs rounded-xl shadow"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* 9. STICKERS & EMOJIS MODAL */}
      {showStickerModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-end justify-center">
          <div className="w-full max-w-sm bg-zinc-950 border-t border-zinc-800 rounded-t-3xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
              <span className="font-bold text-sm text-white">Pick Sticker / Emoji</span>
              <button onClick={() => setShowStickerModal(false)} className="text-zinc-400 hover:text-white p-1">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-6 gap-3 text-3xl py-2">
              {['✨', '🔥', '💯', '🎧', '⚡', '☕', '🌊', '❤️', '🎉', '🏖️', '🚀', '🏙️'].map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => handleAddSticker(emoji)}
                  className="aspect-square flex items-center justify-center hover:scale-125 active:scale-95 transition-transform"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 10. FILTERS MODAL */}
      {showFilterModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-end justify-center">
          <div className="w-full max-w-sm bg-zinc-950 border-t border-zinc-800 rounded-t-3xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
              <span className="font-bold text-sm text-white">Visual Filters</span>
              <button onClick={() => setShowFilterModal(false)} className="text-zinc-400 hover:text-white p-1">
                <Check size={18} />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {filterPresets.map((f) => (
                <button
                  key={f.name}
                  onClick={() => setSelectedFilter(f)}
                  className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition-all ${
                    selectedFilter.name === f.name ? 'border-pink-500 bg-pink-500/10 text-white' : 'border-zinc-800 text-zinc-400'
                  }`}
                >
                  <span className="text-lg">{f.icon}</span>
                  <span>{f.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 11. DRAFTS MODAL */}
      {showDraftsModal && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
              <span className="font-bold text-sm text-white">Saved Reel Drafts</span>
              <button onClick={() => setShowDraftsModal(false)} className="text-zinc-400 hover:text-white p-1">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto no-scrollbar">
              {savedDrafts.map((draft) => (
                <div
                  key={draft.id}
                  className="flex items-center justify-between p-2.5 bg-zinc-900 rounded-xl border border-zinc-800"
                >
                  <div onClick={() => handleLoadDraft(draft)} className="flex-1 cursor-pointer">
                    <p className="text-xs font-semibold text-white truncate">{draft.title}</p>
                    <p className="text-[11px] text-zinc-400">{draft.updatedAt} • {draft.musicTrack}</p>
                  </div>
                  <button
                    onClick={() => onDeleteDraft(draft.id)}
                    className="p-1.5 text-zinc-500 hover:text-red-400 transition-colors"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
