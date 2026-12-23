import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  X,
  Camera,
  Music,
  MapPin,
  SmilePlus,
  ChevronRight,
  Volume2,
  VolumeX,
  Search,
  Check,
  Users,
  Star,
  Trash2,
  RefreshCw,
  Upload,
  AlertCircle,
  Loader2,
  Video,
  Link2,
} from 'lucide-react';
import { NoteAudience, User, UserNote } from '../types';
import { ComposerAudioSheet } from './ComposerAudioSheet';
import { StoryMusicPickerModal } from './StoryMusicPickerModal';
import { StoryMusicTrack } from '../utils/musicCatalog';
import { popularLocations } from '../data/mockData';
import { NOTE_MAX_LENGTH, hasNoteContent } from '../utils/movixaNotes';
import { audioFocusManager } from '../utils/audioFocusManager';
import { useBackHandler } from '../utils/backNavigation';
import {
  diagnoseCameraError,
  getSettingsGuidanceText,
  openSafeCameraStream,
  CameraErrorDiagnosis,
} from '../utils/movixaPermissions';

const RECENT_LOCATIONS_KEY = 'movixa_recent_note_locations_v1';
const NOTE_CREATOR_AUDIO_ID = 'note_creator_audio_preview';

interface NoteStickerPreset {
  id: string;
  label: string;
  emoji: string;
  bg: string;
  keywords: string;
  animation: string;
}

const ANIMATED_STICKER_PRESETS: NoteStickerPreset[] = [
  { id: 'stk_vibe', label: 'Good Vibes', emoji: '✨', bg: 'from-fuchsia-600 to-pink-500', keywords: 'sparkle happy mood magic vibe', animation: 'animate-pulse' },
  { id: 'stk_coffee', label: 'Coffee Break', emoji: '☕', bg: 'from-amber-700 to-orange-500', keywords: 'coffee cafe tea morning work', animation: 'animate-bounce' },
  { id: 'stk_music', label: 'On Repeat', emoji: '🎧', bg: 'from-violet-600 to-indigo-500', keywords: 'music song headphones lofi chill', animation: 'animate-pulse' },
  { id: 'stk_fire', label: 'Lit Energy', emoji: '🔥', bg: 'from-orange-600 to-red-500', keywords: 'fire hot energy hype gym', animation: 'animate-bounce' },
  { id: 'stk_love', label: 'Sending Love', emoji: '💖', bg: 'from-rose-600 to-pink-500', keywords: 'heart love cute romance', animation: 'animate-pulse' },
  { id: 'stk_laugh', label: 'Too Funny', emoji: '😂', bg: 'from-yellow-500 to-amber-500', keywords: 'laugh funny lol haha meme', animation: 'animate-bounce' },
  { id: 'stk_night', label: 'Night Owl', emoji: '🌙', bg: 'from-slate-800 to-indigo-900', keywords: 'night moon sleep late drive', animation: 'animate-pulse' },
  { id: 'stk_travel', label: 'On The Move', emoji: '✈️', bg: 'from-sky-600 to-cyan-500', keywords: 'travel flight trip road adventure', animation: 'animate-bounce' },
  { id: 'stk_rain', label: 'Rainy Mood', emoji: '🌧️', bg: 'from-blue-700 to-slate-700', keywords: 'rain weather cozy storm', animation: 'animate-pulse' },
  { id: 'stk_party', label: 'Weekend Mode', emoji: '🎉', bg: 'from-emerald-500 to-teal-500', keywords: 'party celebrate weekend fun', animation: 'animate-bounce' },
  { id: 'stk_focus', label: 'Locked In', emoji: '💻', bg: 'from-emerald-700 to-cyan-700', keywords: 'work code study grind focus', animation: 'animate-pulse' },
  { id: 'stk_food', label: 'Craving Food', emoji: '🍕', bg: 'from-red-600 to-amber-500', keywords: 'food pizza dinner hungry eat', animation: 'animate-bounce' },
  { id: 'stk_cool', label: 'Feeling Cool', emoji: '😎', bg: 'from-cyan-600 to-blue-600', keywords: 'cool chill sunny shades flex', animation: 'animate-pulse' },
  { id: 'stk_nap', label: 'Low Battery', emoji: '😴', bg: 'from-zinc-700 to-slate-800', keywords: 'tired sleep nap rest bed', animation: 'animate-pulse' },
  { id: 'stk_flower', label: 'Soft Day', emoji: '🌸', bg: 'from-pink-500 to-rose-400', keywords: 'flower aesthetic calm peaceful', animation: 'animate-pulse' },
  { id: 'stk_star', label: 'Shining', emoji: '🌟', bg: 'from-amber-500 to-yellow-400', keywords: 'star shine glow win happy', animation: 'animate-bounce' },
];

function loadRecentLocations(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_LOCATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s) => typeof s === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}

function saveRecentLocation(loc: string): void {
  const clean = loc.trim();
  if (!clean) return;
  try {
    const existing = loadRecentLocations().filter((l) => l.toLowerCase() !== clean.toLowerCase());
    localStorage.setItem(RECENT_LOCATIONS_KEY, JSON.stringify([clean, ...existing].slice(0, 8)));
  } catch {
    // ignore
  }
}

