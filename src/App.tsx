import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { DocumentSnapshot } from 'firebase/firestore';
import { PhoneHeader, PhoneBottomNav, AppTab } from './components/Navigation';
import { TodayVibesBar } from './components/TodayVibesBar';
import { FeedPostCard } from './components/FeedPostCard';
import { ReelsViewer } from './components/ReelsViewer';
import { ExploreAndMap } from './components/ExploreAndMap';
import { DirectMessages } from './components/DirectMessages';
import { ProfileView } from './components/ProfileView';
import { StoryViewerModal } from './components/StoryViewerModal';
import { CreateModal } from './components/CreateModal';
import { CommentDrawer } from './components/CommentDrawer';
import { ShareModal } from './components/ShareModal';
import { NotificationsModal } from './components/NotificationsModal';
import { EditProfileModal } from './components/EditProfileModal';
import { UserProfileModal } from './components/UserProfileModal';
import { ExplorePostViewerModal } from './components/ExplorePostViewerModal';
import { SplashScreen } from './components/SplashScreen';
import { LoginScreen } from './components/LoginScreen';
import { OnboardingPermissionsModal } from './components/OnboardingPermissionsModal';
import { ReelCreationStudio } from './components/ReelCreationStudio';
import { StoryCreationFlow } from './components/StoryCreationFlow';
import {
  Comment,
  LocationTag,
  NotificationItem,
  Post,
  Reel,
  ReelDraft,
  TodayVibeStory,
  User,
  UserNote,
  Conversation,
  DirectMessage,
  GroupChatItem,
  UserPresenceState,
} from './types';
import {
  loadPersistedSession,
  savePersistedSession,
  clearPersistedSession,
  upsertPublicProfile,
  subscribePublicProfiles,
} from './utils/movixaAuth';
import { hasCompletedOnboardingPermissions } from './utils/movixaPermissions';
import {
  deduplicateConversations,
  getCanonicalThreadId,
  isFakeAccountId,
  isFakeUsername,
  loadPersistedConversations,
  savePersistedConversations,
  loadPersistedUserContent,
  savePersistedUserContent,
} from './utils/movixaMessages';
import {
  exitAndroidApp,
  pushNavHistory,
  registerBackNavigation,
  useBackHandler,
} from './utils/backNavigation';
import { audioFocusManager } from './utils/audioFocusManager';
import { isStoryExpired } from './utils/postTimestamp';
import {
  deletePersistedNote,
  isNoteExpired,
  loadPersistedNote,
  savePersistedNote,
} from './utils/movixaNotes';
import {
  getMyChatFlags,
  markConversationDelivered,
  markThreadMessagesRead,
  publishUserPresence,
  reactToRealtimeMessage,
  sendRealtimeMessage,
  startPresenceHeartbeat,
  subscribeAllPresence,
  subscribeThreadMessages,
  subscribeUserConversations,
  subscribeUserGroupChats,
} from './utils/movixaRealtimeChat';
import {
  EngagementSnapshot,
  CommentReplyTarget,
  isAllowedNotification,
  subscribeEngagement,
  toggleFollowOrRequest,
  acceptFollowRequest,
  declineFollowRequest,
  removeFollowerRelation,
  toggleBlockUser,
  recordUniqueView,
  toggleLikeRelation,
  toggleCommentLikeRelation,
  createRealComment,
  deleteRealComment,
  recordRealShare,
  markNotificationReadInDb,
  markAllNotificationsReadInDb,
} from './utils/movixaEngagement';
import {
  DEFAULT_REELS_PAGE_SIZE,
  StoredReelRecord,
  buildOrderedReelsFeed,
  deletePostFromDb,
  deleteReelFromDb,
  fetchEligibleReelsPage,
  fetchSharedPosts,
  isVideoPost,
  postToReel,
  publishPostToDb,
  publishReelToDb,
  reelToPost,
  syncLocalReelsToDb,
} from './utils/movixaReels';
import {
  Smartphone,
  Maximize2,
  LogOut,
  Sparkles,
} from 'lucide-react';

const EMPTY_ENGAGEMENT: EngagementSnapshot = {
  follows: [],
  followRequests: [],
  blocks: [],
  likes: [],
  views: [],
  comments: [],
  shares: [],
  notifications: [],
};

