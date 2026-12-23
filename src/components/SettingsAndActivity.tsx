import React, { useEffect, useMemo, useState } from 'react';
import { useBackHandler } from '../utils/backNavigation';
import {
  getSettingsGuidanceText,
  PermissionState,
  queryBrowserPermissionStatus,
} from '../utils/movixaPermissions';
import {
  Activity,
  Archive,
  ArrowLeft,
  AtSign,
  Ban,
  BarChart3,
  Bell,
  Bookmark,
  Check,
  ChevronRight,
  Clock,
  CreditCard,
  Crown,
  Download,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Heart,
  HelpCircle,
  Info,
  KeyRound,
  Languages,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  MessageSquareHeart,
  Monitor,
  Palette,
  Phone,
  Play,
  PlusCircle,
  Repeat2,
  Search,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Smile,
  Sparkles,
  Star,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { Post, Reel, User } from '../types';

export type SettingsDetailId =
  | 'accounts_center'
  | 'saved'
  | 'archive'
  | 'your_activity'
  | 'notifications'
  | 'time_management'
  | 'tablet_tv'
  | 'subscriptions'
  | 'professional_dashboard'
  | 'account_type'
  | 'ads_payments'
  | 'privacy'
  | 'close_friends'
  | 'crossposting'
  | 'blocked'
  | 'story_live_location'
  | 'friends_feed_activity'
  | 'messages_replies'
  | 'tags_mentions'
  | 'comments'
  | 'sharing_reuse'
  | 'avatar_interactions'
  | 'restricted'
  | 'limit_interactions'
  | 'hidden_words'
  | 'follow_invite'
  | 'favorites'
  | 'muted'
  | 'content_preferences'
  | 'like_share_counts'
  | 'device_permissions'
  | 'archiving_downloading'
  | 'accessibility'
  | 'language'
  | 'data_usage'
  | 'website_permissions'
  | 'supervision'
  | 'orders_payments'
  | 'help'
  | 'ai_support'
  | 'privacy_policy'
  | 'privacy_center'
  | 'account_status'
  | 'about'
  | 'also_from_apps';

interface SettingsState {
  // Accounts Center (non-sensitive local contact preferences)
  contactEmail: string;
  contactPhone: string;
  twoFactorEnabled: boolean;
  // How you use Movixa
  saveStoryToArchive: boolean;
  notifPauseAll: boolean;
  notifLikes: boolean;
  notifComments: boolean;
  notifFollowers: boolean;
  notifMessages: boolean;
  notifReels: boolean;
  dailyTimeLimit: string;
  sleepModeEnabled: boolean;
  // Subscriptions
  subscriptionActive: boolean;
  subscriptionPlan: 'monthly' | 'annual';
  // Insights & tools
  accountType: 'Personal' | 'Creator' | 'Business';
  adCurrency: 'USD' | 'BDT' | 'EUR';
  adDailyLimit: number;
  // Who can see your content
  closeFriendIds: string[];
  crosspostStories: boolean;
  crosspostReels: boolean;
  blockedIds: string[];
  hideStoryFromNonFollowers: boolean;
  allowStoryLocation: boolean;
  shareFriendsFeedActivity: boolean;
  // Interactions
  messageRequestsFrom: 'everyone' | 'followers' | 'none';
  storyRepliesFrom: 'everyone' | 'followers' | 'off';
  readReceipts: boolean;
  tagsFrom: 'everyone' | 'following' | 'none';
  manualTagApproval: boolean;
  commentsFrom: 'everyone' | 'following' | 'followers';
  allowStoryReshare: boolean;
  allowReelRemix: boolean;
  avatarInteractionsFrom: 'everyone' | 'following' | 'none';
  restrictedIds: string[];
  limitInteractionsEnabled: boolean;
  limitInteractionsDuration: '1d' | '3d' | '7d' | '30d';
  hideOffensiveComments: boolean;
  hiddenWords: string[];
  // What you see
  favoriteIds: string[];
  mutedIds: string[];
  sensitiveContentLevel: 'less' | 'standard' | 'more';
  hideLikeCounts: boolean;
  hideShareCounts: boolean;
  // App & media
  permCamera: boolean;
  permMicrophone: boolean;
  permPhotos: boolean;
  permLocation: boolean;
  saveOriginalPhotos: boolean;
  saveReelsToDevice: boolean;
  captionsEnabled: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  language: string;
  autoTranslate: boolean;
  dataSaver: boolean;
  highQualityUploads: boolean;
  browserHistorySaved: boolean;
  // Family center
  supervisionEnabled: boolean;
  supervisionDailyLimit: string;
}

const DEFAULT_SETTINGS: SettingsState = {
  contactEmail: '',
  contactPhone: '',
  twoFactorEnabled: false,
  saveStoryToArchive: true,
  notifPauseAll: false,
  notifLikes: true,
  notifComments: true,
  notifFollowers: true,
  notifMessages: true,
  notifReels: true,
  dailyTimeLimit: '45 min',
  sleepModeEnabled: true,
  subscriptionActive: false,
  subscriptionPlan: 'monthly',
  accountType: 'Creator',
  adCurrency: 'USD',
  adDailyLimit: 25,
  closeFriendIds: [],
  crosspostStories: false,
  crosspostReels: false,
  blockedIds: [],
  hideStoryFromNonFollowers: false,
  allowStoryLocation: true,
  shareFriendsFeedActivity: true,
  messageRequestsFrom: 'everyone',
  storyRepliesFrom: 'followers',
  readReceipts: true,
  tagsFrom: 'everyone',
  manualTagApproval: false,
  commentsFrom: 'everyone',
  allowStoryReshare: true,
  allowReelRemix: true,
  avatarInteractionsFrom: 'following',
  restrictedIds: [],
  limitInteractionsEnabled: false,
  limitInteractionsDuration: '7d',
  hideOffensiveComments: true,
  hiddenWords: ['spam', 'scam', 'promo'],
  favoriteIds: [],
  mutedIds: [],
  sensitiveContentLevel: 'standard',
  hideLikeCounts: false,
  hideShareCounts: false,
  permCamera: true,
  permMicrophone: true,
  permPhotos: true,
  permLocation: true,
  saveOriginalPhotos: false,
  saveReelsToDevice: true,
  captionsEnabled: true,
  reducedMotion: false,
  highContrast: false,
  language: 'English',
  autoTranslate: true,
  dataSaver: false,
  highQualityUploads: true,
  browserHistorySaved: false,
  supervisionEnabled: false,
  supervisionDailyLimit: '60 min',
};

const SETTINGS_STORAGE_KEY = 'movixa_settings_v1';

function loadSettings(userId: string): SettingsState {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const map = JSON.parse(raw) as Record<string, Partial<SettingsState>>;
    const saved = map?.[userId];
    if (!saved || typeof saved !== 'object') return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...saved };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function persistSettings(userId: string, state: SettingsState): void {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, SettingsState>) : {};
    map[userId] = state;
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

interface MenuItemConfig {
  id: SettingsDetailId;
  label: string;
  subtitle?: string;
  icon: React.ReactNode;
  valueBadge?: string;
  keywords?: string;
}

interface MenuSectionConfig {
  title: string;
  items: MenuItemConfig[];
}

interface RealInsightsMetrics {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  followers: number;
  following: number;
  reelsCount: number;
  postsCount: number;
}

interface SettingsAndActivityProps {
  currentUser: User;
  allUsers: User[];
  posts: Post[];
  reels: Reel[];
  realInsights?: RealInsightsMetrics;
  initialDetail?: SettingsDetailId | null;
  onClose: () => void;
  onUpdatePrivacy: (isPrivate: boolean) => void;
  onOpenPost: (post: Post) => void;
  onOpenReel: (reel: Reel) => void;
  onToggleSavePost?: (postId: string) => void;
  onToggleSaveReel?: (reelId: string) => void;
  onOpenEditProfile: () => void;
  onAddAccount: () => void;
  onLogout: () => void;
}

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`w-11 h-6 shrink-0 flex items-center rounded-full p-0.5 transition-colors duration-200 ${
      checked ? 'bg-pink-500 justify-end' : 'bg-zinc-700 justify-start'
    }`}
  >
    <span className="w-5 h-5 bg-white rounded-full shadow-sm" />
  </button>
);

const FAQ_TOPICS = [
  {
    id: 'session',
    question: 'Why do I stay logged in when offline?',
    answer:
      'Movixa saves a lightweight local session profile without storing your password. You remain signed in across app restarts and offline periods until you explicitly tap Log out.',
  },
  {
    id: 'privacy',
    question: 'How do I make my account private?',
    answer:
      'Open Settings and activity → Account privacy and switch the toggle on. Private accounts show a lock icon on your profile header.',
  },
  {
    id: 'password',
    question: 'How are Movixa passwords protected?',
    answer:
      'Passwords are salted and hashed with PBKDF2-SHA256 before being saved. Plaintext passwords are never stored on your device or in the database.',
  },
  {
    id: 'stories',
    question: 'Where can I add music or draw on Stories?',
    answer:
      'Tap the + icon on the Home screen or Profile, open Create Story, pick media from your gallery, and use the vertical editor toolbar on the right.',
  },
  {
    id: 'reels',
    question: 'Where are my saved posts and Reels?',
    answer:
      'Open Settings and activity → Saved to view and manage every post or Reel you bookmarked.',
  },
];