function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface NoteCreatorModalProps {
  currentUser: User;
  existingNote?: UserNote | null;
  onSaveNote: (note: UserNote) => void;
  onDeleteNote?: () => void;
  onClose: () => void;
}

export const NoteCreatorModal: React.FC<NoteCreatorModalProps> = ({
  currentUser,
  existingNote,
  onSaveNote,
  onDeleteNote,
  onClose,
}) => {
  // Draft state
  const [text, setText] = useState(existingNote?.text || '');
  const [mediaUrl, setMediaUrl] = useState<string | undefined>(existingNote?.mediaUrl);
  const [mediaType, setMediaType] = useState<'image' | 'video' | undefined>(existingNote?.mediaType);
  const [selectedMusic, setSelectedMusic] = useState<StoryMusicTrack | null>(() => {
    if (!existingNote?.musicTrack) return null;
    return {
      id: existingNote.musicTrackId || `note_track_${existingNote.id}`,
      trackId: existingNote.musicTrackId || existingNote.id,
      title: existingNote.musicTrack,
      artist: existingNote.musicArtist || 'Unknown Artist',
      previewUrl: existingNote.musicPreviewUrl || '',
      coverUrl: existingNote.musicCoverUrl || currentUser.avatar,
      artworkUrl: existingNote.musicCoverUrl || currentUser.avatar,
      durationLabel: '0:30',
    };
  });
  const [location, setLocation] = useState<string>(existingNote?.location || '');
  const [gifUrl, setGifUrl] = useState<string | undefined>(existingNote?.gifUrl);
  const [gifLabel, setGifLabel] = useState<string | undefined>(existingNote?.gifLabel);
  const [gifEmoji, setGifEmoji] = useState<string | undefined>(existingNote?.gifEmoji);
  const [gifBg, setGifBg] = useState<string | undefined>(existingNote?.gifBg);
  const [audience, setAudience] = useState<NoteAudience>(existingNote?.audience || 'mutual_followers');

  // Audio preview state
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Sub-sheets
  const [showAudioSheet, setShowAudioSheet] = useState(false);
  const [showFullMusicModal, setShowFullMusicModal] = useState(false);
  const [showLocationSheet, setShowLocationSheet] = useState(false);
  const [showGifSheet, setShowGifSheet] = useState(false);
  const [showAudienceSheet, setShowAudienceSheet] = useState(false);
  const [showCameraSheet, setShowCameraSheet] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // Location search state
  const [locationQuery, setLocationQuery] = useState('');
  const [recentLocations, setRecentLocations] = useState<string[]>(() => loadRecentLocations());

  // GIF search / custom URL state
  const [gifQuery, setGifQuery] = useState('');
  const [customGifUrl, setCustomGifUrl] = useState('');
  const [customGifError, setCustomGifError] = useState('');

  // Camera capture state
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const nativeCaptureRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<CameraErrorDiagnosis | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [showSettingsTip, setShowSettingsTip] = useState(false);

  const isDirty = useMemo(() => {
    const baseText = existingNote?.text || '';
    const baseMedia = existingNote?.mediaUrl || '';
    const baseMusic = existingNote?.musicTrack || '';
    const baseLoc = existingNote?.location || '';
    const baseGif = existingNote?.gifUrl || existingNote?.gifLabel || '';
    const baseAudience: NoteAudience = existingNote?.audience || 'mutual_followers';

    return (
      text !== baseText ||
      (mediaUrl || '') !== baseMedia ||
      (selectedMusic?.title || '') !== baseMusic ||
      location !== baseLoc ||
      (gifUrl || gifLabel || '') !== baseGif ||
      audience !== baseAudience
    );
  }, [text, mediaUrl, selectedMusic, location, gifUrl, gifLabel, audience, existingNote]);

  const canShare = hasNoteContent({
    text,
    mediaUrl,
    musicTrack: selectedMusic?.title,
    musicPreviewUrl: selectedMusic?.previewUrl,
    location,
    gifUrl,
    gifLabel,
  });

  const stopAudioPreview = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsAudioPlaying(false);
    audioFocusManager.releaseFocus(NOTE_CREATOR_AUDIO_ID);
  }, []);

  const stopCameraStream = useCallback(() => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordSeconds(0);
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    if (videoPreviewRef.current) {
      videoPreviewRef.current.srcObject = null;
    }
  }, []);

  // Register audio player with single audio focus manager
  useEffect(() => {
    const unregister = audioFocusManager.register('music_preview', NOTE_CREATOR_AUDIO_ID, () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsAudioPlaying(false);
    });
    return () => {
      unregister();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
        audioRef.current = null;
      }
      stopCameraStream();
    };
  }, [stopCameraStream]);

  // Auto-preview selected song inside the Note Creator (respecting mute & sub-sheet state)
  useEffect(() => {
    if (!selectedMusic?.previewUrl || showAudioSheet || showFullMusicModal || showCameraSheet) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsAudioPlaying(false);
      return;
    }

    if (isAudioMuted) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsAudioPlaying(false);
      audioFocusManager.releaseFocus(NOTE_CREATOR_AUDIO_ID);
      return;
    }

    if (!audioRef.current) {
      const audio = new Audio();
      audio.loop = true;
      audio.addEventListener('playing', () => setIsAudioPlaying(true));
      audio.addEventListener('pause', () => setIsAudioPlaying(false));
      audio.addEventListener('error', () => setIsAudioPlaying(false));
      audioRef.current = audio;
    }

    audioFocusManager.requestFocus('music_preview', NOTE_CREATOR_AUDIO_ID, () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsAudioPlaying(false);
    });

    const el = audioRef.current;
    if (el.src !== selectedMusic.previewUrl) {
      el.src = selectedMusic.previewUrl;
      el.currentTime = 0;
    }
    el.muted = false;
    el.play().catch(() => {
      setIsAudioPlaying(false);
    });
  }, [selectedMusic, isAudioMuted, showAudioSheet, showFullMusicModal, showCameraSheet]);

  const startCamera = useCallback(
    async (facing: 'user' | 'environment' = cameraFacing) => {
      stopCameraStream();
      setCameraLoading(true);
      setCameraError(null);
      setShowSettingsTip(false);
      try {
        const stream = await openSafeCameraStream(facing, false);
        cameraStreamRef.current = stream;
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
          await videoPreviewRef.current.play().catch(() => {});
        }
      } catch (err) {
        setCameraError(diagnoseCameraError(err));
      } finally {
        setCameraLoading(false);
      }
    },
    [cameraFacing, stopCameraStream]
  );

  useEffect(() => {
    if (!showCameraSheet) {
      stopCameraStream();
      return;
    }
    void startCamera(cameraFacing);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible' && !cameraStreamRef.current) {
        void startCamera(cameraFacing);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      stopCameraStream();
    };
  }, [showCameraSheet, cameraFacing, startCamera, stopCameraStream]);

  const handleRequestClose = useCallback(() => {
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else {
      stopAudioPreview();
      stopCameraStream();
      onClose();
    }
  }, [isDirty, onClose, stopAudioPreview, stopCameraStream]);

  // Back navigation stack
  useBackHandler(showDiscardConfirm, () => setShowDiscardConfirm(false), 38);
  useBackHandler(showCameraSheet, () => setShowCameraSheet(false), 36);
  useBackHandler(showLocationSheet, () => setShowLocationSheet(false), 36);
  useBackHandler(showGifSheet, () => setShowGifSheet(false), 36);
  useBackHandler(showAudienceSheet, () => setShowAudienceSheet(false), 36);
  useBackHandler(true, handleRequestClose, 30);

  const handleCapturePhoto = () => {
    const video = videoPreviewRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const size = Math.min(video.videoWidth, video.videoHeight, 480);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;
    if (cameraFacing === 'user') {
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    setMediaUrl(dataUrl);
    setMediaType('image');
    stopCameraStream();
    setShowCameraSheet(false);
  };

  const handleToggleRecordVideo = () => {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    const stream = cameraStreamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      handleCapturePhoto();
      return;
    }

    try {
      recordChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setIsRecording(false);
        setRecordSeconds(0);
        const blob = new Blob(recordChunksRef.current, { type: mimeType || 'video/webm' });
        if (blob.size > 0) {
          const reader = new FileReader();
          reader.onloadend = () => {
            if (typeof reader.result === 'string') {
              setMediaUrl(reader.result);
              setMediaType('video');
              stopCameraStream();
              setShowCameraSheet(false);
            }
          };
          reader.readAsDataURL(blob);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);

      let elapsed = 0;
      recordTimerRef.current = window.setInterval(() => {
        elapsed += 1;
        setRecordSeconds(elapsed);
        if (elapsed >= 3 && recorder.state !== 'inactive') {
          recorder.stop();
        }
      }, 1000);
    } catch {
      handleCapturePhoto();
    }
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setMediaUrl(reader.result);
        setMediaType(isVideo ? 'video' : 'image');
        stopCameraStream();
        setShowCameraSheet(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const filteredLocations = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    const baseNames = Array.from(
      new Set([
        ...recentLocations,
        ...popularLocations.map((loc) => loc.name),
      ])
    );
    if (!q) return baseNames;
    return baseNames.filter((name) => name.toLowerCase().includes(q));
  }, [locationQuery, recentLocations]);

  const filteredStickers = useMemo(() => {
    const q = gifQuery.trim().toLowerCase();
    if (!q) return ANIMATED_STICKER_PRESETS;
    return ANIMATED_STICKER_PRESETS.filter(
      (s) => s.label.toLowerCase().includes(q) || s.keywords.toLowerCase().includes(q)
    );
  }, [gifQuery]);

  const handleSelectLocation = (loc: string) => {
    const clean = loc.trim();
    if (!clean) return;
    setLocation(clean);
    saveRecentLocation(clean);
    setRecentLocations(loadRecentLocations());
    setLocationQuery('');
    setShowLocationSheet(false);
  };

  const handleApplyCustomGif = () => {
    const trimmed = customGifUrl.trim();
    if (!isSafeMediaUrl(trimmed)) {
      setCustomGifError('Enter a valid https:// GIF or image URL.');
      return;
    }
    setCustomGifError('');
    setGifUrl(trimmed);
    setGifLabel('GIF');
    setGifEmoji(undefined);
    setGifBg(undefined);
    setCustomGifUrl('');
    setShowGifSheet(false);
  };

  const handleShare = () => {
    if (!canShare) return;
    stopAudioPreview();
    stopCameraStream();

    const note: UserNote = {
      id: existingNote?.id || `note_${Date.now()}`,
      userId: currentUser.id,
      text: text.trim().slice(0, NOTE_MAX_LENGTH),
      mediaUrl,
      mediaType,
      musicTrackId: selectedMusic?.trackId || selectedMusic?.id,
      musicTrack: selectedMusic?.title,
      musicArtist: selectedMusic?.artist,
      musicPreviewUrl: selectedMusic?.previewUrl,
      musicCoverUrl: selectedMusic?.coverUrl,
      location: location.trim() || undefined,
      gifUrl,
      gifLabel,
      gifEmoji,
      gifBg,
      audience,
      createdAt: existingNote?.createdAt || new Date().toISOString(),
    };

    onSaveNote(note);
    onClose();
  };

  const handleDelete = () => {
    stopAudioPreview();
    stopCameraStream();
    if (onDeleteNote) onDeleteNote();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-full bg-black text-white flex flex-col select-none animate-in fade-in duration-150 overflow-hidden">
      {/* Hidden native inputs for camera & gallery fallback */}
      <input
        ref={nativeCaptureRef}
        type="file"
        accept="image/*,video/*"
        capture="user"
        onChange={handleFilePicked}
        className="hidden"
      />
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handleFilePicked}
        className="hidden"
      />

      {/* TOP HEADER */}
      <header className="px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={handleRequestClose}
          className="p-2 -ml-2 text-zinc-200 hover:text-white rounded-full active:scale-90 transition-transform"
          aria-label="Close note creator"
        >
          <X size={24} />
        </button>

        <h1 className="text-base font-bold text-white tracking-tight">
          {existingNote ? 'Edit note' : 'New note'}
        </h1>

        {existingNote && onDeleteNote ? (
          <button
            type="button"
            onClick={handleDelete}
            className="p-2 -mr-2 text-rose-400 hover:text-rose-300 rounded-full active:scale-90 transition-transform"
            aria-label="Delete note"
            title="Delete note"
          >
            <Trash2 size={20} />
          </button>
        ) : (
          <div className="w-10" />
        )}
      </header>

      {/* CENTER STAGE */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 pb-6 overflow-y-auto no-scrollbar">
        <div className="relative flex flex-col items-center w-full max-w-[320px]">
          {/* FLOATING NOTE BUBBLE */}
          <div className="w-full max-w-[265px] bg-[#262626] border border-zinc-700/70 rounded-[26px] px-4 py-3.5 shadow-2xl shadow-black/70 relative flex flex-col items-center gap-2">
            {/* Attached GIF / Animated Sticker inside bubble */}
            {(gifUrl || gifLabel) && (
              <div className="relative inline-flex items-center justify-center">
                {gifUrl ? (
                  <img
                    src={gifUrl}
                    alt={gifLabel || 'Note GIF'}
                    className="h-16 max-w-[180px] rounded-xl object-cover border border-white/10"
                  />
                ) : (
                  <div
                    className={`px-3 py-1.5 rounded-2xl bg-gradient-to-r ${
                      gifBg || 'from-pink-600 to-purple-600'
                    } flex items-center gap-1.5 shadow-md`}
                  >
                    <span className="text-xl animate-bounce">{gifEmoji || '✨'}</span>
                    <span className="text-xs font-bold text-white">{gifLabel}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setGifUrl(undefined);
                    setGifLabel(undefined);
                    setGifEmoji(undefined);
                    setGifBg(undefined);
                  }}
                  aria-label="Remove GIF"
                  className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-zinc-900 border border-zinc-600 text-white flex items-center justify-center hover:bg-rose-600"
                >
                  <X size={11} />
                </button>
              </div>
            )}

            {/* Editable Text Input (max 60 chars, emoji friendly) */}
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, NOTE_MAX_LENGTH))}
              placeholder="Today's vibe..."
              rows={2}
              maxLength={NOTE_MAX_LENGTH}
              className="w-full bg-transparent text-center text-[15px] leading-snug text-white placeholder-zinc-400 resize-none focus:outline-none font-medium"
            />

            {/* Subtle Character Counter */}
            <div className="w-full flex items-center justify-center">
              <span
                className={`text-[10px] font-medium ${
                  text.length >= NOTE_MAX_LENGTH ? 'text-rose-400' : 'text-zinc-500'
                }`}
              >
                {text.length}/{NOTE_MAX_LENGTH}
              </span>
            </div>

            {/* Attached Music Track Inside Bubble */}
            {selectedMusic && (
              <div className="w-full bg-black/50 border border-zinc-700/60 rounded-2xl px-2.5 py-2 flex items-center gap-2">
                <img
                  src={selectedMusic.coverUrl || currentUser.avatar}
                  alt={selectedMusic.title}
                  className={`w-8 h-8 rounded-lg object-cover shrink-0 ${
                    isAudioPlaying && !isAudioMuted ? 'ring-1 ring-pink-500' : ''
                  }`}
                />
                <div className="flex-1 min-w-0 text-left">
                  <p className="text-[11px] font-semibold text-white truncate">
                    {selectedMusic.title}
                  </p>
                  <p className="text-[10px] text-zinc-400 truncate">
                    {selectedMusic.artist}
                  </p>
                </div>
                {selectedMusic.previewUrl && (
                  <button
                    type="button"
                    onClick={() => setIsAudioMuted((m) => !m)}
                    aria-label={isAudioMuted ? 'Unmute song preview' : 'Mute song preview'}
                    className="p-1.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-200 shrink-0"
                  >
                    {isAudioMuted ? <VolumeX size={13} /> : <Volume2 size={13} className="text-pink-400" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    stopAudioPreview();
                    setSelectedMusic(null);
                    setIsAudioMuted(false);
                  }}
                  aria-label="Remove song"
                  className="p-1 rounded-full text-zinc-400 hover:text-white shrink-0"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            {/* Attached Location Tag Inside Bubble */}
            {location && (
              <div className="inline-flex items-center gap-1.5 bg-purple-500/20 border border-purple-500/40 text-purple-200 px-2.5 py-1 rounded-full max-w-full">
                <MapPin size={11} className="shrink-0 text-purple-400" />
                <span className="text-[11px] font-medium truncate">{location}</span>
                <button
                  type="button"
                  onClick={() => setLocation('')}
                  aria-label="Remove location"
                  className="text-purple-300 hover:text-white shrink-0"
                >
                  <X size={11} />
                </button>
              </div>
            )}
          </div>

          {/* THOUGHT-BUBBLE CONNECTOR DOTS */}
          <div className="flex flex-col items-start self-start ml-[38%] -mt-0.5 mb-1 gap-1 pointer-events-none">
            <span className="w-3 h-3 rounded-full bg-[#262626] border border-zinc-700/60" />
            <span className="w-2 h-2 rounded-full bg-[#262626] border border-zinc-700/60 -ml-1.5" />
          </div>

          {/* USER CIRCULAR AVATAR WITH OPTIONAL LOOPING VIDEO/PHOTO */}
          <div className="relative">
            <div className="w-32 h-32 rounded-full overflow-hidden border-2 border-zinc-800 bg-zinc-900 shadow-2xl">
              {mediaUrl && mediaType === 'video' ? (
                <video
                  src={mediaUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={mediaUrl || currentUser.avatar}
                  alt={currentUser.name}
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            {/* Remove custom note avatar media */}
            {mediaUrl && (
              <button
                type="button"
                onClick={() => {
                  setMediaUrl(undefined);
                  setMediaType(undefined);
                }}
                aria-label="Remove captured avatar media"
                className="absolute top-0 right-0 w-7 h-7 rounded-full bg-zinc-900 border-2 border-black text-zinc-200 hover:text-white hover:bg-rose-600 flex items-center justify-center shadow-lg"
              >
                <X size={13} />
              </button>
            )}

            {/* Camera / Video Capture Button on Bottom-Right Corner */}
            <button
              type="button"
              onClick={() => setShowCameraSheet(true)}
              aria-label="Capture photo or looping video for Note"
              className="absolute bottom-0 right-0 w-10 h-10 rounded-full bg-zinc-800 hover:bg-zinc-700 border-[3px] border-black text-white flex items-center justify-center shadow-xl active:scale-90 transition-transform"
            >
              <Camera size={17} />
            </button>
          </div>

          <p className="text-[11px] text-zinc-500 mt-3 text-center">
            Auto-deletes after 24 hours
          </p>

          {/* 3 WORKING ACTION BUTTONS BELOW AVATAR */}
          <div className="mt-7 flex items-center justify-center gap-6">
            {/* Pink Music / Song Button */}
            <button
              type="button"
              onClick={() => setShowAudioSheet(true)}
              className="flex flex-col items-center gap-2 group active:scale-90 transition-transform"
              aria-label="Add music to Note"
            >
              <div
                className={`w-14 h-14 rounded-full flex items-center justify-center border transition-colors ${
                  selectedMusic
                    ? 'bg-pink-500 text-white border-pink-400 shadow-lg shadow-pink-500/30'
                    : 'bg-pink-500/15 text-pink-400 border-pink-500/35 group-hover:bg-pink-500/25'
                }`}
              >
                <Music size={22} />
              </div>
              <span className="text-[11px] font-medium text-zinc-300">Music</span>
            </button>

            {/* Purple Location Button */}
            <button
              type="button"
              onClick={() => setShowLocationSheet(true)}
              className="flex flex-col items-center gap-2 group active:scale-90 transition-transform"
              aria-label="Tag a location on Note"
            >
              <div
                className={`w-14 h-14 rounded-full flex items-center justify-center border transition-colors ${
                  location
                    ? 'bg-purple-500 text-white border-purple-400 shadow-lg shadow-purple-500/30'
                    : 'bg-purple-500/15 text-purple-400 border-purple-500/35 group-hover:bg-purple-500/25'
                }`}
              >
                <MapPin size={22} />
              </div>
              <span className="text-[11px] font-medium text-zinc-300">Location</span>
            </button>

            {/* Green GIF / Sticker Button */}
            <button
              type="button"
              onClick={() => setShowGifSheet(true)}
              className="flex flex-col items-center gap-2 group active:scale-90 transition-transform"
              aria-label="Add GIF or sticker to Note"
            >
              <div
                className={`w-14 h-14 rounded-full flex items-center justify-center border transition-colors ${
                  gifUrl || gifLabel
                    ? 'bg-emerald-500 text-white border-emerald-400 shadow-lg shadow-emerald-500/30'
                    : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35 group-hover:bg-emerald-500/25'
                }`}
              >
                <SmilePlus size={22} />
              </div>
              <span className="text-[11px] font-medium text-zinc-300">GIF</span>
            </button>
          </div>
        </div>
      </main>

      {/* BOTTOM BAR: AUDIENCE SELECTOR + SOLID BLUE SHARE BUTTON */}
      <footer className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-zinc-900 bg-black flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={() => setShowAudienceSheet(true)}
          className="flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white py-2 px-2 -ml-2 rounded-xl transition-colors"
        >
          {audience === 'close_friends' ? (
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          ) : (
            <Users size={15} className="text-zinc-400 shrink-0" />
          )}
          <span className="truncate max-w-[190px]">
            {audience === 'close_friends'
              ? 'Share with Close Friends'
              : 'Share with friends'}
          </span>
          <ChevronRight size={15} className="text-zinc-500 shrink-0" />
        </button>

        <button
          type="button"
          onClick={handleShare}
          disabled={!canShare}
          className="px-6 py-2.5 rounded-full bg-[#0095f6] hover:bg-[#1aa1f7] disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-sm font-semibold shadow-lg transition-all active:scale-95 shrink-0"
        >
          Share
        </button>
      </footer>

      {/* DISCARD CONFIRMATION MODAL */}
      {showDiscardConfirm && (
        <div
          className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-6 animate-in fade-in duration-150"
          onClick={() => setShowDiscardConfirm(false)}
        >
          <div
            className="w-full max-w-[290px] bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 pt-6 pb-4 space-y-1.5">
              <h2 className="text-base font-bold text-white">Discard note?</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                If you go back now, your unsaved changes will be lost.
              </p>
            </div>
            <div className="border-t border-zinc-800 flex flex-col">
              <button
                type="button"
                onClick={() => {
                  setShowDiscardConfirm(false);
                  stopAudioPreview();
                  stopCameraStream();
                  onClose();
                }}
                className="py-3 text-sm font-bold text-rose-500 hover:bg-zinc-800/70 border-b border-zinc-800 transition-colors"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(false)}
                className="py-3 text-sm font-medium text-white hover:bg-zinc-800/70 transition-colors"
              >
                Keep editing
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MUSIC PICKER SHEET (Reuses ComposerAudioSheet + full catalog) */}
      {showAudioSheet && (
        <ComposerAudioSheet
          selectedTrackId={selectedMusic?.id}
          currentUsername={currentUser.username}
          onSelectTrack={(track) => {
            setSelectedMusic(track);
            setIsAudioMuted(false);
          }}
          onOpenFullCatalog={() => {
            setShowAudioSheet(false);
            setShowFullMusicModal(true);
          }}
          onClose={() => setShowAudioSheet(false)}
        />
      )}

      {showFullMusicModal && (
        <StoryMusicPickerModal
          title="Add music to Note"
          selectedTrackId={selectedMusic?.id}
          onSelectTrack={(track) => {
            setSelectedMusic(track);
            setIsAudioMuted(false);
            setShowFullMusicModal(false);
          }}
          onClearTrack={() => {
            stopAudioPreview();
            setSelectedMusic(null);
            setShowFullMusicModal(false);
          }}
          onClose={() => setShowFullMusicModal(false)}
        />
      )}

      {/* LOCATION PICKER SHEET */}
      {showLocationSheet && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex flex-col justify-end animate-in fade-in duration-150"
          onClick={() => setShowLocationSheet(false)}
        >
          <div
            className="w-full h-[74dvh] bg-[#111111] border-t border-zinc-800 rounded-t-3xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-zinc-700" />
            </div>

            <div className="px-4 py-2 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setShowLocationSheet(false)}
                className="p-1.5 text-zinc-300 hover:text-white"
                aria-label="Close location picker"
              >
                <X size={20} />
              </button>
              <span className="text-sm font-bold text-white">Choose a location to tag</span>
              {location ? (
                <button
                  type="button"
                  onClick={() => {
                    setLocation('');
                    setShowLocationSheet(false);
                  }}
                  className="text-xs font-semibold text-rose-400"
                >
                  Clear
                </button>
              ) : (
                <div className="w-8" />
              )}
            </div>

            <div className="px-4 pb-3 shrink-0">
              <div className="relative flex items-center">
                <Search size={15} className="absolute left-3.5 text-zinc-500 pointer-events-none" />
                <input
                  type="text"
                  value={locationQuery}
                  onChange={(e) => setLocationQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && locationQuery.trim()) {
                      handleSelectLocation(locationQuery);
                    }
                  }}
                  placeholder="Search or enter any place..."
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-8 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500"
                />
                {locationQuery && (
                  <button
                    type="button"
                    onClick={() => setLocationQuery('')}
                    className="absolute right-2.5 text-zinc-500 hover:text-white"
                    aria-label="Clear location search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar px-3 pb-6 space-y-1">
              {locationQuery.trim() && (
                <button
                  type="button"
                  onClick={() => handleSelectLocation(locationQuery)}
                  className="w-full px-3 py-3 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 flex items-center gap-3 text-left mb-2"
                >
                  <div className="w-9 h-9 rounded-full bg-purple-500/25 flex items-center justify-center text-purple-300 shrink-0">
                    <MapPin size={17} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      Use “{locationQuery.trim()}”
                    </p>
                    <p className="text-[11px] text-purple-300">Add custom location</p>
                  </div>
                </button>
              )}

              {filteredLocations.map((locName) => {
                const selected = location.toLowerCase() === locName.toLowerCase();
                return (
                  <button
                    key={locName}
                    type="button"
                    onClick={() => handleSelectLocation(locName)}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-left transition-colors ${
                      selected ? 'bg-purple-500/15' : 'hover:bg-zinc-900'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-300 shrink-0">
                        <MapPin size={16} />
                      </div>
                      <span className="text-sm font-medium text-white truncate">{locName}</span>
                    </div>
                    {selected && <Check size={17} className="text-purple-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* GIF / ANIMATED STICKER PICKER SHEET */}
      {showGifSheet && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex flex-col justify-end animate-in fade-in duration-150"
          onClick={() => setShowGifSheet(false)}
        >
          <div
            className="w-full h-[76dvh] bg-[#111111] border-t border-zinc-800 rounded-t-3xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-zinc-700" />
            </div>

            <div className="px-4 py-2 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setShowGifSheet(false)}
                className="p-1.5 text-zinc-300 hover:text-white"
                aria-label="Close GIF picker"
              >
                <X size={20} />
              </button>
              <span className="text-sm font-bold text-white">Add GIF or Sticker</span>
              {gifUrl || gifLabel ? (
                <button
                  type="button"
                  onClick={() => {
                    setGifUrl(undefined);
                    setGifLabel(undefined);
                    setGifEmoji(undefined);
                    setGifBg(undefined);
                    setShowGifSheet(false);
                  }}
                  className="text-xs font-semibold text-rose-400"
                >
                  Clear
                </button>
              ) : (
                <div className="w-8" />
              )}
            </div>

            <div className="px-4 pb-2.5 space-y-2 shrink-0">
              <div className="relative flex items-center">
                <Search size={15} className="absolute left-3.5 text-zinc-500 pointer-events-none" />
                <input
                  type="text"
                  value={gifQuery}
                  onChange={(e) => setGifQuery(e.target.value)}
                  placeholder="Search mood stickers..."
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-8 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                />
                {gifQuery && (
                  <button
                    type="button"
                    onClick={() => setGifQuery('')}
                    className="absolute right-2.5 text-zinc-500 hover:text-white"
                    aria-label="Clear GIF search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Direct GIF URL attachment */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 flex items-center">
                  <Link2 size={14} className="absolute left-3 text-zinc-500 pointer-events-none" />
                  <input
                    type="url"
                    value={customGifUrl}
                    onChange={(e) => {
                      setCustomGifUrl(e.target.value);
                      if (customGifError) setCustomGifError('');
                    }}
                    placeholder="Or paste GIF URL (https://...)"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyCustomGif}
                  disabled={!customGifUrl.trim()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-xs font-semibold shrink-0"
                >
                  Use
                </button>
              </div>
              {customGifError && (
                <p className="text-[11px] text-rose-400 px-1">{customGifError}</p>
              )}
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar px-4 pb-6">
              {filteredStickers.length === 0 ? (
                <div className="py-16 text-center text-xs text-zinc-500">
                  No stickers match “{gifQuery}”.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  {filteredStickers.map((stk) => {
                    const isSelected = !gifUrl && gifLabel === stk.label;
                    return (
                      <button
                        key={stk.id}
                        type="button"
                        onClick={() => {
                          setGifUrl(undefined);
                          setGifLabel(stk.label);
                          setGifEmoji(stk.emoji);
                          setGifBg(stk.bg);
                          setShowGifSheet(false);
                        }}
                        className={`h-24 rounded-2xl bg-gradient-to-br ${stk.bg} p-3 flex flex-col items-center justify-center gap-1 border transition-transform active:scale-95 ${
                          isSelected ? 'border-white ring-2 ring-white/40' : 'border-white/10'
                        }`}
                      >
                        <span className={`text-3xl ${stk.animation}`}>{stk.emoji}</span>
                        <span className="text-xs font-bold text-white drop-shadow">{stk.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AUDIENCE SELECTOR SHEET */}
      {showAudienceSheet && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex flex-col justify-end animate-in fade-in duration-150"
          onClick={() => setShowAudienceSheet(false)}
        >
          <div
            className="w-full bg-[#161616] border-t border-zinc-800 rounded-t-3xl pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-zinc-700" />
            </div>
            <h3 className="text-center text-sm font-bold text-white py-2.5 border-b border-zinc-800/80">
              Share note with
            </h3>

            <div className="p-3 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setAudience('mutual_followers');
                  setShowAudienceSheet(false);
                }}
                className="w-full px-3.5 py-3 rounded-2xl hover:bg-zinc-800/70 flex items-center justify-between text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center text-white">
                    <Users size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">Followers you follow back</p>
                    <p className="text-xs text-zinc-400">Visible in Messages for 24 hours</p>
                  </div>
                </div>
                {audience === 'mutual_followers' && (
                  <Check size={18} className="text-[#0095f6] shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setAudience('close_friends');
                  setShowAudienceSheet(false);
                }}
                className="w-full px-3.5 py-3 rounded-2xl hover:bg-zinc-800/70 flex items-center justify-between text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                    <Star size={18} className="fill-emerald-400" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">Close Friends</p>
                    <p className="text-xs text-zinc-400">Only your Close Friends list can see it</p>
                  </div>
                </div>
                {audience === 'close_friends' && (
                  <Check size={18} className="text-emerald-400 shrink-0" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NOTE AVATAR CAMERA / SHORT LOOPING VIDEO SHEET */}
      {showCameraSheet && (
        <div className="fixed inset-0 z-[75] h-[100dvh] w-full bg-black text-white flex flex-col animate-in fade-in duration-150">
          <div className="px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => setShowCameraSheet(false)}
              className="p-2 -ml-2 text-zinc-200 hover:text-white"
              aria-label="Close note camera"
            >
              <X size={24} />
            </button>
            <span className="text-sm font-bold text-white">Note avatar</span>
            <button
              type="button"
              onClick={() => setCameraFacing((f) => (f === 'user' ? 'environment' : 'user'))}
              className="p-2 -mr-2 text-zinc-200 hover:text-white"
              aria-label="Flip camera"
            >
              <RefreshCw size={20} />
            </button>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center px-6">
            <div className="w-64 h-64 rounded-full overflow-hidden border-2 border-zinc-700 bg-zinc-950 relative flex items-center justify-center shadow-2xl">
              <video
                ref={videoPreviewRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${
                  cameraFacing === 'user' ? '-scale-x-100' : ''
                } ${cameraError || cameraLoading ? 'opacity-0' : 'opacity-100'}`}
              />

              {cameraLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-zinc-400">
                  <Loader2 size={24} className="animate-spin text-white" />
                  <span className="text-xs">Opening camera…</span>
                </div>
              )}

              {cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center gap-2 bg-zinc-950">
                  <AlertCircle size={26} className="text-amber-400" />
                  <p className="text-xs font-semibold text-white">{cameraError.title}</p>
                  <p className="text-[11px] text-zinc-400 leading-snug">{cameraError.message}</p>
                </div>
              )}

              {isRecording && (
                <div className="absolute top-4 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-rose-600 text-[11px] font-bold text-white flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  <span>0:0{recordSeconds}</span>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {cameraError.kind === 'denied' && (
                  <button
                    type="button"
                    onClick={() => setShowSettingsTip((v) => !v)}
                    className="px-4 py-2 rounded-full bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white"
                  >
                    Open Settings
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void startCamera(cameraFacing)}
                  className="px-4 py-2 rounded-full bg-[#0095f6] hover:bg-[#1aa1f7] text-xs font-semibold text-white"
                >
                  Try again
                </button>
                <button
                  type="button"
                  onClick={() => nativeCaptureRef.current?.click()}
                  className="px-4 py-2 rounded-full bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white"
                >
                  Native camera
                </button>
              </div>
            )}

            {showSettingsTip && cameraError?.kind === 'denied' && (
              <p className="mt-3 text-[11px] text-zinc-300 text-center max-w-[260px] bg-zinc-900 border border-zinc-800 rounded-xl p-2.5">
                {getSettingsGuidanceText('camera')}
              </p>
            )}
          </div>

          <div className="px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4 flex items-center justify-around shrink-0">
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="flex flex-col items-center gap-1 text-zinc-300 hover:text-white"
            >
              <div className="w-11 h-11 rounded-full bg-zinc-900 border border-zinc-700 flex items-center justify-center">
                <Upload size={18} />
              </div>
              <span className="text-[10px]">Upload</span>
            </button>

            <button
              type="button"
              disabled={Boolean(cameraError) || cameraLoading}
              onClick={handleCapturePhoto}
              className="w-18 h-18 rounded-full border-4 border-white p-1 disabled:opacity-40 active:scale-90 transition-transform"
              aria-label="Take photo"
            >
              <div className="w-full h-full rounded-full bg-white" />
            </button>

            <button
              type="button"
              disabled={Boolean(cameraError) || cameraLoading}
              onClick={handleToggleRecordVideo}
              className="flex flex-col items-center gap-1 text-zinc-300 hover:text-white disabled:opacity-40"
            >
              <div
                className={`w-11 h-11 rounded-full border flex items-center justify-center ${
                  isRecording
                    ? 'bg-rose-600 border-rose-400 text-white'
                    : 'bg-zinc-900 border-zinc-700 text-white'
                }`}
              >
                <Video size={18} />
              </div>
              <span className="text-[10px]">{isRecording ? 'Stop' : '3s Loop'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