export default function App() {
  // App Lifecycle Stages: 'splash' -> 'login' -> 'app'
  const [appStage, setAppStage] = useState<'splash' | 'login' | 'app'>('splash');
  const [isPhoneFrame, setIsPhoneFrame] = useState(true);

  // Navigation tab inside the app + history stack for step-by-step back navigation
  const [currentTab, setCurrentTab] = useState<AppTab>('home');
  const [tabHistory, setTabHistory] = useState<AppTab[]>([]);
  const [exitToast, setExitToast] = useState(false);
  const lastBackPressRef = useRef<number>(0);
  const exitToastTimerRef = useRef<number | null>(null);

  // Core Data States (hydrate persisted non-sensitive session across refreshes & offline)
  const [user, setUser] = useState<User | null>(() => loadPersistedSession()?.user ?? null);
  const [loginResetKey, setLoginResetKey] = useState(0);
  const [stories, setStories] = useState<TodayVibeStory[]>(() => {
    const initial = loadPersistedSession()?.user;
    return initial ? loadPersistedUserContent(initial.id).stories : [];
  });
  const [basePosts, setBasePosts] = useState<Post[]>(() => {
    const initial = loadPersistedSession()?.user;
    return initial ? loadPersistedUserContent(initial.id).posts : [];
  });
  const [baseReels, setBaseReels] = useState<Reel[]>(() => {
    const initial = loadPersistedSession()?.user;
    return initial ? loadPersistedUserContent(initial.id).reels : [];
  });
  const [remoteReels, setRemoteReels] = useState<StoredReelRecord[]>([]);
  const [remotePosts, setRemotePosts] = useState<Post[]>([]);
  const [reelsHasMore, setReelsHasMore] = useState(true);
  const [reelsLoading, setReelsLoading] = useState(false);
  const [reelsRefreshing, setReelsRefreshing] = useState(false);
  const [reelsLoadingMore, setReelsLoadingMore] = useState(false);
  const [ownCycleHiddenIds, setOwnCycleHiddenIds] = useState<Set<string>>(() => new Set());
  const reelsCursorRef = useRef<DocumentSnapshot | null>(null);
  const reelsFetchInFlightRef = useRef(false);
  const seenReelIdsRef = useRef<Set<string>>(new Set());
  const seenOwnReelIdsRef = useRef<Set<string>>(new Set());
  const reelsBackfilledForUserRef = useRef<string | null>(null);
  const reelsLastFetchedAtRef = useRef<number>(0);
  const remoteReelsRef = useRef<StoredReelRecord[]>(remoteReels);
  remoteReelsRef.current = remoteReels;
  const baseReelsRef = useRef<Reel[]>(baseReels);
  baseReelsRef.current = baseReels;
  const basePostsRef = useRef<Post[]>(basePosts);
  basePostsRef.current = basePosts;
  const [activeUserNote, setActiveUserNote] = useState<UserNote | null>(() => {
    const initial = loadPersistedSession()?.user;
    return initial ? loadPersistedNote(initial.id) : null;
  });
  const loadSavedIds = (userId: string | undefined, kind: 'posts' | 'reels'): Set<string> => {
    if (!userId) return new Set();
    try {
      const raw = localStorage.getItem(`movixa_saved_v1_${userId}`);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw) as { posts?: string[]; reels?: string[] };
      const arr = kind === 'posts' ? parsed.posts : parsed.reels;
      return new Set(Array.isArray(arr) ? arr.filter((id) => typeof id === 'string') : []);
    } catch {
      return new Set();
    }
  };
  const [savedPostIds, setSavedPostIds] = useState<Set<string>>(() =>
    loadSavedIds(loadPersistedSession()?.user?.id, 'posts')
  );
  const [savedReelIds, setSavedReelIds] = useState<Set<string>>(() =>
    loadSavedIds(loadPersistedSession()?.user?.id, 'reels')
  );
  const [showOnboardingPermissions, setShowOnboardingPermissions] = useState<boolean>(false);
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const initial = loadPersistedSession()?.user;
    return initial ? loadPersistedConversations(initial.id) : [];
  });
  const [presenceByUserId, setPresenceByUserId] = useState<Record<string, UserPresenceState>>({});
  const [publicProfilesDirectory, setPublicProfilesDirectory] = useState<User[]>([]);
  const [groupChats, setGroupChats] = useState<GroupChatItem[]>([]);
  const [inFlightFollowIds, setInFlightFollowIds] = useState<Set<string>>(() => new Set());
  const [activeOpenConvId, setActiveOpenConvId] = useState<string>('');
  const [chatSendError, setChatSendError] = useState<string | null>(null);
  const [engagement, setEngagement] = useState<EngagementSnapshot>(EMPTY_ENGAGEMENT);

  // Modals & Drawers
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createModalTab, setCreateModalTab] = useState<'vibe' | 'post' | 'reel' | 'status'>('vibe');
  const [showStoryCreator, setShowStoryCreator] = useState(false);
  const [showReelStudio, setShowReelStudio] = useState(false);
  const [savedDrafts, setSavedDrafts] = useState<ReelDraft[]>(() => {
    try {
      const d = localStorage.getItem('movixa_reel_drafts');
      return d ? JSON.parse(d) : [];
    } catch {
      return [];
    }
  });
  const [commentTargetId, setCommentTargetId] = useState<string | null>(null);
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null);
  const [navNotice, setNavNotice] = useState<string | null>(null);
  const navNoticeTimerRef = useRef<number | null>(null);
  const [shareTarget, setShareTarget] = useState<Post | Reel | null>(null);
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [viewedUser, setViewedUser] = useState<User | null>(null);
  const [exploreViewerPostId, setExploreViewerPostId] = useState<string | null>(null);
  const [exploreViewerReelId, setExploreViewerReelId] = useState<string | null>(null);
  const [viewerReturnLabel, setViewerReturnLabel] = useState<string>('Back');

  const handleSaveDraft = (draft: ReelDraft) => {
    setSavedDrafts((prev) => {
      const next = [draft, ...prev.filter((d) => d.id !== draft.id)];
      try {
        localStorage.setItem('movixa_reel_drafts', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleDeleteDraft = (draftId: string) => {
    setSavedDrafts((prev) => {
      const next = prev.filter((d) => d.id !== draftId);
      try {
        localStorage.setItem('movixa_reel_drafts', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Selected Location for Map View Jump
  const [selectedMapLocation, setSelectedMapLocation] = useState<LocationTag | null>(null);

  // GMP Quota Defense State (Section 8 Case A)
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => {
      setQuotaExceeded(true);
    };
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  // Keep persisted non-sensitive session profile synced across updates & offline mode
  useEffect(() => {
    if (user) {
      savePersistedSession(user);
    }
  }, [user]);

  // Keep Firestore /publicProfiles directory updated so this account is searchable everywhere
  useEffect(() => {
    if (!user?.id || !user?.username) return;
    void upsertPublicProfile(user);
  }, [
    user?.id,
    user?.username,
    user?.name,
    user?.avatar,
    user?.bio,
    user?.todayVibeStatus,
    user?.statusEmoji,
    user?.verified,
    user?.isPrivate,
  ]);

  // Persist user-created real stories/posts/reels per account (never mock seeds)
  useEffect(() => {
    if (!user?.id) return;
    savePersistedUserContent(user.id, {
      stories,
      posts: basePosts,
      reels: baseReels,
    });
  }, [user?.id, stories, basePosts, baseReels]);

  // Automatically expire and delete stories & notes older than 24 hours
  useEffect(() => {
    const pruneExpired = () => {
      const now = Date.now();
      setStories((prev) => {
        const next = prev.filter((s) => !isStoryExpired(s, now));
        return next.length === prev.length ? prev : next;
      });
      setActiveUserNote((prev) => {
        if (!prev) return null;
        if (isNoteExpired(prev, now)) {
          if (user?.id) deletePersistedNote(user.id);
          setUser((u) => (u ? { ...u, todayVibeStatus: undefined, note: undefined } : u));
          return null;
        }
        return prev;
      });
    };
    pruneExpired();
    const timer = window.setInterval(pruneExpired, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') pruneExpired();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user?.id]);

  // Persist deduplicated real conversations per account
  useEffect(() => {
    if (!user?.id) return;
    savePersistedConversations(user.id, conversations);
  }, [user?.id, conversations]);

  // Persist bookmarked posts & reels per account across reloads and restarts
  useEffect(() => {
    if (!user?.id) return;
    try {
      localStorage.setItem(
        `movixa_saved_v1_${user.id}`,
        JSON.stringify({
          posts: Array.from(savedPostIds),
          reels: Array.from(savedReelIds),
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [user?.id, savedPostIds, savedReelIds]);

  // Live refs so native Android backButton & popstate register ONCE (zero race window)
  const navStateRef = useRef({
    appStage,
    hasUser: Boolean(user),
    currentTab,
    tabHistory,
  });
  navStateRef.current = {
    appStage,
    hasUser: Boolean(user),
    currentTab,
    tabHistory,
  };

  // Tab navigation helper pushing both internal navStack and WebView history
  const navigateToTab = useCallback(
    (nextTab: AppTab) => {
      if (nextTab === currentTab) return;
      audioFocusManager.stopAll();
      setSelectedMapLocation(null);
      setTabHistory((prev) => {
        const trimmed = prev[prev.length - 1] === currentTab ? prev : [...prev, currentTab];
        return trimmed.slice(-30);
      });
      pushNavHistory(`tab:${nextTab}`);
      if (nextTab === 'reels') {
        setOwnCycleHiddenIds(new Set(seenOwnReelIdsRef.current));
      }
      setCurrentTab(nextTab);
    },
    [currentTab]
  );

  // Register top-level modal / overlay back handlers with strict priority ordering (Step A)
  useBackHandler(commentTargetId !== null, () => setCommentTargetId(null), 35);
  useBackHandler(shareTarget !== null, () => setShareTarget(null), 35);
  useBackHandler(showEditProfileModal, () => setShowEditProfileModal(false), 28);
  useBackHandler(viewedUser !== null, () => setViewedUser(null), 26);
  useBackHandler(showNotificationsModal, () => setShowNotificationsModal(false), 25);
  useBackHandler(activeStoryIndex !== null, () => setActiveStoryIndex(null), 24);
  useBackHandler(
    exploreViewerReelId !== null,
    () => {
      audioFocusManager.stopAll();
      setExploreViewerReelId(null);
    },
    22
  );
  useBackHandler(showCreateModal, () => setShowCreateModal(false), 20);
  useBackHandler(showStoryCreator, () => setShowStoryCreator(false), 20);
  useBackHandler(showReelStudio, () => setShowReelStudio(false), 20);

  // Global Android hardware/edge-swipe back listener (mounted once for entire app lifecycle)
  useEffect(() => {
    const unsub = registerBackNavigation(() => {
      const state = navStateRef.current;

      // Do not exit prematurely during splash/login transitions
      if (state.appStage !== 'app' || !state.hasUser) {
        return true;
      }

      // Step B: Pop previous tab from navStack first
      if (state.tabHistory.length > 0) {
        audioFocusManager.stopAll();
        const prevTab = state.tabHistory[state.tabHistory.length - 1];
        setTabHistory((prev) => prev.slice(0, -1));
        setCurrentTab(prevTab);
        return true;
      }

      // Step B fallback: Any non-Home tab returns directly to Home instead of exiting
      if (state.currentTab !== 'home') {
        audioFocusManager.stopAll();
        setCurrentTab('home');
        return true;
      }

      // Step C: Already on Home tab with no open overlays and empty navStack
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        exitAndroidApp();
        return false;
      }
      lastBackPressRef.current = now;
      setExitToast(true);
      if (exitToastTimerRef.current) {
        window.clearTimeout(exitToastTimerRef.current);
      }
      exitToastTimerRef.current = window.setTimeout(() => {
        setExitToast(false);
      }, 2000);
      return true;
    });

    return () => {
      unsub();
      if (exitToastTimerRef.current) {
        window.clearTimeout(exitToastTimerRef.current);
        exitToastTimerRef.current = null;
      }
    };
  }, []);

  // Subscribe to real Firestore engagement records (zero simulated timers or fake counters)
  useEffect(() => {
    if (!user?.id) {
      setEngagement(EMPTY_ENGAGEMENT);
      return;
    }
    const unsub = subscribeEngagement(user.id, (partial) => {
      setEngagement((prev) => ({ ...prev, ...partial }));
    });
    return () => {
      unsub();
    };
  }, [user?.id]);

  // Real-time presence heartbeat, live presence listener, public profiles directory & group chats
  useEffect(() => {
    if (!user?.id) {
      setPresenceByUserId({});
      setPublicProfilesDirectory([]);
      setGroupChats([]);
      return;
    }
    const stopHeartbeat = startPresenceHeartbeat(user.id);
    const unsubPresence = subscribeAllPresence((map) => {
      setPresenceByUserId(map);
    });
    const unsubProfiles = subscribePublicProfiles((profiles) => {
      setPublicProfilesDirectory(profiles);
    });
    const unsubGroups = subscribeUserGroupChats(user.id, (groups) => {
      setGroupChats(groups);
    });
    return () => {
      stopHeartbeat();
      unsubPresence();
      unsubProfiles();
      unsubGroups();
    };
  }, [user?.id]);

  // Live ref for activeOpenConvId inside inbox snapshot listener
  const activeOpenConvIdRef = useRef<string>('');
  activeOpenConvIdRef.current = activeOpenConvId;

  // Real-time Firestore inbox listener (pushes incoming messages & unread counts instantly)
  useEffect(() => {
    if (!user?.id) return;
    const unsub = subscribeUserConversations(user.id, (remoteConvs) => {
      setConversations((prev) => {
        const prevById = new Map<string, Conversation>();
        prev.forEach((c) => prevById.set(c.id, c));

        const mergedRemote = remoteConvs.map((rc) => {
          const local = prevById.get(rc.id);
          // Mark latest incoming message as delivered when inbox receives it while unopened
          if (rc.id !== activeOpenConvIdRef.current) {
            void markConversationDelivered(rc, user.id);
          }
          return {
            ...rc,
            messages: local?.messages || [],
          };
        });

        // Keep any newly started local thread not yet committed to backend (e.g., empty draft or failed send)
        const remoteIds = new Set(remoteConvs.map((r) => r.id));
        const localOnly = prev.filter(
          (c) =>
            !remoteIds.has(c.id) &&
            (c.messages.some((m) => m.status === 'sending' || m.status === 'failed') ||
              c.messages.length === 0)
        );

        return deduplicateConversations([...mergedRemote, ...localOnly], user.id);
      });
    });
    return () => {
      unsub();
    };
  }, [user?.id]);

  // Real-time Firestore listener for the currently open chat thread + automatic read receipts
  const conversationsRef = useRef<Conversation[]>(conversations);
  conversationsRef.current = conversations;

  useEffect(() => {
    if (!user?.id || !activeOpenConvId) return;
    const unsub = subscribeThreadMessages(
      activeOpenConvId,
      (remoteMessages) => {
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== activeOpenConvId) return c;
            const remoteIds = new Set(remoteMessages.map((m) => m.id));
            // Keep pending/failed outgoing messages visible so nothing ever vanishes silently
            const pendingLocal = c.messages.filter(
              (m) =>
                !remoteIds.has(m.id) &&
                (m.status === 'sending' || m.status === 'failed')
            );
            const combined = [...remoteMessages, ...pendingLocal];
            return { ...c, messages: combined };
          })
        );

        const convObj = conversationsRef.current.find((c) => c.id === activeOpenConvId);
        if (convObj) {
          void markThreadMessagesRead(convObj, user.id, remoteMessages);
        }
      },
      (errMsg) => {
        setChatSendError(`Message sync error: ${errMsg}`);
      }
    );
    return () => {
      unsub();
    };
  }, [user?.id, activeOpenConvId]);

  // Derive social graph strictly from real Firestore follow edges
  const followingIds = useMemo(() => {
    const set = new Set<string>();
    if (!user?.id) return set;
    engagement.follows.forEach((f) => {
      if (f.followerId === user.id && f.followingId !== user.id) {
        set.add(f.followingId);
      }
    });
    return set;
  }, [engagement.follows, user?.id]);

  const followerIds = useMemo(() => {
    const set = new Set<string>();
    if (!user?.id) return set;
    engagement.follows.forEach((f) => {
      if (f.followingId === user.id && f.followerId !== user.id) {
        set.add(f.followerId);
      }
    });
    return set;
  }, [engagement.follows, user?.id]);

  const blockedIds = useMemo(() => {
    const set = new Set<string>();
    if (!user?.id) return set;
    engagement.blocks.forEach((b) => {
      if (b.blockerId === user.id && b.blockedId !== user.id) {
        set.add(b.blockedId);
      }
    });
    return set;
  }, [engagement.blocks, user?.id]);

  const requestedByMeIds = useMemo(() => {
    const set = new Set<string>();
    if (!user?.id) return set;
    engagement.followRequests.forEach((r) => {
      if (r.requesterId === user.id && r.targetId !== user.id) {
        set.add(r.targetId);
      }
    });
    return set;
  }, [engagement.followRequests, user?.id]);

  const getFollowerCount = useCallback(
    (uid: string) =>
      engagement.follows.filter((f) => f.followingId === uid && f.followerId !== uid).length,
    [engagement.follows]
  );

  const getFollowingCount = useCallback(
    (uid: string) =>
      engagement.follows.filter((f) => f.followerId === uid && f.followingId !== uid).length,
    [engagement.follows]
  );

  // Known real user directory strictly from live Firestore publicProfiles & real activity (never mock users)
  const knownUsersMap = useMemo(() => {
    const map = new Map<string, User>();
    publicProfilesDirectory.forEach((p) => {
      if (p?.id && !isFakeAccountId(p.id) && !isFakeUsername(p.username)) {
        map.set(p.id, p);
      }
    });
    if (user && !isFakeAccountId(user.id) && !isFakeUsername(user.username)) {
      map.set(user.id, user);
    }
    engagement.followRequests.forEach((req) => {
      if (
        req.requesterId &&
        !isFakeAccountId(req.requesterId) &&
        !isFakeUsername(req.requesterUsername) &&
        !map.has(req.requesterId)
      ) {
        map.set(req.requesterId, {
          id: req.requesterId,
          username: req.requesterUsername,
          name: req.requesterName || req.requesterUsername,
          avatar: req.requesterAvatar,
          bio: '',
          verified: Boolean(req.requesterVerified),
          followersCount: 0,
          followingCount: 0,
          postsCount: 0,
        });
      }
    });
    engagement.notifications.forEach((n) => {
      if (
        n.user?.id &&
        !isFakeAccountId(n.user.id) &&
        !isFakeUsername(n.user.username) &&
        !map.has(n.user.id)
      ) {
        map.set(n.user.id, n.user);
      }
    });
    conversations.forEach((c) => {
      if (
        c.participant?.id &&
        !isFakeAccountId(c.participant.id) &&
        !isFakeUsername(c.participant.username) &&
        !map.has(c.participant.id)
      ) {
        map.set(c.participant.id, c.participant);
      }
    });
    basePosts.forEach((p) => {
      if (
        p.userId &&
        !isFakeAccountId(p.userId) &&
        !isFakeUsername(p.username) &&
        !map.has(p.userId)
      ) {
        map.set(p.userId, {
          id: p.userId,
          username: p.username,
          name: p.username,
          avatar: p.userAvatar,
          bio: '',
          verified: Boolean(p.verified),
          followersCount: 0,
          followingCount: 0,
          postsCount: 0,
        });
      }
    });
    baseReels.forEach((r) => {
      if (
        r.userId &&
        !isFakeAccountId(r.userId) &&
        !isFakeUsername(r.username) &&
        !map.has(r.userId)
      ) {
        map.set(r.userId, {
          id: r.userId,
          username: r.username,
          name: r.username,
          avatar: r.userAvatar,
          bio: '',
          verified: Boolean(r.verified),
          followersCount: 0,
          followingCount: 0,
          postsCount: 0,
        });
      }
    });
    remoteReels.forEach((r) => {
      if (
        r.userId &&
        !isFakeAccountId(r.userId) &&
        !isFakeUsername(r.username) &&
        !map.has(r.userId)
      ) {
        map.set(r.userId, {
          id: r.userId,
          username: r.username,
          name: r.username,
          avatar: r.userAvatar,
          bio: '',
          verified: Boolean(r.verified),
          followersCount: 0,
          followingCount: 0,
          postsCount: 0,
        });
      }
    });
    return map;
  }, [
    user,
    publicProfilesDirectory,
    engagement.followRequests,
    engagement.notifications,
    conversations,
    basePosts,
    baseReels,
    remoteReels,
  ]);

  const privateUserIds = useMemo(() => {
    const set = new Set<string>();
    knownUsersMap.forEach((u, id) => {
      if (u.isPrivate) {
        set.add(id);
      }
    });
    return set;
  }, [knownUsersMap]);

  const loadReelsFeedPage = useCallback(
    async (mode: 'initial' | 'refresh' | 'more') => {
      if (!user?.id || reelsFetchInFlightRef.current) return;
      if (mode === 'more' && !reelsHasMore) return;

      reelsFetchInFlightRef.current = true;
      if (mode === 'initial') setReelsLoading(true);
      if (mode === 'refresh') setReelsRefreshing(true);
      if (mode === 'more') setReelsLoadingMore(true);

      try {
        if (mode === 'refresh') {
          setOwnCycleHiddenIds(new Set(seenOwnReelIdsRef.current));
        }

        let cursor = mode === 'more' ? reelsCursorRef.current : null;
        let hasMore = true;
        const collected: StoredReelRecord[] = [];
        const maxAttempts = mode === 'more' ? 2 : 3;

        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          const result = await fetchEligibleReelsPage({
            currentUserId: user.id,
            followingIds,
            privateUserIds,
            blockedIds,
            cursor,
            pageSize: DEFAULT_REELS_PAGE_SIZE,
          });
          collected.push(...result.reels);
          cursor = result.nextCursor;
          hasMore = result.hasMore;
          if (!hasMore || !cursor || collected.length >= 4) {
            break;
          }
        }

        reelsCursorRef.current = cursor;
        setReelsHasMore(hasMore);

        setRemoteReels((prev) => {
          if (mode === 'initial' || mode === 'refresh') {
            const nextMap = new Map<string, StoredReelRecord>();
            collected.forEach((r) => {
              if (!nextMap.has(r.id)) nextMap.set(r.id, r);
            });
            return Array.from(nextMap.values());
          }
          const seen = new Set(prev.map((r) => r.id));
          const unseenBatch: StoredReelRecord[] = [];
          const seenBatch: StoredReelRecord[] = [];
          collected.forEach((r) => {
            if (seen.has(r.id)) return;
            seen.add(r.id);
            if (seenReelIdsRef.current.has(r.id)) {
              seenBatch.push(r);
            } else {
              unseenBatch.push(r);
            }
          });
          return [...prev, ...unseenBatch, ...seenBatch];
        });
      } catch (err) {
        console.warn('loadReelsFeedPage error:', err instanceof Error ? err.message : String(err));
      } finally {
        reelsLastFetchedAtRef.current = Date.now();
        reelsFetchInFlightRef.current = false;
        setReelsLoading(false);
        setReelsRefreshing(false);
        setReelsLoadingMore(false);
      }
    },
    [user?.id, followingIds, privateUserIds, blockedIds, reelsHasMore]
  );

  const loadReelsFeedPageRef = useRef(loadReelsFeedPage);
  loadReelsFeedPageRef.current = loadReelsFeedPage;

  // Fetch shared published reels once per account sign-in and backfill any local hosted reels
  useEffect(() => {
    if (!user?.id) return;
    if (reelsBackfilledForUserRef.current === user.id) return;
    reelsBackfilledForUserRef.current = user.id;

    let cancelled = false;
    (async () => {
      try {
        await syncLocalReelsToDb(baseReelsRef.current, basePostsRef.current);
      } catch {
        // Ignore backfill errors and still fetch remote reels
      }
      if (!cancelled) {
        const [sharedPosts] = await Promise.all([
          fetchSharedPosts(30),
          loadReelsFeedPageRef.current('initial'),
        ]);
        if (!cancelled && sharedPosts.length > 0) {
          setRemotePosts(sharedPosts);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Refresh reels on tab re-entry when never loaded or stale (> 15s), without looping on empty DB
  useEffect(() => {
    if (currentTab !== 'reels' || !user?.id) return;
    const ageMs = Date.now() - reelsLastFetchedAtRef.current;
    if (reelsLastFetchedAtRef.current === 0 || ageMs > 15_000) {
      void loadReelsFeedPageRef.current(
        remoteReelsRef.current.length === 0 ? 'initial' : 'refresh'
      );
    }
  }, [currentTab, user?.id]);

  const handleReelSeen = useCallback(
    (reel: Reel) => {
      seenReelIdsRef.current.add(reel.id);
      if (user?.id && reel.userId === user.id) {
        seenOwnReelIdsRef.current.add(reel.id);
      }
    },
    [user?.id]
  );

  // Real other accounts discovered from Firestore (empty array when none exist yet)
  const users = useMemo<User[]>(() => {
    const list: User[] = [];
    knownUsersMap.forEach((u) => {
      if (!user || u.id !== user.id) {
        list.push(u);
      }
    });
    return list;
  }, [knownUsersMap, user]);

  const getFollowersListFor = useCallback(
    (uid: string): User[] => {
      const list: User[] = [];
      const seen = new Set<string>();
      engagement.follows.forEach((f) => {
        if (f.followingId === uid && f.followerId !== uid && !seen.has(f.followerId)) {
          seen.add(f.followerId);
          const found = knownUsersMap.get(f.followerId);
          if (found) {
            list.push({ ...found, isFollowing: followingIds.has(f.followerId) });
          }
        }
      });
      return list;
    },
    [engagement.follows, knownUsersMap, followingIds]
  );

  const getFollowingListFor = useCallback(
    (uid: string): User[] => {
      const list: User[] = [];
      const seen = new Set<string>();
      engagement.follows.forEach((f) => {
        if (f.followerId === uid && f.followingId !== uid && !seen.has(f.followingId)) {
          seen.add(f.followingId);
          const found = knownUsersMap.get(f.followingId);
          if (found) {
            list.push({ ...found, isFollowing: followingIds.has(f.followingId) });
          }
        }
      });
      return list;
    },
    [engagement.follows, knownUsersMap, followingIds]
  );

  const followersUsers = useMemo(
    () => (user ? getFollowersListFor(user.id) : []),
    [user, getFollowersListFor]
  );

  const followingUsers = useMemo(
    () => (user ? getFollowingListFor(user.id) : []),
    [user, getFollowingListFor]
  );

  // Derive Posts & Reels counts (including per-comment likes) strictly from Firestore records
  const hydrateCommentsWithLikes = useCallback(
    (itemId: string): Comment[] => {
      return engagement.comments
        .filter((c) => c.itemId === itemId)
        .map((c) => {
          const cLikes = engagement.likes.filter(
            (l) => l.itemType === 'comment' && l.itemId === c.id
          );
          return {
            ...c,
            likesCount: cLikes.length,
            isLiked: user ? cLikes.some((l) => l.userId === user.id) : false,
          };
        });
    },
    [engagement.comments, engagement.likes, user]
  );

  const posts = useMemo<Post[]>(() => {
    const byId = new Map<string, Post>();
    const pushPost = (p: Post) => {
      if (!p || !p.id || byId.has(p.id)) return;
      byId.set(p.id, p);
    };
    basePosts.forEach(pushPost);
    remotePosts.forEach(pushPost);

    const merged = Array.from(byId.values()).sort((a, b) => {
      const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
      const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
      return (tb || 0) - (ta || 0);
    });

    return merged.map((p) => {
      const itemLikes = engagement.likes.filter(
        (l) => l.itemId === p.id && l.itemType !== 'comment'
      );
      const itemComments = hydrateCommentsWithLikes(p.id);
      const itemShares = engagement.shares.filter((s) => s.itemId === p.id);
      const isLiked = user ? itemLikes.some((l) => l.userId === user.id) : false;
      return {
        ...p,
        likesCount: itemLikes.length,
        isLiked,
        commentsCount: itemComments.length,
        comments: itemComments,
        sharesCount: itemShares.length,
        isSaved: savedPostIds.has(p.id),
      };
    });
  }, [
    basePosts,
    remotePosts,
    engagement.likes,
    engagement.shares,
    hydrateCommentsWithLikes,
    savedPostIds,
    user,
  ]);

  const hydrateReel = useCallback(
    (r: Reel): Reel => {
      const itemLikes = engagement.likes.filter(
        (l) => l.itemId === r.id && l.itemType !== 'comment'
      );
      const itemViews = engagement.views.filter((v) => v.itemId === r.id);
      const itemComments = hydrateCommentsWithLikes(r.id);
      const itemShares = engagement.shares.filter((s) => s.itemId === r.id);
      const isLiked = user ? itemLikes.some((l) => l.userId === user.id) : false;
      return {
        ...r,
        likesCount: itemLikes.length,
        isLiked,
        viewsCount: itemViews.length,
        commentsCount: itemComments.length,
        comments: itemComments,
        sharesCount: itemShares.length,
        isSaved: savedReelIds.has(r.id),
      };
    },
    [
      engagement.likes,
      engagement.views,
      engagement.shares,
      hydrateCommentsWithLikes,
      savedReelIds,
      user,
    ]
  );

  const reels = useMemo<Reel[]>(() => {
    const merged = buildOrderedReelsFeed({
      remoteReels,
      localReels: baseReels,
      localPosts: basePosts,
      currentUserId: user?.id || '',
      followingIds,
      privateUserIds,
      blockedIds,
    });
    return merged.map(hydrateReel);
  }, [
    remoteReels,
    baseReels,
    basePosts,
    user?.id,
    followingIds,
    privateUserIds,
    blockedIds,
    hydrateReel,
  ]);

  const reelsFeed = useMemo<Reel[]>(() => {
    const ordered = buildOrderedReelsFeed({
      remoteReels,
      localReels: baseReels,
      localPosts: basePosts,
      currentUserId: user?.id || '',
      followingIds,
      privateUserIds,
      blockedIds,
      seenOwnReelIds: ownCycleHiddenIds,
    });
    return ordered.map(hydrateReel);
  }, [
    remoteReels,
    baseReels,
    basePosts,
    user?.id,
    followingIds,
    privateUserIds,
    blockedIds,
    ownCycleHiddenIds,
    hydrateReel,
  ]);

  // Enforce private account lock across Feed, Reels, and Explore surfaces
  const canViewContentFrom = useCallback(
    (ownerId: string, explicitPrivate?: boolean): boolean => {
      if (!ownerId) return true;
      if (user && ownerId === user.id) return true;
      const owner = knownUsersMap.get(ownerId);
      if ((explicitPrivate || owner?.isPrivate) && !followingIds.has(ownerId)) {
        return false;
      }
      return true;
    },
    [user, knownUsersMap, followingIds]
  );

  const visiblePosts = useMemo(
    () =>
      posts.filter((p) =>
        canViewContentFrom(p.authorId || p.userId, p.isPrivate)
      ),
    [posts, canViewContentFrom]
  );

  const visibleReels = useMemo(
    () =>
      reels.filter((r) =>
        canViewContentFrom(r.authorId || r.userId, r.isPrivate)
      ),
    [reels, canViewContentFrom]
  );

  const notifications = useMemo(
    () =>
      engagement.notifications.filter((n) =>
        isAllowedNotification(n, user?.id, user?.username)
      ),
    [engagement.notifications, user?.id, user?.username]
  );

  const showNavNotice = useCallback((msg: string) => {
    setNavNotice(msg);
    if (navNoticeTimerRef.current) {
      window.clearTimeout(navNoticeTimerRef.current);
    }
    navNoticeTimerRef.current = window.setTimeout(() => {
      setNavNotice(null);
    }, 2600);
  }, []);

  const commentTarget = useMemo<Post | Reel | null>(() => {
    if (!commentTargetId) return null;
    return (
      posts.find((p) => p.id === commentTargetId) ||
      reels.find((r) => r.id === commentTargetId) ||
      null
    );
  }, [commentTargetId, posts, reels]);

  const myMetrics = useMemo(() => {
    if (!user) {
      return { totalReelViews: 0, totalLikes: 0, totalComments: 0, totalShares: 0 };
    }
    const myPosts = posts.filter((p) => p.userId === user.id);
    const myReels = reels.filter((r) => r.userId === user.id);
    return {
      totalReelViews: myReels.reduce((acc, r) => acc + (r.viewsCount ?? 0), 0),
      totalLikes:
        myPosts.reduce((acc, p) => acc + p.likesCount, 0) +
        myReels.reduce((acc, r) => acc + r.likesCount, 0),
      totalComments:
        myPosts.reduce((acc, p) => acc + p.commentsCount, 0) +
        myReels.reduce((acc, r) => acc + r.commentsCount, 0),
      totalShares:
        myPosts.reduce((acc, p) => acc + (p.sharesCount ?? 0), 0) +
        myReels.reduce((acc, r) => acc + r.sharesCount, 0),
    };
  }, [user, posts, reels]);

  // Ref for reading latest engagement inside atomic optimistic handlers
  const engagementRef = useRef<EngagementSnapshot>(engagement);
  engagementRef.current = engagement;
  const inFlightFollowRef = useRef<Set<string>>(new Set());

  const setFollowBusy = useCallback((id: string, busy: boolean) => {
    if (busy) {
      inFlightFollowRef.current.add(id);
    } else {
      inFlightFollowRef.current.delete(id);
    }
    setInFlightFollowIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  // Single-tap atomic optimistic Follow / Request / Cancel / Unfollow
  const handleToggleFollow = useCallback(
    async (targetUserId: string) => {
      if (!user || !targetUserId || targetUserId === user.id) return;
      if (inFlightFollowRef.current.has(targetUserId)) return;

      const targetUser = knownUsersMap.get(targetUserId) || {
        id: targetUserId,
        isPrivate: false,
      };
      const prevFollows = engagementRef.current.follows;
      const prevRequests = engagementRef.current.followRequests;
      const alreadyFollowing = prevFollows.some(
        (f) => f.followerId === user.id && f.followingId === targetUserId
      );
      const alreadyRequested = prevRequests.some(
        (r) => r.requesterId === user.id && r.targetId === targetUserId
      );

      setFollowBusy(targetUserId, true);

      // Optimistic state update on FIRST tap
      if (alreadyFollowing) {
        setEngagement((prev) => ({
          ...prev,
          follows: prev.follows.filter(
            (f) => !(f.followerId === user.id && f.followingId === targetUserId)
          ),
        }));
      } else if (targetUser.isPrivate) {
        if (alreadyRequested) {
          setEngagement((prev) => ({
            ...prev,
            followRequests: prev.followRequests.filter(
              (r) => !(r.requesterId === user.id && r.targetId === targetUserId)
            ),
          }));
        } else {
          setEngagement((prev) => ({
            ...prev,
            followRequests: [
              ...prev.followRequests,
              {
                id: `${user.id}__${targetUserId}`,
                requesterId: user.id,
                requesterUsername: user.username,
                requesterName: user.name || user.username,
                requesterAvatar: user.avatar,
                requesterVerified: Boolean(user.verified),
                targetId: targetUserId,
                status: 'pending',
                createdAtMs: Date.now(),
              },
            ],
          }));
        }
      } else {
        setEngagement((prev) => ({
          ...prev,
          follows: [
            ...prev.follows,
            {
              id: `${user.id}__${targetUserId}`,
              followerId: user.id,
              followingId: targetUserId,
            },
          ],
        }));
      }

      try {
        await toggleFollowOrRequest(user, targetUser);
      } catch (err) {
        console.error('Follow update failed:', err);
        setEngagement((prev) => ({
          ...prev,
          follows: prevFollows,
          followRequests: prevRequests,
        }));
      } finally {
        setFollowBusy(targetUserId, false);
      }
    },
    [user, knownUsersMap, setFollowBusy]
  );

  const handleAcceptFollowRequest = useCallback(
    async (requester: User) => {
      if (!user || !requester?.id || requester.id === user.id) return;
      if (inFlightFollowRef.current.has(requester.id)) return;

      const prevFollows = engagementRef.current.follows;
      const prevRequests = engagementRef.current.followRequests;
      const prevNotifs = engagementRef.current.notifications;

      setFollowBusy(requester.id, true);

      // Optimistic accept immediately
      setEngagement((prev) => {
        const hasEdge = prev.follows.some(
          (f) => f.followerId === requester.id && f.followingId === user.id
        );
        return {
          ...prev,
          follows: hasEdge
            ? prev.follows
            : [
                ...prev.follows,
                {
                  id: `${requester.id}__${user.id}`,
                  followerId: requester.id,
                  followingId: user.id,
                },
              ],
          followRequests: prev.followRequests.filter(
            (r) => !(r.requesterId === requester.id && r.targetId === user.id)
          ),
          notifications: prev.notifications.map((n) =>
            n.type === 'follow_request' && n.user.id === requester.id
              ? { ...n, type: 'follow', content: 'started following you.', read: true }
              : n
          ),
        };
      });

      try {
        await acceptFollowRequest(requester, user.id);
      } catch (err) {
        console.error('Accept follow request failed:', err);
        setEngagement((prev) => ({
          ...prev,
          follows: prevFollows,
          followRequests: prevRequests,
          notifications: prevNotifs,
        }));
      } finally {
        setFollowBusy(requester.id, false);
      }
    },
    [user, setFollowBusy]
  );

  const handleDeclineFollowRequest = useCallback(
    async (requesterId: string) => {
      if (!user || !requesterId) return;
      if (inFlightFollowRef.current.has(requesterId)) return;

      const prevRequests = engagementRef.current.followRequests;
      const prevNotifs = engagementRef.current.notifications;

      setFollowBusy(requesterId, true);
      setEngagement((prev) => ({
        ...prev,
        followRequests: prev.followRequests.filter(
          (r) => !(r.requesterId === requesterId && r.targetId === user.id)
        ),
        notifications: prev.notifications.filter(
          (n) => !(n.type === 'follow_request' && n.user.id === requesterId)
        ),
      }));

      try {
        await declineFollowRequest(requesterId, user.id);
      } catch (err) {
        console.error('Decline follow request failed:', err);
        setEngagement((prev) => ({
          ...prev,
          followRequests: prevRequests,
          notifications: prevNotifs,
        }));
      } finally {
        setFollowBusy(requesterId, false);
      }
    },
    [user, setFollowBusy]
  );

  const handleRemoveFollower = useCallback(
    async (followerId: string) => {
      if (!user || !followerId) return;
      if (inFlightFollowRef.current.has(followerId)) return;

      const prevFollows = engagementRef.current.follows;
      setFollowBusy(followerId, true);
      setEngagement((prev) => ({
        ...prev,
        follows: prev.follows.filter(
          (f) => !(f.followerId === followerId && f.followingId === user.id)
        ),
      }));

      try {
        await removeFollowerRelation(user.id, followerId);
      } catch (err) {
        console.error('Remove follower failed:', err);
        setEngagement((prev) => ({ ...prev, follows: prevFollows }));
      } finally {
        setFollowBusy(followerId, false);
      }
    },
    [user, setFollowBusy]
  );

  const handleToggleBlock = useCallback(
    async (targetUserId: string) => {
      if (!user || !targetUserId || targetUserId === user.id) return;
      const prevBlocks = engagementRef.current.blocks;
      const currentlyBlocked = prevBlocks.some(
        (b) => b.blockerId === user.id && b.blockedId === targetUserId
      );

      setEngagement((prev) => ({
        ...prev,
        blocks: currentlyBlocked
          ? prev.blocks.filter((b) => !(b.blockerId === user.id && b.blockedId === targetUserId))
          : [
              ...prev.blocks,
              {
                id: `${user.id}__${targetUserId}`,
                blockerId: user.id,
                blockedId: targetUserId,
              },
            ],
      }));

      try {
        await toggleBlockUser(user.id, targetUserId);
      } catch (err) {
        console.error('Toggle block failed:', err);
        setEngagement((prev) => ({ ...prev, blocks: prevBlocks }));
      }
    },
    [user]
  );

  const handleOpenUserProfile = useCallback(
    (targetUser: User) => {
      if (!user || !targetUser?.id) return;
      if (
        targetUser.id === user.id ||
        targetUser.username.toLowerCase() === user.username.toLowerCase()
      ) {
        setViewedUser(null);
        navigateToTab('profile');
      } else {
        setViewedUser(knownUsersMap.get(targetUser.id) || targetUser);
      }
    },
    [user, knownUsersMap, navigateToTab]
  );

  const handleOpenOrStartChatWithUser = useCallback(
    (targetUser: User) => {
      if (!user || isFakeAccountId(targetUser.id) || isFakeUsername(targetUser.username) || targetUser.id === user.id) {
        return;
      }
      const threadId = getCanonicalThreadId(user.id, targetUser.id);
      setConversations((prev) => {
        const cleaned = deduplicateConversations(prev, user.id);
        const exists = cleaned.some((c) => c.id === threadId || c.participant.id === targetUser.id);
        if (exists) return cleaned;
        const newConv: Conversation = {
          id: threadId,
          participant: targetUser,
          lastMessage: '',
          lastMessageTimestamp: '',
          unreadCount: 0,
          messages: [],
        };
        return deduplicateConversations([...cleaned, newConv], user.id);
      });
      setActiveOpenConvId(threadId);
      setChatSendError(null);
      navigateToTab('messages');
    },
    [user, navigateToTab]
  );

  const handleViewReel = useCallback(
    (reelId: string) => {
      if (!user || !reelId) return;
      recordUniqueView(user.id, reelId, 'reel').catch((err) => {
        console.error('Unique view recording failed:', err);
      });
    },
    [user]
  );

  const handleViewStory = useCallback(
    (storyId: string) => {
      if (!user || !storyId) return;
      const target = stories.find((s) => s.id === storyId);
      if (!target || target.userId === user.id) return;
      recordUniqueView(user.id, storyId, 'story').catch((err) => {
        console.error('Unique story view recording failed:', err);
      });
    },
    [user, stories]
  );

  const handleLikeStory = useCallback(
    (story: TodayVibeStory) => {
      if (!user || !story || story.userId === user.id) return;
      toggleLikeRelation(user, story, 'story').catch((err) => {
        console.error('Story like failed:', err);
      });
    },
    [user]
  );

  const handleLikePost = useCallback(
    (postId: string) => {
      if (!user) return;
      const target = posts.find((p) => p.id === postId);
      if (!target) return;
      toggleLikeRelation(user, target, 'post').catch((err) => {
        console.error('Post like failed:', err);
      });
    },
    [user, posts]
  );

  const handleSavePost = (postId: string) => {
    setSavedPostIds((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      return next;
    });
  };

  const handleUpdatePost = useCallback((postId: string, patch: Partial<Post>) => {
    setBasePosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        // Never overwrite immutable createdAt when editing or toggling post options
        const { createdAt: _ignored, ...safePatch } = patch;
        return { ...p, ...safePatch };
      })
    );
  }, []);

  const handleDeletePost = useCallback((postId: string) => {
    setBasePosts((prev) => prev.filter((p) => p.id !== postId));
    setRemotePosts((prev) => prev.filter((p) => p.id !== postId));
    setBaseReels((prev) => prev.filter((r) => r.id !== postId && r.sourcePostId !== postId));
    setRemoteReels((prev) => prev.filter((r) => r.id !== postId && r.sourcePostId !== postId));
    void deletePostFromDb(postId);
    void deleteReelFromDb(postId);
    setCommentTargetId((prev) => (prev === postId ? null : prev));
  }, []);

  const handleAddComment = useCallback(
    (targetId: string, text: string, replyTarget?: CommentReplyTarget) => {
      if (!user || !text.trim()) return;
      const post = posts.find((p) => p.id === targetId);
      if (post) {
        if (post.commentsDisabled) return;
        createRealComment(user, post, 'post', text, replyTarget).catch((err) => {
          console.error('Comment creation failed:', err);
        });
        return;
      }
      const reel = reels.find((r) => r.id === targetId);
      if (reel) {
        createRealComment(user, reel, 'reel', text, replyTarget).catch((err) => {
          console.error('Reel comment creation failed:', err);
        });
      }
    },
    [user, posts, reels]
  );

  const handleToggleCommentLike = useCallback(
    (target: Post | Reel, comment: Comment) => {
      if (!user) return;
      const itemType: 'post' | 'reel' = 'images' in target ? 'post' : 'reel';
      const mediaUrl =
        itemType === 'reel' ? (target as Reel).posterUrl : (target as Post).images[0];
      toggleCommentLikeRelation(
        user,
        {
          id: comment.id,
          itemId: target.id,
          authorId: comment.authorId,
          text: comment.text,
        },
        itemType,
        mediaUrl
      ).catch((err) => {
        console.error('Comment like failed:', err);
      });
    },
    [user]
  );

  const handleDeleteComment = useCallback((_targetId: string, commentId: string) => {
    deleteRealComment(commentId).catch((err) => {
      console.error('Comment deletion failed:', err);
    });
  }, []);

  const handleLikeReel = useCallback(
    (reelId: string) => {
      if (!user) return;
      const target = reels.find((r) => r.id === reelId);
      if (!target) return;
      toggleLikeRelation(user, target, 'reel').catch((err) => {
        console.error('Reel like failed:', err);
      });
    },
    [user, reels]
  );

  const handleSaveReel = (reelId: string) => {
    setSavedReelIds((prev) => {
      const next = new Set(prev);
      if (next.has(reelId)) next.delete(reelId);
      else next.add(reelId);
      return next;
    });
  };

  const handleShareCompleted = useCallback(
    (target: Post | Reel, channel: 'dm' | 'copy_link', recipientId?: string) => {
      if (!user) return;
      const itemType = 'images' in target ? 'post' : 'reel';
      recordRealShare(user, target, itemType, channel, recipientId).catch((err) => {
        console.error('Share logging failed:', err);
      });
    },
    [user]
  );

  const handleMarkNotificationRead = useCallback((notifId: string) => {
    setEngagement((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notifId ? { ...n, read: true } : n
      ),
    }));
    markNotificationReadInDb(notifId).catch((err) => {
      console.error('Mark read failed:', err);
    });
  }, []);

  const handleClearAllNotifications = useCallback(() => {
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    const idSet = new Set(unreadIds);
    setEngagement((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        idSet.has(n.id) ? { ...n, read: true } : n
      ),
    }));
    markAllNotificationsReadInDb(unreadIds).catch((err) => {
      console.error('Mark all read failed:', err);
    });
  }, [notifications]);

  const handleOpenNotificationTarget = useCallback(
    (notif: NotificationItem) => {
      setShowNotificationsModal(false);

      const isStoryLike =
        notif.type === 'story_like' || (notif.type === 'like' && notif.itemType === 'story');
      if (isStoryLike) {
        const idx = notif.itemId ? stories.findIndex((s) => s.id === notif.itemId) : -1;
        if (idx !== -1) {
          audioFocusManager.stopAll();
          setActiveStoryIndex(idx);
        } else {
          showNavNotice('This story is no longer available.');
        }
        return;
      }

      if (
        notif.type === 'comment' ||
        notif.type === 'reply' ||
        notif.type === 'comment_like'
      ) {
        const targetId = notif.itemId;
        if (!targetId) {
          handleOpenUserProfile(notif.user);
          return;
        }
        const matchedReel = reels.find((r) => r.id === targetId);
        if (matchedReel) {
          audioFocusManager.stopAll();
          setExploreViewerReelId(matchedReel.id);
          setCommentTargetId(matchedReel.id);
          setHighlightedCommentId(notif.commentId || null);
          return;
        }
        const matchedPost = posts.find((p) => p.id === targetId);
        if (matchedPost) {
          audioFocusManager.stopAll();
          setExploreViewerPostId(matchedPost.id);
          setCommentTargetId(matchedPost.id);
          setHighlightedCommentId(notif.commentId || null);
          return;
        }
        showNavNotice('This post or reel is no longer available.');
        return;
      }

      handleOpenUserProfile(notif.user);
    },
    [stories, reels, posts, handleOpenUserProfile, showNavNotice]
  );

  // Real-time Direct Message Sending (atomic backend persist + optimistic status + retryable failure)
  const commitOutgoingMessage = useCallback(
    async (
      threadId: string,
      recipient: User,
      text: string,
      mediaUrl?: string,
      existingMessageId?: string
    ) => {
      if (!user) return;
      const cleanText = text.trim();
      if (!cleanText && !mediaUrl) return;
      if (blockedIds.has(recipient.id)) {
        setChatSendError('Unblock this account before sending messages.');
        return;
      }
      if (!followingIds.has(recipient.id) || !followerIds.has(recipient.id)) {
        setChatSendError('Mutual follow is required before sending direct messages.');
        return;
      }
      setChatSendError(null);

      const messageId =
        existingMessageId ||
        `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      const optimisticMsg: DirectMessage = {
        id: messageId,
        conversationId: threadId,
        senderId: user.id,
        recipientId: recipient.id,
        text: cleanText,
        mediaUrl,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isRead: false,
        status: 'sending',
        seenAt: null,
        createdAtMs: Date.now(),
      };

      setConversations((prev) => {
        const cleaned = deduplicateConversations(prev, user.id);
        const existingConv = cleaned.find((c) => c.id === threadId);
        if (existingConv) {
          const alreadyHasMsg = existingConv.messages.some((m) => m.id === messageId);
          return cleaned.map((conv) =>
            conv.id === threadId
              ? {
                  ...conv,
                  lastMessage: cleanText || 'Sent a photo',
                  lastMessageTimestamp: 'Now',
                  lastSenderId: user.id,
                  lastMessageId: messageId,
                  lastMessageStatus: 'sending',
                  lastMessageAtMs: Date.now(),
                  messages: alreadyHasMsg
                    ? conv.messages.map((m) =>
                        m.id === messageId ? { ...m, status: 'sending', errorMessage: undefined } : m
                      )
                    : [...conv.messages, optimisticMsg],
                }
              : conv
          );
        }
        const newConv: Conversation = {
          id: threadId,
          participant: recipient,
          lastMessage: cleanText || 'Sent a photo',
          lastMessageTimestamp: 'Now',
          lastSenderId: user.id,
          lastMessageId: messageId,
          lastMessageStatus: 'sending',
          lastMessageAtMs: Date.now(),
          unreadCount: 0,
          messages: [optimisticMsg],
        };
        return deduplicateConversations([newConv, ...cleaned], user.id);
      });

      const result = await sendRealtimeMessage({
        sender: user,
        recipient,
        text: cleanText,
        mediaUrl,
        messageId,
      });

      if (result.ok) {
        setConversations((prev) =>
          prev.map((conv) =>
            conv.id === threadId
              ? {
                  ...conv,
                  lastMessageStatus:
                    conv.lastMessageId === messageId && conv.lastMessageStatus === 'read'
                      ? 'read'
                      : conv.lastMessageId === messageId
                      ? 'sent'
                      : conv.lastMessageStatus,
                  messages: conv.messages.map((m) =>
                    m.id === messageId && m.status === 'sending'
                      ? { ...m, status: 'sent', isRead: false }
                      : m
                  ),
                }
              : conv
          )
        );
      } else {
        setChatSendError(
          result.error || 'Message failed to send. Tap the message to retry.'
        );
        setConversations((prev) =>
          prev.map((conv) =>
            conv.id === threadId
              ? {
                  ...conv,
                  messages: conv.messages.map((m) =>
                    m.id === messageId
                      ? { ...m, status: 'failed', errorMessage: result.error }
                      : m
                  ),
                }
              : conv
          )
        );
      }
    },
    [user, blockedIds, followingIds, followerIds]
  );

  const handleSendMessage = (conversationId: string, text: string, mediaUrl?: string) => {
    if (!user) return;
    const conv = conversationsRef.current.find((c) => c.id === conversationId);
    if (!conv?.participant) {
      setChatSendError('Could not find recipient for this conversation.');
      return;
    }
    const threadId = getCanonicalThreadId(user.id, conv.participant.id);
    void commitOutgoingMessage(threadId, conv.participant, text, mediaUrl);
  };

  const handleRetryMessage = (conversationId: string, message: DirectMessage) => {
    if (!user) return;
    const conv = conversationsRef.current.find((c) => c.id === conversationId);
    if (!conv?.participant) return;
    const threadId = getCanonicalThreadId(user.id, conv.participant.id);
    void commitOutgoingMessage(
      threadId,
      conv.participant,
      message.text || '',
      message.mediaUrl,
      message.id
    );
  };

  const handleReactMessage = (conversationId: string, messageId: string, emoji: string) => {
    if (!user) return;
    setConversations((prev) =>
      deduplicateConversations(
        prev.map((conv) => {
          if (conv.id === conversationId) {
            return {
              ...conv,
              messages: conv.messages.map((m) =>
                m.id === messageId ? { ...m, reaction: emoji } : m
              ),
            };
          }
          return conv;
        }),
        user.id
      )
    );
    void reactToRealtimeMessage(conversationId, messageId, emoji);
  };

  const upsertConversationWithUser = (recipient: User, text: string, mediaUrl?: string) => {
    if (!user || isFakeAccountId(recipient.id) || isFakeUsername(recipient.username) || recipient.id === user.id) {
      return;
    }
    const threadId = getCanonicalThreadId(user.id, recipient.id);
    void commitOutgoingMessage(threadId, recipient, text, mediaUrl);
  };

  const handleSendDMFromShare = (recipientId: string, text: string, mediaUrl?: string) => {
    const recipient = knownUsersMap.get(recipientId);
    if (recipient) {
      upsertConversationWithUser(recipient, text, mediaUrl);
    }
    setShareTarget(null);
  };

  const handleStoryReply = (story: TodayVibeStory, text: string) => {
    const creator = users.find((u) => u.username === story.username || u.id === story.userId);
    if (creator) {
      upsertConversationWithUser(
        creator,
        `Replied to Today Vibe: "${text}"`,
        story.mediaUrl
      );
    }
  };

  const handleLocationSelect = (loc: LocationTag) => {
    setSelectedMapLocation(loc);
    navigateToTab('explore');
  };

  const unreadMessagesTotal = useMemo(() => {
    if (!user) return 0;
    return conversations.reduce((acc, c) => {
      const otherId = c.participant?.id;
      if (!otherId) return acc;
      if (!followingIds.has(otherId) || !followerIds.has(otherId)) return acc;
      if (blockedIds.has(otherId)) return acc;
      if (getMyChatFlags(c, user.id).isMuted) return acc;
      return acc + (c.unreadCount || 0);
    }, 0);
  }, [conversations, user, followingIds, followerIds, blockedIds]);
  const unreadNotificationsTotal = notifications.filter((n) => !n.read).length;

  const handleSaveUserNote = useCallback(
    (note: UserNote) => {
      if (!user) return;
      const saved = savePersistedNote(user.id, note);
      setActiveUserNote(saved);
      setUser((prev) =>
        prev
          ? {
              ...prev,
              todayVibeStatus: saved.text || saved.musicTrack || saved.location || undefined,
              note: saved,
            }
          : prev
      );
    },
    [user]
  );

  const handleDeleteUserNote = useCallback(() => {
    if (!user) return;
    deletePersistedNote(user.id);
    setActiveUserNote(null);
    setUser((prev) =>
      prev
        ? {
            ...prev,
            todayVibeStatus: undefined,
            note: undefined,
          }
        : prev
    );
  }, [user]);

  const handleUserLogin = (loggedInUser: User) => {
    savePersistedSession(loggedInUser);
    const persistedContent = loadPersistedUserContent(loggedInUser.id);
    const persistedNote = loadPersistedNote(loggedInUser.id);
    setUser(
      persistedNote
        ? {
            ...loggedInUser,
            todayVibeStatus: persistedNote.text || persistedNote.musicTrack || persistedNote.location,
            note: persistedNote,
          }
        : loggedInUser
    );
    setActiveUserNote(persistedNote);
    setStories(persistedContent.stories);
    setBasePosts(persistedContent.posts);
    setBaseReels(persistedContent.reels);
    setRemoteReels([]);
    setRemotePosts([]);
    setReelsHasMore(true);
    setOwnCycleHiddenIds(new Set());
    reelsCursorRef.current = null;
    reelsFetchInFlightRef.current = false;
    seenReelIdsRef.current.clear();
    seenOwnReelIdsRef.current.clear();
    reelsBackfilledForUserRef.current = null;
    reelsLastFetchedAtRef.current = 0;
    setSavedPostIds(loadSavedIds(loggedInUser.id, 'posts'));
    setSavedReelIds(loadSavedIds(loggedInUser.id, 'reels'));
    setConversations(loadPersistedConversations(loggedInUser.id));
    setTabHistory([]);
    setAppStage('app');
    setCurrentTab('home');
    // Prompt permissions ONLY once on first onboarding / first login for this profile
    if (!hasCompletedOnboardingPermissions(loggedInUser.id)) {
      setShowOnboardingPermissions(true);
    } else {
      setShowOnboardingPermissions(false);
    }
  };

  const handleUserLogout = () => {
    if (user?.id) {
      void publishUserPresence(user.id, false);
    }
    audioFocusManager.stopAll();
    clearPersistedSession();
    setUser(null);
    setActiveUserNote(null);
    setActiveOpenConvId('');
    setChatSendError(null);
    setPresenceByUserId({});
    setPublicProfilesDirectory([]);
    setGroupChats([]);
    setInFlightFollowIds(new Set());
    inFlightFollowRef.current.clear();
    setEngagement(EMPTY_ENGAGEMENT);
    setStories([]);
    setBasePosts([]);
    setBaseReels([]);
    setRemoteReels([]);
    setRemotePosts([]);
    setReelsHasMore(true);
    setReelsLoading(false);
    setReelsRefreshing(false);
    setReelsLoadingMore(false);
    setOwnCycleHiddenIds(new Set());
    reelsCursorRef.current = null;
    reelsFetchInFlightRef.current = false;
    seenReelIdsRef.current.clear();
    seenOwnReelIdsRef.current.clear();
    reelsBackfilledForUserRef.current = null;
    reelsLastFetchedAtRef.current = 0;
    setConversations([]);
    setSavedPostIds(new Set());
    setSavedReelIds(new Set());
    setShowOnboardingPermissions(false);
    setTabHistory([]);
    setCurrentTab('home');
    setActiveStoryIndex(null);
    setShowCreateModal(false);
    setShowStoryCreator(false);
    setShowReelStudio(false);
    setCommentTargetId(null);
    setShareTarget(null);
    setShowNotificationsModal(false);
    setShowEditProfileModal(false);
    setViewedUser(null);
    setExploreViewerPostId(null);
    setExploreViewerReelId(null);
    setSelectedMapLocation(null);
    setExitToast(false);
    setLoginResetKey((k) => k + 1);
    setAppStage('login');
  };

  const isComposerOpen = showCreateModal || showStoryCreator || showReelStudio;
  const isMediaOverlayOpen =
    isComposerOpen ||
    activeStoryIndex !== null ||
    commentTargetId !== null ||
    shareTarget !== null ||
    showNotificationsModal ||
    showEditProfileModal ||
    viewedUser !== null ||
    exploreViewerPostId !== null ||
    exploreViewerReelId !== null;

  // Hard-stop Reels/Feed audio immediately whenever Story or any overlay opens
  useEffect(() => {
    if (activeStoryIndex !== null) {
      audioFocusManager.stopChannel('reels');
      audioFocusManager.stopChannel('feed');
    } else if (isComposerOpen) {
      audioFocusManager.stopChannel('reels');
      audioFocusManager.stopChannel('feed');
      audioFocusManager.stopChannel('story');
    }
  }, [activeStoryIndex, isComposerOpen]);

  const handleComposerSwitchMode = (mode: 'post' | 'story' | 'instant' | 'reel') => {
    audioFocusManager.stopAll();
    setShowCreateModal(false);
    setShowStoryCreator(false);
    setShowReelStudio(false);
    if (mode === 'post' || mode === 'instant') {
      setCreateModalTab('post');
      setShowCreateModal(true);
    } else if (mode === 'story') {
      setShowStoryCreator(true);
    } else if (mode === 'reel') {
      setShowReelStudio(true);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center relative font-sans selection:bg-pink-500 selection:text-white">
      {/* GOOGLE MAPS PLATFORM QUOTA NOTICE (Section 8 Case A) */}
      {quotaExceeded && !isComposerOpen && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 text-xs text-center sticky top-0 z-50 shadow-sm w-full">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* TOP BAR CONTROLS (Desktop Viewport Toggle & User Switch) */}
      {!isComposerOpen && (
        <div className="hidden md:flex items-center justify-between w-full max-w-4xl px-4 py-2 text-xs text-zinc-400 select-none">
          <div className="flex items-center gap-2">
            <span className="font-instagram text-2xl text-pink-400">Movixa</span>
            <span className="text-[11px] bg-zinc-900 border border-zinc-800 px-2.5 py-0.5 rounded-full text-zinc-300">
              Fresh & Clean Phone Screen 📱
            </span>
          </div>

          <div className="flex items-center gap-3">
            {appStage === 'app' && user && (
              <button
                onClick={handleUserLogout}
                className="flex items-center gap-1.5 px-3 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white rounded-lg border border-zinc-800 transition-colors"
              >
                <LogOut size={13} />
                <span>Log out</span>
              </button>
            )}

            <button
              onClick={() => setIsPhoneFrame(!isPhoneFrame)}
              className="flex items-center gap-1.5 px-3 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white rounded-lg border border-zinc-800 transition-colors"
              title="Toggle Viewport Size"
            >
              {isPhoneFrame ? <Maximize2 size={13} /> : <Smartphone size={13} />}
              <span>{isPhoneFrame ? 'Expand' : 'Phone Frame'}</span>
            </button>
          </div>
        </div>
      )}

      {/* PURE PHONE CONTAINER (Instagram Mobile Device View - No Screen Overflow, Fixed Bottom Bar) */}
      <div
        className={
          isComposerOpen
            ? 'w-full h-[100dvh] bg-black overflow-hidden'
            : `w-full bg-black relative flex flex-col overflow-hidden transition-all duration-300 h-screen h-[100dvh] md:h-auto ${
                isPhoneFrame
                  ? 'md:w-[415px] md:h-[860px] md:rounded-[44px] md:border-[9px] md:border-zinc-800 md:shadow-[0_0_60px_rgba(0,0,0,0.9),0_0_30px_rgba(236,72,153,0.15)] md:ring-1 md:ring-white/10'
                  : 'max-w-xl md:h-[90vh] md:rounded-3xl md:border md:border-zinc-800'
              }`
        }
      >
        {/* 1. SPLASH SCREEN STAGE (Shows Movixa animated logo when app opens) */}
        {appStage === 'splash' && (
          <SplashScreen
            onFinish={() => {
              const restored = loadPersistedSession();
              if (restored?.user) {
                setUser(restored.user);
                setAppStage('app');
                if (!hasCompletedOnboardingPermissions(restored.user.id)) {
                  setShowOnboardingPermissions(true);
                }
              } else {
                setAppStage('login');
              }
            }}
          />
        )}

        {/* 2. LOGIN SCREEN STAGE (Strict Movixa authentication) */}
        {(appStage === 'login' || (appStage === 'app' && !user)) && (
          <div className="flex-1 overflow-y-auto no-scrollbar">
            <LoginScreen key={loginResetKey} onLogin={handleUserLogin} />
          </div>
        )}

        {/* 3. MAIN APP STAGE (Home, Reels, Messages, Search, Profile) */}
        {appStage === 'app' && user && !isComposerOpen && (
          <div className="flex-1 flex flex-col min-h-0 bg-black relative overflow-hidden">
            {/* Fixed Top Header strictly on Home tab only (hidden/unmounted on Search, Reels, Messages, Profile) */}
            {currentTab === 'home' && (
              <PhoneHeader
                onOpenNotifications={() => setShowNotificationsModal(true)}
                onOpenCreate={() => {
                  setCreateModalTab('post');
                  setShowCreateModal(true);
                }}
                onHomeClick={() => navigateToTab('home')}
                unreadNotificationsCount={unreadNotificationsTotal}
              />
            )}

            {/* TAB CONTENTS (Scrolls cleanly between fixed header and fixed bottom nav) */}
            <div
              key={currentTab}
              className={`flex-1 min-h-0 relative animate-in fade-in duration-200 ${
                currentTab === 'reels' || currentTab === 'messages'
                  ? 'overflow-hidden h-full'
                  : 'overflow-y-auto no-scrollbar'
              }`}
            >
              {/* HOME FEED TAB */}
              {currentTab === 'home' && (
                <div className="pb-4">
                  {/* Today Vibes ✨ Stories Bar */}
                  <TodayVibesBar
                    currentUser={user}
                    stories={stories}
                    onOpenStory={(idx) => setActiveStoryIndex(idx)}
                    onCreateVibe={() => setShowStoryCreator(true)}
                  />

                  {/* Feed Posts (Excludes profile-only, future scheduled, and unapproved private accounts) */}
                  {visiblePosts.filter(
                    (p) =>
                      !p.postOnlyToProfile &&
                      (!p.scheduledAt || new Date(p.scheduledAt).getTime() <= Date.now())
                  ).length === 0 ? (
                    <div className="py-20 px-6 text-center space-y-3">
                      <div className="w-14 h-14 mx-auto rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-pink-400">
                        <Sparkles size={24} />
                      </div>
                      <h3 className="text-base font-bold text-white">Welcome to Movixa</h3>
                      <p className="text-xs text-zinc-400 max-w-xs mx-auto leading-relaxed">
                        No posts yet. Tap the <span className="text-white font-semibold">+</span> button above to share your first photo, Story, or Reel.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setCreateModalTab('post');
                          setShowCreateModal(true);
                        }}
                        className="px-4 py-2 bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white text-xs font-semibold rounded-xl shadow transition-all"
                      >
                        Create first post
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-zinc-900">
                      {visiblePosts
                        .filter(
                          (p) =>
                            !p.postOnlyToProfile &&
                            (!p.scheduledAt || new Date(p.scheduledAt).getTime() <= Date.now())
                        )
                        .map((post) => (
                          <FeedPostCard
                            key={post.id}
                            post={post}
                            currentUser={user}
                            onLike={handleLikePost}
                            onSave={handleSavePost}
                            onOpenComments={(p) => setCommentTargetId(p.id)}
                            onShare={(p) => setShareTarget(p)}
                            onSelectLocation={handleLocationSelect}
                            onAddComment={handleAddComment}
                            onUpdatePost={handleUpdatePost}
                            onDeletePost={handleDeletePost}
                            onOpenVideoPost={(videoPost) => {
                              audioFocusManager.stopAll();
                              setViewerReturnLabel('Back to Home');
                              setExploreViewerReelId(videoPost.id);
                            }}
                            isSuspended={isMediaOverlayOpen}
                          />
                        ))}
                    </div>
                  )}
                </div>
              )}

              {/* REELS TAB (Full Vertical Video Reels Experience) */}
              {currentTab === 'reels' && (
                <div className="h-full">
                  <ReelsViewer
                    reels={reelsFeed}
                    currentUser={user}
                    followingIds={followingIds}
                    onToggleFollow={handleToggleFollow}
                    onViewReel={handleViewReel}
                    onReelSeen={handleReelSeen}
                    onLikeReel={handleLikeReel}
                    onSaveReel={handleSaveReel}
                    onOpenComments={(r) => setCommentTargetId(r.id)}
                    onQuickComment={(reelId, text) => handleAddComment(reelId, text)}
                    onShareReel={(r) => setShareTarget(r)}
                    onCreateReel={() => setShowReelStudio(true)}
                    isSuspended={isMediaOverlayOpen}
                    isLoading={reelsLoading}
                    isRefreshing={reelsRefreshing}
                    isLoadingMore={reelsLoadingMore}
                    hasMore={reelsHasMore}
                    onRefresh={() => loadReelsFeedPage('refresh')}
                    onLoadMore={() => loadReelsFeedPage('more')}
                    onDeleteReel={(reelId) => {
                      setBaseReels((prev) => prev.filter((r) => r.id !== reelId));
                      setBasePosts((prev) => prev.filter((p) => p.id !== reelId));
                      setRemotePosts((prev) => prev.filter((p) => p.id !== reelId));
                      setRemoteReels((prev) => prev.filter((r) => r.id !== reelId));
                      void deleteReelFromDb(reelId);
                      void deletePostFromDb(reelId);
                    }}
                    onSelectLocation={handleLocationSelect}
                    onOpenUserProfile={(creator) => {
                      const found = knownUsersMap.get(creator.id) || {
                        id: creator.id,
                        username: creator.username,
                        name: creator.name,
                        avatar: creator.avatar,
                        bio: '',
                        verified: creator.verified || false,
                        followersCount: 0,
                        followingCount: 0,
                        postsCount: 0,
                      };
                      handleOpenUserProfile(found);
                    }}
                  />
                </div>
              )}

              {/* SEARCH & GOOGLE MAPS PLACE DISCOVERY TAB */}
              {currentTab === 'explore' && (
                <div className="pb-4">
                  <ExploreAndMap
                    currentUser={user}
                    users={users}
                    followingIds={followingIds}
                    posts={visiblePosts}
                    reels={visibleReels}
                    stories={stories}
                    initialLocation={selectedMapLocation}
                    onOpenPost={(p) => {
                      audioFocusManager.stopAll();
                      setExploreViewerPostId(p.id);
                    }}
                    onOpenReel={(r) => {
                      audioFocusManager.stopAll();
                      setViewerReturnLabel('Back to Explore');
                      setExploreViewerReelId(r.id);
                    }}
                    onOpenStory={(s) => {
                      const idx = stories.findIndex((st) => st.id === s.id);
                      if (idx !== -1) setActiveStoryIndex(idx);
                    }}
                    onToggleFollow={handleToggleFollow}
                    onOpenUserProfile={handleOpenUserProfile}
                  />
                </div>
              )}

              {/* DIRECT MESSAGES / SMS CHAT TAB */}
              {currentTab === 'messages' && (
                <div className="h-full">
                  <DirectMessages
                    currentUser={user}
                    conversations={conversations}
                    users={users}
                    followingIds={followingIds}
                    followerIds={followerIds}
                    blockedIds={blockedIds}
                    groupChats={groupChats}
                    activeConvId={activeOpenConvId}
                    currentNote={activeUserNote}
                    presenceByUserId={presenceByUserId}
                    sendError={chatSendError}
                    onDismissSendError={() => setChatSendError(null)}
                    onOpenConversation={(conv) => {
                      setActiveOpenConvId(conv.id);
                      setChatSendError(null);
                    }}
                    onCloseConversation={() => setActiveOpenConvId('')}
                    onOpenOrStartChatWithUser={handleOpenOrStartChatWithUser}
                    onOpenUserProfile={handleOpenUserProfile}
                    onToggleFollow={handleToggleFollow}
                    onToggleBlock={handleToggleBlock}
                    onSendMessage={handleSendMessage}
                    onRetryMessage={handleRetryMessage}
                    onReactMessage={handleReactMessage}
                    onSaveNote={handleSaveUserNote}
                    onDeleteNote={handleDeleteUserNote}
                    onUpdateUserStatusNote={(noteText) => {
                      if (!noteText.trim()) {
                        handleDeleteUserNote();
                        return;
                      }
                      handleSaveUserNote({
                        id: activeUserNote?.id || `note_${Date.now()}`,
                        userId: user.id,
                        text: noteText.trim().slice(0, 60),
                        audience: activeUserNote?.audience || 'mutual_followers',
                        createdAt: activeUserNote?.createdAt || new Date().toISOString(),
                      });
                    }}
                  />
                </div>
              )}

              {/* PROFILE TAB */}
              {currentTab === 'profile' && (
                <div className="pb-4 min-h-full">
                  <ProfileView
                    currentUser={user}
                    posts={posts}
                    reels={reels}
                    highlights={[]}
                    allUsers={users}
                    followersUsers={followersUsers}
                    followingUsers={followingUsers}
                    followingIds={followingIds}
                    totalReelViews={myMetrics.totalReelViews}
                    totalLikes={myMetrics.totalLikes}
                    totalComments={myMetrics.totalComments}
                    totalShares={myMetrics.totalShares}
                    onToggleFollow={handleToggleFollow}
                    onOpenUserProfile={handleOpenUserProfile}
                    onRemoveFollower={handleRemoveFollower}
                    inFlightFollowIds={inFlightFollowIds}
                    onOpenEditProfile={() => setShowEditProfileModal(true)}
                    onOpenPost={(p) => {
                      if (isVideoPost(p)) {
                        audioFocusManager.stopAll();
                        setViewerReturnLabel('Back to Profile');
                        setExploreViewerReelId(p.id);
                      } else {
                        setCommentTargetId(p.id);
                      }
                    }}
                    onOpenReel={(r) => {
                      audioFocusManager.stopAll();
                      setViewerReturnLabel('Back to Profile');
                      setExploreViewerReelId(r.id);
                    }}
                    onCreatePost={() => {
                      setCreateModalTab('post');
                      setShowCreateModal(true);
                    }}
                    onCreateStory={() => setShowStoryCreator(true)}
                    onCreateReel={() => setShowReelStudio(true)}
                    onToggleSavePost={handleSavePost}
                    onToggleSaveReel={handleSaveReel}
                    onLogout={handleUserLogout}
                    onAddAccount={handleUserLogout}
                    onUpdatePrivacy={(isPrivate) => {
                      setUser((prev) => {
                        if (!prev) return prev;
                        const updated = { ...prev, isPrivate };
                        savePersistedSession(updated);
                        void upsertPublicProfile(updated);
                        return updated;
                      });
                    }}
                  />
                </div>
              )}
            </div>

            {/* Double-back-to-exit toast (only on Home tab with empty back stack) */}
            {exitToast && (
              <div className="pointer-events-none fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-zinc-900/95 border border-zinc-700 text-white text-xs font-medium px-4 py-2 rounded-full shadow-2xl animate-in fade-in duration-150">
                Press back again to exit
              </div>
            )}

            {/* Inline navigation availability toast */}
            {navNotice && (
              <div className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 z-[60] bg-zinc-900/95 border border-zinc-700 text-white text-xs font-medium px-4 py-2 rounded-full shadow-2xl animate-in fade-in duration-150">
                {navNotice}
              </div>
            )}

            {/* Bottom 5-Tab Navigation Bar (Home, Reels, Messages, Search, Profile) */}
            <PhoneBottomNav
              currentTab={currentTab}
              setCurrentTab={navigateToTab}
              currentUser={user}
              unreadMessagesCount={unreadMessagesTotal}
            />
          </div>
        )}

        {/* PHONE BOTTOM HOME INDICATOR BAR (Desktop phone frame preview only) */}
        {!isComposerOpen && isPhoneFrame && currentTab !== 'messages' && currentTab !== 'profile' && (
          <div className="hidden md:flex w-full bg-black py-1.5 justify-center shrink-0 select-none">
            <div className="w-32 h-1 bg-zinc-600 rounded-full" />
          </div>
        )}
      </div>

      {/* FULL-SCREEN STORY VIEWER MODAL */}
      {activeStoryIndex !== null && (
        <StoryViewerModal
          stories={stories}
          initialIndex={activeStoryIndex}
          currentUser={user}
          knownUsers={knownUsersMap}
          likes={engagement.likes}
          views={engagement.views}
          onClose={() => setActiveStoryIndex(null)}
          onSelectLocation={handleLocationSelect}
          onSendReply={handleStoryReply}
          onToggleLike={handleLikeStory}
          onViewStory={handleViewStory}
        />
      )}

      {/* CREATE MODAL (+) */}
      {showCreateModal && user && (
        <CreateModal
          currentUser={user}
          users={users}
          initialTab={createModalTab}
          onClose={() => setShowCreateModal(false)}
          onAddStory={(newStory) => {
            setStories((prev) => [newStory, ...prev]);
          }}
          onAddPost={(newPost) => {
            const enrichedPost: Post = {
              ...newPost,
              authorId: newPost.authorId || user.id,
              isPrivate: Boolean(newPost.isPrivate ?? user.isPrivate),
              createdAt: newPost.createdAt || new Date().toISOString(),
              mediaType: isVideoPost(newPost) ? 'video' : newPost.mediaType || 'image',
              isReel: isVideoPost(newPost) ? true : Boolean(newPost.isReel),
            };
            setBasePosts((prev) => [enrichedPost, ...prev.filter((p) => p.id !== enrichedPost.id)]);
            void publishPostToDb(enrichedPost);
            if (isVideoPost(enrichedPost)) {
              const converted = postToReel(enrichedPost);
              if (converted) {
                seenOwnReelIdsRef.current.delete(converted.id);
                setOwnCycleHiddenIds((prev) => {
                  if (!prev.has(converted.id)) return prev;
                  const next = new Set(prev);
                  next.delete(converted.id);
                  return next;
                });
                setRemoteReels((prev) => [
                  { ...converted, createdAtMs: Date.now() },
                  ...prev.filter((r) => r.id !== converted.id),
                ]);
              }
            }
            setCurrentTab(enrichedPost.postOnlyToProfile ? 'profile' : 'home');
          }}
          onAddReel={(newReel) => {
            const enrichedReel: Reel = {
              ...newReel,
              authorId: newReel.authorId || user.id,
              isPrivate: Boolean(newReel.isPrivate ?? user.isPrivate),
              mediaType: 'video',
              isReel: true,
              createdAt: newReel.createdAt || new Date().toISOString(),
            };
            seenOwnReelIdsRef.current.delete(enrichedReel.id);
            setOwnCycleHiddenIds((prev) => {
              if (!prev.has(enrichedReel.id)) return prev;
              const next = new Set(prev);
              next.delete(enrichedReel.id);
              return next;
            });
            setBaseReels((prev) => [enrichedReel, ...prev.filter((r) => r.id !== enrichedReel.id)]);
            setRemoteReels((prev) => [
              { ...enrichedReel, createdAtMs: Date.now() },
              ...prev.filter((r) => r.id !== enrichedReel.id),
            ]);
            const mirroredPost = reelToPost(enrichedReel);
            setBasePosts((prev) => [mirroredPost, ...prev.filter((p) => p.id !== mirroredPost.id)]);
            void publishReelToDb(enrichedReel);
            void publishPostToDb(mirroredPost);
          }}
          onUpdateStatusNote={(note, emoji) => {
            const cleanText = `${emoji ? `${emoji} ` : ''}${note}`.trim().slice(0, 60);
            if (!cleanText) {
              handleDeleteUserNote();
              return;
            }
            handleSaveUserNote({
              id: `note_${Date.now()}`,
              userId: user.id,
              text: cleanText,
              audience: 'mutual_followers',
              createdAt: new Date().toISOString(),
            });
          }}
          onOpenReelsStudio={() => {
            setShowCreateModal(false);
            setShowReelStudio(true);
          }}
          onOpenStoryCreator={() => {
            setShowCreateModal(false);
            setShowStoryCreator(true);
          }}
        />
      )}

      {/* FULL INSTAGRAM-STYLE STORY CREATION & EDITING FLOW */}
      {showStoryCreator && user && (
        <StoryCreationFlow
          currentUser={user}
          users={users}
          onClose={() => setShowStoryCreator(false)}
          onPublishStory={(newStory) => {
            setStories((prev) => [newStory, ...prev]);
            setShowStoryCreator(false);
            setCurrentTab('home');
          }}
          onSwitchMode={handleComposerSwitchMode}
        />
      )}

      {/* FULL INSTAGRAM-STYLE REEL CREATION STUDIO */}
      {showReelStudio && user && (
        <ReelCreationStudio
          currentUser={user}
          onClose={() => setShowReelStudio(false)}
          onPublishReel={(newReel) => {
            const enrichedReel: Reel = {
              ...newReel,
              authorId: newReel.authorId || user.id,
              isPrivate: Boolean(newReel.isPrivate ?? user.isPrivate),
              mediaType: 'video',
              isReel: true,
              createdAt: newReel.createdAt || new Date().toISOString(),
            };
            seenOwnReelIdsRef.current.delete(enrichedReel.id);
            setOwnCycleHiddenIds((prev) => {
              if (!prev.has(enrichedReel.id)) return prev;
              const next = new Set(prev);
              next.delete(enrichedReel.id);
              return next;
            });
            setBaseReels((prev) => [enrichedReel, ...prev.filter((r) => r.id !== enrichedReel.id)]);
            setRemoteReels((prev) => [
              { ...enrichedReel, createdAtMs: Date.now() },
              ...prev.filter((r) => r.id !== enrichedReel.id),
            ]);
            const mirroredPost = reelToPost(enrichedReel);
            setBasePosts((prev) => [mirroredPost, ...prev.filter((p) => p.id !== mirroredPost.id)]);
            void publishReelToDb(enrichedReel);
            void publishPostToDb(mirroredPost);
            setShowReelStudio(false);
            setCurrentTab('reels');
          }}
          savedDrafts={savedDrafts}
          onSaveDraft={handleSaveDraft}
          onDeleteDraft={handleDeleteDraft}
          onSwitchMode={handleComposerSwitchMode}
        />
      )}

      {/* COMMENT DRAWER */}
      {commentTarget && user && (
        <CommentDrawer
          target={commentTarget}
          currentUser={user}
          highlightedCommentId={highlightedCommentId}
          onClose={() => {
            setCommentTargetId(null);
            setHighlightedCommentId(null);
          }}
          onAddComment={handleAddComment}
          onToggleCommentLike={handleToggleCommentLike}
          onDeleteComment={handleDeleteComment}
        />
      )}

      {/* SHARE MODAL */}
      {shareTarget && (
        <ShareModal
          target={shareTarget}
          users={users}
          currentUser={user ?? undefined}
          onClose={() => setShareTarget(null)}
          onSendDM={handleSendDMFromShare}
          onShareCompleted={handleShareCompleted}
        />
      )}

      {/* FULL-SCREEN INSTAGRAM-STYLE NOTIFICATIONS PAGE */}
      {showNotificationsModal && (
        <NotificationsModal
          currentUser={user}
          notifications={notifications}
          followerIds={followerIds}
          followingIds={followingIds}
          inFlightUserIds={inFlightFollowIds}
          onToggleFollow={handleToggleFollow}
          onAcceptFollowRequest={handleAcceptFollowRequest}
          onDeclineFollowRequest={handleDeclineFollowRequest}
          onOpenUserProfile={(targetUser) => {
            setShowNotificationsModal(false);
            handleOpenUserProfile(targetUser);
          }}
          onOpenNotificationTarget={handleOpenNotificationTarget}
          onMarkRead={handleMarkNotificationRead}
          onClose={() => setShowNotificationsModal(false)}
          onClearAll={handleClearAllNotifications}
        />
      )}

      {/* EDIT PROFILE MODAL */}
      {showEditProfileModal && user && (
        <EditProfileModal
          currentUser={user}
          onClose={() => setShowEditProfileModal(false)}
          onSaveProfile={(updated) => {
            setUser((prev) => (prev ? { ...prev, ...updated } : prev));
          }}
        />
      )}

      {/* CREATOR USER PROFILE MODAL */}
      {viewedUser && user && (() => {
        const activeViewedUser = knownUsersMap.get(viewedUser.id) || viewedUser;
        const viewedFollowersUsers = getFollowersListFor(activeViewedUser.id);
        const viewedFollowingUsers = getFollowingListFor(activeViewedUser.id);
        return (
          <UserProfileModal
            user={activeViewedUser}
            currentUserId={user.id}
            posts={posts}
            reels={reels}
            isFollowing={followingIds.has(activeViewedUser.id)}
            isFollowRequested={requestedByMeIds.has(activeViewedUser.id)}
            followsMe={followerIds.has(activeViewedUser.id)}
            isFollowPending={inFlightFollowIds.has(activeViewedUser.id)}
            followersCount={getFollowerCount(activeViewedUser.id)}
            followingCount={getFollowingCount(activeViewedUser.id)}
            followersUsers={viewedFollowersUsers}
            followingUsers={viewedFollowingUsers}
            inFlightFollowIds={inFlightFollowIds}
            onClose={() => setViewedUser(null)}
            onOpenPost={(p) => {
              if (isVideoPost(p)) {
                setViewedUser(null);
                audioFocusManager.stopAll();
                setViewerReturnLabel('Back to Profile');
                setExploreViewerReelId(p.id);
              } else {
                setCommentTargetId(p.id);
              }
            }}
            onOpenReel={(r) => {
              setViewedUser(null);
              audioFocusManager.stopAll();
              setViewerReturnLabel('Back to Profile');
              setExploreViewerReelId(r.id);
            }}
            onOpenDirectChat={(u) => {
              setViewedUser(null);
              handleOpenOrStartChatWithUser(u);
            }}
            onToggleFollow={handleToggleFollow}
            onOpenUserProfile={handleOpenUserProfile}
          />
        );
      })()}

      {/* FULL-SCREEN EXPLORE POST VIEWER */}
      {exploreViewerPostId && user && (() => {
        const targetPost = posts.find((p) => p.id === exploreViewerPostId);
        if (!targetPost) return null;
        return (
          <ExplorePostViewerModal
            post={targetPost}
            currentUser={user}
            isSuspended={
              commentTargetId !== null ||
              shareTarget !== null ||
              viewedUser !== null ||
              activeStoryIndex !== null
            }
            onClose={() => {
              audioFocusManager.stopAll();
              setExploreViewerPostId(null);
            }}
            onLike={handleLikePost}
            onSave={handleSavePost}
            onOpenComments={(p) => setCommentTargetId(p.id)}
            onShare={(p) => setShareTarget(p)}
            onAddComment={handleAddComment}
            onSelectLocation={(loc) => {
              setExploreViewerPostId(null);
              handleLocationSelect(loc);
            }}
            onUpdatePost={handleUpdatePost}
            onDeletePost={handleDeletePost}
          />
        );
      })()}

      {/* FULL-SCREEN REEL / VIDEO VIEWER (from Home video posts or Explore grid) */}
      {exploreViewerReelId && user && (
        <div className="fixed inset-0 z-50 h-[100dvh] w-full bg-black overflow-hidden">
          <ReelsViewer
            reels={buildOrderedReelsFeed({
              remoteReels,
              localReels: baseReels,
              localPosts: basePosts,
              currentUserId: user.id,
              followingIds,
              privateUserIds,
              blockedIds,
              priorityReelId: exploreViewerReelId,
            }).map(hydrateReel)}
            currentUser={user}
            followingIds={followingIds}
            initialReelId={exploreViewerReelId}
            onBack={() => {
              audioFocusManager.stopAll();
              setExploreViewerReelId(null);
            }}
            backLabel={viewerReturnLabel}
            onToggleFollow={handleToggleFollow}
            onViewReel={handleViewReel}
            onReelSeen={handleReelSeen}
            onLikeReel={handleLikeReel}
            onSaveReel={handleSaveReel}
            onOpenComments={(r) => setCommentTargetId(r.id)}
            onQuickComment={(reelId, text) => handleAddComment(reelId, text)}
            onShareReel={(r) => setShareTarget(r)}
            onCreateReel={() => {
              setExploreViewerReelId(null);
              setShowReelStudio(true);
            }}
            isSuspended={
              commentTargetId !== null ||
              shareTarget !== null ||
              viewedUser !== null ||
              activeStoryIndex !== null ||
              isComposerOpen
            }
            isRefreshing={reelsRefreshing}
            isLoadingMore={reelsLoadingMore}
            hasMore={reelsHasMore}
            onRefresh={() => loadReelsFeedPage('refresh')}
            onLoadMore={() => loadReelsFeedPage('more')}
            onDeleteReel={(reelId) => {
              setBaseReels((prev) => prev.filter((r) => r.id !== reelId));
              setBasePosts((prev) => prev.filter((p) => p.id !== reelId));
              setRemotePosts((prev) => prev.filter((p) => p.id !== reelId));
              setRemoteReels((prev) => prev.filter((r) => r.id !== reelId));
              void deleteReelFromDb(reelId);
              void deletePostFromDb(reelId);
              if (exploreViewerReelId === reelId) {
                setExploreViewerReelId(null);
              }
            }}
            onSelectLocation={(loc) => {
              setExploreViewerReelId(null);
              handleLocationSelect(loc);
            }}
            onOpenUserProfile={(creator) => {
              const found = knownUsersMap.get(creator.id) || {
                id: creator.id,
                username: creator.username,
                name: creator.name,
                avatar: creator.avatar,
                bio: '',
                verified: creator.verified || false,
                followersCount: 0,
                followingCount: 0,
                postsCount: 0,
              };
              setExploreViewerReelId(null);
              if (found.id === user.id) {
                navigateToTab('profile');
              } else {
                setViewedUser(found);
              }
            }}
          />
        </div>
      )}

      {/* ONE-TIME FIRST-PROFILE ONBOARDING PERMISSIONS MODAL */}
      {showOnboardingPermissions && user && (
        <OnboardingPermissionsModal
          userId={user.id}
          displayName={user.name || user.username}
          onComplete={() => setShowOnboardingPermissions(false)}
        />
      )}
    </div>
  );
}