export const SettingsAndActivity: React.FC<SettingsAndActivityProps> = ({
  currentUser,
  allUsers,
  posts,
  reels,
  realInsights,
  initialDetail = null,
  onClose,
  onUpdatePrivacy,
  onOpenPost,
  onOpenReel,
  onToggleSavePost,
  onToggleSaveReel,
  onOpenEditProfile,
  onAddAccount,
  onLogout,
}) => {
  const [settings, setSettings] = useState<SettingsState>(() => loadSettings(currentUser.id));
  const [searchQuery, setSearchQuery] = useState('');
  const [activeDetail, setActiveDetail] = useState<SettingsDetailId | null>(initialDetail);
  const [toast, setToast] = useState('');

  // Sub-view local state
  const [newHiddenWord, setNewHiddenWord] = useState('');
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNext, setPwNext] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwNotice, setPwNotice] = useState('');
  const [helpQuery, setHelpQuery] = useState('');
  const [selectedFaqId, setSelectedFaqId] = useState<string>(FAQ_TOPICS[0].id);
  const [livePerms, setLivePerms] = useState<{
    camera: PermissionState;
    microphone: PermissionState;
    notifications: PermissionState;
  }>({ camera: 'prompt', microphone: 'prompt', notifications: 'prompt' });

  useEffect(() => {
    if (activeDetail !== 'device_permissions') return;
    let active = true;
    Promise.all([
      queryBrowserPermissionStatus('camera'),
      queryBrowserPermissionStatus('microphone'),
      queryBrowserPermissionStatus('notifications'),
    ]).then(([camera, microphone, notifications]) => {
      if (active) {
        setLivePerms({ camera, microphone, notifications });
      }
    });
    return () => {
      active = false;
    };
  }, [activeDetail]);

  useBackHandler(activeDetail !== null, () => setActiveDetail(null), 30);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 2200);
  };

  const updateSettings = <K extends keyof SettingsState>(key: K, value: SettingsState[K]) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      persistSettings(currentUser.id, next);
      return next;
    });
  };

  const toggleIdInList = (
    key: 'closeFriendIds' | 'blockedIds' | 'restrictedIds' | 'favoriteIds' | 'mutedIds',
    userId: string,
    labelAdded: string,
    labelRemoved: string
  ) => {
    setSettings((prev) => {
      const exists = prev[key].includes(userId);
      const nextList = exists ? prev[key].filter((id) => id !== userId) : [...prev[key], userId];
      const next = { ...prev, [key]: nextList };
      persistSettings(currentUser.id, next);
      showToast(exists ? labelRemoved : labelAdded);
      return next;
    });
  };

  const savedPosts = useMemo(() => posts.filter((p) => p.isSaved), [posts]);
  const savedReels = useMemo(() => reels.filter((r) => r.isSaved), [reels]);
  const myPosts = useMemo(
    () => posts.filter((p) => p.userId === currentUser.id),
    [posts, currentUser.id]
  );

  const sections: MenuSectionConfig[] = useMemo(
    () => [
      {
        title: 'Your account',
        items: [
          {
            id: 'accounts_center',
            label: 'Accounts Center',
            subtitle: 'Password, security, personal details',
            icon: <Shield size={19} className="text-purple-400" />,
            keywords: 'password security email phone login devices',
          },
        ],
      },
      {
        title: 'How you use Movixa',
        items: [
          {
            id: 'saved',
            label: 'Saved',
            icon: <Bookmark size={19} className="text-zinc-200" />,
            valueBadge: `${savedPosts.length + savedReels.length}`,
            keywords: 'bookmarks collection posts reels',
          },
          {
            id: 'archive',
            label: 'Archive',
            icon: <Archive size={19} className="text-zinc-200" />,
            keywords: 'stories posts history',
          },
          {
            id: 'your_activity',
            label: 'Your activity',
            icon: <Activity size={19} className="text-zinc-200" />,
            keywords: 'likes comments interactions history',
          },
          {
            id: 'notifications',
            label: 'Notifications',
            icon: <Bell size={19} className="text-zinc-200" />,
            valueBadge: settings.notifPauseAll ? 'Paused' : undefined,
            keywords: 'alerts push sounds pause',
          },
          {
            id: 'time_management',
            label: 'Time management',
            icon: <Clock size={19} className="text-zinc-200" />,
            valueBadge: settings.dailyTimeLimit,
            keywords: 'screen time reminder break sleep mode',
          },
          {
            id: 'tablet_tv',
            label: 'Tablet/TV view info',
            icon: <Monitor size={19} className="text-zinc-200" />,
            keywords: 'desktop screen layout responsive expand',
          },
        ],
      },
      {
        title: 'Subscriptions',
        items: [
          {
            id: 'subscriptions',
            label: 'Membership / Plus status',
            subtitle: settings.subscriptionActive ? 'Movixa Plus active' : 'Manage perks & badge',
            icon: <Crown size={19} className="text-amber-400" />,
            valueBadge: settings.subscriptionActive ? 'Active' : 'Free',
            keywords: 'plus membership paid creator exclusive badge',
          },
        ],
      },
      {
        title: 'Insights & tools',
        items: [
          {
            id: 'professional_dashboard',
            label: 'Professional dashboard',
            subtitle: `${(realInsights?.views ?? 0).toLocaleString()} unique views across your Reels`,
            icon: <BarChart3 size={19} className="text-pink-400" />,
            keywords: 'analytics views reach engagement stats',
          },
          {
            id: 'account_type',
            label: 'Account type and tools',
            icon: <SlidersHorizontal size={19} className="text-zinc-200" />,
            valueBadge: settings.accountType,
            keywords: 'personal creator business switch',
          },
          {
            id: 'ads_payments',
            label: 'Ads payments',
            icon: <CreditCard size={19} className="text-zinc-200" />,
            valueBadge: settings.adCurrency,
            keywords: 'billing promotions boost spend limit',
          },
        ],
      },
      {
        title: 'Who can see your content',
        items: [
          {
            id: 'privacy',
            label: 'Account privacy',
            icon: currentUser.isPrivate ? (
              <Lock size={19} className="text-pink-400" />
            ) : (
              <Globe size={19} className="text-zinc-200" />
            ),
            valueBadge: currentUser.isPrivate ? 'Private' : 'Public',
            keywords: 'public private lock visibility',
          },
          {
            id: 'close_friends',
            label: 'Close Friends',
            icon: <Star size={19} className="text-emerald-400" />,
            valueBadge: `${settings.closeFriendIds.length}`,
            keywords: 'green circle inner circle stories',
          },
          {
            id: 'crossposting',
            label: 'Crossposting',
            icon: <Repeat2 size={19} className="text-zinc-200" />,
            keywords: 'share automatically stories reels',
          },
          {
            id: 'blocked',
            label: 'Blocked',
            icon: <Ban size={19} className="text-zinc-200" />,
            valueBadge: `${settings.blockedIds.length}`,
            keywords: 'block users safety',
          },
          {
            id: 'story_live_location',
            label: 'Story, live and location',
            icon: <MapPin size={19} className="text-zinc-200" />,
            keywords: 'hide story live map location sharing',
          },
          {
            id: 'friends_feed_activity',
            label: 'Activity in friends feed',
            icon: <Users size={19} className="text-zinc-200" />,
            valueBadge: settings.shareFriendsFeedActivity ? 'On' : 'Off',
            keywords: 'social likes comments friends feed',
          },
        ],
      },
      {
        title: 'Interactions',
        items: [
          {
            id: 'messages_replies',
            label: 'Messages and story replies',
            icon: <MessageCircle size={19} className="text-zinc-200" />,
            keywords: 'dm chat requests read receipts',
          },
          {
            id: 'tags_mentions',
            label: 'Tags and mentions',
            icon: <AtSign size={19} className="text-zinc-200" />,
            keywords: 'tag approval @ mention',
          },
          {
            id: 'comments',
            label: 'Comments',
            icon: <MessageSquareHeart size={19} className="text-zinc-200" />,
            keywords: 'who can comment controls',
          },
          {
            id: 'sharing_reuse',
            label: 'Sharing and reuse',
            icon: <Share2 size={19} className="text-zinc-200" />,
            keywords: 'remix reshare download stories reels',
          },
          {
            id: 'avatar_interactions',
            label: 'Avatar interactions',
            icon: <Smile size={19} className="text-zinc-200" />,
            keywords: 'stickers avatar replies',
          },
          {
            id: 'restricted',
            label: 'Restricted',
            icon: <ShieldAlert size={19} className="text-zinc-200" />,
            valueBadge: `${settings.restrictedIds.length}`,
            keywords: 'restrict accounts limit',
          },
          {
            id: 'limit_interactions',
            label: 'Limit interactions',
            icon: <UserMinus size={19} className="text-zinc-200" />,
            valueBadge: settings.limitInteractionsEnabled ? 'On' : 'Off',
            keywords: 'spam protection temporary limit',
          },
          {
            id: 'hidden_words',
            label: 'Hidden Words',
            icon: <EyeOff size={19} className="text-zinc-200" />,
            valueBadge: `${settings.hiddenWords.length}`,
            keywords: 'filter offensive keywords mute words',
          },
          {
            id: 'follow_invite',
            label: 'Follow and invite friends',
            icon: <UserPlus size={19} className="text-zinc-200" />,
            keywords: 'share link invite copy',
          },
        ],
      },
      {
        title: 'What you see',
        items: [
          {
            id: 'favorites',
            label: 'Favorites',
            icon: <Heart size={19} className="text-zinc-200" />,
            valueBadge: `${settings.favoriteIds.length}`,
            keywords: 'priority feed accounts star',
          },
          {
            id: 'muted',
            label: 'Muted accounts',
            icon: <VolumeX size={19} className="text-zinc-200" />,
            valueBadge: `${settings.mutedIds.length}`,
            keywords: 'mute hide posts stories',
          },
          {
            id: 'content_preferences',
            label: 'Content preferences',
            icon: <Sparkles size={19} className="text-zinc-200" />,
            valueBadge:
              settings.sensitiveContentLevel.charAt(0).toUpperCase() +
              settings.sensitiveContentLevel.slice(1),
            keywords: 'suggested feed sensitive reset',
          },
          {
            id: 'like_share_counts',
            label: 'Like and share counts',
            icon: <Eye size={19} className="text-zinc-200" />,
            valueBadge: settings.hideLikeCounts ? 'Hidden' : 'Shown',
            keywords: 'hide counts numbers likes shares',
          },
        ],
      },
      {
        title: 'App & media',
        items: [
          {
            id: 'device_permissions',
            label: 'Device permissions',
            icon: <Smartphone size={19} className="text-zinc-200" />,
            keywords: 'camera mic microphone photos location',
          },
          {
            id: 'archiving_downloading',
            label: 'Archiving and downloading',
            icon: <Download size={19} className="text-zinc-200" />,
            keywords: 'save photos reels original archive',
          },
          {
            id: 'accessibility',
            label: 'Accessibility',
            icon: <Palette size={19} className="text-zinc-200" />,
            keywords: 'captions contrast motion dark mode',
          },
          {
            id: 'language',
            label: 'Language and translations',
            icon: <Languages size={19} className="text-zinc-200" />,
            valueBadge: settings.language,
            keywords: 'bengali english hindi spanish translate',
          },
          {
            id: 'data_usage',
            label: 'Data usage and media quality',
            icon: <Wifi size={19} className="text-zinc-200" />,
            valueBadge: settings.dataSaver ? 'Data Saver' : 'Standard',
            keywords: 'hd upload bandwidth quality',
          },
          {
            id: 'website_permissions',
            label: 'App website permissions',
            icon: <Globe size={19} className="text-zinc-200" />,
            keywords: 'links browser history autofill',
          },
        ],
      },
      {
        title: 'Family Center & Orders',
        items: [
          {
            id: 'supervision',
            label: 'Supervision',
            icon: <Users size={19} className="text-zinc-200" />,
            valueBadge: settings.supervisionEnabled ? 'On' : 'Off',
            keywords: 'family teen safety parent limit',
          },
          {
            id: 'orders_payments',
            label: 'Orders and payments',
            icon: <CreditCard size={19} className="text-zinc-200" />,
            keywords: 'purchases receipts billing',
          },
        ],
      },
      {
        title: 'Help & info',
        items: [
          {
            id: 'help',
            label: 'Help',
            icon: <HelpCircle size={19} className="text-zinc-200" />,
            keywords: 'faq support troubleshooting',
          },
          {
            id: 'ai_support',
            label: 'AI support assistant',
            icon: <Sparkles size={19} className="text-pink-400" />,
            keywords: 'assistant help guide answers',
          },
          {
            id: 'privacy_policy',
            label: 'Privacy Policy',
            icon: <FileText size={19} className="text-sky-400" />,
            keywords:
              'privacy policy safety legitimate virus malware scam disclaimer data permissions deletion',
          },
          {
            id: 'privacy_center',
            label: 'Privacy Center',
            icon: <ShieldCheck size={19} className="text-emerald-400" />,
            keywords: 'data protection security safety',
          },
          {
            id: 'account_status',
            label: 'Account Status',
            icon: <UserCheck size={19} className="text-emerald-400" />,
            valueBadge: 'Good',
            keywords: 'community guidelines standing',
          },
          {
            id: 'about',
            label: 'About',
            icon: <Info size={19} className="text-zinc-200" />,
            keywords: 'version terms policy movixa',
          },
          {
            id: 'also_from_apps',
            label: 'Also from apps',
            icon: <PlusCircle size={19} className="text-zinc-200" />,
            keywords: 'ecosystem tools studio',
          },
        ],
      },
    ],
    [currentUser.isPrivate, realInsights?.views, savedPosts.length, savedReels.length, settings]
  );

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sections;
    return sections
      .map((sec) => ({
        ...sec,
        items: sec.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
            (item.keywords && item.keywords.toLowerCase().includes(q)) ||
            sec.title.toLowerCase().includes(q)
        ),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [sections, searchQuery]);

  const activeTitle = useMemo(() => {
    if (!activeDetail) return 'Settings and activity';
    for (const sec of sections) {
      const found = sec.items.find((i) => i.id === activeDetail);
      if (found) return found.label;
    }
    return 'Settings';
  }, [activeDetail, sections]);

  const handleCopyInviteLink = () => {
    const url = `${window.location.origin}/?ref=${encodeURIComponent(currentUser.username)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    showToast('Invite link copied to clipboard');
  };

  const renderUserChecklist = (
    key: 'closeFriendIds' | 'blockedIds' | 'restrictedIds' | 'favoriteIds' | 'mutedIds',
    description: string,
    activeLabel: string,
    inactiveLabel: string,
    activeColor = 'bg-pink-600 text-white'
  ) => (
    <div className="space-y-3">
      <p className="text-xs text-zinc-400 leading-relaxed">{description}</p>
      <div className="space-y-2">
        {allUsers.length === 0 ? (
          <div className="p-6 text-center rounded-xl bg-zinc-900/50 border border-zinc-800/80 text-xs text-zinc-400">
            No other accounts available yet.
          </div>
        ) : (
          allUsers.map((u) => {
            const isSelected = settings[key].includes(u.id);
            return (
              <div
                key={u.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800/80"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={u.avatar}
                    alt={u.username}
                    className="w-10 h-10 rounded-full object-cover border border-zinc-700 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{u.username}</p>
                    <p className="text-[11px] text-zinc-400 truncate">{u.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    toggleIdInList(
                      key,
                      u.id,
                      `Updated @${u.username}`,
                      `Removed @${u.username}`
                    )
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 ${
                    isSelected ? activeColor : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                  }`}
                >
                  {isSelected ? activeLabel : inactiveLabel}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const renderToggleRow = (
    title: string,
    desc: string,
    checked: boolean,
    onChange: (next: boolean) => void
  ) => (
    <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-900/80 border border-zinc-800/80">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-white">{title}</p>
        <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">{desc}</p>
      </div>
      <ToggleSwitch checked={checked} onChange={onChange} label={title} />
    </div>
  );

  const renderDetailView = () => {
    switch (activeDetail) {
      case 'accounts_center':
        return (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Shield size={16} className="text-purple-400" />
                <span>Personal details</span>
              </div>
              <div className="flex items-center justify-between text-xs py-1.5 border-b border-zinc-800/70">
                <span className="text-zinc-400">Username</span>
                <span className="font-semibold text-white">@{currentUser.username}</span>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-zinc-400">Recovery email (local preference)</label>
                <input
                  type="email"
                  value={settings.contactEmail}
                  onChange={(e) => updateSettings('contactEmail', e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-zinc-400 flex items-center gap-1">
                  <Phone size={11} />
                  <span>Phone number (local preference)</span>
                </label>
                <input
                  type="tel"
                  value={settings.contactPhone}
                  onChange={(e) => updateSettings('contactPhone', e.target.value)}
                  placeholder="+1 555-0100"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
                />
              </div>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenEditProfile();
                  }}
                  className="text-xs font-semibold text-pink-400 hover:underline"
                >
                  Edit profile bio & photo
                </button>
                <button
                  type="button"
                  onClick={() => showToast('Personal details saved on this device')}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white"
                >
                  Save
                </button>
              </div>
            </div>

            {renderToggleRow(
              'Two-factor login prompt',
              'Extra reminder when signing in on a new device.',
              settings.twoFactorEnabled,
              (next) => {
                updateSettings('twoFactorEnabled', next);
                showToast(next ? 'Two-factor preference enabled' : 'Two-factor preference disabled');
              }
            )}

            <div className="p-3.5 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <KeyRound size={15} className="text-pink-400" />
                <span>Password and security</span>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!pwCurrent.trim()) {
                    setPwNotice('Enter your current password first.');
                    return;
                  }
                  if (pwNext.length < 6) {
                    setPwNotice('New password must be at least 6 characters.');
                    return;
                  }
                  if (pwNext !== pwConfirm) {
                    setPwNotice('New passwords do not match.');
                    return;
                  }
                  setPwNotice(
                    'Your account is protected with a salted PBKDF2 hash. Password updates require server-verified authentication, so your stored password was left unchanged.'
                  );
                  setPwCurrent('');
                  setPwNext('');
                  setPwConfirm('');
                }}
                className="space-y-2"
              >
                <input
                  type="password"
                  value={pwCurrent}
                  onChange={(e) => setPwCurrent(e.target.value)}
                  placeholder="Current password"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
                />
                <input
                  type="password"
                  value={pwNext}
                  onChange={(e) => setPwNext(e.target.value)}
                  placeholder="New password (6+ characters)"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
                />
                <input
                  type="password"
                  value={pwConfirm}
                  onChange={(e) => setPwConfirm(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
                />
                {pwNotice && (
                  <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2 leading-snug">
                    {pwNotice}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white transition-colors"
                >
                  Check password change
                </button>
              </form>
            </div>
          </div>
        );

      case 'saved':
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-bold text-zinc-300">
                Saved posts ({savedPosts.length})
              </p>
              {savedPosts.length === 0 ? (
                <div className="p-6 text-center rounded-2xl bg-zinc-900/60 border border-zinc-800/70">
                  <Bookmark size={24} className="mx-auto text-zinc-500 mb-2" />
                  <p className="text-xs text-zinc-300 font-semibold">No saved posts yet</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Tap the bookmark icon on any post to collect it here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1">
                  {savedPosts.map((post) => (
                    <div key={post.id} className="relative aspect-square bg-zinc-900 overflow-hidden group">
                      <img
                        src={post.images[0]}
                        alt={post.caption}
                        onClick={() => {
                          onClose();
                          onOpenPost(post);
                        }}
                        className="w-full h-full object-cover cursor-pointer"
                      />
                      {onToggleSavePost && (
                        <button
                          type="button"
                          onClick={() => {
                            onToggleSavePost(post.id);
                            showToast('Removed from saved');
                          }}
                          className="absolute top-1 right-1 p-1 bg-black/70 rounded-full text-white"
                          title="Remove from saved"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-zinc-300">
                Saved reels ({savedReels.length})
              </p>
              {savedReels.length === 0 ? (
                <div className="p-4 text-center rounded-2xl bg-zinc-900/60 border border-zinc-800/70 text-[11px] text-zinc-400">
                  Bookmark any Reel to watch it again here.
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1">
                  {savedReels.map((reel) => (
                    <div key={reel.id} className="relative aspect-[9/16] bg-zinc-900 overflow-hidden">
                      <img
                        src={reel.posterUrl}
                        alt={reel.caption}
                        onClick={() => {
                          onClose();
                          onOpenReel(reel);
                        }}
                        className="w-full h-full object-cover cursor-pointer"
                      />
                      <div className="absolute bottom-1 left-1 flex items-center gap-0.5 text-[10px] font-bold text-white drop-shadow">
                        <Play size={9} className="fill-white" />
                        <span>Reel</span>
                      </div>
                      {onToggleSaveReel && (
                        <button
                          type="button"
                          onClick={() => {
                            onToggleSaveReel(reel.id);
                            showToast('Reel removed from saved');
                          }}
                          className="absolute top-1 right-1 p-1 bg-black/70 rounded-full text-white"
                          title="Remove reel"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );

      case 'archive':
        return (
          <div className="space-y-3">
            {renderToggleRow(
              'Save story to archive',
              'Automatically keep your Stories in your private archive after 24 hours.',
              settings.saveStoryToArchive,
              (next) => updateSettings('saveStoryToArchive', next)
            )}
            <p className="text-xs font-bold text-zinc-300 pt-1">Recent archived items</p>
            {myPosts.length === 0 ? (
              <div className="p-6 text-center rounded-2xl bg-zinc-900/60 border border-zinc-800/70">
                <Archive size={24} className="mx-auto text-zinc-500 mb-2" />
                <p className="text-xs font-semibold text-white">Your archive is clear</p>
                <p className="text-[11px] text-zinc-400 mt-1">
                  Archived posts and expired Stories appear privately here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1">
                {myPosts.map((p) => (
                  <img
                    key={p.id}
                    src={p.images[0]}
                    alt={p.caption}
                    onClick={() => {
                      onClose();
                      onOpenPost(p);
                    }}
                    className="aspect-square object-cover bg-zinc-900 cursor-pointer"
                  />
                ))}
              </div>
            )}
          </div>
        );

      case 'your_activity': {
        const likedCount = posts.filter((p) => p.isLiked).length + reels.filter((r) => r.isLiked).length;
        const myCommentsCount =
          posts.reduce(
            (acc, p) =>
              acc +
              p.comments.filter(
                (c) => c.authorId === currentUser.id || c.username === currentUser.username
              ).length,
            0
          ) +
          reels.reduce(
            (acc, r) =>
              acc +
              r.comments.filter(
                (c) => c.authorId === currentUser.id || c.username === currentUser.username
              ).length,
            0
          );
        const sharesCount = realInsights?.shares ?? 0;
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800">
                <Heart size={16} className="text-pink-400 mb-1.5" />
                <p className="text-lg font-bold text-white">{likedCount}</p>
                <p className="text-[11px] text-zinc-400">Liked posts &amp; reels</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800">
                <MessageCircle size={16} className="text-purple-400 mb-1.5" />
                <p className="text-lg font-bold text-white">{myCommentsCount}</p>
                <p className="text-[11px] text-zinc-400">Your comments</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800">
                <Bookmark size={16} className="text-amber-400 mb-1.5" />
                <p className="text-lg font-bold text-white">{savedPosts.length + savedReels.length}</p>
                <p className="text-[11px] text-zinc-400">Saved items</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800">
                <Share2 size={16} className="text-emerald-400 mb-1.5" />
                <p className="text-lg font-bold text-white">{sharesCount}</p>
                <p className="text-[11px] text-zinc-400">Shares on your content</p>
              </div>
            </div>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Counts reflect real saved actions in your database and update live.
            </p>
          </div>
        );
      }

      case 'notifications':
        return (
          <div className="space-y-2.5">
            {renderToggleRow(
              'Pause all',
              'Temporarily mute push alerts across Movixa.',
              settings.notifPauseAll,
              (next) => updateSettings('notifPauseAll', next)
            )}
            <div className={settings.notifPauseAll ? 'opacity-50 pointer-events-none space-y-2.5' : 'space-y-2.5'}>
              {renderToggleRow(
                'Likes',
                'Alerts when people like your posts or Reels.',
                settings.notifLikes,
                (next) => updateSettings('notifLikes', next)
              )}
              {renderToggleRow(
                'Comments',
                'Alerts for new comments and replies.',
                settings.notifComments,
                (next) => updateSettings('notifComments', next)
              )}
              {renderToggleRow(
                'Following and followers',
                'Know when someone starts following you.',
                settings.notifFollowers,
                (next) => updateSettings('notifFollowers', next)
              )}
              {renderToggleRow(
                'Messages',
                'Direct message and Story reply notifications.',
                settings.notifMessages,
                (next) => updateSettings('notifMessages', next)
              )}
              {renderToggleRow(
                'Reels & live',
                'Updates about trending Reels from people you follow.',
                settings.notifReels,
                (next) => updateSettings('notifReels', next)
              )}
            </div>
          </div>
        );

      case 'time_management':
        return (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-1.5">
              <p className="text-xs font-bold text-white">Usage reminders</p>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Movixa does not track background screen time history. Set your daily limit reminder or sleep mode schedule below.
              </p>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold text-white">Daily limit reminder</p>
              <div className="grid grid-cols-3 gap-2">
                {['Off', '15 min', '30 min', '45 min', '1 hour', '2 hours'].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      updateSettings('dailyTimeLimit', opt);
                      showToast(`Daily reminder set to ${opt}`);
                    }}
                    className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      settings.dailyTimeLimit === opt
                        ? 'bg-pink-600/20 border-pink-500 text-pink-300'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
            {renderToggleRow(
              'Sleep mode',
              'Mute notifications overnight between 11:00 PM and 7:00 AM.',
              settings.sleepModeEnabled,
              (next) => updateSettings('sleepModeEnabled', next)
            )}
          </div>
        );

      case 'tablet_tv':
        return (
          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2">
              <Monitor size={24} className="text-pink-400" />
              <p className="text-sm font-bold text-white">Adaptive screen support</p>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Movixa is optimized for phones (Android &amp; iPhone) and adapts cleanly to tablets, laptops, and large displays. On desktop, use the top-right Expand button to widen the canvas.
              </p>
            </div>
          </div>
        );

      case 'subscriptions':
        return (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/15 via-pink-500/10 to-purple-600/15 border border-amber-500/30 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Crown size={20} className="text-amber-400" />
                  <span className="text-sm font-bold text-white">Movixa Plus</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    settings.subscriptionActive
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {settings.subscriptionActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Unlock exclusive creator posts, a Crown badge on your profile tab, and priority highlight slots.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(['monthly', 'annual'] as const).map((plan) => (
                  <button
                    key={plan}
                    type="button"
                    onClick={() => updateSettings('subscriptionPlan', plan)}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      settings.subscriptionPlan === plan
                        ? 'bg-amber-500/15 border-amber-400 text-white'
                        : 'bg-zinc-950/60 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <p className="text-xs font-bold capitalize">{plan}</p>
                    <p className="text-[11px] text-zinc-300">
                      {plan === 'monthly' ? '$2.99 / mo' : '$24.99 / yr'}
                    </p>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !settings.subscriptionActive;
                  updateSettings('subscriptionActive', next);
                  showToast(next ? 'Movixa Plus enabled locally' : 'Movixa Plus turned off');
                }}
                className={`w-full py-2 rounded-xl text-xs font-bold transition-colors ${
                  settings.subscriptionActive
                    ? 'bg-zinc-800 hover:bg-zinc-700 text-white'
                    : 'bg-gradient-to-r from-amber-500 to-pink-500 text-black'
                }`}
              >
                {settings.subscriptionActive ? 'Cancel Plus status' : 'Activate Plus status (Preview)'}
              </button>
            </div>
            <p className="text-[11px] text-zinc-500 px-1">
              Subscription preview updates your local membership badge inside Movixa without processing real charges.
            </p>
          </div>
        );

      case 'professional_dashboard': {
        const insightsViews = realInsights?.views ?? 0;
        const insightsLikes = realInsights?.likes ?? 0;
        const insightsComments = realInsights?.comments ?? 0;
        const insightsShares = realInsights?.shares ?? 0;
        const insightsFollowers = realInsights?.followers ?? 0;
        const totalEng = insightsLikes + insightsComments + insightsShares;
        const pct = (val: number) => (totalEng > 0 ? Math.round((val / totalEng) * 100) : 0);

        return (
          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-1">
              <p className="text-[11px] text-zinc-400">Unique account views · Your Reels</p>
              <p className="text-2xl font-bold text-white">
                {insightsViews.toLocaleString()} {insightsViews === 1 ? 'view' : 'views'}
              </p>
              <p className="text-[11px] text-zinc-400">
                Each account is counted at most once per Reel.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-center">
                <p className="text-sm font-bold text-white">{insightsLikes.toLocaleString()}</p>
                <p className="text-[10px] text-zinc-400">Likes</p>
              </div>
              <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-center">
                <p className="text-sm font-bold text-white">{insightsComments.toLocaleString()}</p>
                <p className="text-[10px] text-zinc-400">Comments</p>
              </div>
              <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-center">
                <p className="text-sm font-bold text-white">{insightsFollowers.toLocaleString()}</p>
                <p className="text-[10px] text-zinc-400">Followers</p>
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2">
              <p className="text-xs font-bold text-white">Real engagement breakdown</p>
              <div className="space-y-2">
                {[
                  { label: 'Likes', val: insightsLikes, color: 'bg-pink-500' },
                  { label: 'Comments', val: insightsComments, color: 'bg-purple-500' },
                  { label: 'Shares', val: insightsShares, color: 'bg-amber-400' },
                ].map((row) => {
                  const rowPct = pct(row.val);
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-zinc-300">
                          {row.label} ({row.val})
                        </span>
                        <span className="text-zinc-400">{rowPct}%</span>
                      </div>
                      <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                        <div className={`h-full ${row.color} rounded-full`} style={{ width: `${rowPct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      }

      case 'account_type':
        return (
          <div className="space-y-2.5">
            <p className="text-xs text-zinc-400">
              Choose the Movixa account experience that matches how you post.
            </p>
            {(['Personal', 'Creator', 'Business'] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => {
                  updateSettings('accountType', type);
                  showToast(`Switched to ${type} account`);
                }}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl border text-left transition-colors ${
                  settings.accountType === type
                    ? 'bg-pink-500/10 border-pink-500/60 text-white'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                }`}
              >
                <div>
                  <p className="text-xs font-bold">{type}</p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    {type === 'Personal'
                      ? 'Simple feed and private sharing with friends.'
                      : type === 'Creator'
                      ? 'Audience insights, Reels analytics, and Plus badges.'
                      : 'Contact tools and promotion management.'}
                  </p>
                </div>
                {settings.accountType === type && <Check size={16} className="text-pink-400 shrink-0" />}
              </button>
            ))}
          </div>
        );

      case 'ads_payments':
        return (
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2.5">
              <p className="text-xs font-bold text-white">Default currency</p>
              <div className="grid grid-cols-3 gap-2">
                {(['USD', 'BDT', 'EUR'] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => updateSettings('adCurrency', cur)}
                    className={`py-2 rounded-xl text-xs font-semibold border ${
                      settings.adCurrency === cur
                        ? 'bg-pink-600/20 border-pink-500 text-pink-300'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
              <div className="space-y-1 pt-2">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-400">Daily spending limit</span>
                  <span className="font-bold text-white">
                    {settings.adCurrency} {settings.adDailyLimit}
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={200}
                  step={5}
                  value={settings.adDailyLimit}
                  onChange={(e) => updateSettings('adDailyLimit', Number(e.target.value))}
                  className="w-full accent-pink-500"
                />
              </div>
            </div>
            <p className="text-[11px] text-zinc-500 px-1">
              No payment cards are stored or charged. These preferences configure your local ad budget cap.
            </p>
          </div>
        );

      case 'privacy':
        return (
          <div className="space-y-3">
            {renderToggleRow(
              'Private account',
              currentUser.isPrivate
                ? 'Only approved followers can see your photos, Reels, and Stories.'
                : 'Anyone on Movixa can view your profile, posts, Reels, and Stories.',
              Boolean(currentUser.isPrivate),
              (next) => {
                onUpdatePrivacy(next);
                showToast(next ? 'Account is now Private' : 'Account is now Public');
              }
            )}
            <div className="p-3.5 rounded-2xl bg-zinc-900/70 border border-zinc-800 text-[11px] text-zinc-400 leading-relaxed space-y-1.5">
              <p>When your account is private:</p>
              <p>• A lock badge appears beside @{currentUser.username} on your profile.</p>
              <p>• Your posts and Reels are limited to followers you approve.</p>
            </div>
          </div>
        );

      case 'close_friends':
        return renderUserChecklist(
          'closeFriendIds',
          'People on your Close Friends list can see exclusive Stories marked with a green ring.',
          'Added',
          'Add',
          'bg-emerald-600 text-white'
        );

      case 'crossposting':
        return (
          <div className="space-y-2.5">
            {renderToggleRow(
              'Crosspost Stories',
              'Automatically share published Stories to your connected Movixa highlights.',
              settings.crosspostStories,
              (next) => updateSettings('crosspostStories', next)
            )}
            {renderToggleRow(
              'Crosspost Reels',
              'Automatically feature newly published Reels in your profile feed grid.',
              settings.crosspostReels,
              (next) => updateSettings('crosspostReels', next)
            )}
          </div>
        );

      case 'blocked':
        return renderUserChecklist(
          'blockedIds',
          'Blocked users cannot view your profile, message you, or interact with your posts.',
          'Unblock',
          'Block',
          'bg-red-600/80 text-white'
        );

      case 'story_live_location':
        return (
          <div className="space-y-2.5">
            {renderToggleRow(
              'Hide Story from non-followers',
              'Restrict Story visibility strictly to people who follow you.',
              settings.hideStoryFromNonFollowers,
              (next) => updateSettings('hideStoryFromNonFollowers', next)
            )}
            {renderToggleRow(
              'Share location tags in Stories',
              'Allow place stickers and map links on Stories you publish.',
              settings.allowStoryLocation,
              (next) => updateSettings('allowStoryLocation', next)
            )}
          </div>
        );

      case 'friends_feed_activity':
        return (
          <div className="space-y-2.5">
            {renderToggleRow(
              'Show activity in friends feed',
              'Let mutual followers see posts and Reels you have liked or commented on.',
              settings.shareFriendsFeedActivity,
              (next) => updateSettings('shareFriendsFeedActivity', next)
            )}
          </div>
        );

      case 'messages_replies':
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-bold text-white">Allow message requests from</p>
              {(['everyone', 'followers', 'none'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => updateSettings('messageRequestsFrom', opt)}
                  className="w-full flex items-center justify-between p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
                >
                  <span className="capitalize">
                    {opt === 'none' ? "Don't receive requests" : opt}
                  </span>
                  {settings.messageRequestsFrom === opt && <Check size={15} className="text-pink-400" />}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold text-white">Allow Story replies from</p>
              {(['everyone', 'followers', 'off'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => updateSettings('storyRepliesFrom', opt)}
                  className="w-full flex items-center justify-between p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
                >
                  <span className="capitalize">
                    {opt === 'off' ? 'Turn off Story replies' : opt}
                  </span>
                  {settings.storyRepliesFrom === opt && <Check size={15} className="text-pink-400" />}
                </button>
              ))}
            </div>
            {renderToggleRow(
              'Read receipts',
              'Let people see when you have read their messages.',
              settings.readReceipts,
              (next) => updateSettings('readReceipts', next)
            )}
          </div>
        );

      case 'tags_mentions':
        return (
          <div className="space-y-3">
            <p className="text-xs font-bold text-white">Who can tag or @mention you</p>
            {(['everyone', 'following', 'none'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => updateSettings('tagsFrom', opt)}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
              >
                <span className="capitalize">
                  {opt === 'following' ? 'People you follow' : opt === 'none' ? 'No one' : 'Everyone'}
                </span>
                {settings.tagsFrom === opt && <Check size={15} className="text-pink-400" />}
              </button>
            ))}
            {renderToggleRow(
              'Manually approve tags',
              'Review tags before they appear on your profile.',
              settings.manualTagApproval,
              (next) => updateSettings('manualTagApproval', next)
            )}
          </div>
        );

      case 'comments':
        return (
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-white">Allow comments from</p>
            {(['everyone', 'following', 'followers'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => updateSettings('commentsFrom', opt)}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
              >
                <span className="capitalize">
                  {opt === 'following' ? 'People you follow' : opt === 'followers' ? 'Your followers' : 'Everyone'}
                </span>
                {settings.commentsFrom === opt && <Check size={15} className="text-pink-400" />}
              </button>
            ))}
          </div>
        );

      case 'sharing_reuse':
        return (
          <div className="space-y-2.5">
            {renderToggleRow(
              'Allow Story reshares',
              'Let followers reshare your public posts into their Stories.',
              settings.allowStoryReshare,
              (next) => updateSettings('allowStoryReshare', next)
            )}
            {renderToggleRow(
              'Allow Reel remixes',
              'Allow creators to remix your Reels with side-by-side clips.',
              settings.allowReelRemix,
              (next) => updateSettings('allowReelRemix', next)
            )}
          </div>
        );

      case 'avatar_interactions':
        return (
          <div className="space-y-2.5">
            <p className="text-xs text-zinc-400">
              Control who can include your avatar in stickers and Story replies.
            </p>
            {(['everyone', 'following', 'none'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => updateSettings('avatarInteractionsFrom', opt)}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
              >
                <span className="capitalize">
                  {opt === 'following' ? 'People you follow' : opt === 'none' ? 'Only me' : 'Everyone'}
                </span>
                {settings.avatarInteractionsFrom === opt && (
                  <Check size={15} className="text-pink-400" />
                )}
              </button>
            ))}
          </div>
        );

      case 'restricted':
        return renderUserChecklist(
          'restrictedIds',
          'Comments from restricted accounts are only visible to that person unless you approve them.',
          'Unrestrict',
          'Restrict',
          'bg-amber-600/80 text-white'
        );

      case 'limit_interactions':
        return (
          <div className="space-y-3">
            {renderToggleRow(
              'Limit unwanted interactions',
              'Temporarily hold comments and messages from new or non-following accounts.',
              settings.limitInteractionsEnabled,
              (next) => updateSettings('limitInteractionsEnabled', next)
            )}
            <div className="space-y-2">
              <p className="text-xs font-bold text-white">Duration</p>
              <div className="grid grid-cols-4 gap-2">
                {(['1d', '3d', '7d', '30d'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => updateSettings('limitInteractionsDuration', d)}
                    className={`py-2 rounded-xl text-xs font-semibold border ${
                      settings.limitInteractionsDuration === d
                        ? 'bg-pink-600/20 border-pink-500 text-pink-300'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );

      case 'hidden_words':
        return (
          <div className="space-y-3">
            {renderToggleRow(
              'Hide offensive comments',
              'Automatically filter commonly reported phrases from your comments.',
              settings.hideOffensiveComments,
              (next) => updateSettings('hideOffensiveComments', next)
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = newHiddenWord.trim().toLowerCase();
                if (!cleaned || settings.hiddenWords.includes(cleaned)) return;
                updateSettings('hiddenWords', [...settings.hiddenWords, cleaned]);
                setNewHiddenWord('');
                showToast(`Added "${cleaned}" to Hidden Words`);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={newHiddenWord}
                onChange={(e) => setNewHiddenWord(e.target.value)}
                placeholder="Add word or phrase..."
                className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-xs font-semibold text-white"
              >
                Add
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              {settings.hiddenWords.map((word) => (
                <span
                  key={word}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-700 text-xs text-zinc-200"
                >
                  <span>{word}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings(
                        'hiddenWords',
                        settings.hiddenWords.filter((w) => w !== word)
                      )
                    }
                    className="text-zinc-400 hover:text-white"
                    aria-label={`Remove ${word}`}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          </div>
        );

      case 'follow_invite':
        return (
          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2.5">
              <UserPlus size={22} className="text-pink-400" />
              <p className="text-sm font-bold text-white">Invite friends to Movixa</p>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Share your Movixa profile link so friends can find your posts, Stories, and Reels.
              </p>
              <button
                type="button"
                onClick={handleCopyInviteLink}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-purple-600 text-xs font-bold text-white"
              >
                Copy invite link
              </button>
            </div>
          </div>
        );

      case 'favorites':
        return renderUserChecklist(
          'favoriteIds',
          'Posts from your Favorites show up higher in your Home feed.',
          'Favorited',
          'Add',
          'bg-pink-600 text-white'
        );

      case 'muted':
        return renderUserChecklist(
          'mutedIds',
          'Muted accounts remain followed, but their posts and Stories are tucked away.',
          'Unmute',
          'Mute',
          'bg-zinc-700 text-white'
        );

      case 'content_preferences':
        return (
          <div className="space-y-3">
            <p className="text-xs font-bold text-white">Sensitive content control</p>
            {(['less', 'standard', 'more'] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => updateSettings('sensitiveContentLevel', level)}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
              >
                <span className="capitalize">{level}</span>
                {settings.sensitiveContentLevel === level && (
                  <Check size={15} className="text-pink-400" />
                )}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                updateSettings('sensitiveContentLevel', 'standard');
                showToast('Suggested content preferences reset');
              }}
              className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-pink-400"
            >
              Reset suggested content
            </button>
          </div>
        );

      case 'like_share_counts':
        return (
          <div className="space-y-2.5">
            {renderToggleRow(
              'Hide like counts',
              'Hide total like counts on posts and Reels across your feed.',
              settings.hideLikeCounts,
              (next) => updateSettings('hideLikeCounts', next)
            )}
            {renderToggleRow(
              'Hide share counts',
              'Keep share counts hidden on your profile posts and Reels.',
              settings.hideShareCounts,
              (next) => updateSettings('hideShareCounts', next)
            )}
          </div>
        );

      case 'device_permissions': {
        const formatPermLabel = (state: PermissionState) => {
          if (state === 'granted') return 'Allowed';
          if (state === 'denied') return 'Blocked in system settings';
          if (state === 'unavailable') return 'Not supported on this device';
          return 'Not yet requested';
        };
        const hasBlocked =
          livePerms.camera === 'denied' ||
          livePerms.microphone === 'denied' ||
          livePerms.notifications === 'denied';
        return (
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-zinc-900/70 border border-zinc-800 space-y-2">
              <p className="text-xs font-bold text-white">Live device status</p>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">Camera</span>
                  <span
                    className={
                      livePerms.camera === 'granted'
                        ? 'text-emerald-400 font-semibold'
                        : livePerms.camera === 'denied'
                        ? 'text-amber-400 font-semibold'
                        : 'text-zinc-400'
                    }
                  >
                    {formatPermLabel(livePerms.camera)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">Microphone</span>
                  <span
                    className={
                      livePerms.microphone === 'granted'
                        ? 'text-emerald-400 font-semibold'
                        : livePerms.microphone === 'denied'
                        ? 'text-amber-400 font-semibold'
                        : 'text-zinc-400'
                    }
                  >
                    {formatPermLabel(livePerms.microphone)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">Notifications</span>
                  <span
                    className={
                      livePerms.notifications === 'granted'
                        ? 'text-emerald-400 font-semibold'
                        : livePerms.notifications === 'denied'
                        ? 'text-amber-400 font-semibold'
                        : 'text-zinc-400'
                    }
                  >
                    {formatPermLabel(livePerms.notifications)}
                  </span>
                </div>
              </div>
              {hasBlocked && (
                <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5 leading-relaxed">
                  {livePerms.camera === 'denied'
                    ? getSettingsGuidanceText('camera')
                    : livePerms.microphone === 'denied'
                    ? getSettingsGuidanceText('microphone')
                    : getSettingsGuidanceText('notifications')}
                </p>
              )}
            </div>

            {renderToggleRow(
              'Camera',
              'Needed to record Reels and take Story photos inside Movixa.',
              settings.permCamera,
              (next) => updateSettings('permCamera', next)
            )}
            {renderToggleRow(
              'Microphone',
              'Needed for audio recording and voice calls in Messages.',
              settings.permMicrophone,
              (next) => updateSettings('permMicrophone', next)
            )}
            {renderToggleRow(
              'Photos & media',
              'Pick videos and images from your device library.',
              settings.permPhotos,
              (next) => updateSettings('permPhotos', next)
            )}
            {renderToggleRow(
              'Location',
              'Tag spots on posts, Stories, and Explore map.',
              settings.permLocation,
              (next) => updateSettings('permLocation', next)
            )}
          </div>
        );
      }

      case 'archiving_downloading':
        return (
          <div className="space-y-2.5">
            {renderToggleRow(
              'Save original photos',
              'Keep a copy of unedited uploads in your device preferences.',
              settings.saveOriginalPhotos,
              (next) => updateSettings('saveOriginalPhotos', next)
            )}
            {renderToggleRow(
              'Save Reels to device',
              'Allow downloading published Reels you create.',
              settings.saveReelsToDevice,
              (next) => updateSettings('saveReelsToDevice', next)
            )}
            {renderToggleRow(
              'Auto-archive Stories',
              'Archive Stories automatically after they expire.',
              settings.saveStoryToArchive,
              (next) => updateSettings('saveStoryToArchive', next)
            )}
          </div>
        );

      case 'accessibility':
        return (
          <div className="space-y-2.5">
            {renderToggleRow(
              'Auto captions',
              'Display generated caption overlays when watching Reels.',
              settings.captionsEnabled,
              (next) => updateSettings('captionsEnabled', next)
            )}
            {renderToggleRow(
              'Reduced motion',
              'Minimize decorative transitions across screens.',
              settings.reducedMotion,
              (next) => updateSettings('reducedMotion', next)
            )}
            {renderToggleRow(
              'High contrast text',
              'Boost text readability on darker backgrounds.',
              settings.highContrast,
              (next) => updateSettings('highContrast', next)
            )}
          </div>
        );

      case 'language':
        return (
          <div className="space-y-3">
            {['English', 'বাংলা (Bengali)', 'हिन्दी (Hindi)', 'Español', 'العربية', 'Français'].map(
              (lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => {
                    updateSettings('language', lang);
                    showToast(`Language set to ${lang}`);
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
                >
                  <span>{lang}</span>
                  {settings.language === lang && <Check size={15} className="text-pink-400" />}
                </button>
              )
            )}
            {renderToggleRow(
              'Auto-translate captions',
              'Offer one-tap translations for posts in other languages.',
              settings.autoTranslate,
              (next) => updateSettings('autoTranslate', next)
            )}
          </div>
        );

      case 'data_usage':
        return (
          <div className="space-y-2.5">
            {renderToggleRow(
              'Data saver',
              'Reduce video preload resolution when on mobile connections.',
              settings.dataSaver,
              (next) => updateSettings('dataSaver', next)
            )}
            {renderToggleRow(
              'Upload at highest quality',
              'Always preserve crisp resolution when publishing photos & Reels.',
              settings.highQualityUploads,
              (next) => updateSettings('highQualityUploads', next)
            )}
          </div>
        );

      case 'website_permissions':
        return (
          <div className="space-y-2.5">
            {renderToggleRow(
              'Save link history',
              'Keep track of external profile links you open in Movixa.',
              settings.browserHistorySaved,
              (next) => updateSettings('browserHistorySaved', next)
            )}
            <button
              type="button"
              onClick={() => showToast('In-app browsing cache cleared')}
              className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-white"
            >
              Clear browsing cache
            </button>
          </div>
        );

      case 'supervision':
        return (
          <div className="space-y-3">
            {renderToggleRow(
              'Enable Family Center supervision',
              'Set daily reminders and review privacy defaults for supervised profiles.',
              settings.supervisionEnabled,
              (next) => updateSettings('supervisionEnabled', next)
            )}
            <div className="space-y-2">
              <p className="text-xs font-bold text-white">Suggested daily cap</p>
              <div className="grid grid-cols-3 gap-2">
                {['30 min', '60 min', '90 min'].map((cap) => (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => updateSettings('supervisionDailyLimit', cap)}
                    className={`py-2 rounded-xl text-xs font-semibold border ${
                      settings.supervisionDailyLimit === cap
                        ? 'bg-pink-600/20 border-pink-500 text-pink-300'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    {cap}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );

      case 'orders_payments':
        return (
          <div className="p-6 text-center rounded-2xl bg-zinc-900/70 border border-zinc-800 space-y-2">
            <CreditCard size={24} className="mx-auto text-zinc-400" />
            <p className="text-xs font-bold text-white">No completed orders</p>
            <p className="text-[11px] text-zinc-400">
              {settings.subscriptionActive
                ? 'Your Movixa Plus preview status is active with no charges billed.'
                : 'Your payment history and active receipts will appear here.'}
            </p>
          </div>
        );

      case 'help': {
        const matches = FAQ_TOPICS.filter(
          (f) =>
            !helpQuery.trim() ||
            f.question.toLowerCase().includes(helpQuery.toLowerCase()) ||
            f.answer.toLowerCase().includes(helpQuery.toLowerCase())
        );
        return (
          <div className="space-y-3">
            <input
              type="text"
              value={helpQuery}
              onChange={(e) => setHelpQuery(e.target.value)}
              placeholder="Search help articles..."
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
            />
            <div className="space-y-2">
              {matches.map((topic) => (
                <div key={topic.id} className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1">
                  <p className="text-xs font-bold text-white">{topic.question}</p>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">{topic.answer}</p>
                </div>
              ))}
              {matches.length === 0 && (
                <p className="text-xs text-zinc-500 text-center py-4">No help topics matched.</p>
              )}
            </div>
          </div>
        );
      }

      case 'ai_support': {
        const selectedTopic = FAQ_TOPICS.find((t) => t.id === selectedFaqId) || FAQ_TOPICS[0];
        return (
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-zinc-900 border border-pink-500/25 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-pink-300">
                <Sparkles size={15} />
                <span>Quick Support Guide</span>
              </div>
              <p className="text-[11px] text-zinc-400">
                Tap any topic below for instant offline guidance on your Movixa account and settings.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FAQ_TOPICS.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setSelectedFaqId(topic.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors ${
                    selectedFaqId === topic.id
                      ? 'bg-pink-600 text-white border-pink-500'
                      : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:bg-zinc-800'
                  }`}
                >
                  {topic.question.replace('?', '')}
                </button>
              ))}
            </div>
            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-1.5">
              <p className="text-xs font-bold text-white">{selectedTopic.question}</p>
              <p className="text-xs text-zinc-300 leading-relaxed">{selectedTopic.answer}</p>
            </div>
          </div>
        );
      }

      case 'privacy_policy':
        return (
          <div className="space-y-3">
            {/* Header Summary */}
            <div className="p-4 rounded-2xl bg-zinc-900 border border-sky-500/25 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
                <ShieldCheck size={20} className="text-sky-400" />
              </div>
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-bold text-white">Movixa Privacy Policy</p>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Clear, honest standards explaining how Movixa protects your account, respects your
                  data, and keeps the platform safe.
                </p>
                <p className="text-[10px] text-sky-400 font-medium pt-0.5">
                  Last updated: December 2026
                </p>
              </div>
            </div>

            {/* Section 1: Safety & Legitimacy Statement */}
            <section className="p-4 rounded-2xl bg-zinc-900 border border-emerald-500/25 space-y-2">
              <div className="flex items-center gap-2">
                <ShieldCheck size={17} className="text-emerald-400 shrink-0" />
                <h3 className="text-xs font-bold text-white">1. Safety &amp; Legitimacy Statement</h3>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Movixa is a <span className="text-white font-semibold">legitimate social media application</span> built for sharing photos, stories, reels, and direct messages. Movixa is{' '}
                <span className="text-emerald-300 font-semibold">NOT a virus, malware, spyware, phishing tool, or scam</span>.
              </p>
              <p className="text-xs text-zinc-400 leading-relaxed">
                We do not bundle deceptive downloads, fake system warnings, or malicious scripts inside the app. Passwords are protected using salted PBKDF2-SHA256 hashing and are never stored in plain text.
              </p>
            </section>

            {/* Section 2: Data & Permissions */}
            <section className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2">
              <div className="flex items-center gap-2">
                <Lock size={17} className="text-pink-400 shrink-0" />
                <h3 className="text-xs font-bold text-white">2. Data &amp; Permissions</h3>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                To run core social features, Movixa stores only the information needed for your account and the content you choose to share:
              </p>
              <ul className="text-xs text-zinc-300 space-y-1.5 leading-relaxed">
                <li>
                  • <span className="text-white font-medium">Account &amp; Profile:</span> Username, display name, bio, avatar, and privacy preferences.
                </li>
                <li>
                  • <span className="text-white font-medium">Content &amp; Activity:</span> Posts, stories, reels, captions, likes, comments, follows, shares, and direct messages.
                </li>
                <li>
                  • <span className="text-white font-medium">Session Storage:</span> Only your non-sensitive profile snapshot is cached locally so you stay signed in across refreshes and offline states.
                </li>
                <li>
                  • <span className="text-white font-medium">No Hidden Spyware:</span> Movixa does not run covert background tracking or secret data harvesting.
                </li>
                <li>
                  • <span className="text-white font-medium">No Third-Party AI Permissions:</span> External third-party permissions (such as Meta AI) are not used or required. Camera, photo library, microphone, or location access is used only when you actively choose a feature that needs it.
                </li>
              </ul>
            </section>

            {/* Section 3: User Content & Responsibility Disclaimer */}
            <section className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2">
              <div className="flex items-center gap-2">
                <FileText size={17} className="text-amber-400 shrink-0" />
                <h3 className="text-xs font-bold text-white">
                  3. User Content &amp; Responsibility Disclaimer
                </h3>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                You are responsible for the posts, stories, reels, captions, messages, comments, links, and interactions you create or share on Movixa.
              </p>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Movixa provides the social platform as a service and is not liable for unauthorized third-party actions, external websites linked by users, user-to-user disputes, or misuse occurring outside platform controls. Always avoid sharing sensitive personal details (such as passwords or financial credentials) in public posts or direct messages.
              </p>
            </section>

            {/* Section 4: Account Control & Updates */}
            <section className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2">
              <div className="flex items-center gap-2">
                <UserCheck size={17} className="text-violet-400 shrink-0" />
                <h3 className="text-xs font-bold text-white">4. Account Control &amp; Updates</h3>
              </div>
              <ul className="text-xs text-zinc-300 space-y-1.5 leading-relaxed">
                <li>
                  • <span className="text-white font-medium">Edit Profile:</span> Update your name, bio, website, and avatar anytime from your Profile screen.
                </li>
                <li>
                  • <span className="text-white font-medium">Privacy Controls:</span> Switch between public and private account modes, manage blocked or restricted accounts, and control interactions from Settings.
                </li>
                <li>
                  • <span className="text-white font-medium">Sign Out &amp; Deletion:</span> Logging out immediately clears your active local session. To request permanent account and data deletion, contact the Movixa administrator or remove your content before closing your account.
                </li>
                <li>
                  • <span className="text-white font-medium">Policy Updates:</span> This Privacy Policy may be updated from time to time as Movixa adds features or improves security. Continued use of the app after updates means you accept the revised policy.
                </li>
              </ul>
            </section>

            {/* Quick Navigation Actions */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActiveDetail('privacy')}
                className="py-2.5 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-white transition-colors"
              >
                Account privacy
              </button>
              <button
                type="button"
                onClick={() => setActiveDetail('privacy_center')}
                className="py-2.5 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-emerald-500/30 text-xs font-semibold text-emerald-300 transition-colors"
              >
                Privacy Center
              </button>
            </div>
          </div>
        );

      case 'privacy_center':
        return (
          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-zinc-900 border border-emerald-500/25 space-y-2">
              <ShieldCheck size={22} className="text-emerald-400" />
              <p className="text-sm font-bold text-white">Your Movixa privacy safeguards</p>
              <ul className="text-xs text-zinc-300 space-y-1.5 leading-relaxed">
                <li>• Salted PBKDF2-SHA256 password hashing (no plaintext storage).</li>
                <li>• Local persistent session stores only your non-sensitive profile data.</li>
                <li>• Private account mode hides your profile behind a lock icon.</li>
                <li>• Logging out immediately clears your active local session.</li>
              </ul>
            </div>
          </div>
        );

      case 'account_status':
        return (
          <div className="space-y-2.5">
            <div className="p-4 rounded-2xl bg-zinc-900 border border-emerald-500/30 flex items-center gap-3">
              <ShieldCheck size={24} className="text-emerald-400 shrink-0" />
              <div>
                <p className="text-xs font-bold text-white">@{currentUser.username} is in good standing</p>
                <p className="text-[11px] text-zinc-400">All Movixa features are available.</p>
              </div>
            </div>
            {[
              'Removed content: None',
              'Recommendation eligibility: Active',
              'Features you cannot use: None',
            ].map((line) => (
              <div
                key={line}
                className="flex items-center justify-between p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-200"
              >
                <span>{line}</span>
                <Check size={14} className="text-emerald-400" />
              </div>
            ))}
          </div>
        );

      case 'about':
        return (
          <div className="space-y-2.5">
            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-center space-y-1">
              <p className="font-instagram text-3xl text-white">Movixa</p>
              <p className="text-xs text-zinc-400">Version 2.4.0</p>
            </div>
            {['Terms of Use', 'Privacy Policy', 'Community Guidelines', 'Open-source licenses'].map(
              (item) =>
                item === 'Privacy Policy' ? (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setActiveDetail('privacy_policy')}
                    className="w-full p-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200 flex items-center justify-between transition-colors"
                  >
                    <span>{item}</span>
                    <ChevronRight size={14} className="text-zinc-500" />
                  </button>
                ) : (
                  <div
                    key={item}
                    className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 flex items-center justify-between"
                  >
                    <span>{item}</span>
                    <Check size={13} className="text-zinc-500" />
                  </div>
                )
            )}
          </div>
        );

      case 'also_from_apps':
        return (
          <div className="space-y-2.5">
            {[
              { name: 'Movixa Reels Studio', desc: 'Multi-clip editor, voice-overs, and audio mixing.' },
              { name: 'Movixa Stories Editor', desc: 'Freehand drawing, mentions, stickers, and song previews.' },
              { name: 'Movixa Explore Map', desc: 'Discover photos and Reels tagged by location.' },
            ].map((app) => (
              <div
                key={app.name}
                className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-1"
              >
                <p className="text-xs font-bold text-white">{app.name}</p>
                <p className="text-[11px] text-zinc-400">{app.desc}</p>
              </div>
            ))}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="absolute inset-0 z-50 bg-black flex flex-col text-white animate-in slide-in-from-right duration-200 select-none">
      {/* Top Bar */}
      <div className="flex items-center gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-zinc-900 shrink-0 bg-black">
        <button
          type="button"
          onClick={() => {
            if (activeDetail) {
              setActiveDetail(null);
            } else {
              onClose();
            }
          }}
          className="p-1.5 -ml-1 rounded-full hover:bg-zinc-900 text-white transition-colors"
          aria-label="Back"
        >
          <ArrowLeft size={22} />
        </button>
        <h2 className="font-bold text-base text-white truncate">{activeTitle}</h2>
      </div>

      {/* Inline Toast Banner */}
      {toast && (
        <div className="mx-3 mt-2 px-3 py-2 rounded-xl bg-pink-500/20 border border-pink-500/40 text-pink-200 text-xs flex items-center gap-2 shrink-0">
          <Check size={14} className="shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-3 py-3 pb-10">
        {activeDetail ? (
          renderDetailView()
        ) : (
          <div className="space-y-5">
            {/* Live Search Bar */}
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search"
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-9 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            {filteredSections.length === 0 ? (
              <div className="py-12 text-center text-zinc-500 space-y-1">
                <Search size={24} className="mx-auto text-zinc-600" />
                <p className="text-xs font-semibold text-zinc-300">No matching settings</p>
                <p className="text-[11px]">Try searching privacy, saved, language, or help.</p>
              </div>
            ) : (
              filteredSections.map((section) => (
                <div key={section.title} className="space-y-1">
                  <p className="px-1 pb-1 text-[11px] font-semibold text-zinc-400 tracking-wide">
                    {section.title}
                  </p>
                  <div className="divide-y divide-zinc-900/80 rounded-2xl bg-zinc-950/60 overflow-hidden">
                    {section.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveDetail(item.id)}
                        className="w-full flex items-center justify-between gap-3 px-2 py-3 hover:bg-zinc-900/80 active:bg-zinc-900 transition-colors text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="shrink-0">{item.icon}</span>
                          <div className="min-w-0">
                            <p className="text-sm text-white truncate">{item.label}</p>
                            {item.subtitle && (
                              <p className="text-[11px] text-zinc-400 truncate">
                                {item.subtitle}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.valueBadge && (
                            <span className="text-[11px] text-zinc-400">{item.valueBadge}</span>
                          )}
                          <ChevronRight size={16} className="text-zinc-500" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}

            {/* Login Footer */}
            {!searchQuery && (
              <div className="pt-2 border-t border-zinc-900 space-y-1">
                <p className="px-1 pb-1 text-[11px] font-semibold text-zinc-400">Login</p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddAccount();
                  }}
                  className="w-full flex items-center gap-3 px-2 py-3 rounded-xl hover:bg-zinc-900 text-sm font-medium text-blue-400 transition-colors"
                >
                  <PlusCircle size={18} />
                  <span>Add account</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLogout();
                  }}
                  className="w-full flex items-center gap-3 px-2 py-3 rounded-xl hover:bg-red-950/30 text-sm font-semibold text-red-400 transition-colors"
                >
                  <LogOut size={18} />
                  <span>Log out {currentUser.username}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
