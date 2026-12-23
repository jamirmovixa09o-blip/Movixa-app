import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Settings,
  LayoutGrid,
  Sparkles,
  Music,
  Grid2x2,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  Camera,
  Type,
  Smile,
  Wand2,
  Bot,
  Palette,
  AtSign,
  PenTool,
  Download,
  MoreHorizontal,
  Check,
  Undo2,
  Trash2,
  Volume2,
  VolumeX,
  Upload,
  Play,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  Star,
  ChevronRight,
} from 'lucide-react';
import { TodayVibeStory, User } from '../types';
import {
  StoryMusicPickerModal,
  StoryMusicTrack,
} from './StoryMusicPickerModal';
import {
  ComposerCameraView,
  ComposerMode,
  CapturedMedia,
} from './ComposerCameraView';
import { useBackHandler } from '../utils/backNavigation';
import { audioFocusManager } from '../utils/audioFocusManager';
import confetti from 'canvas-confetti';

interface StoryCreationFlowProps {
  currentUser: User;
  users: User[];
  onClose: () => void;
  onPublishStory: (story: TodayVibeStory) => void;
  onSwitchMode?: (mode: ComposerMode) => void;
}

interface GalleryItem {
  id: string;
  url: string;
  type: 'image' | 'video';
  duration?: string;
  favorite?: boolean;
  label: string;
}

const DEFAULT_GALLERY: GalleryItem[] = [
  {
    id: 'g1',
    url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    favorite: true,
    label: 'Sunset beach',
  },
  {
    id: 'g2',
    url: 'https://assets.mixkit.co/videos/preview/mixkit-waves-coming-to-the-beach-5016-large.mp4',
    type: 'video',
    duration: '0:15',
    favorite: true,
    label: 'Ocean wave clip',
  },
  {
    id: 'g3',
    url: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    favorite: true,
    label: 'City neon night',
  },
  {
    id: 'g4',
    url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    label: 'Morning coffee',
  },
  {
    id: 'g5',
    url: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    label: 'City skyline',
  },
  {
    id: 'g6',
    url: 'https://assets.mixkit.co/videos/preview/mixkit-coffee-maker-pouring-espresso-in-a-cup-42861-large.mp4',
    type: 'video',
    duration: '0:12',
    label: 'Espresso pour',
  },
  {
    id: 'g7',
    url: 'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    label: 'Coastal view',
  },
  {
    id: 'g8',
    url: 'https://images.unsplash.com/photo-1520045892732-304bc3ac5d8e?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    label: 'Street style',
  },
  {
    id: 'g9',
    url: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    favorite: true,
    label: 'Golden sunlight',
  },
  {
    id: 'g10',
    url: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    label: 'Open road',
  },
  {
    id: 'g11',
    url: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1080&q=85',
    type: 'image',
    label: 'Night lights',
  },
];

const STORY_TEMPLATES = [
  {
    id: 'tpl_sunset',
    title: 'Golden Mood',
    bg: 'linear-gradient(135deg, #f97316, #ec4899, #7c3aed)',
    caption: 'Today’s vibe ✨',
  },
  {
    id: 'tpl_midnight',
    title: 'Midnight',
    bg: 'linear-gradient(135deg, #09090b, #1e1b4b, #312e81)',
    caption: 'Late night thoughts 🌙',
  },
  {
    id: 'tpl_ocean',
    title: 'Ocean Breeze',
    bg: 'linear-gradient(135deg, #0ea5e9, #06b6d4, #14b8a6)',
    caption: 'Good energy only 🌊',
  },
  {
    id: 'tpl_rose',
    title: 'Soft Glow',
    bg: 'linear-gradient(135deg, #be185d, #db2777, #f472b6)',
    caption: 'Ask me anything 💬',
  },
];

const BACKGROUNDS = [
  { id: 'black', label: 'Noir', value: '#000000' },
  {
    id: 'sunset',
    label: 'Sunset',
    value: 'linear-gradient(160deg, #f97316, #ec4899, #7c3aed)',
  },
  {
    id: 'ocean',
    label: 'Ocean',
    value: 'linear-gradient(160deg, #0284c7, #0d9488, #0f172a)',
  },
  {
    id: 'rose',
    label: 'Rose',
    value: 'linear-gradient(160deg, #881337, #e11d48, #fb7185)',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    value: 'linear-gradient(160deg, #064e3b, #059669, #34d399)',
  },
  {
    id: 'indigo',
    label: 'Aurora',
    value: 'linear-gradient(160deg, #1e1b4b, #4f46e5, #c084fc)',
  },
];

const EFFECTS = [
  { id: 'normal', label: 'Normal', className: '' },
  { id: 'vivid', label: 'Vivid', className: 'saturate-150 contrast-115' },
  { id: 'warm', label: 'Warm', className: 'sepia-[.25] saturate-125 brightness-105' },
  { id: 'cool', label: 'Cool', className: 'hue-rotate-[15deg] contrast-110 brightness-105' },
  { id: 'noir', label: 'Noir', className: 'grayscale contrast-125' },
  { id: 'dreamy', label: 'Dreamy', className: 'brightness-110 contrast-95 saturate-125' },
  { id: 'vintage', label: 'Vintage', className: 'sepia-[.45] contrast-105 brightness-95' },
  { id: 'golden', label: 'Golden', className: 'contrast-110 saturate-150 hue-rotate-[-8deg]' },
];

const RESTYLE_MODES: Array<'none' | 'frame' | 'polaroid' | 'neon' | 'cinema'> = [
  'none',
  'frame',
  'polaroid',
  'neon',
  'cinema',
];

const TEXT_COLORS = ['#ffffff', '#000000', '#f472b6', '#facc15', '#38bdf8', '#4ade80', '#c084fc'];
const DRAW_COLORS = ['#ffffff', '#ec4899', '#facc15', '#38bdf8', '#4ade80', '#ef4444', '#a855f7'];
const STICKER_LIST = [
  '✨',
  '🔥',
  '❤️',
  '😍',
  '🎉',
  '🌊',
  '🌙',
  '☕',
  '🎧',
  '📍',
  'MOVIXA',
  'NEW POST',
  'VIBES ONLY',
  'MOOD',
  'LIVE',
];

