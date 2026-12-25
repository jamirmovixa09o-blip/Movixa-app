import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  X,
  ChevronDown,
  ChevronLeft,
  Camera,
  Check,
  Music,
  Type,
  Layers,
  Sparkles,
  SlidersHorizontal,
  Maximize2,
  Minimize2,
  RectangleVertical,
  Square,
  Play,
  Trash2,
  FileStack,
  Upload,
  MapPin,
  Users,
  Globe,
  RotateCcw,
  Bookmark,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Post, PostCropTransform, Reel, TodayVibeStory, User } from '../types';
import { StoryMusicPickerModal, StoryMusicTrack } from './StoryMusicPickerModal';
import { ComposerAudioSheet } from './ComposerAudioSheet';
import { PostShareFlow, PostSharePayload } from './PostShareFlow';
import {
  ComposerCameraView,
  ComposerMode,
  CapturedMedia,
} from './ComposerCameraView';
import { useBackHandler } from '../utils/backNavigation';
import { audioFocusManager } from '../utils/audioFocusManager';
import { clampCropOffset, getCropMediaStyle } from '../utils/cropTransform';
import {
  captureVideoPosterDataUrl,
  isLikelyImageUrl,
  persistLocalVideoFile,
} from '../utils/localVideoStore';
import confetti from 'canvas-confetti';

interface CreateModalProps {
  currentUser: User;
  users?: User[];
  initialTab?: 'vibe' | 'post' | 'reel' | 'status';
  onClose: () => void;
  onAddStory: (story: TodayVibeStory) => void;
  onAddPost: (post: Post) => void;
  onAddReel: (reel: Reel) => void;
  onUpdateStatusNote: (note: string, emoji?: string) => void;
  onOpenReelsStudio?: () => void;
  onOpenStoryCreator?: () => void;
}

interface GalleryMediaItem {
  id: string;
  url: string;
  previewUrl?: string;
  posterUrl?: string;
  type: 'image' | 'video';
  duration?: string;
  favorite?: boolean;
  label: string;
  isDevice?: boolean;
}

interface PostDraft {
  id: string;
  updatedAt: string;
  images: string[];
  caption: string;
  aspectRatio: AspectMode;
  filterId: string;
  music: StoryMusicTrack | null;
  locationName: string;
  audience: 'everyone' | 'followers' | 'close_friends';
}

interface TextOverlayItem {
  id: string;
  text: string;
  color: string;
  bg: boolean;
  x: number;
  y: number;
}

interface StampOverlayItem {
  id: string;
  content: string;
  x: number;
  y: number;
}

type AspectMode = 'portrait' | 'square' | 'full';
type EditTool = 'none' | 'text' | 'overlay' | 'filter' | 'edit' | 'ratio';

const POST_DRAFTS_KEY = 'movixa_post_drafts_v1';

const INITIAL_GALLERY: GalleryMediaItem[] = [
  {
    id: 'm1',
    url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    favorite: true,
    label: 'Sunset horizon',
  },
  {
    id: 'm2',
    url: 'https://assets.mixkit.co/videos/preview/mixkit-waves-coming-to-the-beach-5016-large.mp4',
    type: 'video',
    duration: '0:24',
    favorite: true,
    label: 'Ocean waves',
  },
  {
    id: 'm3',
    url: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    favorite: true,
    label: 'City lights',
  },
  {
    id: 'm4',
    url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    label: 'Espresso morning',
  },
  {
    id: 'm5',
    url: 'https://assets.mixkit.co/videos/preview/mixkit-coffee-maker-pouring-espresso-in-a-cup-42861-large.mp4',
    type: 'video',
    duration: '0:12',
    label: 'Coffee pour',
  },
  {
    id: 'm6',
    url: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    label: 'Skyline view',
  },
  {
    id: 'm7',
    url: 'https://assets.mixkit.co/videos/preview/mixkit-aerial-view-of-a-winding-mountain-road-42654-large.mp4',
    type: 'video',
    duration: '1:47',
    favorite: true,
    label: 'Mountain road',
  },
  {
    id: 'm8',
    url: 'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    label: 'Coastal morning',
  },
  {
    id: 'm9',
    url: 'https://images.unsplash.com/photo-1520045892732-304bc3ac5d8e?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    label: 'Urban dusk',
  },
  {
    id: 'm10',
    url: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    favorite: true,
    label: 'Golden foliage',
  },
  {
    id: 'm11',
    url: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    label: 'Open highway',
  },
  {
    id: 'm12',
    url: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    label: 'Stage glow',
  },
];

const FILTERS = [
  { id: 'normal', name: 'Normal', css: '' },
  { id: 'clarendon', name: 'Clarendon', css: 'contrast(1.18) saturate(1.25)' },
  { id: 'gingham', name: 'Gingham', css: 'brightness(1.06) contrast(0.94) saturate(0.88)' },
  { id: 'moon', name: 'Moon', css: 'grayscale(1) contrast(1.12) brightness(1.06)' },
  { id: 'lark', name: 'Lark', css: 'brightness(1.08) contrast(0.98) saturate(1.18)' },
  { id: 'reyes', name: 'Reyes', css: 'sepia(0.22) brightness(1.08) contrast(0.9)' },
  { id: 'juno', name: 'Juno', css: 'contrast(1.15) saturate(1.38) hue-rotate(-6deg)' },
  { id: 'valencia', name: 'Valencia', css: 'sepia(0.18) brightness(1.06) contrast(1.08)' },
];

const OVERLAY_STAMPS = [
  '✨',
  '🔥',
  '❤️',
  '💯',
  '📸',
  '🎧',
  '⚡',
  '🌙',
  '☀️',
  '🌊',
  '☕',
  '🎉',
  '📍',
  '🎬',
  '💫',
  '🤍',
];

