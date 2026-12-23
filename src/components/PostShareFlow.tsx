import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  AtSign,
  PenTool,
  Download,
  Volume2,
  VolumeX,
  BarChart2,
  MessageSquareQuote,
  Music,
  X,
  UserPlus,
  MapPin,
  Link as LinkIcon,
  Bot,
  LayoutGrid,
  Users,
  Globe,
  Star,
  Share2,
  SlidersHorizontal,
  Bell,
  TrendingUp,
  ShoppingBag,
  CalendarClock,
  MessageCircleOff,
  HeartOff,
  Send,
  Check,
  Undo2,
  Trash2,
  Plus,
  Navigation,
  Bookmark,
  Search,
} from 'lucide-react';
import {
  LocationTag,
  PostCropTransform,
  PostPoll,
  PostProductDetails,
  PostReminder,
  User,
} from '../types';
import { getCropMediaStyle } from '../utils/cropTransform';
import { StoryMusicTrack } from './StoryMusicPickerModal';
import { useBackHandler } from '../utils/backNavigation';

const RECENT_LOCATIONS_KEY = 'movixa_recent_locations_v1';

function loadRecentLocations(): LocationTag[] {
  try {
    const raw = localStorage.getItem(RECENT_LOCATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecentLocation(loc: LocationTag) {
  try {
    const existing = loadRecentLocations().filter(
      (l) => l.name.toLowerCase() !== loc.name.toLowerCase()
    );
    const next = [loc, ...existing].slice(0, 8);
    localStorage.setItem(RECENT_LOCATIONS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export interface PostSharePayload {
  caption: string;
  location?: LocationTag;
  audience: 'everyone' | 'followers' | 'close_friends';
  filterStyle?: string;
  filterId: string;
  drawingDataUrl?: string;
  poll?: PostPoll;
  prompt?: string;
  taggedPeople?: string[];
  mentions?: string[];
  linkUrl?: string;
  linkLabel?: string;
  aiLabel: boolean;
  postOnlyToProfile: boolean;
  alsoShareOn: ('story' | 'reels_feed')[];
  reminder?: PostReminder;
  boostPost: boolean;
  boostGoal?: 'profile_visits' | 'likes' | 'messages';
  productDetails?: PostProductDetails;
  scheduledAt?: string;
  commentsDisabled: boolean;
  hideLikeCount: boolean;
  hideShareCount: boolean;
  altText?: string;
}

interface PostShareFlowProps {
  mediaUrl: string;
  mediaType: 'image' | 'video';
  mediaCount: number;
  currentUser: User;
  users: User[];
  initialCaption: string;
  initialLocationName?: string;
  initialAudience?: 'everyone' | 'followers' | 'close_friends';
  initialFilterId: string;
  filters: { id: string; name: string; css: string }[];
  combinedFilterCss: string;
  cropTransform?: PostCropTransform;
  selectedMusic: StoryMusicTrack | null;
  isAudioMuted: boolean;
  onToggleMute: () => void;
  onOpenAudioPicker: () => void;
  onRemoveMusic: () => void;
  onSelectFilter: (filterId: string) => void;
  onBack: () => void;
  onSaveDraft: (caption: string, locationName: string, audience: 'everyone' | 'followers' | 'close_friends') => void;
  onPublish: (payload: PostSharePayload) => void;
  onShowToast: (msg: string) => void;
}

type ActiveSheet =
  | null
  | 'effects'
  | 'mention'
  | 'draw'
  | 'poll'
  | 'prompt'
  | 'tag'
  | 'location'
  | 'link'
  | 'audience'
  | 'also_share'
  | 'reminder'
  | 'product';

const DRAW_COLORS = [
  '#ffffff',
  '#000000',
  '#0095f6',
  '#ec4899',
  '#f43f5e',
  '#f59e0b',
  '#22c55e',
  '#a855f7',
];

const PROMPT_IDEAS = [
  'Caption this photo',
  'Rate this vibe 1–10',
  'Where should I go next?',
  'Drop your favorite song right now',
];

export const PostShareFlow: React.FC<PostShareFlowProps> = ({
  mediaUrl,
  mediaType,
  mediaCount,
  currentUser,
  users,
  initialCaption,
  initialLocationName = '',
  initialAudience = 'everyone',
  initialFilterId,
  filters,
  combinedFilterCss,
  cropTransform,
  selectedMusic,
  isAudioMuted,
  onToggleMute,
  onOpenAudioPicker,
  onRemoveMusic,
  onSelectFilter,
  onBack,
  onSaveDraft,
  onPublish,
  onShowToast,
}) => {
  const [page, setPage] = useState<'main' | 'more'>('main');
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);

  // Page 1 states
  const [caption, setCaption] = useState(initialCaption);
  const [drawingDataUrl, setDrawingDataUrl] = useState<string | undefined>(undefined);
  const [mentions, setMentions] = useState<string[]>([]);
  const [mentionQuery, setMentionQuery] = useState('');

  const [poll, setPoll] = useState<PostPoll | undefined>(undefined);
  const [draftPollQuestion, setDraftPollQuestion] = useState('');
  const [draftPollOptions, setDraftPollOptions] = useState<string[]>(['', '']);

  const [promptText, setPromptText] = useState('');
  const [draftPrompt, setDraftPrompt] = useState('');

  const [taggedPeople, setTaggedPeople] = useState<string[]>([]);
  const [tagSearch, setTagSearch] = useState('');

  const [location, setLocation] = useState<LocationTag | undefined>(
    initialLocationName.trim()
      ? { name: initialLocationName.trim(), lat: 0, lng: 0 }
      : undefined
  );
  const [locationSearch, setLocationSearch] = useState('');
  const [recentLocations, setRecentLocations] = useState<LocationTag[]>(() =>
    loadRecentLocations()
  );
  const [isLocating, setIsLocating] = useState(false);

  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [draftLinkUrl, setDraftLinkUrl] = useState('');
  const [draftLinkLabel, setDraftLinkLabel] = useState('');

  const [aiLabel, setAiLabel] = useState(false);
  const [postOnlyToProfile, setPostOnlyToProfile] = useState(false);
  const [audience, setAudience] = useState<'everyone' | 'followers' | 'close_friends'>(
    initialAudience
  );
  const [alsoShareOn, setAlsoShareOn] = useState<('story' | 'reels_feed')[]>([]);

  // Page 2 states
  const [reminder, setReminder] = useState<PostReminder | undefined>(undefined);
  const [draftReminderTitle, setDraftReminderTitle] = useState('');
  const [draftReminderDate, setDraftReminderDate] = useState('');

  const [boostPost, setBoostPost] = useState(false);
  const [boostGoal, setBoostGoal] = useState<'profile_visits' | 'likes' | 'messages'>(
    'profile_visits'
  );

  const [productDetails, setProductDetails] = useState<PostProductDetails | undefined>(
    undefined
  );
  const [draftProductName, setDraftProductName] = useState('');
  const [draftProductPrice, setDraftProductPrice] = useState('');
  const [draftProductCurrency, setDraftProductCurrency] = useState('USD');
  const [draftProductUrl, setDraftProductUrl] = useState('');

  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduledAt, setScheduledAt] = useState('');

  const [commentsDisabled, setCommentsDisabled] = useState(false);
  const [hideLikeCount, setHideLikeCount] = useState(false);
  const [hideShareCount, setHideShareCount] = useState(false);
  const [altText, setAltText] = useState('');

  // Draw canvas states
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawColor, setDrawColor] = useState('#ffffff');
  const [brushSize, setBrushSize] = useState(5);
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawHistory, setDrawHistory] = useState<string[]>([]);

  // Back navigation integration (sheet -> page 2 back to page 1 -> page 1 back to edit)
  useBackHandler(activeSheet !== null, () => setActiveSheet(null), 35);
  useBackHandler(page === 'more', () => setPage('main'), 28);

  // Hydrate existing drawing when draw sheet opens
  useEffect(() => {
    if (activeSheet !== 'draw' || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (drawingDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = drawingDataUrl;
    }
  }, [activeSheet, drawingDataUrl]);

  const realUsers = users.filter((u) => u.id !== currentUser.id);
  const filteredMentionUsers = realUsers.filter((u) =>
    `${u.username} ${u.name}`.toLowerCase().includes(mentionQuery.toLowerCase())
  );
  const filteredTagUsers = realUsers.filter((u) =>
    `${u.username} ${u.name}`.toLowerCase().includes(tagSearch.toLowerCase())
  );

  // Drawing handlers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleDrawStart = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    setDrawHistory((prev) => [...prev.slice(-12), canvas.toDataURL('image/png')]);
    const pt = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.strokeStyle = drawColor;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    setIsDrawing(true);
  };

  const handleDrawMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handleDrawEnd = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
  };

  const handleUndoDraw = () => {
    const canvas = canvasRef.current;
    if (!canvas || drawHistory.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const previous = drawHistory[drawHistory.length - 1];
    setDrawHistory((prev) => prev.slice(0, -1));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (previous) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      img.src = previous;
    }
  };

  const handleClearDraw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setDrawHistory([]);
    setDrawingDataUrl(undefined);
  };

  const handleSaveDrawing = () => {
    if (!canvasRef.current) {
      setActiveSheet(null);
      return;
    }
    setDrawingDataUrl(canvasRef.current.toDataURL('image/png'));
    setActiveSheet(null);
    onShowToast('Drawing applied');
  };

  const handleSaveMediaToDevice = () => {
    try {
      const a = document.createElement('a');
      a.href = drawingDataUrl && mediaType === 'image' ? mediaUrl : mediaUrl;
      a.download = `insta-share-${Date.now()}.${mediaType === 'video' ? 'mp4' : 'jpg'}`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onShowToast('Saved to device');
    } catch {
      onShowToast('Could not save media');
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      onShowToast('Geolocation not supported on this device');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        let placeName = `Current location (${lat}, ${lng})`;
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=14`,
            { headers: { Accept: 'application/json' } }
          );
          if (resp.ok) {
            const data = await resp.json();
            const city =
              data?.address?.city ||
              data?.address?.town ||
              data?.address?.village ||
              data?.address?.suburb;
            const country = data?.address?.country;
            if (city) placeName = country ? `${city}, ${country}` : city;
            else if (data?.name) placeName = data.name;
          }
        } catch {
          // keep coordinate label fallback
        }
        const loc: LocationTag = { name: placeName, lat, lng };
        setLocation(loc);
        saveRecentLocation(loc);
        setRecentLocations(loadRecentLocations());
        setIsLocating(false);
        setActiveSheet(null);
        onShowToast(`Location set: ${placeName}`);
      },
      () => {
        setIsLocating(false);
        onShowToast('Location permission denied');
      },
      { timeout: 8000 }
    );
  };

  const handleApplyPoll = () => {
    const q = draftPollQuestion.trim();
    const cleanedOpts = draftPollOptions.map((o) => o.trim()).filter(Boolean);
    if (!q || cleanedOpts.length < 2) {
      onShowToast('Enter a question and at least 2 options');
      return;
    }
    setPoll({
      question: q,
      options: cleanedOpts.map((text, idx) => ({
        id: `opt_${Date.now()}_${idx}`,
        text,
        votes: 0,
      })),
    });
    setActiveSheet(null);
    onShowToast('Poll added');
  };

  const handleApplyLink = () => {
    const raw = draftLinkUrl.trim();
    if (!raw) {
      setLinkUrl('');
      setLinkLabel('');
      setActiveSheet(null);
      return;
    }
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const parsed = new URL(normalized);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('Invalid protocol');
      }
      setLinkUrl(parsed.toString());
      setLinkLabel(draftLinkLabel.trim() || parsed.hostname.replace(/^www\./, ''));
      setActiveSheet(null);
      onShowToast('Link added');
    } catch {
      onShowToast('Enter a valid URL (e.g. example.com)');
    }
  };

  const handlePublishClick = () => {
    if (scheduleEnabled && !scheduledAt) {
      onShowToast('Pick a schedule date and time');
      setPage('more');
      return;
    }

    onPublish({
      caption: caption.trim(),
      location,
      audience,
      filterStyle: combinedFilterCss || undefined,
      filterId: initialFilterId,
      drawingDataUrl,
      poll,
      prompt: promptText.trim() || undefined,
      taggedPeople: taggedPeople.length ? taggedPeople : undefined,
      mentions: mentions.length ? mentions : undefined,
      linkUrl: linkUrl || undefined,
      linkLabel: linkLabel || undefined,
      aiLabel,
      postOnlyToProfile,
      alsoShareOn,
      reminder,
      boostPost,
      boostGoal: boostPost ? boostGoal : undefined,
      productDetails,
      scheduledAt: scheduleEnabled && scheduledAt ? scheduledAt : undefined,
      commentsDisabled,
      hideLikeCount,
      hideShareCount,
      altText: altText.trim() || undefined,
    });
  };

  const audienceLabel =
    audience === 'close_friends'
      ? 'Close Friends'
      : audience === 'followers'
      ? 'Followers'
      : 'Everyone';

  const alsoShareLabel =
    alsoShareOn.length === 0
      ? 'Off'
      : alsoShareOn
          .map((d) => (d === 'story' ? 'Story' : 'Reels feed'))
          .join(', ');

  const renderToggle = (checked: boolean, onChange: (val: boolean) => void, label: string) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
        checked ? 'bg-[#0095f6]' : 'bg-zinc-700'
      }`}
    >
      <div
        className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-full bg-black text-white flex flex-col overflow-hidden select-none">
      {/* =========================================
          PAGE 1: "NEW POST" SCREEN
          ========================================= */}
      {page === 'main' && (
        <>
          {/* Top Bar */}
          <div className="px-4 pt-[max(env(safe-area-inset-top),10px)] pb-2.5 flex items-center justify-between border-b border-zinc-900 shrink-0 bg-black">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="p-1 text-white hover:opacity-75"
            >
              <ChevronLeft size={26} />
            </button>
            <h1 className="text-[16px] font-bold text-white">New post</h1>
            <button
              type="button"
              onClick={() =>
                onSaveDraft(caption, location?.name || '', audience)
              }
              aria-label="Save draft"
              className="p-1.5 text-zinc-300 hover:text-white"
            >
              <Bookmark size={20} />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto no-scrollbar pb-28">
            {/* Media Preview + Quick Actions */}
            <div className="px-4 pt-3 pb-3 flex flex-col items-center gap-3 border-b border-zinc-900">
              <div className="relative w-52 sm:w-56 aspect-[4/5] rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-800 shadow-2xl">
                {mediaType === 'video' ? (
                  <video
                    src={mediaUrl}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                    style={getCropMediaStyle(cropTransform, combinedFilterCss)}
                  />
                ) : (
                  <img
                    src={mediaUrl}
                    alt={altText.trim() || 'Post preview'}
                    className="w-full h-full object-cover"
                    style={getCropMediaStyle(cropTransform, combinedFilterCss)}
                  />
                )}

                {drawingDataUrl && (
                  <img
                    src={drawingDataUrl}
                    alt="Drawing overlay"
                    className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  />
                )}

                {mediaCount > 1 && (
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-semibold text-white">
                    1/{mediaCount}
                  </span>
                )}

                {aiLabel && (
                  <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-[10px] font-semibold text-white flex items-center gap-1">
                    <Bot size={10} />
                    AI info
                  </span>
                )}

                {/* Mute / Unmute Toggle on Preview when music is selected */}
                {selectedMusic && (
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={isAudioMuted ? 'Unmute song preview' : 'Mute song preview'}
                    className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-black/75 hover:bg-black border border-white/20 flex items-center justify-center text-white"
                  >
                    {isAudioMuted ? (
                      <VolumeX size={15} className="text-zinc-300" />
                    ) : (
                      <Volume2 size={15} className="text-[#0095f6]" />
                    )}
                  </button>
                )}
              </div>

              {/* Quick Actions Row: Effects, Mention (@), Draw, Save */}
              <div className="w-full max-w-sm grid grid-cols-4 gap-2">
                {[
                  {
                    id: 'effects',
                    label: 'Effects',
                    icon: Sparkles,
                    active: initialFilterId !== 'normal',
                    onClick: () => setActiveSheet('effects'),
                  },
                  {
                    id: 'mention',
                    label: 'Mention',
                    icon: AtSign,
                    active: mentions.length > 0,
                    onClick: () => setActiveSheet('mention'),
                  },
                  {
                    id: 'draw',
                    label: 'Draw',
                    icon: PenTool,
                    active: Boolean(drawingDataUrl),
                    onClick: () => setActiveSheet('draw'),
                  },
                  {
                    id: 'save',
                    label: 'Save',
                    icon: Download,
                    active: false,
                    onClick: handleSaveMediaToDevice,
                  },
                ].map((act) => {
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={act.onClick}
                      className={`py-2 px-1 rounded-xl border text-[11px] font-medium flex flex-col items-center gap-1 transition-colors ${
                        act.active
                          ? 'bg-[#0095f6]/15 border-[#0095f6]/50 text-[#0095f6]'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:bg-zinc-800'
                      }`}
                    >
                      <Icon size={16} />
                      <span>{act.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Caption + Poll / Prompt */}
            <div className="px-4 py-3 border-b border-zinc-900 space-y-2.5">
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                rows={3}
                maxLength={2200}
                placeholder="Add a caption..."
                className="w-full bg-transparent text-[15px] text-white placeholder-zinc-500 focus:outline-none resize-none leading-relaxed"
              />

              {/* Poll & Prompt Buttons */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setDraftPollQuestion(poll?.question || '');
                    setDraftPollOptions(
                      poll?.options.map((o) => o.text) || ['', '']
                    );
                    setActiveSheet('poll');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                    poll
                      ? 'bg-[#0095f6]/15 border-[#0095f6]/50 text-[#0095f6]'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:bg-zinc-800'
                  }`}
                >
                  <BarChart2 size={14} />
                  <span>{poll ? `Poll: ${poll.question.slice(0, 18)}` : 'Poll'}</span>
                  {poll && (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        setPoll(undefined);
                      }}
                      className="ml-0.5 text-zinc-400 hover:text-white"
                    >
                      <X size={12} />
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDraftPrompt(promptText);
                    setActiveSheet('prompt');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                    promptText
                      ? 'bg-pink-500/15 border-pink-500/50 text-pink-300'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:bg-zinc-800'
                  }`}
                >
                  <MessageSquareQuote size={14} />
                  <span>{promptText ? `Prompt: ${promptText.slice(0, 16)}` : 'Prompt'}</span>
                  {promptText && (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        setPromptText('');
                      }}
                      className="ml-0.5 text-zinc-400 hover:text-white"
                    >
                      <X size={12} />
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Selected Music Bar */}
            <div className="px-4 py-3 border-b border-zinc-900">
              {selectedMusic ? (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onOpenAudioPicker}
                    className="flex-1 flex items-center gap-3 min-w-0 text-left"
                  >
                    <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-zinc-800 shrink-0">
                      <img
                        src={selectedMusic.coverUrl}
                        alt={selectedMusic.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white truncate">
                        {selectedMusic.title}
                      </p>
                      <p className="text-xs text-zinc-400 truncate">
                        {selectedMusic.artist} • {isAudioMuted ? 'Muted' : 'Playing'}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={isAudioMuted ? 'Unmute audio' : 'Mute audio'}
                    className="p-2 rounded-full bg-zinc-900 hover:bg-zinc-800 text-white shrink-0"
                  >
                    {isAudioMuted ? <VolumeX size={16} /> : <Volume2 size={16} className="text-[#0095f6]" />}
                  </button>

                  <button
                    type="button"
                    onClick={onRemoveMusic}
                    aria-label="Remove music"
                    className="p-2 rounded-full hover:bg-zinc-900 text-zinc-400 hover:text-white shrink-0"
                  >
                    <X size={18} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAudioPicker}
                  className="w-full flex items-center justify-between text-left py-0.5"
                >
                  <div className="flex items-center gap-3">
                    <Music size={20} className="text-zinc-200" />
                    <span className="text-[15px] font-normal text-white">Add audio</span>
                  </div>
                  <ChevronRight size={18} className="text-zinc-500" />
                </button>
              )}
            </div>

            {/* Settings Rows */}
            <div className="divide-y divide-zinc-900/80">
              {/* Tag people */}
              <button
                type="button"
                onClick={() => setActiveSheet('tag')}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-zinc-950"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserPlus size={20} className="text-zinc-200 shrink-0" />
                  <span className="text-[15px] text-white">Tag people</span>
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  {taggedPeople.length > 0 && (
                    <span className="text-xs text-[#0095f6] font-medium truncate max-w-[140px]">
                      {taggedPeople.length === 1
                        ? `@${taggedPeople[0]}`
                        : `${taggedPeople.length} people`}
                    </span>
                  )}
                  <ChevronRight size={18} className="text-zinc-500 shrink-0" />
                </div>
              </button>

              {/* Add location */}
              <button
                type="button"
                onClick={() => setActiveSheet('location')}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-zinc-950"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <MapPin size={20} className="text-zinc-200 shrink-0" />
                  <span className="text-[15px] text-white">Add location</span>
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  {location && (
                    <span className="text-xs text-[#0095f6] font-medium truncate max-w-[140px]">
                      {location.name}
                    </span>
                  )}
                  <ChevronRight size={18} className="text-zinc-500 shrink-0" />
                </div>
              </button>

              {/* Add link */}
              <button
                type="button"
                onClick={() => {
                  setDraftLinkUrl(linkUrl);
                  setDraftLinkLabel(linkLabel);
                  setActiveSheet('link');
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-zinc-950"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <LinkIcon size={20} className="text-zinc-200 shrink-0" />
                  <span className="text-[15px] text-white">Add link</span>
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  {linkLabel && (
                    <span className="text-xs text-[#0095f6] font-medium truncate max-w-[140px]">
                      {linkLabel}
                    </span>
                  )}
                  <ChevronRight size={18} className="text-zinc-500 shrink-0" />
                </div>
              </button>

              {/* AI label toggle */}
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Bot size={20} className="text-zinc-200 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[15px] text-white">Add AI label</p>
                    <p className="text-[11px] text-zinc-500">
                      Let viewers know if media was created with AI tools
                    </p>
                  </div>
                </div>
                {renderToggle(aiLabel, setAiLabel, 'Toggle AI label')}
              </div>

              {/* Post only to profile */}
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <LayoutGrid size={20} className="text-zinc-200 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[15px] text-white">Post only to profile</p>
                    <p className="text-[11px] text-zinc-500">
                      Hide from main home feed and show on profile grid
                    </p>
                  </div>
                </div>
                {renderToggle(
                  postOnlyToProfile,
                  setPostOnlyToProfile,
                  'Toggle post only to profile'
                )}
              </div>

              {/* Audience selector */}
              <button
                type="button"
                onClick={() => setActiveSheet('audience')}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-zinc-950"
              >
                <div className="flex items-center gap-3">
                  {audience === 'close_friends' ? (
                    <Star size={20} className="text-emerald-400 fill-emerald-400" />
                  ) : audience === 'followers' ? (
                    <Users size={20} className="text-zinc-200" />
                  ) : (
                    <Globe size={20} className="text-zinc-200" />
                  )}
                  <span className="text-[15px] text-white">Audience</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-medium ${
                      audience === 'close_friends'
                        ? 'text-emerald-400'
                        : 'text-zinc-400'
                    }`}
                  >
                    {audienceLabel}
                  </span>
                  <ChevronRight size={18} className="text-zinc-500" />
                </div>
              </button>

              {/* Also share on... */}
              <button
                type="button"
                onClick={() => setActiveSheet('also_share')}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-zinc-950"
              >
                <div className="flex items-center gap-3">
                  <Share2 size={20} className="text-zinc-200" />
                  <span className="text-[15px] text-white">Also share on...</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-zinc-400">{alsoShareLabel}</span>
                  <ChevronRight size={18} className="text-zinc-500" />
                </div>
              </button>

              {/* More options -> Page 2 */}
              <button
                type="button"
                onClick={() => setPage('more')}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-zinc-950"
              >
                <div className="flex items-center gap-3">
                  <SlidersHorizontal size={20} className="text-zinc-200" />
                  <div>
                    <p className="text-[15px] text-white">More options</p>
                    <p className="text-[11px] text-zinc-500">
                      Reminder, schedule, boost, product &amp; interaction controls
                    </p>
                  </div>
                </div>
                <ChevronRight size={18} className="text-zinc-500 shrink-0" />
              </button>
            </div>
          </div>

          {/* Bottom Fixed Full-Width Blue Share Button */}
          <div className="fixed bottom-0 inset-x-0 z-30 bg-black/95 backdrop-blur-md border-t border-zinc-900 px-4 pt-2.5 pb-[max(env(safe-area-inset-bottom),14px)]">
            <button
              type="button"
              onClick={handlePublishClick}
              className="w-full py-3 rounded-xl bg-[#0095f6] hover:bg-sky-500 active:scale-[0.99] text-white text-[15px] font-bold transition-all"
            >
              {scheduleEnabled && scheduledAt ? 'Schedule' : 'Share'}
            </button>
          </div>
        </>
      )}

      {/* =========================================
          PAGE 2: "MORE OPTIONS" SCREEN
          ========================================= */}
      {page === 'more' && (
        <>
          <div className="px-4 pt-[max(env(safe-area-inset-top),10px)] pb-2.5 flex items-center justify-between border-b border-zinc-900 shrink-0 bg-black">
            <button
              type="button"
              onClick={() => setPage('main')}
              aria-label="Back to new post"
              className="p-1 text-white hover:opacity-75"
            >
              <ChevronLeft size={26} />
            </button>
            <h1 className="text-[16px] font-bold text-white">More options</h1>
            <div className="w-8" />
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar pb-28 divide-y divide-zinc-900">
            {/* Add Reminder */}
            <div className="py-1">
              <button
                type="button"
                onClick={() => {
                  setDraftReminderTitle(reminder?.title || '');
                  setDraftReminderDate(reminder?.dateTime || '');
                  setActiveSheet('reminder');
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-zinc-950"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Bell size={20} className="text-zinc-200 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[15px] text-white">Add reminder</p>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {reminder
                        ? `${reminder.title} • ${new Date(reminder.dateTime).toLocaleString()}`
                        : 'Let people get notified for an upcoming moment'}
                    </p>
                  </div>
                </div>
                <ChevronRight size={18} className="text-zinc-500 shrink-0" />
              </button>
            </div>

            {/* Ads & Monetization */}
            <div className="py-2">
              <p className="px-4 pt-2 pb-1 text-xs font-bold uppercase tracking-wider text-zinc-500">
                Ads &amp; monetization
              </p>

              <div className="px-4 py-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <TrendingUp size={20} className="text-zinc-200 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[15px] text-white">Boost post</p>
                      <p className="text-[11px] text-zinc-500">
                        Mark this post for promotion and reach insights
                      </p>
                    </div>
                  </div>
                  {renderToggle(boostPost, setBoostPost, 'Toggle boost post')}
                </div>

                {boostPost && (
                  <div className="pl-8 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'profile_visits', label: 'Profile visits' },
                        { id: 'likes', label: 'More likes' },
                        { id: 'messages', label: 'Messages' },
                      ] as const
                    ).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setBoostGoal(g.id)}
                        className={`py-2 px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                          boostGoal === g.id
                            ? 'bg-[#0095f6]/20 border-[#0095f6] text-[#0095f6]'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setDraftProductName(productDetails?.name || '');
                  setDraftProductPrice(productDetails?.price || '');
                  setDraftProductCurrency(productDetails?.currency || 'USD');
                  setDraftProductUrl(productDetails?.url || '');
                  setActiveSheet('product');
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-zinc-950"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ShoppingBag size={20} className="text-zinc-200 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[15px] text-white">Add product details</p>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {productDetails
                        ? `${productDetails.name} • ${productDetails.currency} ${productDetails.price}`
                        : 'Attach item name, price, and link'}
                    </p>
                  </div>
                </div>
                <ChevronRight size={18} className="text-zinc-500 shrink-0" />
              </button>
            </div>

            {/* Sharing Preferences */}
            <div className="py-2">
              <p className="px-4 pt-2 pb-1 text-xs font-bold uppercase tracking-wider text-zinc-500">
                Sharing preferences
              </p>

              <div className="px-4 py-3.5 space-y-2 border-b border-zinc-900/80">
                <p className="text-[15px] text-white">Write alt text</p>
                <p className="text-[11px] text-zinc-500">
                  Describe your photo for accessibility and screen readers
                </p>
                <input
                  type="text"
                  value={altText}
                  onChange={(e) => setAltText(e.target.value)}
                  maxLength={200}
                  placeholder="Write alt text..."
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#0095f6]"
                />
              </div>

              <div className="px-4 py-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CalendarClock size={20} className="text-zinc-200 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[15px] text-white">Schedule this post</p>
                      <p className="text-[11px] text-zinc-500">
                        Automatically publish at your chosen date and time
                      </p>
                    </div>
                  </div>
                  {renderToggle(
                    scheduleEnabled,
                    setScheduleEnabled,
                    'Toggle schedule post'
                  )}
                </div>

                {scheduleEnabled && (
                  <div className="pl-8">
                    <input
                      type="datetime-local"
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#0095f6] [color-scheme:dark]"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* How others can interact with your post */}
            <div className="py-2">
              <p className="px-4 pt-2 pb-1 text-xs font-bold uppercase tracking-wider text-zinc-500">
                How others can interact with your post
              </p>

              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <MessageCircleOff size={20} className="text-zinc-200 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[15px] text-white">Turn off commenting</p>
                    <p className="text-[11px] text-zinc-500">
                      Disables the comment box on this published post
                    </p>
                  </div>
                </div>
                {renderToggle(
                  commentsDisabled,
                  setCommentsDisabled,
                  'Turn off commenting'
                )}
              </div>

              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <HeartOff size={20} className="text-zinc-200 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[15px] text-white">
                      Hide like count on this post
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Only you see the hidden setting; numeric likes stay hidden
                    </p>
                  </div>
                </div>
                {renderToggle(
                  hideLikeCount,
                  setHideLikeCount,
                  'Hide like count on this post'
                )}
              </div>

              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Send size={19} className="text-zinc-200 shrink-0 -rotate-12" />
                  <div className="min-w-0">
                    <p className="text-[15px] text-white">
                      Hide share count on this post
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Hides the numeric share count on the published post
                    </p>
                  </div>
                </div>
                {renderToggle(
                  hideShareCount,
                  setHideShareCount,
                  'Hide share count on this post'
                )}
              </div>
            </div>
          </div>

          <div className="fixed bottom-0 inset-x-0 z-30 bg-black/95 backdrop-blur-md border-t border-zinc-900 px-4 pt-2.5 pb-[max(env(safe-area-inset-bottom),14px)]">
            <button
              type="button"
              onClick={handlePublishClick}
              className="w-full py-3 rounded-xl bg-[#0095f6] hover:bg-sky-500 active:scale-[0.99] text-white text-[15px] font-bold transition-all"
            >
              {scheduleEnabled && scheduledAt ? 'Schedule post' : 'Share'}
            </button>
          </div>
        </>
      )}

      {/* =========================================
          INTERACTIVE SHEETS / MODALS
          ========================================= */}

      {/* Effects Sheet */}
      {activeSheet === 'effects' && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full bg-[#121212] border-t border-zinc-800 rounded-t-3xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">Effects</span>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="text-zinc-400 hover:text-white"
              >
                <Check size={18} />
              </button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-2">
              {filters.map((f) => {
                const active = initialFilterId === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onSelectFilter(f.id)}
                    className="flex flex-col items-center gap-1 shrink-0"
                  >
                    <div
                      className={`w-16 h-16 rounded-xl overflow-hidden border-2 ${
                        active ? 'border-[#0095f6]' : 'border-transparent'
                      }`}
                    >
                      <img
                        src={mediaUrl}
                        alt={f.name}
                        className="w-full h-full object-cover"
                        style={{ filter: f.css || undefined }}
                      />
                    </div>
                    <span
                      className={`text-[11px] ${
                        active ? 'text-white font-semibold' : 'text-zinc-500'
                      }`}
                    >
                      {f.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Draw Overlay Canvas */}
      {activeSheet === 'draw' && (
        <div className="fixed inset-0 z-[75] bg-black flex flex-col">
          <div className="px-4 pt-[max(env(safe-area-inset-top),10px)] pb-2.5 flex items-center justify-between bg-black border-b border-zinc-900">
            <button
              type="button"
              onClick={() => setActiveSheet(null)}
              className="text-sm text-zinc-300 hover:text-white"
            >
              Cancel
            </button>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleUndoDraw}
                className="p-1.5 text-zinc-300 hover:text-white"
                aria-label="Undo stroke"
              >
                <Undo2 size={18} />
              </button>
              <button
                type="button"
                onClick={handleClearDraw}
                className="p-1.5 text-rose-400 hover:text-rose-300"
                aria-label="Clear drawing"
              >
                <Trash2 size={18} />
              </button>
            </div>
            <button
              type="button"
              onClick={handleSaveDrawing}
              className="text-sm font-bold text-[#0095f6]"
            >
              Done
            </button>
          </div>

          <div className="flex-1 min-h-0 flex items-center justify-center p-3 bg-black">
            <div className="relative h-full max-h-full aspect-[4/5] max-w-full rounded-2xl overflow-hidden bg-zinc-950">
              {mediaType === 'video' ? (
                <video
                  src={mediaUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                  style={{ filter: combinedFilterCss || undefined }}
                />
              ) : (
                <img
                  src={mediaUrl}
                  alt="Draw target"
                  className="w-full h-full object-cover"
                  style={{ filter: combinedFilterCss || undefined }}
                />
              )}
              <canvas
                ref={canvasRef}
                width={720}
                height={900}
                onPointerDown={handleDrawStart}
                onPointerMove={handleDrawMove}
                onPointerUp={handleDrawEnd}
                onPointerLeave={handleDrawEnd}
                className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
              />
            </div>
          </div>

          <div className="px-4 pt-3 pb-[max(env(safe-area-inset-bottom),16px)] bg-black border-t border-zinc-900 space-y-3">
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-zinc-400 w-10">Size</span>
              <input
                type="range"
                min={2}
                max={20}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="flex-1 accent-[#0095f6]"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              {DRAW_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setDrawColor(c)}
                  style={{ backgroundColor: c }}
                  className={`w-7 h-7 rounded-full border-2 ${
                    drawColor === c ? 'border-white scale-115' : 'border-zinc-700'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mention Sheet */}
      {activeSheet === 'mention' && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full max-h-[65dvh] bg-[#121212] border-t border-zinc-800 rounded-t-3xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
              <span className="text-sm font-bold text-white">Mention people</span>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="text-zinc-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-3 space-y-2 border-b border-zinc-900 flex items-center gap-2">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={mentionQuery}
                  onChange={(e) => setMentionQuery(e.target.value)}
                  placeholder="Type @username"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-[#0095f6]"
                />
              </div>
              {mentionQuery.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    const handle = mentionQuery.trim().replace(/^@+/, '');
                    if (!handle) return;
                    if (!mentions.includes(handle)) setMentions((prev) => [...prev, handle]);
                    if (!caption.includes(`@${handle}`)) {
                      setCaption((prev) => `${prev} @${handle}`.trim());
                    }
                    setMentionQuery('');
                    setActiveSheet(null);
                  }}
                  className="px-3 py-2 rounded-xl bg-[#0095f6] text-xs font-bold text-white"
                >
                  Add
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {filteredMentionUsers.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500">
                  Type a username above to mention them in your caption.
                </p>
              ) : (
                filteredMentionUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      if (!mentions.includes(u.username)) {
                        setMentions((prev) => [...prev, u.username]);
                      }
                      if (!caption.includes(`@${u.username}`)) {
                        setCaption((prev) => `${prev} @${u.username}`.trim());
                      }
                      setActiveSheet(null);
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-zinc-900 text-left"
                  >
                    <img
                      src={u.avatar}
                      alt={u.username}
                      className="w-9 h-9 rounded-full object-cover"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">
                        @{u.username}
                      </p>
                      <p className="text-[11px] text-zinc-500 truncate">{u.name}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Poll Builder Sheet */}
      {activeSheet === 'poll' && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full bg-[#121212] border-t border-zinc-800 rounded-t-3xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">Create poll</span>
              <button
                type="button"
                onClick={handleApplyPoll}
                className="text-xs font-bold text-[#0095f6]"
              >
                Done
              </button>
            </div>
            <input
              type="text"
              value={draftPollQuestion}
              onChange={(e) => setDraftPollQuestion(e.target.value)}
              placeholder="Ask a question..."
              maxLength={100}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#0095f6]"
            />
            <div className="space-y-2">
              {draftPollOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftPollOptions((prev) =>
                        prev.map((o, i) => (i === idx ? val : o))
                      );
                    }}
                    placeholder={`Option ${idx + 1}`}
                    maxLength={40}
                    className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#0095f6]"
                  />
                  {draftPollOptions.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraftPollOptions((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      className="text-zinc-500 hover:text-rose-400 p-1"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              ))}
              {draftPollOptions.length < 4 && (
                <button
                  type="button"
                  onClick={() => setDraftPollOptions((prev) => [...prev, ''])}
                  className="w-full py-2 rounded-xl border border-dashed border-zinc-700 text-xs font-semibold text-zinc-300 flex items-center justify-center gap-1"
                >
                  <Plus size={14} />
                  Add option
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Prompt Builder Sheet */}
      {activeSheet === 'prompt' && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full bg-[#121212] border-t border-zinc-800 rounded-t-3xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">Add prompt</span>
              <button
                type="button"
                onClick={() => {
                  setPromptText(draftPrompt.trim());
                  setActiveSheet(null);
                }}
                className="text-xs font-bold text-[#0095f6]"
              >
                Done
              </button>
            </div>
            <input
              type="text"
              value={draftPrompt}
              onChange={(e) => setDraftPrompt(e.target.value)}
              placeholder="Write a prompt for viewers..."
              maxLength={80}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#0095f6]"
            />
            <div className="flex flex-wrap gap-2">
              {PROMPT_IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setDraftPrompt(idea)}
                  className="px-3 py-1.5 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200"
                >
                  {idea}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tag People Sheet */}
      {activeSheet === 'tag' && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full max-h-[70dvh] bg-[#121212] border-t border-zinc-800 rounded-t-3xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
              <span className="text-sm font-bold text-white">Tag people</span>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="text-xs font-bold text-[#0095f6]"
              >
                Done
              </button>
            </div>
            <div className="p-3 border-b border-zinc-900 flex items-center gap-2">
              <input
                type="text"
                value={tagSearch}
                onChange={(e) => setTagSearch(e.target.value)}
                placeholder="Search or enter username"
                className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#0095f6]"
              />
              {tagSearch.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    const clean = tagSearch.trim().replace(/^@+/, '');
                    if (!clean) return;
                    if (!taggedPeople.includes(clean)) {
                      setTaggedPeople((prev) => [...prev, clean]);
                    }
                    setTagSearch('');
                  }}
                  className="px-3 py-2 rounded-xl bg-[#0095f6] text-xs font-bold text-white"
                >
                  Tag
                </button>
              )}
            </div>
            {taggedPeople.length > 0 && (
              <div className="px-3 pt-2 flex flex-wrap gap-1.5">
                {taggedPeople.map((handle) => (
                  <span
                    key={handle}
                    className="px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-700 text-xs text-white flex items-center gap-1"
                  >
                    @{handle}
                    <button
                      type="button"
                      onClick={() =>
                        setTaggedPeople((prev) => prev.filter((p) => p !== handle))
                      }
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {filteredTagUsers.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500">
                  No matching accounts yet. Enter a username above to tag.
                </p>
              ) : (
                filteredTagUsers.map((u) => {
                  const selected = taggedPeople.includes(u.username);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() =>
                        setTaggedPeople((prev) =>
                          prev.includes(u.username)
                            ? prev.filter((p) => p !== u.username)
                            : [...prev, u.username]
                        )
                      }
                      className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-zinc-900 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={u.avatar}
                          alt={u.username}
                          className="w-9 h-9 rounded-full object-cover"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">
                            @{u.username}
                          </p>
                          <p className="text-[11px] text-zinc-500 truncate">{u.name}</p>
                        </div>
                      </div>
                      {selected && <Check size={16} className="text-[#0095f6]" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Location Picker Sheet */}
      {activeSheet === 'location' && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full max-h-[70dvh] bg-[#121212] border-t border-zinc-800 rounded-t-3xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
              <span className="text-sm font-bold text-white">Add location</span>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="text-zinc-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-3 space-y-2 border-b border-zinc-900">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={locationSearch}
                  onChange={(e) => setLocationSearch(e.target.value)}
                  placeholder="Enter a place or city name..."
                  className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#0095f6]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const name = locationSearch.trim();
                    if (!name) return;
                    const loc: LocationTag = { name, lat: 0, lng: 0 };
                    setLocation(loc);
                    saveRecentLocation(loc);
                    setRecentLocations(loadRecentLocations());
                    setLocationSearch('');
                    setActiveSheet(null);
                  }}
                  className="px-3 py-2 rounded-xl bg-[#0095f6] text-xs font-bold text-white"
                >
                  Set
                </button>
              </div>
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={isLocating}
                className="w-full py-2 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-[#0095f6] flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Navigation size={13} />
                <span>{isLocating ? 'Finding your location…' : 'Use current location'}</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {location && (
                <button
                  type="button"
                  onClick={() => {
                    setLocation(undefined);
                    setActiveSheet(null);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-rose-500/10 text-rose-400 text-xs font-semibold text-left"
                >
                  Remove location ({location.name})
                </button>
              )}
              {recentLocations.length > 0 && (
                <p className="px-2 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Recent locations
                </p>
              )}
              {recentLocations
                .filter((l) =>
                  l.name.toLowerCase().includes(locationSearch.toLowerCase())
                )
                .map((loc) => (
                  <button
                    key={loc.name}
                    type="button"
                    onClick={() => {
                      setLocation(loc);
                      setActiveSheet(null);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-zinc-900 flex items-center gap-2.5 text-left"
                  >
                    <MapPin size={15} className="text-zinc-400 shrink-0" />
                    <span className="text-xs text-white truncate">{loc.name}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Add Link Sheet */}
      {activeSheet === 'link' && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full bg-[#121212] border-t border-zinc-800 rounded-t-3xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">Add link</span>
              <button
                type="button"
                onClick={handleApplyLink}
                className="text-xs font-bold text-[#0095f6]"
              >
                Save
              </button>
            </div>
            <input
              type="url"
              value={draftLinkUrl}
              onChange={(e) => setDraftLinkUrl(e.target.value)}
              placeholder="https://yourwebsite.com"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#0095f6]"
            />
            <input
              type="text"
              value={draftLinkLabel}
              onChange={(e) => setDraftLinkLabel(e.target.value)}
              placeholder="Link label (optional)"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#0095f6]"
            />
            {linkUrl && (
              <button
                type="button"
                onClick={() => {
                  setLinkUrl('');
                  setLinkLabel('');
                  setDraftLinkUrl('');
                  setDraftLinkLabel('');
                  setActiveSheet(null);
                }}
                className="w-full py-2 rounded-xl bg-rose-500/15 text-rose-400 text-xs font-semibold"
              >
                Remove link
              </button>
            )}
          </div>
        </div>
      )}

      {/* Audience Selector Sheet */}
      {activeSheet === 'audience' && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full bg-[#121212] border-t border-zinc-800 rounded-t-3xl p-4 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-white pb-2">Choose audience</h3>
            {(
              [
                { id: 'everyone', label: 'Everyone', desc: 'Anyone on the app can view', icon: Globe },
                { id: 'followers', label: 'Followers', desc: 'Only your followers can view', icon: Users },
                { id: 'close_friends', label: 'Close Friends', desc: 'Share only with your close friends', icon: Star },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = audience === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setAudience(opt.id);
                    setActiveSheet(null);
                  }}
                  className={`w-full p-3 rounded-xl flex items-center justify-between text-left border ${
                    active
                      ? 'bg-zinc-900 border-[#0095f6]'
                      : 'bg-zinc-950 border-zinc-800'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      size={20}
                      className={
                        opt.id === 'close_friends'
                          ? 'text-emerald-400 fill-emerald-400'
                          : 'text-white'
                      }
                    />
                    <div>
                      <p className="text-sm font-semibold text-white">{opt.label}</p>
                      <p className="text-[11px] text-zinc-500">{opt.desc}</p>
                    </div>
                  </div>
                  {active && <Check size={18} className="text-[#0095f6]" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Also Share On Sheet (Internal App Destinations Only) */}
      {activeSheet === 'also_share' && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full bg-[#121212] border-t border-zinc-800 rounded-t-3xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">Also share on...</span>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="text-xs font-bold text-[#0095f6]"
              >
                Done
              </button>
            </div>
            {(
              [
                {
                  id: 'story',
                  label: 'Your Story',
                  desc: 'Cross-post automatically to your active Stories bar',
                },
                {
                  id: 'reels_feed',
                  label: 'Reels feed',
                  desc: 'Include video posts inside the Reels tab',
                },
              ] as const
            ).map((dest) => {
              const checked = alsoShareOn.includes(dest.id);
              return (
                <div
                  key={dest.id}
                  className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">{dest.label}</p>
                    <p className="text-[11px] text-zinc-500">{dest.desc}</p>
                  </div>
                  {renderToggle(
                    checked,
                    (next) =>
                      setAlsoShareOn((prev) =>
                        next
                          ? Array.from(new Set([...prev, dest.id]))
                          : prev.filter((d) => d !== dest.id)
                      ),
                    dest.label
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Reminder Sheet */}
      {activeSheet === 'reminder' && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full bg-[#121212] border-t border-zinc-800 rounded-t-3xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">Add reminder</span>
              <button
                type="button"
                onClick={() => {
                  if (!draftReminderTitle.trim() || !draftReminderDate) {
                    setReminder(undefined);
                  } else {
                    setReminder({
                      title: draftReminderTitle.trim(),
                      dateTime: draftReminderDate,
                    });
                  }
                  setActiveSheet(null);
                }}
                className="text-xs font-bold text-[#0095f6]"
              >
                Save
              </button>
            </div>
            <input
              type="text"
              value={draftReminderTitle}
              onChange={(e) => setDraftReminderTitle(e.target.value)}
              placeholder="Event or launch title"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#0095f6]"
            />
            <input
              type="datetime-local"
              value={draftReminderDate}
              onChange={(e) => setDraftReminderDate(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#0095f6] [color-scheme:dark]"
            />
            {reminder && (
              <button
                type="button"
                onClick={() => {
                  setReminder(undefined);
                  setActiveSheet(null);
                }}
                className="w-full py-2 rounded-xl bg-rose-500/15 text-rose-400 text-xs font-semibold"
              >
                Remove reminder
              </button>
            )}
          </div>
        </div>
      )}

      {/* Product Details Sheet */}
      {activeSheet === 'product' && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full bg-[#121212] border-t border-zinc-800 rounded-t-3xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">Product details</span>
              <button
                type="button"
                onClick={() => {
                  if (!draftProductName.trim() || !draftProductPrice.trim()) {
                    setProductDetails(undefined);
                  } else {
                    const safeUrl = draftProductUrl.trim()
                      ? /^https?:\/\//i.test(draftProductUrl.trim())
                        ? draftProductUrl.trim()
                        : `https://${draftProductUrl.trim()}`
                      : undefined;
                    setProductDetails({
                      name: draftProductName.trim(),
                      price: draftProductPrice.trim(),
                      currency: draftProductCurrency,
                      url: safeUrl,
                    });
                  }
                  setActiveSheet(null);
                }}
                className="text-xs font-bold text-[#0095f6]"
              >
                Save
              </button>
            </div>
            <input
              type="text"
              value={draftProductName}
              onChange={(e) => setDraftProductName(e.target.value)}
              placeholder="Product name"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#0095f6]"
            />
            <div className="flex items-center gap-2">
              <select
                value={draftProductCurrency}
                onChange={(e) => setDraftProductCurrency(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none"
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="INR">INR</option>
                <option value="BDT">BDT</option>
                <option value="GBP">GBP</option>
              </select>
              <input
                type="number"
                min="0"
                step="0.01"
                value={draftProductPrice}
                onChange={(e) => setDraftProductPrice(e.target.value)}
                placeholder="Price"
                className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#0095f6]"
              />
            </div>
            <input
              type="url"
              value={draftProductUrl}
              onChange={(e) => setDraftProductUrl(e.target.value)}
              placeholder="Product link (optional)"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#0095f6]"
            />
            {productDetails && (
              <button
                type="button"
                onClick={() => {
                  setProductDetails(undefined);
                  setActiveSheet(null);
                }}
                className="w-full py-2 rounded-xl bg-rose-500/15 text-rose-400 text-xs font-semibold"
              >
                Remove product details
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