export const StoryCreationFlow: React.FC<StoryCreationFlowProps> = ({
  currentUser,
  users,
  onClose,
  onPublishStory,
  onSwitchMode,
}) => {
  const [step, setStep] = useState<'gallery' | 'editor' | 'camera'>('gallery');

  // Gallery states
  const [gallery, setGallery] = useState<GalleryItem[]>(DEFAULT_GALLERY);
  const [albumFilter, setAlbumFilter] = useState<'Recents' | 'Photos' | 'Videos' | 'Favorites'>('Recents');
  const [showAlbumDropdown, setShowAlbumDropdown] = useState(false);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [showTemplatesSheet, setShowTemplatesSheet] = useState(false);

  // Story settings toggles
  const [allowReplies, setAllowReplies] = useState<'everyone' | 'followers' | 'off'>('everyone');
  const [saveToArchive, setSaveToArchive] = useState(true);
  const [allowSharing, setAllowSharing] = useState(true);

  // Selected media for editor
  const [activeMediaUrl, setActiveMediaUrl] = useState<string>(DEFAULT_GALLERY[0].url);
  const [activeMediaType, setActiveMediaType] = useState<'image' | 'video'>('image');
  const [collageUrls, setCollageUrls] = useState<string[]>([]);

  // Editor toolbar & overlay states
  const [toolbarExpanded, setToolbarExpanded] = useState(false);
  const [caption, setCaption] = useState('');
  const [selectedEffect, setSelectedEffect] = useState(EFFECTS[0]);
  const [selectedBg, setSelectedBg] = useState(BACKGROUNDS[0].value);
  const [restyleMode, setRestyleMode] = useState<'none' | 'frame' | 'polaroid' | 'neon' | 'cinema'>('none');
  const [aiLabel, setAiLabel] = useState(false);
  const [mediaFit, setMediaFit] = useState<'cover' | 'contain'>('cover');

  // Audio state
  const [showSuggestedAudioPill, setShowSuggestedAudioPill] = useState(true);
  const [selectedMusic, setSelectedMusic] = useState<StoryMusicTrack | null>(null);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const editorAudioRef = useRef<HTMLAudioElement | null>(null);

  // Overlays
  const [textOverlays, setTextOverlays] = useState<
    { id: string; text: string; color: string; bg?: string; font: string }[]
  >([]);
  const [stickers, setStickers] = useState<{ id: string; content: string }[]>([]);
  const [mentions, setMentions] = useState<string[]>([]);
  const [drawingDataUrl, setDrawingDataUrl] = useState<string | undefined>(undefined);

  // Tool panels
  const [activeTool, setActiveTool] = useState<
    null | 'text' | 'stickers' | 'music' | 'background' | 'effects' | 'mention' | 'draw' | 'more'
  >(null);

  // Text tool draft
  const [draftText, setDraftText] = useState('');
  const [draftTextColor, setDraftTextColor] = useState('#ffffff');
  const [draftTextBg, setDraftTextBg] = useState(false);
  const [draftTextFont, setDraftTextFont] = useState<'font-sans' | 'font-instagram' | 'font-mono'>('font-sans');

  // Mention search
  const [mentionQuery, setMentionQuery] = useState('');

  // Draw tool
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawColor, setDrawColor] = useState('#ffffff');
  const [brushSize, setBrushSize] = useState(4);
  const [drawHistory, setDrawHistory] = useState<string[]>([]);

  // Feedback toast
  const [toast, setToast] = useState<string | null>(null);

  // Camera & file upload refs
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  // Back stack: sheets/dropdown/tool panel -> editor returns to gallery -> App closes flow
  useBackHandler(showTemplatesSheet, () => setShowTemplatesSheet(false), 30);
  useBackHandler(showSettingsSheet, () => setShowSettingsSheet(false), 30);
  useBackHandler(showAlbumDropdown, () => setShowAlbumDropdown(false), 30);
  useBackHandler(activeTool !== null, () => setActiveTool(null), 30);
  useBackHandler(step === 'editor' || step === 'camera', () => {
    if (editorAudioRef.current) {
      editorAudioRef.current.pause();
    }
    setStep('gallery');
  }, 25);

  // Sync real audio playback in Editor when a track is selected
  useEffect(() => {
    const stopEditorAudio = () => {
      if (editorAudioRef.current) {
        editorAudioRef.current.pause();
      }
    };

    if (step !== 'editor' || !selectedMusic || isAudioMuted || activeTool === 'music') {
      stopEditorAudio();
      audioFocusManager.releaseFocus('story_creator_audio');
      return;
    }

    audioFocusManager.requestFocus('story', 'story_creator_audio', stopEditorAudio);

    if (!editorAudioRef.current) {
      editorAudioRef.current = new Audio();
      editorAudioRef.current.loop = true;
    }

    if (editorAudioRef.current.src !== selectedMusic.previewUrl) {
      editorAudioRef.current.src = selectedMusic.previewUrl;
    }

    editorAudioRef.current.play().catch(() => {});

    return () => {
      stopEditorAudio();
    };
  }, [step, selectedMusic, isAudioMuted, activeTool]);

  useEffect(() => {
    const unregister = audioFocusManager.register('story', 'story_creator_audio', () => {
      editorAudioRef.current?.pause();
    });
    return () => {
      unregister();
      if (editorAudioRef.current) {
        editorAudioRef.current.pause();
        editorAudioRef.current.src = '';
        editorAudioRef.current = null;
      }
    };
  }, []);

  const filteredGallery = gallery.filter((item) => {
    if (albumFilter === 'Photos') return item.type === 'image';
    if (albumFilter === 'Videos') return item.type === 'video';
    if (albumFilter === 'Favorites') return Boolean(item.favorite);
    return true;
  });

  const openEditorWithMedia = (
    item: GalleryItem,
    initialTool: typeof activeTool = null
  ) => {
    setCollageUrls([]);
    setActiveMediaUrl(item.url);
    setActiveMediaType(item.type);
    setShowSuggestedAudioPill(true);
    setActiveTool(initialTool);
    setStep('editor');
  };

  const handleGalleryItemClick = (item: GalleryItem) => {
    if (isSelectMode) {
      setSelectedIds((prev) => {
        if (prev.includes(item.id)) {
          return prev.filter((id) => id !== item.id);
        }
        if (prev.length >= 4) {
          showToast('Up to 4 items for collage');
          return prev;
        }
        return [...prev, item.id];
      });
      return;
    }
    openEditorWithMedia(item);
  };

  const handleStartCollage = () => {
    const chosen = gallery.filter(
      (g) => selectedIds.includes(g.id) && g.type === 'image'
    );
    if (chosen.length < 2) {
      showToast('Select at least 2 photos for a collage');
      return;
    }
    setCollageUrls(chosen.map((c) => c.url));
    setActiveMediaUrl(chosen[0].url);
    setActiveMediaType('image');
    setIsSelectMode(false);
    setSelectedIds([]);
    setStep('editor');
  };

  const handleDeviceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const url = URL.createObjectURL(file);
    const newItem: GalleryItem = {
      id: `upload_${Date.now()}`,
      url,
      type: isVideo ? 'video' : 'image',
      duration: isVideo ? '0:15' : undefined,
      label: file.name,
    };
    setGallery((prev) => [newItem, ...prev]);
    openEditorWithMedia(newItem);
    e.target.value = '';
  };

  const handleApplyTemplate = (tpl: (typeof STORY_TEMPLATES)[number]) => {
    setCollageUrls([]);
    setActiveMediaUrl('');
    setActiveMediaType('image');
    setSelectedBg(tpl.bg);
    setCaption(tpl.caption);
    setShowTemplatesSheet(false);
    setStep('editor');
  };

  // Freehand Drawing handlers
  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool !== 'draw') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    setDrawHistory((prev) => [...prev, canvas.toDataURL('image/png')]);
    const { x, y } = getCanvasCoords(e);
    ctx.strokeStyle = drawColor;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const moveStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || activeTool !== 'draw') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { x, y } = getCanvasCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endStroke = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    if (canvasRef.current) {
      setDrawingDataUrl(canvasRef.current.toDataURL('image/png'));
    }
  };

  const handleUndoDraw = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || drawHistory.length === 0) return;
    const last = drawHistory[drawHistory.length - 1];
    setDrawHistory((prev) => prev.slice(0, -1));
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      setDrawingDataUrl(canvas.toDataURL('image/png'));
    };
    img.src = last;
  };

  const handleClearDraw = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setDrawHistory([]);
    setDrawingDataUrl(undefined);
  };

  const handleAddTextOverlay = () => {
    const trimmed = draftText.trim();
    if (!trimmed) {
      setActiveTool(null);
      return;
    }
    setTextOverlays((prev) => [
      ...prev,
      {
        id: `txt_${Date.now()}`,
        text: trimmed,
        color: draftTextColor,
        bg: draftTextBg ? 'rgba(0,0,0,0.72)' : undefined,
        font: draftTextFont,
      },
    ]);
    setDraftText('');
    setActiveTool(null);
  };

  const handleCycleRestyle = () => {
    const currentIdx = RESTYLE_MODES.indexOf(restyleMode);
    const next = RESTYLE_MODES[(currentIdx + 1) % RESTYLE_MODES.length];
    setRestyleMode(next);
    const labels: Record<typeof next, string> = {
      none: 'Restyle: Full bleed',
      frame: 'Restyle: Modern frame',
      polaroid: 'Restyle: Polaroid',
      neon: 'Restyle: Neon glow',
      cinema: 'Restyle: Cinema bars',
    };
    showToast(labels[next]);
  };

  const handleSaveToDevice = async () => {
    try {
      const link = document.createElement('a');
      if (drawingDataUrl && !activeMediaUrl) {
        link.href = drawingDataUrl;
        link.download = `movixa-story-${Date.now()}.png`;
      } else if (activeMediaUrl) {
        link.href = activeMediaUrl;
        link.download = `movixa-story-${Date.now()}.${
          activeMediaType === 'video' ? 'mp4' : 'jpg'
        }`;
      } else {
        showToast('Saved story snapshot');
        return;
      }
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('Story saved to device');
    } catch {
      showToast('Could not download media');
    }
  };

  const handleResetEdits = () => {
    setSelectedEffect(EFFECTS[0]);
    setSelectedBg(BACKGROUNDS[0].value);
    setRestyleMode('none');
    setAiLabel(false);
    setTextOverlays([]);
    setStickers([]);
    setMentions([]);
    setCaption('');
    handleClearDraw();
    setActiveTool(null);
    showToast('Edits cleared');
  };

  const handlePublishStory = (audience: 'everyone' | 'close_friends' = 'everyone') => {
    const newStory: TodayVibeStory = {
      id: `story_${Date.now()}`,
      userId: currentUser.id,
      username: currentUser.username,
      userAvatar: currentUser.avatar,
      verified: currentUser.verified,
      mediaUrl:
        activeMediaUrl ||
        collageUrls[0] ||
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1080&q=85',
      mediaType: activeMediaType,
      statusText: caption.trim() || undefined,
      statusMood:
        audience === 'close_friends'
          ? 'Close friends'
          : selectedMusic
          ? `🎵 ${selectedMusic.title}`
          : 'Story',
      musicTrackId: selectedMusic?.trackId,
      musicTrack: selectedMusic
        ? `${selectedMusic.title} • ${selectedMusic.artist}`
        : undefined,
      musicArtist: selectedMusic?.artist,
      musicPreviewUrl: selectedMusic?.previewUrl,
      musicCoverUrl: selectedMusic?.artworkUrl || selectedMusic?.coverUrl,
      filter: selectedEffect.className || undefined,
      background: selectedBg,
      restyle: restyleMode,
      aiLabel,
      textOverlays: textOverlays.length ? textOverlays : undefined,
      stickers: stickers.length ? stickers : undefined,
      mentions: mentions.length ? mentions : undefined,
      drawingDataUrl,
      createdAt: new Date().toISOString(),
      viewed: false,
      likesCount: 0,
      isLiked: false,
      audience,
    };

    if (editorAudioRef.current) {
      editorAudioRef.current.pause();
    }

    try {
      confetti({
        particleCount: 55,
        spread: 65,
        origin: { y: 0.7 },
        colors: ['#ec4899', '#a855f7', '#eab308'],
      });
    } catch {
      // ignore
    }

    onPublishStory(newStory);
    onClose();
  };

  const filteredMentionUsers = users.filter((u) => {
    const q = mentionQuery.trim().replace(/^@+/, '').toLowerCase();
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) || u.name.toLowerCase().includes(q)
    );
  });

  // Toolbar item definitions (top 6 always visible, remaining 5 revealed via chevron)
  const toolbarItems = [
    {
      id: 'text',
      label: 'Text',
      icon: <Type size={19} strokeWidth={2.4} />,
      onClick: () => setActiveTool(activeTool === 'text' ? null : 'text'),
      active: activeTool === 'text',
    },
    {
      id: 'stickers',
      label: 'Stickers',
      icon: <Smile size={19} />,
      onClick: () => setActiveTool(activeTool === 'stickers' ? null : 'stickers'),
      active: activeTool === 'stickers',
    },
    {
      id: 'music',
      label: 'Music',
      icon: <Music size={19} />,
      onClick: () => setActiveTool('music'),
      active: Boolean(selectedMusic),
    },
    {
      id: 'restyle',
      label: 'Restyle',
      icon: <Wand2 size={19} />,
      onClick: handleCycleRestyle,
      active: restyleMode !== 'none',
    },
    {
      id: 'ai',
      label: 'Label AI',
      icon: <Bot size={19} />,
      onClick: () => {
        setAiLabel((prev) => !prev);
        showToast(!aiLabel ? 'AI label added' : 'AI label removed');
      },
      active: aiLabel,
    },
    {
      id: 'background',
      label: 'Background',
      icon: <Palette size={19} />,
      onClick: () => setActiveTool(activeTool === 'background' ? null : 'background'),
      active: activeTool === 'background',
    },
    {
      id: 'effects',
      label: 'Effects',
      icon: <Sparkles size={19} />,
      onClick: () => setActiveTool(activeTool === 'effects' ? null : 'effects'),
      active: activeTool === 'effects' || selectedEffect.id !== 'normal',
    },
    {
      id: 'mention',
      label: 'Mention',
      icon: <AtSign size={19} />,
      onClick: () => setActiveTool(activeTool === 'mention' ? null : 'mention'),
      active: activeTool === 'mention' || mentions.length > 0,
    },
    {
      id: 'draw',
      label: 'Draw',
      icon: <PenTool size={19} />,
      onClick: () => setActiveTool(activeTool === 'draw' ? null : 'draw'),
      active: activeTool === 'draw' || Boolean(drawingDataUrl),
    },
    {
      id: 'save',
      label: 'Save',
      icon: <Download size={19} />,
      onClick: handleSaveToDevice,
      active: false,
    },
    {
      id: 'more',
      label: 'More',
      icon: <MoreHorizontal size={19} />,
      onClick: () => setActiveTool(activeTool === 'more' ? null : 'more'),
      active: activeTool === 'more',
    },
  ];

  const visibleTools = toolbarExpanded ? toolbarItems : toolbarItems.slice(0, 6);

  const handleCameraCapture = (media: CapturedMedia) => {
    const item: GalleryItem = {
      id: `cam_${Date.now()}`,
      url: media.url,
      type: media.type,
      duration: media.duration,
      label: media.type === 'video' ? 'Captured video' : 'Captured photo',
    };
    setGallery((prev) => [item, ...prev]);
    openEditorWithMedia(item);
  };

  if (step === 'camera') {
    return (
      <ComposerCameraView
        mode="story"
        onModeChange={(m) => {
          if (m === 'story') setStep('camera');
          else if (m === 'instant') setStep('camera');
          else if (onSwitchMode) onSwitchMode(m);
        }}
        galleryPreviewUrl={gallery[0]?.url}
        onOpenGallery={() => setStep('gallery')}
        onCapture={handleCameraCapture}
        onClose={onClose}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-full bg-black flex flex-col overflow-hidden">
      <div className="w-full h-full bg-black flex flex-col overflow-hidden relative">
        {/* Hidden real file input for Camera / Gallery device upload */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          onChange={handleDeviceUpload}
          className="hidden"
        />

        {/* =========================================
            SCREEN 1: "ADD TO STORY" GALLERY SCREEN
            ========================================= */}
        {step === 'gallery' && (
          <div className="flex-1 flex flex-col min-h-0 bg-black select-none">
            {/* Top Bar */}
            <div className="px-4 pt-4 pb-3 flex items-center justify-between border-b border-zinc-900 shrink-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Add to story"
                className="p-1.5 text-white hover:bg-zinc-900 rounded-full transition-colors"
              >
                <X size={24} />
              </button>
              <h2 className="text-base font-bold text-white tracking-tight">
                Add to story
              </h2>
              <button
                type="button"
                onClick={() => setShowSettingsSheet(true)}
                aria-label="Story settings"
                className="p-1.5 text-white hover:bg-zinc-900 rounded-full transition-colors"
              >
                <Settings size={22} />
              </button>
            </div>

            {/* Quick Action Cards Row */}
            <div className="px-3 py-3 grid grid-cols-4 gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowTemplatesSheet(true)}
                className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-2xl py-3 flex flex-col items-center gap-1.5 transition-all active:scale-95"
              >
                <LayoutGrid size={20} className="text-white" />
                <span className="text-[11px] font-medium text-zinc-200">
                  Templates
                </span>
              </button>

              <button
                type="button"
                onClick={() => openEditorWithMedia(gallery[0], 'effects')}
                className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-2xl py-3 flex flex-col items-center gap-1.5 transition-all active:scale-95"
              >
                <Sparkles size={20} className="text-white" />
                <span className="text-[11px] font-medium text-zinc-200">
                  Effects
                </span>
              </button>

              <button
                type="button"
                onClick={() => openEditorWithMedia(gallery[0], 'music')}
                className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-2xl py-3 flex flex-col items-center gap-1.5 transition-all active:scale-95"
              >
                <Music size={20} className="text-white" />
                <span className="text-[11px] font-medium text-zinc-200">
                  Music
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsSelectMode(true);
                  setSelectedIds([]);
                  showToast('Pick 2–4 photos for a collage');
                }}
                className={`border rounded-2xl py-3 flex flex-col items-center gap-1.5 transition-all active:scale-95 ${
                  isSelectMode
                    ? 'bg-pink-500/20 border-pink-500 text-pink-300'
                    : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-white'
                }`}
              >
                <Grid2x2 size={20} />
                <span className="text-[11px] font-medium">Collage</span>
              </button>
            </div>

            {/* Media Picker Header: Recents Dropdown + Select Button */}
            <div className="px-4 py-2 flex items-center justify-between relative shrink-0">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowAlbumDropdown((prev) => !prev)}
                  className="flex items-center gap-1 text-sm font-bold text-white hover:opacity-80"
                >
                  <span>{albumFilter}</span>
                  <ChevronDown size={16} />
                </button>

                {showAlbumDropdown && (
                  <div className="absolute left-0 top-full mt-1.5 w-36 bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden shadow-xl z-20">
                    {(['Recents', 'Photos', 'Videos', 'Favorites'] as const).map(
                      (album) => (
                        <button
                          key={album}
                          type="button"
                          onClick={() => {
                            setAlbumFilter(album);
                            setShowAlbumDropdown(false);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-zinc-800 ${
                            albumFilter === album
                              ? 'text-pink-400 font-semibold'
                              : 'text-zinc-200'
                          }`}
                        >
                          <span>{album}</span>
                          {albumFilter === album && <Check size={13} />}
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsSelectMode((prev) => !prev);
                  setSelectedIds([]);
                }}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                  isSelectMode
                    ? 'bg-white text-black border-white'
                    : 'bg-zinc-900 text-white border-zinc-700 hover:bg-zinc-800'
                }`}
              >
                {isSelectMode ? 'Cancel' : 'Select'}
              </button>
            </div>

            {/* 3-Column Media Grid (Tile 1 = Camera) */}
            <div className="flex-1 overflow-y-auto no-scrollbar pb-20">
              <div className="grid grid-cols-3 gap-0.5">
                {/* Camera Tile */}
                <button
                  type="button"
                  onClick={() => setStep('camera')}
                  className="aspect-[3/4] bg-zinc-900 hover:bg-zinc-800 flex flex-col items-center justify-center gap-2 text-white transition-colors"
                >
                  <div className="w-11 h-11 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center">
                    <Camera size={22} />
                  </div>
                  <span className="text-[11px] font-medium text-zinc-300">
                    Camera
                  </span>
                </button>

                {/* User Photos & Videos */}
                {filteredGallery.map((item) => {
                  const selectedIdx = selectedIds.indexOf(item.id);
                  const isSelected = selectedIdx !== -1;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleGalleryItemClick(item)}
                      className="aspect-[3/4] bg-zinc-950 relative overflow-hidden group"
                    >
                      {item.type === 'video' ? (
                        <video
                          src={item.url}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          src={item.url}
                          alt={item.label}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      )}

                      {item.type === 'video' && (
                        <div className="absolute bottom-1.5 right-1.5 bg-black/70 backdrop-blur-sm text-white text-[10px] font-semibold px-1.5 py-0.5 rounded flex items-center gap-0.5">
                          <Play size={9} className="fill-white" />
                          <span>{item.duration || '0:15'}</span>
                        </div>
                      )}

                      {isSelectMode && (
                        <div
                          className={`absolute top-2 right-2 w-6 h-6 rounded-full border-2 flex items-center justify-center text-[11px] font-bold transition-all ${
                            isSelected
                              ? 'bg-pink-500 border-white text-white'
                              : 'bg-black/40 border-white/80 text-transparent'
                          }`}
                        >
                          {isSelected ? selectedIdx + 1 : ''}
                        </div>
                      )}

                      {isSelected && (
                        <div className="absolute inset-0 bg-pink-500/20 pointer-events-none" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Floating Collage Continue Button */}
            {isSelectMode && selectedIds.length >= 2 && (
              <div className="absolute bottom-14 left-4 right-4 z-20">
                <button
                  type="button"
                  onClick={handleStartCollage}
                  className="w-full py-3 bg-gradient-to-r from-pink-500 via-rose-500 to-purple-600 text-white text-sm font-bold rounded-full shadow-xl active:scale-98"
                >
                  Create Collage ({selectedIds.length})
                </button>
              </div>
            )}

            {/* Bottom Mode Switcher */}
            <div className="bg-black border-t border-zinc-900 px-4 pt-2.5 pb-[max(env(safe-area-inset-bottom),12px)] flex items-center justify-center gap-6 shrink-0">
              {(['post', 'story', 'instant', 'reel'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    if (m === 'story') return;
                    if (m === 'instant') {
                      setStep('camera');
                      return;
                    }
                    if (onSwitchMode) onSwitchMode(m);
                  }}
                  className={`text-[12px] tracking-[0.08em] uppercase transition-colors ${
                    m === 'story'
                      ? 'text-white font-bold'
                      : 'text-zinc-500 font-medium hover:text-zinc-300'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {/* Templates Sheet */}
            {showTemplatesSheet && (
              <div
                className="fixed inset-0 z-60 bg-black/75 backdrop-blur-sm flex items-end justify-center"
                onClick={() => setShowTemplatesSheet(false)}
              >
                <div
                  className="w-full bg-zinc-950 border-t border-zinc-800 rounded-t-3xl p-4 space-y-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">Templates</h3>
                    <button
                      type="button"
                      onClick={() => setShowTemplatesSheet(false)}
                      className="p-1 text-zinc-400 hover:text-white"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {STORY_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleApplyTemplate(tpl)}
                        style={{ background: tpl.bg }}
                        className="h-32 rounded-2xl p-3 flex flex-col justify-between text-left border border-white/15 active:scale-95 transition-transform"
                      >
                        <span className="text-[11px] font-semibold text-white/80">
                          {tpl.title}
                        </span>
                        <span className="text-sm font-bold text-white">
                          {tpl.caption}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Story Settings Sheet */}
            {showSettingsSheet && (
              <div
                className="fixed inset-0 z-60 bg-black/75 backdrop-blur-sm flex items-end justify-center"
                onClick={() => setShowSettingsSheet(false)}
              >
                <div
                  className="w-full bg-zinc-950 border-t border-zinc-800 rounded-t-3xl p-5 space-y-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
                    <h3 className="text-sm font-bold text-white">
                      Story Settings
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowSettingsSheet(false)}
                      className="p-1 text-zinc-400 hover:text-white"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="space-y-1.5">
                      <p className="font-semibold text-zinc-200">
                        Allow message replies
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {(['everyone', 'followers', 'off'] as const).map(
                          (opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setAllowReplies(opt)}
                              className={`py-2 rounded-xl border capitalize font-medium ${
                                allowReplies === opt
                                  ? 'bg-pink-500/20 border-pink-500 text-pink-300'
                                  : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                              }`}
                            >
                              {opt}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <label className="flex items-center justify-between py-2 border-t border-zinc-900 cursor-pointer">
                      <span className="text-zinc-200 font-medium">
                        Save story to archive
                      </span>
                      <input
                        type="checkbox"
                        checked={saveToArchive}
                        onChange={(e) => setSaveToArchive(e.target.checked)}
                        className="accent-pink-500 w-4 h-4"
                      />
                    </label>

                    <label className="flex items-center justify-between py-2 border-t border-zinc-900 cursor-pointer">
                      <span className="text-zinc-200 font-medium">
                        Allow sharing to messages
                      </span>
                      <input
                        type="checkbox"
                        checked={allowSharing}
                        onChange={(e) => setAllowSharing(e.target.checked)}
                        className="accent-pink-500 w-4 h-4"
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =========================================
            SCREEN 2: STORY EDITOR SCREEN
            ========================================= */}
        {step === 'editor' && (
          <div className="flex-1 flex flex-col min-h-0 bg-black select-none">
            {/* Main 9:16 Story Canvas */}
            <div
              className="flex-1 relative overflow-hidden flex items-center justify-center m-0 rounded-b-2xl"
              style={{ background: selectedBg }}
            >
              {/* Restyle Frame Wrapper */}
              <div
                className={`relative w-full h-full flex items-center justify-center transition-all duration-300 ${
                  restyleMode === 'frame'
                    ? 'p-5'
                    : restyleMode === 'polaroid'
                    ? 'p-5 pb-16'
                    : restyleMode === 'neon'
                    ? 'p-4'
                    : restyleMode === 'cinema'
                    ? 'py-14'
                    : ''
                }`}
              >
                <div
                  className={`relative w-full h-full overflow-hidden flex items-center justify-center ${
                    restyleMode === 'frame'
                      ? 'rounded-3xl border border-white/25 shadow-2xl'
                      : restyleMode === 'polaroid'
                      ? 'rounded-xl bg-white p-2 pb-10 shadow-2xl'
                      : restyleMode === 'neon'
                      ? 'rounded-3xl ring-2 ring-pink-500 shadow-[0_0_30px_rgba(236,72,153,0.65)]'
                      : ''
                  }`}
                >
                  {/* Media Layer: Collage / Video / Image / Template */}
                  {collageUrls.length >= 2 ? (
                    <div
                      className={`w-full h-full grid gap-1 ${
                        collageUrls.length === 2
                          ? 'grid-rows-2'
                          : 'grid-cols-2 grid-rows-2'
                      } ${selectedEffect.className}`}
                    >
                      {collageUrls.map((url, idx) => (
                        <img
                          key={`${url}_${idx}`}
                          src={url}
                          alt={`Collage item ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      ))}
                    </div>
                  ) : activeMediaUrl ? (
                    activeMediaType === 'video' ? (
                      <video
                        src={activeMediaUrl}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className={`w-full h-full ${
                          mediaFit === 'cover' ? 'object-cover' : 'object-contain'
                        } ${selectedEffect.className}`}
                      />
                    ) : (
                      <img
                        src={activeMediaUrl}
                        alt="Story preview"
                        className={`w-full h-full ${
                          mediaFit === 'cover' ? 'object-cover' : 'object-contain'
                        } ${selectedEffect.className}`}
                      />
                    )
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-6 text-center">
                      <span className="text-2xl font-bold text-white drop-shadow">
                        {caption || 'Your Movixa Story'}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Freehand Drawing Canvas Layer */}
              <canvas
                ref={canvasRef}
                width={415}
                height={700}
                onPointerDown={startStroke}
                onPointerMove={moveStroke}
                onPointerUp={endStroke}
                onPointerLeave={endStroke}
                className={`absolute inset-0 w-full h-full z-20 ${
                  activeTool === 'draw'
                    ? 'pointer-events-auto cursor-crosshair touch-none'
                    : 'pointer-events-none'
                }`}
              />

              {/* Dark top vignette for crisp icons */}
              <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/65 to-transparent pointer-events-none z-10" />

              {/* Rendered Interactive Overlays (Text, Stickers, Mentions, AI Label) */}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-12 pointer-events-none z-25">
                {aiLabel && (
                  <button
                    type="button"
                    onClick={() => setAiLabel(false)}
                    className="pointer-events-auto flex items-center gap-1.5 bg-black/75 border border-white/25 backdrop-blur-md text-white text-[11px] font-semibold px-3 py-1 rounded-full shadow-lg"
                  >
                    <Bot size={13} className="text-sky-400" />
                    <span>AI info • Made with AI</span>
                    <X size={11} className="text-zinc-400" />
                  </button>
                )}

                {textOverlays.map((ov) => (
                  <button
                    key={ov.id}
                    type="button"
                    onClick={() =>
                      setTextOverlays((prev) =>
                        prev.filter((item) => item.id !== ov.id)
                      )
                    }
                    style={{
                      color: ov.color,
                      backgroundColor: ov.bg || 'transparent',
                    }}
                    className={`pointer-events-auto ${ov.font} text-xl font-bold px-3 py-1 rounded-xl drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)] max-w-[260px] break-words`}
                    title="Tap to remove"
                  >
                    {ov.text}
                  </button>
                ))}

                {stickers.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {stickers.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          setStickers((prev) =>
                            prev.filter((item) => item.id !== st.id)
                          )
                        }
                        className={`pointer-events-auto drop-shadow-xl transition-transform active:scale-90 ${
                          st.content.length <= 2
                            ? 'text-4xl'
                            : 'px-3 py-1 rounded-full bg-white text-black text-xs font-extrabold tracking-wide shadow-lg'
                        }`}
                        title="Tap to remove"
                      >
                        {st.content}
                      </button>
                    ))}
                  </div>
                )}

                {mentions.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {mentions.map((handle) => (
                      <button
                        key={handle}
                        type="button"
                        onClick={() =>
                          setMentions((prev) =>
                            prev.filter((m) => m !== handle)
                          )
                        }
                        className="pointer-events-auto px-3 py-1 rounded-full bg-gradient-to-r from-pink-500 to-amber-400 text-white text-xs font-bold shadow-lg"
                        title="Tap to remove mention"
                      >
                        @{handle}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* TOP-LEFT: Back Arrow */}
              <button
                type="button"
                onClick={() => {
                  editorAudioRef.current?.pause();
                  setActiveTool(null);
                  setStep('gallery');
                }}
                aria-label="Back to gallery"
                className="absolute top-3.5 left-3.5 z-30 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 backdrop-blur-md flex items-center justify-center text-white border border-white/10 transition-all active:scale-90"
              >
                <ChevronLeft size={22} />
              </button>

              {/* TOP-CENTER: Optional Suggested / Selected Audio Pill (removable with X) */}
              {(selectedMusic || showSuggestedAudioPill) && (
                <div className="absolute top-3.5 left-1/2 -translate-x-1/2 z-30 max-w-[205px] flex items-center gap-1 bg-black/60 backdrop-blur-md border border-white/15 rounded-full pl-2.5 pr-1.5 py-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={() => setActiveTool('music')}
                    className="flex items-center gap-1.5 min-w-0 text-left"
                  >
                    <Music
                      size={12}
                      className={`text-pink-400 shrink-0 ${
                        selectedMusic && !isAudioMuted ? 'animate-pulse' : ''
                      }`}
                    />
                    <span className="text-[11px] font-semibold text-white truncate">
                      {selectedMusic
                        ? `${selectedMusic.title}`
                        : 'Add audio'}
                    </span>
                  </button>

                  {selectedMusic && (
                    <button
                      type="button"
                      onClick={() => setIsAudioMuted((prev) => !prev)}
                      aria-label={isAudioMuted ? 'Unmute audio' : 'Mute audio'}
                      className="p-0.5 text-zinc-200 hover:text-white shrink-0"
                    >
                      {isAudioMuted ? (
                        <VolumeX size={12} />
                      ) : (
                        <Volume2 size={12} />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      editorAudioRef.current?.pause();
                      setSelectedMusic(null);
                      setShowSuggestedAudioPill(false);
                    }}
                    aria-label="Remove audio pill"
                    className="p-0.5 text-zinc-300 hover:text-white shrink-0"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}

              {/* RIGHT-SIDE VERTICAL TOOLBAR (Expandable via chevron/down arrow) */}
              <div className="absolute right-2.5 top-3.5 z-30 flex flex-col items-center gap-2 max-h-[calc(100%-64px)] overflow-y-auto no-scrollbar py-0.5">
                {visibleTools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={tool.onClick}
                    title={tool.label}
                    aria-label={tool.label}
                    className={`w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-md border transition-all active:scale-90 shrink-0 ${
                      tool.active
                        ? 'bg-white text-black border-white shadow-lg'
                        : 'bg-black/50 hover:bg-black/75 text-white border-white/15'
                    }`}
                  >
                    {tool.icon}
                  </button>
                ))}

                {/* Expand / Collapse Chevron */}
                <button
                  type="button"
                  onClick={() => setToolbarExpanded((prev) => !prev)}
                  title={toolbarExpanded ? 'Show fewer tools' : 'Show more tools'}
                  aria-label={toolbarExpanded ? 'Show fewer tools' : 'Show more tools'}
                  className="w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 text-white border border-white/15 backdrop-blur-md flex items-center justify-center transition-all active:scale-90 shrink-0"
                >
                  {toolbarExpanded ? (
                    <ChevronUp size={19} />
                  ) : (
                    <ChevronDown size={19} />
                  )}
                </button>
              </div>

              {/* Active Draw Tool Controls */}
              {activeTool === 'draw' && (
                <div className="absolute top-16 left-3 right-14 z-30 bg-black/80 backdrop-blur-md border border-zinc-700 rounded-2xl p-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {DRAW_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setDrawColor(c)}
                          style={{ backgroundColor: c }}
                          className={`w-5 h-5 rounded-full border-2 ${
                            drawColor === c
                              ? 'border-pink-400 scale-115'
                              : 'border-white/40'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleUndoDraw}
                        className="p-1.5 text-white hover:bg-zinc-800 rounded-lg"
                        aria-label="Undo stroke"
                      >
                        <Undo2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={handleClearDraw}
                        className="p-1.5 text-rose-400 hover:bg-zinc-800 rounded-lg"
                        aria-label="Clear drawing"
                      >
                        <Trash2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTool(null)}
                        className="px-2.5 py-1 bg-white text-black text-[11px] font-bold rounded-lg"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-zinc-300">
                    <span>Size</span>
                    <input
                      type="range"
                      min={2}
                      max={16}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="flex-1 accent-pink-500"
                    />
                  </div>
                </div>
              )}

              {/* Toast Feedback */}
              {toast && (
                <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-40 bg-zinc-900/95 border border-zinc-700 text-white text-xs px-3.5 py-1.5 rounded-full shadow-xl whitespace-nowrap">
                  {toast}
                </div>
              )}

              {/* Inline Bottom Overlay Tool Trays */}
              {activeTool === 'text' && (
                <div className="absolute inset-x-3 bottom-3 z-40 bg-zinc-950/95 border border-zinc-800 rounded-2xl p-3 space-y-2.5 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">Add Text</span>
                    <button
                      type="button"
                      onClick={() => setActiveTool(null)}
                      className="text-zinc-400 hover:text-white"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Type something..."
                    autoFocus
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {TEXT_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setDraftTextColor(c)}
                          style={{ backgroundColor: c }}
                          className={`w-5 h-5 rounded-full border-2 ${
                            draftTextColor === c
                              ? 'border-pink-400 scale-110'
                              : 'border-white/30'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDraftTextBg((prev) => !prev)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                          draftTextBg
                            ? 'bg-white text-black border-white'
                            : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                        }`}
                      >
                        BG
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftTextFont((prev) =>
                            prev === 'font-sans'
                              ? 'font-instagram'
                              : prev === 'font-instagram'
                              ? 'font-mono'
                              : 'font-sans'
                          )
                        }
                        className="px-2 py-1 rounded-lg text-[10px] font-bold bg-zinc-900 text-zinc-200 border border-zinc-700"
                      >
                        Font
                      </button>
                      <button
                        type="button"
                        onClick={handleAddTextOverlay}
                        className="px-3 py-1 rounded-lg text-xs font-bold bg-pink-500 text-white"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTool === 'stickers' && (
                <div className="absolute inset-x-3 bottom-3 z-40 bg-zinc-950/95 border border-zinc-800 rounded-2xl p-3 space-y-2.5 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">Stickers</span>
                    <button
                      type="button"
                      onClick={() => setActiveTool(null)}
                      className="text-zinc-400 hover:text-white"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {STICKER_LIST.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setStickers((prev) => [
                            ...prev,
                            { id: `stk_${Date.now()}`, content: st },
                          ]);
                          setActiveTool(null);
                        }}
                        className={`px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 active:scale-90 transition-all ${
                          st.length <= 2
                            ? 'text-xl'
                            : 'text-[10px] font-extrabold text-pink-300 tracking-wide'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeTool === 'background' && (
                <div className="absolute inset-x-3 bottom-3 z-40 bg-zinc-950/95 border border-zinc-800 rounded-2xl p-3 space-y-2.5 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">
                      Background
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTool(null)}
                      className="text-zinc-400 hover:text-white"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                    {BACKGROUNDS.map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => {
                          setSelectedBg(bg.value);
                          if (restyleMode === 'none') setRestyleMode('frame');
                        }}
                        className="flex flex-col items-center gap-1 shrink-0"
                      >
                        <div
                          style={{ background: bg.value }}
                          className={`w-11 h-11 rounded-full border-2 ${
                            selectedBg === bg.value
                              ? 'border-white scale-105'
                              : 'border-zinc-700'
                          }`}
                        />
                        <span className="text-[10px] text-zinc-300">
                          {bg.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeTool === 'effects' && (
                <div className="absolute inset-x-3 bottom-3 z-40 bg-zinc-950/95 border border-zinc-800 rounded-2xl p-3 space-y-2.5 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">
                      Effects & Filters
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTool(null)}
                      className="text-zinc-400 hover:text-white"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                    {EFFECTS.map((ef) => (
                      <button
                        key={ef.id}
                        type="button"
                        onClick={() => setSelectedEffect(ef)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold shrink-0 border transition-all ${
                          selectedEffect.id === ef.id
                            ? 'bg-white text-black border-white'
                            : 'bg-zinc-900 text-zinc-200 border-zinc-800 hover:bg-zinc-800'
                        }`}
                      >
                        {ef.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeTool === 'mention' && (
                <div className="absolute inset-x-3 bottom-3 z-40 bg-zinc-950/95 border border-zinc-800 rounded-2xl p-3 space-y-2.5 shadow-2xl max-h-60 flex flex-col">
                  <div className="flex items-center justify-between shrink-0">
                    <span className="text-xs font-bold text-white">
                      Mention User
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTool(null)}
                      className="text-zinc-400 hover:text-white"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="relative shrink-0">
                    <Search
                      size={13}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500"
                    />
                    <input
                      type="text"
                      value={mentionQuery}
                      onChange={(e) => setMentionQuery(e.target.value)}
                      placeholder="Search @username..."
                      autoFocus
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-pink-500"
                    />
                  </div>
                  <div className="overflow-y-auto space-y-1 no-scrollbar">
                    {filteredMentionUsers.length === 0 ? (
                      <p className="text-[11px] text-zinc-500 text-center py-3">
                        No matching users found
                      </p>
                    ) : (
                      filteredMentionUsers.map((u) => {
                        const already = mentions.includes(u.username);
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                              if (!already) {
                                setMentions((prev) => [...prev, u.username]);
                              }
                              setActiveTool(null);
                              setMentionQuery('');
                            }}
                            className="w-full flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-zinc-900 text-left"
                          >
                            <img
                              src={u.avatar}
                              alt={u.name}
                              className="w-7 h-7 rounded-full object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-white truncate">
                                @{u.username}
                              </p>
                              <p className="text-[10px] text-zinc-400 truncate">
                                {u.name}
                              </p>
                            </div>
                            {already && (
                              <Check size={14} className="text-pink-400" />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {activeTool === 'more' && (
                <div className="absolute inset-x-3 bottom-3 z-40 bg-zinc-950/95 border border-zinc-800 rounded-2xl p-2 divide-y divide-zinc-900 shadow-2xl text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setMediaFit((prev) =>
                        prev === 'cover' ? 'contain' : 'cover'
                      );
                      setActiveTool(null);
                    }}
                    className="w-full py-2.5 px-3 flex items-center gap-2.5 text-white hover:bg-zinc-900 rounded-xl"
                  >
                    {mediaFit === 'cover' ? (
                      <Minimize2 size={15} />
                    ) : (
                      <Maximize2 size={15} />
                    )}
                    <span>
                      Fit: {mediaFit === 'cover' ? 'Switch to Full Frame' : 'Switch to Fill'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      fileInputRef.current?.click();
                      setActiveTool(null);
                    }}
                    className="w-full py-2.5 px-3 flex items-center gap-2.5 text-white hover:bg-zinc-900 rounded-xl"
                  >
                    <Upload size={15} />
                    <span>Replace media from device</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetEdits}
                    className="w-full py-2.5 px-3 flex items-center gap-2.5 text-rose-400 hover:bg-zinc-900 rounded-xl"
                  >
                    <RotateCcw size={15} />
                    <span>Reset all edits</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTool(null)}
                    className="w-full py-2.5 px-3 text-center text-zinc-400 hover:bg-zinc-900 rounded-xl"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Caption Input */}
            <div className="px-3 pt-2.5 pb-1.5 bg-black shrink-0">
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Add a caption..."
                maxLength={140}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-full px-4 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500 transition-colors"
              />
            </div>

            {/* INSTAGRAM-STYLE BOTTOM ACTION BAR: Your story | Close friends | Share */}
            <div className="px-3 pt-1.5 pb-[max(env(safe-area-inset-bottom),14px)] bg-black shrink-0 flex items-center gap-2">
              <button
                type="button"
                onClick={() => handlePublishStory('everyone')}
                className="flex-1 py-2.5 px-3 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-white rounded-full font-semibold text-xs flex items-center justify-center gap-2 active:scale-98 transition-all"
              >
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  className="w-5 h-5 rounded-full object-cover ring-1 ring-white/30"
                />
                <span>Your story</span>
              </button>

              <button
                type="button"
                onClick={() => handlePublishStory('close_friends')}
                className="flex-1 py-2.5 px-3 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-white rounded-full font-semibold text-xs flex items-center justify-center gap-2 active:scale-98 transition-all"
              >
                <span className="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center">
                  <Star size={11} className="fill-white text-white" />
                </span>
                <span>Close friends</span>
              </button>

              <button
                type="button"
                onClick={() => handlePublishStory('everyone')}
                aria-label="Share story"
                className="w-10 h-10 rounded-full bg-white hover:bg-zinc-200 text-black flex items-center justify-center shrink-0 shadow-lg active:scale-95 transition-transform"
              >
                <ChevronRight size={20} />
              </button>
            </div>
          </div>
        )}

        {/* Global Music Picker Drawer */}
        {activeTool === 'music' && (
          <StoryMusicPickerModal
            title="Add music to Story"
            selectedTrackId={selectedMusic?.id}
            onSelectTrack={(track) => {
              setSelectedMusic(track);
              setShowSuggestedAudioPill(true);
              setIsAudioMuted(false);
              setActiveTool(null);
            }}
            onClearTrack={() => {
              setSelectedMusic(null);
              setShowSuggestedAudioPill(false);
              setActiveTool(null);
            }}
            onClose={() => setActiveTool(null)}
          />
        )}
      </div>
    </div>
  );
};