function loadPostDrafts(): PostDraft[] {
  try {
    const raw = localStorage.getItem(POST_DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistPostDrafts(drafts: PostDraft[]) {
  try {
    localStorage.setItem(POST_DRAFTS_KEY, JSON.stringify(drafts));
  } catch {
    // ignore storage quota errors
  }
}

export const CreateModal: React.FC<CreateModalProps> = ({
  currentUser,
  users = [],
  onClose,
  onAddStory,
  onAddPost,
  onAddReel,
  onOpenReelsStudio,
  onOpenStoryCreator,
}) => {
  const [step, setStep] = useState<'gallery' | 'edit' | 'share' | 'camera'>('gallery');
  const [gallery, setGallery] = useState<GalleryMediaItem[]>(INITIAL_GALLERY);
  const [albumFilter, setAlbumFilter] = useState<'Recents' | 'Photos' | 'Videos' | 'Favorites'>('Recents');
  const [showAlbumDropdown, setShowAlbumDropdown] = useState(false);

  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([INITIAL_GALLERY[0].id]);
  const [activePreviewId, setActivePreviewId] = useState<string>(INITIAL_GALLERY[0].id);

  // Preview aspect ratio, fit/fill mode & pinch/zoom/pan (offsets stored in % of frame)
  const [aspectRatio, setAspectRatio] = useState<AspectMode>('square');
  const [fitMode, setFitMode] = useState<'fill' | 'fit'>('fill');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const cropFrameRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number; w: number; h: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);

  // Edit tools
  const [activeTool, setActiveTool] = useState<EditTool>('none');
  const [selectedFilterId, setSelectedFilterId] = useState('normal');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [warmth, setWarmth] = useState(0);
  const [vignette, setVignette] = useState(0);

  const [textOverlays, setTextOverlays] = useState<TextOverlayItem[]>([]);
  const [draftText, setDraftText] = useState('');
  const [draftTextColor, setDraftTextColor] = useState('#ffffff');
  const [draftTextBg, setDraftTextBg] = useState(true);
  const [stampOverlays, setStampOverlays] = useState<StampOverlayItem[]>([]);
  const [draggingOverlay, setDraggingOverlay] = useState<{
    kind: 'text' | 'stamp';
    id: string;
  } | null>(null);

  // Audio
  const [selectedMusic, setSelectedMusic] = useState<StoryMusicTrack | null>(null);
  const [showAudioSheet, setShowAudioSheet] = useState(false);
  const [showFullMusicModal, setShowFullMusicModal] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [isAudioMuted, setIsAudioMuted] = useState(false);

  // Share metadata
  const [caption, setCaption] = useState('');
  const [locationName, setLocationName] = useState('');
  const [audience, setAudience] = useState<'everyone' | 'followers' | 'close_friends'>('everyone');

  // Drafts
  const [drafts, setDrafts] = useState<PostDraft[]>(() => loadPostDrafts());
  const [showDraftsSheet, setShowDraftsSheet] = useState(false);

  // Inline toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editStageRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  };

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.removeAttribute('src');
        previewAudioRef.current.load();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const stopAudioPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    audioFocusManager.releaseFocus('post_composer_audio');
  };

  // Register with central AudioFocusManager
  useEffect(() => {
    const unregister = audioFocusManager.register('music_preview', 'post_composer_audio', () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
    });
    return () => {
      unregister();
    };
  }, []);

  // AUTO-PLAY selected song immediately (active by default; no manual play tap needed)
  useEffect(() => {
    const shouldPlay =
      Boolean(selectedMusic?.previewUrl) &&
      (step === 'edit' || step === 'share') &&
      !showAudioSheet &&
      !showFullMusicModal &&
      !isAudioMuted;

    if (!shouldPlay) {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      audioFocusManager.releaseFocus('post_composer_audio');
      return;
    }

    audioFocusManager.requestFocus('music_preview', 'post_composer_audio', () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
    });

    if (!previewAudioRef.current) {
      const a = new Audio();
      a.loop = true;
      previewAudioRef.current = a;
    }

    const audio = previewAudioRef.current;
    audio.muted = isAudioMuted;
    if (audio.src !== selectedMusic!.previewUrl) {
      audio.src = selectedMusic!.previewUrl;
      audio.currentTime = 0;
    }
    audio.play().catch(() => {
      // Browser autoplay restriction fallback — user can unmute/interact
    });
  }, [selectedMusic, step, showAudioSheet, showFullMusicModal, isAudioMuted]);

  // Step-by-step Android back handling
  useBackHandler(showFullMusicModal, () => setShowFullMusicModal(false), 40);
  useBackHandler(showAudioSheet, () => setShowAudioSheet(false), 40);
  useBackHandler(
    showDraftsSheet || showAlbumDropdown || activeTool !== 'none',
    () => {
      if (showDraftsSheet) setShowDraftsSheet(false);
      else if (showAlbumDropdown) setShowAlbumDropdown(false);
      else if (activeTool !== 'none') setActiveTool('none');
    },
    30
  );
  useBackHandler(
    step !== 'gallery',
    () => {
      stopAudioPreview();
      if (step === 'share') setStep('edit');
      else if (step === 'edit') setStep('gallery');
      else if (step === 'camera') setStep('gallery');
    },
    25
  );

  const filteredGallery = useMemo(() => {
    if (albumFilter === 'Photos') return gallery.filter((g) => g.type === 'image');
    if (albumFilter === 'Videos') return gallery.filter((g) => g.type === 'video');
    if (albumFilter === 'Favorites') return gallery.filter((g) => g.favorite);
    return gallery;
  }, [gallery, albumFilter]);

  const activeItem =
    gallery.find((g) => g.id === activePreviewId) || filteredGallery[0] || gallery[0];

  const selectedItems = useMemo(() => {
    const mapped = selectedIds
      .map((id) => gallery.find((g) => g.id === id))
      .filter((x): x is GalleryMediaItem => Boolean(x));
    return mapped.length > 0 ? mapped : activeItem ? [activeItem] : [];
  }, [selectedIds, gallery, activeItem]);

  const activeFilter = FILTERS.find((f) => f.id === selectedFilterId) || FILTERS[0];
  const combinedFilterCss = [
    activeFilter.css,
    brightness !== 100 ? `brightness(${brightness / 100})` : '',
    contrast !== 100 ? `contrast(${contrast / 100})` : '',
    saturation !== 100 ? `saturate(${saturation / 100})` : '',
    warmth > 0 ? `sepia(${(warmth / 100) * 0.45})` : '',
    warmth < 0 ? `hue-rotate(${warmth * 0.25}deg)` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const handleModeSwitch = (mode: ComposerMode) => {
    stopAudioPreview();
    if (mode === 'post') {
      setStep('gallery');
    } else if (mode === 'story') {
      if (onOpenStoryCreator) {
        onOpenStoryCreator();
      } else {
        setStep('camera');
      }
    } else if (mode === 'instant') {
      setStep('camera');
    } else if (mode === 'reel') {
      if (onOpenReelsStudio) {
        onOpenReelsStudio();
      } else {
        setStep('camera');
      }
    }
  };

  const handleDeviceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const added: GalleryMediaItem[] = [];
    let pending = files.length;

    const finalize = () => {
      if (added.length === 0) return;
      setGallery((prev) => [...added, ...prev]);
      setActivePreviewId(added[0].id);
      if (isSelectMode) {
        setSelectedIds((prev) => [...prev, ...added.map((a) => a.id)].slice(0, 10));
      } else {
        setSelectedIds([added[0].id]);
      }
      setZoom(1);
      setPan({ x: 0, y: 0 });
      showToast(
        added.length === 1 ? 'Added from device' : `Added ${added.length} items from device`
      );
    };

    files.forEach((file, idx) => {
      const isVideo = file.type.startsWith('video/');
      if (isVideo) {
        Promise.all([
          persistLocalVideoFile(file),
          captureVideoPosterDataUrl(file),
        ])
          .then(([durableUrl, posterDataUrl]) => {
            const livePreview = URL.createObjectURL(file);
            added.push({
              id: `dev_${Date.now()}_${idx}`,
              url: durableUrl,
              previewUrl: livePreview,
              posterUrl: posterDataUrl || undefined,
              type: 'video',
              duration: '0:15',
              label: file.name,
              isDevice: true,
            });
          })
          .finally(() => {
            pending--;
            if (pending === 0) finalize();
          });
      } else {
        const reader = new FileReader();
        reader.onload = (ev) => {
          if (ev.target?.result) {
            added.push({
              id: `dev_${Date.now()}_${idx}`,
              url: ev.target.result as string,
              type: 'image',
              label: file.name,
              isDevice: true,
            });
          }
          pending--;
          if (pending === 0) finalize();
        };
        reader.onerror = () => {
          pending--;
          if (pending === 0) finalize();
        };
        reader.readAsDataURL(file);
      }
    });
    e.target.value = '';
  };

  const handleSelectGalleryItem = (item: GalleryMediaItem) => {
    setActivePreviewId(item.id);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    if (isSelectMode) {
      setSelectedIds((prev) => {
        if (prev.includes(item.id)) {
          if (prev.length === 1) return prev;
          return prev.filter((id) => id !== item.id);
        }
        if (prev.length >= 10) {
          showToast('Up to 10 items per post');
          return prev;
        }
        return [...prev, item.id];
      });
    } else {
      setSelectedIds([item.id]);
    }
  };

  const handleCameraCapture = (media: CapturedMedia) => {
    const newItem: GalleryMediaItem = {
      id: `cam_${Date.now()}`,
      url: media.url,
      type: media.type,
      duration: media.duration,
      label: media.type === 'video' ? 'Captured video' : 'Captured photo',
      isDevice: true,
    };
    setGallery((prev) => [newItem, ...prev]);
    setActivePreviewId(newItem.id);
    setSelectedIds([newItem.id]);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setStep('edit');
  };

  // Build persistent cropTransform (percentages so framing matches at any viewport size)
  const currentCropTransform: PostCropTransform = useMemo(
    () => ({
      scale: Number(zoom.toFixed(2)),
      offsetX: Number(pan.x.toFixed(2)),
      offsetY: Number(pan.y.toFixed(2)),
      aspectRatio: aspectRatio === 'square' ? 'square' : 'portrait',
      fitMode,
    }),
    [zoom, pan.x, pan.y, aspectRatio, fitMode]
  );

  // Pinch / drag / wheel handlers for gallery preview (percent-based offsets)
  const handlePreviewWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => {
      const next = Math.min(3, Math.max(1, Number((z - e.deltaY * 0.002).toFixed(2))));
      setPan((p) => ({
        x: clampCropOffset(p.x, next),
        y: clampCropOffset(p.y, next),
      }));
      return next;
    });
  };

  const handlePreviewPointerDown = (e: React.PointerEvent) => {
    if (zoom <= 1) return;
    const rect = cropFrameRef.current?.getBoundingClientRect();
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
      w: Math.max(1, rect?.width || 300),
      h: Math.max(1, rect?.height || 300),
    };
  };

  const handlePreviewPointerMove = (e: React.PointerEvent) => {
    if (!dragStartRef.current) return;
    const dxPct = ((e.clientX - dragStartRef.current.x) / dragStartRef.current.w) * 100;
    const dyPct = ((e.clientY - dragStartRef.current.y) / dragStartRef.current.h) * 100;
    setPan({
      x: clampCropOffset(dragStartRef.current.panX + dxPct, zoom),
      y: clampCropOffset(dragStartRef.current.panY + dyPct, zoom),
    });
  };

  const handlePreviewPointerUp = () => {
    dragStartRef.current = null;
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      dragStartRef.current = null;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = { dist: Math.hypot(dx, dy), zoom };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const scaleRatio = dist / Math.max(1, pinchStartRef.current.dist);
      const nextZoom = Math.min(3, Math.max(1, Number((pinchStartRef.current.zoom * scaleRatio).toFixed(2))));
      setZoom(nextZoom);
      setPan((p) => ({
        x: clampCropOffset(p.x, nextZoom),
        y: clampCropOffset(p.y, nextZoom),
      }));
    }
  };

  const handleTouchEnd = () => {
    pinchStartRef.current = null;
  };

  const handleStagePointerMove = (e: React.PointerEvent) => {
    if (!draggingOverlay || !editStageRef.current) return;
    const rect = editStageRef.current.getBoundingClientRect();
    const x = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
    if (draggingOverlay.kind === 'text') {
      setTextOverlays((prev) =>
        prev.map((item) => (item.id === draggingOverlay.id ? { ...item, x, y } : item))
      );
    } else {
      setStampOverlays((prev) =>
        prev.map((item) => (item.id === draggingOverlay.id ? { ...item, x, y } : item))
      );
    }
  };

  const handleAddTextOverlay = () => {
    const trimmed = draftText.trim();
    if (!trimmed) {
      setActiveTool('none');
      return;
    }
    setTextOverlays((prev) => [
      ...prev,
      {
        id: `txt_${Date.now()}`,
        text: trimmed,
        color: draftTextColor,
        bg: draftTextBg,
        x: 50,
        y: 50,
      },
    ]);
    setDraftText('');
    setActiveTool('none');
  };

  const handleCycleAspect = () => {
    setAspectRatio((prev) =>
      prev === 'square' ? 'portrait' : prev === 'portrait' ? 'full' : 'square'
    );
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleSaveDraft = () => {
    const newDraft: PostDraft = {
      id: `draft_${Date.now()}`,
      updatedAt: new Date().toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      }),
      images: selectedItems.map((item) => item.url),
      caption: caption.trim(),
      aspectRatio,
      filterId: selectedFilterId,
      music: selectedMusic,
      locationName: locationName.trim(),
      audience,
    };
    const next = [newDraft, ...drafts].slice(0, 12);
    setDrafts(next);
    persistPostDrafts(next);
    showToast('Saved to Drafts');
  };

  const handleRestoreDraft = (draft: PostDraft) => {
    const restoredItems: GalleryMediaItem[] = draft.images.map((url, idx) => ({
      id: `draft_img_${draft.id}_${idx}`,
      url,
      type: 'image',
      label: `Draft ${idx + 1}`,
    }));
    if (restoredItems.length > 0) {
      setGallery((prev) => {
        const existingUrls = new Set(prev.map((p) => p.url));
        const uniqueNew = restoredItems.filter((r) => !existingUrls.has(r.url));
        return [...uniqueNew, ...prev];
      });
      const firstMatch =
        gallery.find((g) => g.url === restoredItems[0].url)?.id || restoredItems[0].id;
      setActivePreviewId(firstMatch);
      setSelectedIds([firstMatch]);
    }
    setCaption(draft.caption);
    setAspectRatio(draft.aspectRatio);
    setSelectedFilterId(draft.filterId);
    setSelectedMusic(draft.music);
    setLocationName(draft.locationName);
    setAudience(draft.audience);
    setShowDraftsSheet(false);
    setStep('edit');
  };

  const handleDeleteDraft = (draftId: string) => {
    const next = drafts.filter((d) => d.id !== draftId);
    setDrafts(next);
    persistPostDrafts(next);
  };

  const handlePublishPost = () => {
    stopAudioPreview();
    const images = selectedItems.map((item) => item.url);
    const nowMs = Date.now();
    const createdAtIso = new Date(nowMs).toISOString();
    const firstVideoItem = selectedItems.find((item) => item.type === 'video');
    const firstImageItem = selectedItems.find((item) => item.type === 'image');
    const resolvedPoster = firstVideoItem?.posterUrl || firstImageItem?.url;
    const newPost: Post = {
      id: `post_${nowMs}`,
      userId: currentUser.id,
      username: currentUser.username,
      userAvatar: currentUser.avatar,
      verified: Boolean(currentUser.verified),
      location: locationName.trim()
        ? { name: locationName.trim(), lat: 0, lng: 0 }
        : undefined,
      images,
      mediaType: firstVideoItem ? 'video' : 'image',
      isReel: Boolean(firstVideoItem),
      videoUrl: firstVideoItem?.url,
      posterUrl: isLikelyImageUrl(resolvedPoster) ? resolvedPoster : undefined,
      caption: caption.trim(),
      likesCount: 0,
      isLiked: false,
      isSaved: false,
      commentsCount: 0,
      createdAt: createdAtIso,
      timestamp: createdAtIso,
      comments: [],
      musicTrackId: selectedMusic?.trackId,
      musicTrack: selectedMusic
        ? `${selectedMusic.title} - ${selectedMusic.artist}`
        : undefined,
      musicArtist: selectedMusic?.artist,
      musicPreviewUrl: selectedMusic?.previewUrl,
      musicCoverUrl: selectedMusic?.artworkUrl || selectedMusic?.coverUrl,
      aspectRatio: currentCropTransform.aspectRatio,
      cropTransform: currentCropTransform,
      audience,
      filterStyle: combinedFilterCss || undefined,
    };

    onAddPost(newPost);

    try {
      confetti({
        particleCount: 45,
        spread: 65,
        origin: { y: 0.6 },
        colors: ['#0095f6', '#ec4899', '#8b5cf6'],
      });
    } catch {
      // ignore
    }

    onClose();
  };

  // CAMERA VIEW (Instant / Camera tile)
  if (step === 'camera') {
    return (
      <ComposerCameraView
        mode="instant"
        onModeChange={handleModeSwitch}
        galleryPreviewUrl={activeItem?.url}
        onOpenGallery={() => setStep('gallery')}
        onCapture={handleCameraCapture}
        onClose={onClose}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-full bg-black text-white flex flex-col overflow-hidden select-none">
      {/* Hidden device media input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        onChange={handleDeviceUpload}
        className="hidden"
      />

      {/* Toast */}
      {toast && (
        <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-[90] px-4 py-1.5 rounded-full bg-zinc-900/95 border border-zinc-700 text-xs font-medium text-white shadow-2xl">
          {toast}
        </div>
      )}

      {/* =========================================
          STEP 1: NEW POST GALLERY SCREEN
          ========================================= */}
      {step === 'gallery' && (
        <div className="flex-1 flex flex-col min-h-0 bg-black">
          {/* Top bar: X | New post | Next */}
          <div className="px-4 pt-[max(env(safe-area-inset-top),10px)] pb-2.5 flex items-center justify-between border-b border-zinc-900 shrink-0 bg-black">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close new post"
              className="p-1 text-white hover:opacity-75 transition-opacity"
            >
              <X size={26} />
            </button>
            <h1 className="text-[16px] font-bold tracking-tight text-white">
              New post
            </h1>
            <button
              type="button"
              onClick={() => {
                if (selectedItems.length === 0) return;
                setStep('edit');
              }}
              className="text-[15px] font-bold text-[#0095f6] hover:text-sky-400 active:opacity-75 transition-opacity"
            >
              Next
            </button>
          </div>

          {/* Top half: Large live preview with pinch/crop & aspect ratio toggle */}
          <div
            className="relative w-full h-[42dvh] min-h-[260px] bg-black flex items-center justify-center overflow-hidden shrink-0 border-b border-zinc-900 touch-none"
            onWheel={handlePreviewWheel}
            onPointerDown={handlePreviewPointerDown}
            onPointerMove={handlePreviewPointerMove}
            onPointerUp={handlePreviewPointerUp}
            onPointerLeave={handlePreviewPointerUp}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {activeItem && (
              <div
                ref={cropFrameRef}
                onDoubleClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className={`relative overflow-hidden transition-all duration-200 ${
                  aspectRatio === 'square'
                    ? 'h-full aspect-square max-w-full'
                    : aspectRatio === 'portrait'
                    ? 'h-full aspect-[4/5] max-w-full'
                    : 'w-full h-full'
                }`}
              >
                {activeItem.type === 'video' ? (
                  <video
                    src={activeItem.previewUrl || activeItem.url}
                    poster={isLikelyImageUrl(activeItem.posterUrl) ? activeItem.posterUrl : undefined}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                    style={getCropMediaStyle(currentCropTransform)}
                  />
                ) : (
                  <img
                    src={activeItem.url}
                    alt={activeItem.label}
                    draggable={false}
                    className="w-full h-full object-cover"
                    style={getCropMediaStyle(currentCropTransform)}
                  />
                )}
              </div>
            )}

            {/* Aspect Ratio + Fit/Fill + Reset Controls (Bottom-left of preview) */}
            <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCycleAspect}
                aria-label="Toggle crop ratio"
                title="Toggle aspect ratio"
                className="w-8 h-8 rounded-full bg-black/70 hover:bg-black/90 backdrop-blur-md border border-white/15 flex items-center justify-center text-white"
              >
                {aspectRatio === 'full' ? (
                  <Minimize2 size={15} />
                ) : aspectRatio === 'portrait' ? (
                  <RectangleVertical size={15} />
                ) : (
                  <Maximize2 size={15} />
                )}
              </button>

              <button
                type="button"
                onClick={() => setFitMode((m) => (m === 'fill' ? 'fit' : 'fill'))}
                aria-label="Toggle fit or fill"
                className="h-8 px-2.5 rounded-full bg-black/70 hover:bg-black/90 backdrop-blur-md border border-white/15 text-[10px] font-semibold text-white uppercase tracking-wide"
              >
                {fitMode === 'fill' ? 'Fill' : 'Fit'}
              </button>

              {(zoom > 1 || pan.x !== 0 || pan.y !== 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  aria-label="Reset crop"
                  title="Reset zoom and position"
                  className="w-8 h-8 rounded-full bg-black/70 hover:bg-black/90 backdrop-blur-md border border-white/15 flex items-center justify-center text-white"
                >
                  <RotateCcw size={13} />
                </button>
              )}
            </div>

            <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded-full bg-black/70 backdrop-blur-md text-[10px] font-semibold text-zinc-200 border border-white/10">
              {aspectRatio === 'square'
                ? '1:1'
                : aspectRatio === 'portrait'
                ? '4:5'
                : 'Full'}
              {zoom > 1 ? ` • ${zoom.toFixed(1)}x` : ''}
            </span>
          </div>

          {/* Middle bar: Recents v | Drafts | Select */}
          <div className="px-3.5 py-2.5 flex items-center justify-between bg-black shrink-0 relative">
            <div className="flex items-center gap-3 relative">
              <button
                type="button"
                onClick={() => setShowAlbumDropdown((prev) => !prev)}
                className="flex items-center gap-1 text-[15px] font-bold text-white"
              >
                <span>{albumFilter}</span>
                <ChevronDown size={16} />
              </button>

              {showAlbumDropdown && (
                <div className="absolute left-0 top-full mt-2 w-40 bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden shadow-2xl z-30">
                  {(['Recents', 'Photos', 'Videos', 'Favorites'] as const).map((alb) => (
                    <button
                      key={alb}
                      type="button"
                      onClick={() => {
                        setAlbumFilter(alb);
                        setShowAlbumDropdown(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-xs text-left flex items-center justify-between hover:bg-zinc-800 ${
                        albumFilter === alb
                          ? 'text-[#0095f6] font-bold'
                          : 'text-zinc-200'
                      }`}
                    >
                      <span>{alb}</span>
                      {albumFilter === alb && <Check size={13} />}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowDraftsSheet(true)}
                className="px-2.5 py-1 rounded-full bg-zinc-900 hover:bg-zinc-800 text-xs font-semibold text-zinc-200 flex items-center gap-1"
              >
                <FileStack size={12} />
                <span>Drafts{drafts.length > 0 ? ` (${drafts.length})` : ''}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Upload from device"
                className="w-8 h-8 rounded-full bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-white"
              >
                <Upload size={14} />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsSelectMode((prev) => {
                    const next = !prev;
                    if (!next && activeItem) setSelectedIds([activeItem.id]);
                    return next;
                  });
                }}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                  isSelectMode
                    ? 'bg-[#0095f6] border-[#0095f6] text-white'
                    : 'bg-zinc-900 border-zinc-700 text-white hover:bg-zinc-800'
                }`}
              >
                {isSelectMode ? `Select (${selectedIds.length})` : 'Select'}
              </button>
            </div>
          </div>

          {/* Bottom half: 3-column gallery grid starting with Camera tile */}
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar bg-black">
            <div className="grid grid-cols-3 gap-[1.5px]">
              {/* Camera tile */}
              <button
                type="button"
                onClick={() => setStep('camera')}
                className="aspect-square bg-zinc-900 hover:bg-zinc-800 flex flex-col items-center justify-center gap-1.5 text-white transition-colors"
              >
                <Camera size={26} />
                <span className="text-[11px] font-medium text-zinc-300">Camera</span>
              </button>

              {/* Media tiles */}
              {filteredGallery.map((item) => {
                const idx = selectedIds.indexOf(item.id);
                const isSelected = idx !== -1;
                const isActive = activeItem?.id === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectGalleryItem(item)}
                    className={`relative aspect-square bg-zinc-900 overflow-hidden group ${
                      isActive ? 'opacity-100' : 'opacity-90 hover:opacity-100'
                    }`}
                  >
                    {item.type === 'video' ? (
                      <video
                        src={item.previewUrl || item.url}
                        poster={isLikelyImageUrl(item.posterUrl) ? item.posterUrl : undefined}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={item.url}
                        alt={item.label}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    )}

                    {/* Video duration badge */}
                    {item.type === 'video' && (
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-semibold text-white flex items-center gap-0.5">
                        <Play size={8} className="fill-white" />
                        {item.duration || '0:15'}
                      </span>
                    )}

                    {/* Multi-select numbered badge */}
                    {isSelectMode && (
                      <span
                        className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full border-2 flex items-center justify-center text-[11px] font-bold ${
                          isSelected
                            ? 'bg-[#0095f6] border-white text-white'
                            : 'bg-black/40 border-white/80 text-transparent'
                        }`}
                      >
                        {isSelected ? idx + 1 : ''}
                      </span>
                    )}

                    {/* Active preview white scrim */}
                    {isActive && !isSelectMode && (
                      <div className="absolute inset-0 bg-white/20 ring-2 ring-inset ring-white/70 pointer-events-none" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Mode Switcher */}
          <div className="bg-black border-t border-zinc-900 px-4 pt-2.5 pb-[max(env(safe-area-inset-bottom),12px)] flex items-center justify-center gap-6 shrink-0">
            {(['post', 'story', 'instant', 'reel'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleModeSwitch(m)}
                className={`text-[12px] tracking-[0.08em] uppercase transition-colors ${
                  m === 'post'
                    ? 'text-white font-bold'
                    : 'text-zinc-500 font-medium hover:text-zinc-300'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* =========================================
          STEP 2: POST EDIT SCREEN
          ========================================= */}
      {step === 'edit' && activeItem && (
        <div className="flex-1 flex flex-col min-h-0 bg-black">
          {/* Top Bar: Back | Audio Pill | Next */}
          <div className="px-4 pt-[max(env(safe-area-inset-top),10px)] pb-2 flex items-center justify-between gap-2 shrink-0 bg-black">
            <button
              type="button"
              onClick={() => {
                stopAudioPreview();
                setStep('gallery');
              }}
              aria-label="Back to gallery"
              className="p-1 text-white hover:opacity-75"
            >
              <ChevronLeft size={26} />
            </button>

            {/* Top Audio Pill (auto-playing with clean mute/unmute toggle) */}
            <div className="flex items-center max-w-[65%] bg-zinc-900 border border-zinc-800 rounded-full overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAudioSheet(true)}
                className="px-3 py-1.5 flex items-center gap-1.5 min-w-0 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                <Music size={13} className={selectedMusic ? 'text-[#0095f6]' : 'text-zinc-300'} />
                <span className="truncate">
                  {selectedMusic ? selectedMusic.title : 'Add audio'}
                </span>
              </button>
              {selectedMusic && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsAudioMuted((m) => !m)}
                    aria-label={isAudioMuted ? 'Unmute audio' : 'Mute audio'}
                    className="px-1.5 py-1.5 text-zinc-200 hover:bg-zinc-800"
                  >
                    {isAudioMuted ? (
                      <VolumeX size={13} className="text-zinc-400" />
                    ) : (
                      <Volume2 size={13} className="text-[#0095f6]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopAudioPreview();
                      setSelectedMusic(null);
                    }}
                    aria-label="Remove audio"
                    className="pr-2.5 pl-1 py-1.5 text-zinc-400 hover:text-white"
                  >
                    <X size={13} />
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setStep('share')}
              className="text-[15px] font-bold text-[#0095f6] hover:text-sky-400"
            >
              Next
            </button>
          </div>

          {/* Full-screen editable preview */}
          <div className="flex-1 min-h-0 flex items-center justify-center px-2 py-2 bg-black overflow-hidden">
            <div
              ref={editStageRef}
              onPointerMove={handleStagePointerMove}
              onPointerUp={() => setDraggingOverlay(null)}
              onPointerLeave={() => setDraggingOverlay(null)}
              className={`relative overflow-hidden bg-zinc-950 rounded-2xl transition-all duration-200 touch-none ${
                aspectRatio === 'square'
                  ? 'w-full max-w-[440px] aspect-square'
                  : aspectRatio === 'portrait'
                  ? 'h-full max-h-full aspect-[4/5]'
                  : 'w-full h-full'
              }`}
            >
              {activeItem.type === 'video' ? (
                <video
                  src={activeItem.previewUrl || activeItem.url}
                  poster={isLikelyImageUrl(activeItem.posterUrl) ? activeItem.posterUrl : undefined}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                  style={getCropMediaStyle(currentCropTransform, combinedFilterCss)}
                />
              ) : (
                <img
                  src={activeItem.url}
                  alt={activeItem.label}
                  draggable={false}
                  className="w-full h-full object-cover"
                  style={getCropMediaStyle(currentCropTransform, combinedFilterCss)}
                />
              )}

              {/* Vignette overlay */}
              {vignette > 0 && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `radial-gradient(circle, transparent 40%, rgba(0,0,0,${(vignette / 100) * 0.78}) 100%)`,
                  }}
                />
              )}

              {/* Multi-photo indicator */}
              {selectedItems.length > 1 && (
                <span className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-black/65 text-[11px] font-semibold text-white">
                  1/{selectedItems.length}
                </span>
              )}

              {/* Text Overlays */}
              {textOverlays.map((item) => (
                <div
                  key={item.id}
                  onPointerDown={() => setDraggingOverlay({ kind: 'text', id: item.id })}
                  onDoubleClick={() =>
                    setTextOverlays((prev) => prev.filter((t) => t.id !== item.id))
                  }
                  style={{
                    left: `${item.x}%`,
                    top: `${item.y}%`,
                    color: item.color,
                    backgroundColor: item.bg ? 'rgba(0,0,0,0.7)' : 'transparent',
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 px-3 py-1 rounded-lg text-lg font-bold cursor-move max-w-[80%] text-center shadow-lg"
                >
                  {item.text}
                </div>
              ))}

              {/* Stamp Overlays */}
              {stampOverlays.map((item) => (
                <div
                  key={item.id}
                  onPointerDown={() => setDraggingOverlay({ kind: 'stamp', id: item.id })}
                  onDoubleClick={() =>
                    setStampOverlays((prev) => prev.filter((s) => s.id !== item.id))
                  }
                  style={{
                    left: `${item.x}%`,
                    top: `${item.y}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 text-4xl cursor-move drop-shadow-lg"
                >
                  {item.content}
                </div>
              ))}
            </div>
          </div>

          {/* Active Edit Tool Panel */}
          {activeTool !== 'none' && (
            <div className="bg-[#0e0e0e] border-t border-zinc-900 px-4 py-3 space-y-3 shrink-0">
              {activeTool === 'text' && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAddTextOverlay();
                      }}
                      placeholder="Type text overlay…"
                      className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600"
                    />
                    <button
                      type="button"
                      onClick={handleAddTextOverlay}
                      className="px-4 py-2 rounded-xl bg-[#0095f6] text-xs font-bold text-white"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {['#ffffff', '#000000', '#0095f6', '#ec4899', '#f59e0b', '#22c55e'].map(
                        (c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setDraftTextColor(c)}
                            style={{ backgroundColor: c }}
                            className={`w-6 h-6 rounded-full border-2 ${
                              draftTextColor === c ? 'border-white scale-110' : 'border-zinc-700'
                            }`}
                          />
                        )
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraftTextBg((b) => !b)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                        draftTextBg
                          ? 'bg-white text-black border-white'
                          : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                      }`}
                    >
                      Bg {draftTextBg ? 'On' : 'Off'}
                    </button>
                  </div>
                  {textOverlays.length > 0 && (
                    <p className="text-[10px] text-zinc-500">
                      Drag text to move • Double-tap to remove
                    </p>
                  )}
                </div>
              )}

              {activeTool === 'overlay' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-300">Add overlay</span>
                    {stampOverlays.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setStampOverlays([])}
                        className="text-[11px] text-rose-400"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-8 gap-2">
                    {OVERLAY_STAMPS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() =>
                          setStampOverlays((prev) => [
                            ...prev,
                            { id: `stk_${Date.now()}`, content: emoji, x: 50, y: 50 },
                          ])
                        }
                        className="text-2xl py-1 rounded-lg hover:bg-zinc-800 active:scale-90 transition-transform"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeTool === 'filter' && (
                <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {FILTERS.map((f) => {
                    const active = selectedFilterId === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSelectedFilterId(f.id)}
                        className="flex flex-col items-center gap-1 shrink-0"
                      >
                        <div
                          className={`w-16 h-16 rounded-lg overflow-hidden border-2 ${
                            active ? 'border-[#0095f6]' : 'border-transparent'
                          }`}
                        >
                          <img
                            src={activeItem.url}
                            alt={f.name}
                            className="w-full h-full object-cover"
                            style={{ filter: f.css || undefined }}
                          />
                        </div>
                        <span
                          className={`text-[11px] font-medium ${
                            active ? 'text-white' : 'text-zinc-500'
                          }`}
                        >
                          {f.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTool === 'edit' && (
                <div className="space-y-2 max-h-40 overflow-y-auto no-scrollbar">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-300">Adjustments</span>
                    <button
                      type="button"
                      onClick={() => {
                        setBrightness(100);
                        setContrast(100);
                        setSaturation(100);
                        setWarmth(0);
                        setVignette(0);
                      }}
                      className="text-[11px] text-[#0095f6] flex items-center gap-1"
                    >
                      <RotateCcw size={11} />
                      Reset
                    </button>
                  </div>
                  {[
                    { label: 'Brightness', val: brightness, min: 50, max: 150, set: setBrightness },
                    { label: 'Contrast', val: contrast, min: 50, max: 150, set: setContrast },
                    { label: 'Saturation', val: saturation, min: 0, max: 200, set: setSaturation },
                    { label: 'Warmth', val: warmth, min: -100, max: 100, set: setWarmth },
                    { label: 'Vignette', val: vignette, min: 0, max: 100, set: setVignette },
                  ].map((ctrl) => (
                    <div key={ctrl.label} className="flex items-center gap-3">
                      <span className="w-20 text-[11px] text-zinc-400">{ctrl.label}</span>
                      <input
                        type="range"
                        min={ctrl.min}
                        max={ctrl.max}
                        value={ctrl.val}
                        onChange={(e) => ctrl.set(Number(e.target.value))}
                        className="flex-1 accent-[#0095f6]"
                      />
                      <span className="w-8 text-right text-[11px] text-zinc-300 tabular-nums">
                        {ctrl.val}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {activeTool === 'ratio' && (
                <div className="flex items-center justify-center gap-3">
                  {(
                    [
                      { id: 'portrait', label: '4:5 Portrait', icon: RectangleVertical },
                      { id: 'square', label: '1:1 Square', icon: Square },
                      { id: 'full', label: 'Full', icon: Maximize2 },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = aspectRatio === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAspectRatio(opt.id)}
                        className={`flex-1 py-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 ${
                          active
                            ? 'bg-white text-black border-white'
                            : 'bg-zinc-900 text-zinc-300 border-zinc-800'
                        }`}
                      >
                        <Icon size={16} />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Bottom Toolbar: Audio | Text | Overlay | Filter | Edit | Ratio */}
          <div className="bg-black border-t border-zinc-900 px-2 pt-2.5 pb-[max(env(safe-area-inset-bottom),12px)] grid grid-cols-6 gap-1 shrink-0">
            {[
              {
                id: 'audio',
                label: 'Audio',
                icon: Music,
                active: Boolean(selectedMusic),
                onClick: () => setShowAudioSheet(true),
              },
              {
                id: 'text',
                label: 'Text',
                icon: Type,
                active: activeTool === 'text',
                onClick: () => setActiveTool(activeTool === 'text' ? 'none' : 'text'),
              },
              {
                id: 'overlay',
                label: 'Overlay',
                icon: Layers,
                active: activeTool === 'overlay',
                onClick: () => setActiveTool(activeTool === 'overlay' ? 'none' : 'overlay'),
              },
              {
                id: 'filter',
                label: 'Filter',
                icon: Sparkles,
                active: activeTool === 'filter',
                onClick: () => setActiveTool(activeTool === 'filter' ? 'none' : 'filter'),
              },
              {
                id: 'edit',
                label: 'Edit',
                icon: SlidersHorizontal,
                active: activeTool === 'edit',
                onClick: () => setActiveTool(activeTool === 'edit' ? 'none' : 'edit'),
              },
              {
                id: 'ratio',
                label: 'Ratio',
                icon: Maximize2,
                active: activeTool === 'ratio',
                onClick: () => setActiveTool(activeTool === 'ratio' ? 'none' : 'ratio'),
              },
            ].map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={tool.onClick}
                  className={`py-1.5 rounded-xl flex flex-col items-center gap-1 transition-colors ${
                    tool.active ? 'text-[#0095f6]' : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  <Icon size={20} />
                  <span className="text-[10px] font-medium">{tool.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================
          STEP 3: TWO-STEP "NEW POST" & "MORE OPTIONS" FLOW
          ========================================= */}
      {step === 'share' && activeItem && (
        <PostShareFlow
          mediaUrl={activeItem.url}
          mediaType={activeItem.type}
          mediaCount={selectedItems.length}
          currentUser={currentUser}
          users={users}
          initialCaption={caption}
          initialLocationName={locationName}
          initialAudience={audience}
          initialFilterId={selectedFilterId}
          filters={FILTERS}
          combinedFilterCss={combinedFilterCss}
          cropTransform={currentCropTransform}
          selectedMusic={selectedMusic}
          isAudioMuted={isAudioMuted}
          onToggleMute={() => setIsAudioMuted((m) => !m)}
          onOpenAudioPicker={() => setShowAudioSheet(true)}
          onRemoveMusic={() => {
            stopAudioPreview();
            setSelectedMusic(null);
          }}
          onSelectFilter={(fid) => setSelectedFilterId(fid)}
          onBack={() => setStep('edit')}
          onSaveDraft={(nextCaption, nextLoc, nextAudience) => {
            setCaption(nextCaption);
            setLocationName(nextLoc);
            setAudience(nextAudience);
            handleSaveDraft();
          }}
          onShowToast={showToast}
          onPublish={(payload: PostSharePayload) => {
            stopAudioPreview();
            const images = selectedItems.map((item) => item.url);
            const nowMs = Date.now();
            const createdAtIso = new Date(nowMs).toISOString();
            const firstVideoItem = selectedItems.find((item) => item.type === 'video');
            const firstImageItem = selectedItems.find((item) => item.type === 'image');
            const resolvedPoster = firstVideoItem?.posterUrl || firstImageItem?.url;
            const newPost: Post = {
              id: `post_${nowMs}`,
              userId: currentUser.id,
              username: currentUser.username,
              userAvatar: currentUser.avatar,
              verified: Boolean(currentUser.verified),
              location: payload.location,
              images,
              mediaType: firstVideoItem ? 'video' : 'image',
              isReel: Boolean(firstVideoItem),
              videoUrl: firstVideoItem?.url,
              posterUrl: isLikelyImageUrl(resolvedPoster) ? resolvedPoster : undefined,
              caption: payload.caption,
              likesCount: 0,
              isLiked: false,
              isSaved: false,
              commentsCount: 0,
              createdAt: createdAtIso,
              timestamp: payload.scheduledAt ? 'Scheduled' : createdAtIso,
              comments: [],
              musicTrackId: selectedMusic?.trackId,
              musicTrack: selectedMusic
                ? `${selectedMusic.title} - ${selectedMusic.artist}`
                : undefined,
              musicArtist: selectedMusic?.artist,
              musicPreviewUrl: selectedMusic?.previewUrl,
              musicCoverUrl: selectedMusic?.artworkUrl || selectedMusic?.coverUrl,
              aspectRatio: currentCropTransform.aspectRatio,
              cropTransform: currentCropTransform,
              altText: payload.altText,
              audience: payload.audience,
              filterStyle: payload.filterStyle,
              drawingDataUrl: payload.drawingDataUrl,
              poll: payload.poll,
              prompt: payload.prompt,
              taggedPeople: payload.taggedPeople,
              mentions: payload.mentions,
              linkUrl: payload.linkUrl,
              linkLabel: payload.linkLabel,
              aiLabel: payload.aiLabel,
              postOnlyToProfile: payload.postOnlyToProfile,
              alsoShareOn: payload.alsoShareOn.length ? payload.alsoShareOn : undefined,
              reminder: payload.reminder,
              boostPost: payload.boostPost,
              boostGoal: payload.boostGoal,
              productDetails: payload.productDetails,
              scheduledAt: payload.scheduledAt,
              commentsDisabled: payload.commentsDisabled,
              hideLikeCount: payload.hideLikeCount,
              hideShareCount: payload.hideShareCount,
            };

            onAddPost(newPost);

            // Real internal cross-post to Story when selected
            if (payload.alsoShareOn.includes('story')) {
              const crossStory: TodayVibeStory = {
                id: `story_cross_${Date.now()}`,
                userId: currentUser.id,
                username: currentUser.username,
                userAvatar: currentUser.avatar,
                verified: Boolean(currentUser.verified),
                mediaUrl: activeItem.url,
                mediaType: activeItem.type,
                statusText: payload.caption || undefined,
                musicTrackId: selectedMusic?.trackId,
                musicTrack: selectedMusic
                  ? `${selectedMusic.title} • ${selectedMusic.artist}`
                  : undefined,
                musicArtist: selectedMusic?.artist,
                musicPreviewUrl: selectedMusic?.previewUrl,
                musicCoverUrl: selectedMusic?.artworkUrl || selectedMusic?.coverUrl,
                aiLabel: payload.aiLabel,
                drawingDataUrl: payload.drawingDataUrl,
                createdAt: new Date().toISOString(),
                viewed: false,
                likesCount: 0,
                isLiked: false,
                audience: payload.audience === 'close_friends' ? 'close_friends' : 'everyone',
              };
              onAddStory(crossStory);
            }

            // Real internal cross-post to Reels feed when selected on a video
            if (payload.alsoShareOn.includes('reels_feed') && activeItem.type === 'video') {
              const safePoster =
                isLikelyImageUrl(activeItem.posterUrl)
                  ? activeItem.posterUrl
                  : isLikelyImageUrl(firstImageItem?.url)
                    ? firstImageItem.url
                    : '';
              const crossReel: Reel = {
                id: `reel_cross_${Date.now()}`,
                sourcePostId: newPost.id,
                userId: currentUser.id,
                username: currentUser.username,
                userAvatar: currentUser.avatar,
                verified: Boolean(currentUser.verified),
                videoUrl: activeItem.url,
                posterUrl: safePoster,
                caption: payload.caption,
                likesCount: 0,
                isLiked: false,
                commentsCount: 0,
                sharesCount: 0,
                viewsCount: 0,
                isSaved: false,
                musicTrackId: selectedMusic?.trackId,
                musicTrack: selectedMusic?.title || 'Original Audio',
                musicArtist: selectedMusic?.artist || currentUser.name,
                musicPreviewUrl: selectedMusic?.previewUrl,
                musicCoverUrl: selectedMusic?.artworkUrl || selectedMusic?.coverUrl,
                location: payload.location,
                mediaType: 'video',
                isReel: true,
                comments: [],
                cropTransform: currentCropTransform,
              };
              onAddReel(crossReel);
            }

            try {
              confetti({
                particleCount: 45,
                spread: 65,
                origin: { y: 0.6 },
                colors: ['#0095f6', '#ec4899', '#8b5cf6'],
              });
            } catch {
              // ignore
            }

            onClose();
          }}
        />
      )}

      {/* Drafts Sheet */}
      {showDraftsSheet && (
        <div
          className="fixed inset-0 z-[65] bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setShowDraftsSheet(false)}
        >
          <div
            className="w-full max-h-[65dvh] bg-[#121212] border-t border-zinc-800 rounded-t-3xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between shrink-0">
              <span className="text-sm font-bold text-white">Drafts</span>
              <button
                type="button"
                onClick={() => setShowDraftsSheet(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto no-scrollbar p-4">
              {drafts.length === 0 ? (
                <p className="py-12 text-center text-xs text-zinc-500">
                  No saved post drafts yet.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {drafts.map((d) => (
                    <div
                      key={d.id}
                      onClick={() => handleRestoreDraft(d)}
                      className="relative aspect-square rounded-xl overflow-hidden bg-zinc-900 cursor-pointer"
                    >
                      <img
                        src={d.images[0]}
                        alt="Draft"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] text-white">
                        {d.updatedAt}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteDraft(d.id);
                        }}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 flex items-center justify-center text-rose-400"
                        aria-label="Delete draft"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Instagram-Style Audio Sheet (For you / Trending / Saved / Original audio) */}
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

      {/* Full 9-Category iTunes Music Catalog Modal */}
      {showFullMusicModal && (
        <StoryMusicPickerModal
          title="Add music to Post"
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
    </div>
  );
};
