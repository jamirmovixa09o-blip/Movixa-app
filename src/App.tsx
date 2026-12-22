import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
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
import { SplashScreen } from './components/SplashScreen';
import { LoginScreen } from './components/LoginScreen';
import { ReelCreationStudio } from './components/ReelCreationStudio';
import { StoryCreationFlow } from './components/StoryCreationFlow';
import { LocationTag, Post, Reel, ReelDraft, TodayVibeStory, User, Conversation } from './types';
import {
  loadPersistedSession,
  savePersistedSession,
  clearPersistedSession,
} from './utils/movixaAuth';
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
  registerBackNavigation,
  useBackHandler,
} from './utils/backNavigation';
import { audioFocusManager } from './utils/audioFocusManager';
import {
  EngagementSnapshot,
  subscribeEngagement,
  toggleFollowRelation,
  recordUniqueView,
  toggleLikeRelation,
  createRealComment,
  deleteRealComment,
  recordRealShare,
  markNotificationReadInDb,
  markAllNotificationsReadInDb,
} from './utils/movixaEngagement';
import {
  Smartphone,
  Maximize2,
  LogOut,
  Sparkles,
} from 'lucide-react';

const EMPTY_ENGAGEMENT: EngagementSnapshot = {
  follows: [],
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
  const [savedPostIds, setSavedPostIds] = useState<Set<string>>(() => new Set());
  const [savedReelIds, setSavedReelIds] = useState<Set<string>>(() => new Set());
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const initial = loadPersistedSession()?.user;
    return initial ? loadPersistedConversations(initial.id) : [];
  });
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
  const [shareTarget, setShareTarget] = useState<Post | Reel | null>(null);
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [viewedUser, setViewedUser] = useState<User | null>(null);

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

  // Persist user-created real stories/posts/reels per account (never mock seeds)
  useEffect(() => {
    if (!user?.id) return;
    savePersistedUserContent(user.id, {
      stories,
      posts: basePosts,
      reels: baseReels,
    });
  }, [user?.id, stories, basePosts, baseReels]);

  // Persist deduplicated real conversations per account
  useEffect(() => {
    if (!user?.id) return;
    savePersistedConversations(user.id, conversations);
  }, [user?.id, conversations]);

  // Tab navigation helper pushing history stack for Android step-by-step back
  const navigateToTab = useCallback(
    (nextTab: AppTab) => {
      if (nextTab === currentTab) return;
      audioFocusManager.stopAll();
      setTabHistory((prev) => {
        const trimmed = prev[prev.length - 1] === currentTab ? prev : [...prev, currentTab];
        return trimmed.slice(-20);
      });
      setCurrentTab(nextTab);
    },
    [currentTab]
  );

  // Register top-level modal / overlay back handlers (LIFO)
  useBackHandler(activeStoryIndex !== null, () => setActiveStoryIndex(null), 20);
  useBackHandler(showCreateModal, () => setShowCreateModal(false), 20);
  useBackHandler(showStoryCreator, () => setShowStoryCreator(false), 20);
  useBackHandler(showReelStudio, () => setShowReelStudio(false), 20);
  useBackHandler(commentTargetId !== null, () => setCommentTargetId(null), 20);
  useBackHandler(shareTarget !== null, () => setShareTarget(null), 20);
  useBackHandler(showNotificationsModal, () => setShowNotificationsModal(false), 20);
  useBackHandler(showEditProfileModal, () => setShowEditProfileModal(false), 20);
  useBackHandler(viewedUser !== null, () => setViewedUser(null), 20);

  // Global Android hardware/edge-swipe back listener
  useEffect(() => {
    const unsub = registerBackNavigation(() => {
      if (appStage !== 'app' || !user) {
        return;
      }

      if (tabHistory.length > 0) {
        audioFocusManager.stopAll();
        const prevTab = tabHistory[tabHistory.length - 1];
        setTabHistory((prev) => prev.slice(0, -1));
        setCurrentTab(prevTab);
        return;
      }

      if (currentTab !== 'home') {
        audioFocusManager.stopAll();
        setCurrentTab('home');
        return;
      }

      // Already on Home tab with an empty back stack: require double-back to exit
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        exitAndroidApp();
        return;
      }
      lastBackPressRef.current = now;
      setExitToast(true);
      if (exitToastTimerRef.current) {
        window.clearTimeout(exitToastTimerRef.current);
      }
      exitToastTimerRef.current = window.setTimeout(() => {
        setExitToast(false);
      }, 2000);
    });

    return () => {
      unsub();
      if (exitToastTimerRef.current) {
        window.clearTimeout(exitToastTimerRef.current);
        exitToastTimerRef.current = null;
      }
    };
  }, [appStage, user, tabHistory, currentTab]);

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

  // Known real user directory strictly from authenticated user & real Firestore activity (never mock users)
  const knownUsersMap = useMemo(() => {
    const map = new Map<string, User>();
    if (user && !isFakeAccountId(user.id) && !isFakeUsername(user.username)) {
      map.set(user.id, user);
    }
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
    return map;
  }, [user, engagement.notifications, conversations, basePosts, baseReels]);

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

  const followersUsers = useMemo(() => {
    const list: User[] = [];
    followerIds.forEach((id) => {
      const found = knownUsersMap.get(id);
      if (found) {
        list.push({ ...found, isFollowing: followingIds.has(id) });
      }
    });
    return list;
  }, [followerIds, followingIds, knownUsersMap]);

  const followingUsers = useMemo(() => {
    const list: User[] = [];
    followingIds.forEach((id) => {
      const found = knownUsersMap.get(id);
      if (found) {
        list.push({ ...found, isFollowing: true });
      }
    });
    return list;
  }, [followingIds, knownUsersMap]);

  // Derive Posts & Reels counts strictly from Firestore records (never hardcoded numbers)
  const posts = useMemo<Post[]>(() => {
    return basePosts.map((p) => {
      const itemLikes = engagement.likes.filter((l) => l.itemId === p.id);
      const itemComments = engagement.comments.filter((c) => c.itemId === p.id);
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
  }, [basePosts, engagement.likes, engagement.comments, engagement.shares, savedPostIds, user]);

  const reels = useMemo<Reel[]>(() => {
    return baseReels.map((r) => {
      const itemLikes = engagement.likes.filter((l) => l.itemId === r.id);
      const itemViews = engagement.views.filter((v) => v.itemId === r.id);
      const itemComments = engagement.comments.filter((c) => c.itemId === r.id);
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
    });
  }, [
    baseReels,
    engagement.likes,
    engagement.views,
    engagement.comments,
    engagement.shares,
    savedReelIds,
    user,
  ]);

  const notifications = engagement.notifications;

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

  // Real Firestore-backed Engagement Actions
  const handleToggleFollow = useCallback(
    (targetUserId: string) => {
      if (!user || !targetUserId || targetUserId === user.id) return;
      toggleFollowRelation(user, targetUserId).catch((err) => {
        console.error('Follow update failed:', err);
      });
    },
    [user]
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

  const handleAddComment = useCallback(
    (targetId: string, text: string) => {
      if (!user || !text.trim()) return;
      const post = posts.find((p) => p.id === targetId);
      if (post) {
        if (post.commentsDisabled) return;
        createRealComment(user, post, 'post', text).catch((err) => {
          console.error('Comment creation failed:', err);
        });
        return;
      }
      const reel = reels.find((r) => r.id === targetId);
      if (reel) {
        createRealComment(user, reel, 'reel', text).catch((err) => {
          console.error('Reel comment creation failed:', err);
        });
      }
    },
    [user, posts, reels]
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
    markNotificationReadInDb(notifId).catch((err) => {
      console.error('Mark read failed:', err);
    });
  }, []);

  const handleClearAllNotifications = useCallback(() => {
    const unreadIds = engagement.notifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    markAllNotificationsReadInDb(unreadIds).catch((err) => {
      console.error('Mark all read failed:', err);
    });
  }, [engagement.notifications]);

  // Direct Message Sending (strictly deduplicated by canonical threadId / participantId)
  const handleSendMessage = (conversationId: string, text: string, mediaUrl?: string) => {
    if (!user) return;
    const newMsg = {
      id: `msg_${Date.now()}`,
      conversationId,
      senderId: user.id,
      text,
      mediaUrl,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isRead: true,
    };

    setConversations((prev) =>
      deduplicateConversations(
        prev.map((conv) => {
          if (conv.id === conversationId) {
            return {
              ...conv,
              lastMessage: text,
              lastMessageTimestamp: 'Just now',
              messages: [...conv.messages, newMsg],
            };
          }
          return conv;
        }),
        user.id
      )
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
  };

  const upsertConversationWithUser = (recipient: User, text: string, mediaUrl?: string) => {
    if (!user || isFakeAccountId(recipient.id) || isFakeUsername(recipient.username) || recipient.id === user.id) {
      return;
    }
    const threadId = getCanonicalThreadId(user.id, recipient.id);
    const newMsg = {
      id: `msg_${Date.now()}`,
      conversationId: threadId,
      senderId: user.id,
      text,
      mediaUrl,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isRead: true,
    };

    setConversations((prev) => {
      const cleaned = deduplicateConversations(prev, user.id);
      const existingIdx = cleaned.findIndex(
        (c) => c.id === threadId || c.participant.id === recipient.id
      );
      if (existingIdx !== -1) {
        const updated = cleaned.map((c, idx) =>
          idx === existingIdx
            ? {
                ...c,
                id: threadId,
                lastMessage: text,
                lastMessageTimestamp: 'Just now',
                messages: [...c.messages, newMsg],
              }
            : c
        );
        return deduplicateConversations(updated, user.id);
      }

      const newConv: Conversation = {
        id: threadId,
        participant: recipient,
        lastMessage: text,
        lastMessageTimestamp: 'Just now',
        unreadCount: 0,
        messages: [newMsg],
      };
      return deduplicateConversations([...cleaned, newConv], user.id);
    });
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

  const unreadMessagesTotal = conversations.reduce((acc, c) => acc + c.unreadCount, 0);
  const unreadNotificationsTotal = notifications.filter((n) => !n.read).length;

  const handleUserLogin = (loggedInUser: User) => {
    savePersistedSession(loggedInUser);
    const persistedContent = loadPersistedUserContent(loggedInUser.id);
    setUser(loggedInUser);
    setStories(persistedContent.stories);
    setBasePosts(persistedContent.posts);
    setBaseReels(persistedContent.reels);
    setConversations(loadPersistedConversations(loggedInUser.id));
    setTabHistory([]);
    setAppStage('app');
    setCurrentTab('home');
  };

  const handleUserLogout = () => {
    audioFocusManager.stopAll();
    clearPersistedSession();
    setUser(null);
    setEngagement(EMPTY_ENGAGEMENT);
    setStories([]);
    setBasePosts([]);
    setBaseReels([]);
    setConversations([]);
    setSavedPostIds(new Set());
    setSavedReelIds(new Set());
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
    viewedUser !== null;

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
            {/* Fixed Top Header on main feed tabs; Profile and Messages render their own top headers */}
            {currentTab !== 'profile' && currentTab !== 'messages' && (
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

                  {/* Feed Posts (Excludes profile-only & future scheduled posts) */}
                  {posts.filter(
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
                      {posts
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
                    reels={reels}
                    currentUser={user}
                    followingIds={followingIds}
                    onToggleFollow={handleToggleFollow}
                    onViewReel={handleViewReel}
                    onLikeReel={handleLikeReel}
                    onSaveReel={handleSaveReel}
                    onOpenComments={(r) => setCommentTargetId(r.id)}
                    onShareReel={(r) => setShareTarget(r)}
                    onCreateReel={() => setShowReelStudio(true)}
                    isSuspended={isMediaOverlayOpen}
                    onDeleteReel={(reelId) =>
                      setBaseReels((prev) => prev.filter((r) => r.id !== reelId))
                    }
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
                      if (found.id === user.id) {
                        navigateToTab('profile');
                      } else {
                        setViewedUser(found);
                      }
                    }}
                  />
                </div>
              )}

              {/* SEARCH & GOOGLE MAPS PLACE DISCOVERY TAB */}
              {currentTab === 'explore' && (
                <div className="pb-4">
                  <ExploreAndMap
                    posts={posts}
                    reels={reels}
                    stories={stories}
                    initialLocation={selectedMapLocation}
                    onOpenPost={(p) => setCommentTargetId(p.id)}
                    onOpenReel={() => navigateToTab('reels')}
                    onOpenStory={(s) => {
                      const idx = stories.findIndex((st) => st.id === s.id);
                      if (idx !== -1) setActiveStoryIndex(idx);
                    }}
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
                    onSendMessage={handleSendMessage}
                    onReactMessage={handleReactMessage}
                    onUpdateUserStatusNote={(note) => {
                      setUser((prev) => (prev ? { ...prev, todayVibeStatus: note } : prev));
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
                    onOpenEditProfile={() => setShowEditProfileModal(true)}
                    onOpenPost={(p) => setCommentTargetId(p.id)}
                    onOpenReel={() => navigateToTab('reels')}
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
                      setUser((prev) => (prev ? { ...prev, isPrivate } : prev));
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
        {!isComposerOpen && isPhoneFrame && currentTab !== 'messages' && (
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
          onClose={() => setActiveStoryIndex(null)}
          onSelectLocation={handleLocationSelect}
          onSendReply={handleStoryReply}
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
            setBasePosts((prev) => [newPost, ...prev]);
            setCurrentTab(newPost.postOnlyToProfile ? 'profile' : 'home');
          }}
          onAddReel={(newReel) => {
            setBaseReels((prev) => [newReel, ...prev]);
          }}
          onUpdateStatusNote={(note, emoji) => {
            setUser((prev) =>
              prev
                ? {
                    ...prev,
                    todayVibeStatus: note,
                    statusEmoji: emoji || prev.statusEmoji,
                  }
                : prev
            );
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
            setBaseReels((prev) => [newReel, ...prev]);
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
          onClose={() => setCommentTargetId(null)}
          onAddComment={handleAddComment}
          onDeleteComment={handleDeleteComment}
        />
      )}

      {/* SHARE MODAL */}
      {shareTarget && (
        <ShareModal
          target={shareTarget}
          users={users}
          onClose={() => setShareTarget(null)}
          onSendDM={handleSendDMFromShare}
          onShareCompleted={handleShareCompleted}
        />
      )}

      {/* NOTIFICATIONS MODAL */}
      {showNotificationsModal && (
        <NotificationsModal
          notifications={notifications}
          followerIds={followerIds}
          followingIds={followingIds}
          onToggleFollow={handleToggleFollow}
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
      {viewedUser && user && (
        <UserProfileModal
          user={viewedUser}
          currentUserId={user.id}
          posts={posts}
          reels={reels}
          isFollowing={followingIds.has(viewedUser.id)}
          followersCount={getFollowerCount(viewedUser.id)}
          followingCount={getFollowingCount(viewedUser.id)}
          onClose={() => setViewedUser(null)}
          onOpenPost={(p) => setCommentTargetId(p.id)}
          onOpenReel={() => {
            setViewedUser(null);
            navigateToTab('reels');
          }}
          onOpenDirectChat={(u) => {
            setViewedUser(null);
            if (!isFakeAccountId(u.id) && !isFakeUsername(u.username) && u.id !== user.id) {
              const threadId = getCanonicalThreadId(user.id, u.id);
              setConversations((prev) => {
                const cleaned = deduplicateConversations(prev, user.id);
                const exists = cleaned.some((c) => c.id === threadId || c.participant.id === u.id);
                if (exists) return cleaned;
                const newConv: Conversation = {
                  id: threadId,
                  participant: u,
                  lastMessage: 'Started a chat',
                  lastMessageTimestamp: 'Just now',
                  unreadCount: 0,
                  messages: [],
                };
                return deduplicateConversations([...cleaned, newConv], user.id);
              });
            }
            navigateToTab('messages');
          }}
          onToggleFollow={handleToggleFollow}
        />
      )}
    </div>
  );
}
