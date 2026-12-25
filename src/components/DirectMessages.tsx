import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  Edit,
  Phone,
  Video,
  Info,
  Image as ImageIcon,
  Heart,
  Mic,
  Send,
  ChevronLeft,
  CheckCheck,
  PhoneOff,
  MicOff,
  Volume2,
  VolumeX,
  VideoOff,
  RefreshCw,
  Music,
  MapPin,
  Trash2,
  X,
  Star,
  Users,
  AlertCircle,
  BellOff,
  Lock,
} from 'lucide-react';
import {
  ChatThemeData,
  Conversation,
  DirectMessage,
  GroupChatItem,
  User,
  UserNote,
  UserPresenceState,
} from '../types';
import {
  deduplicateConversations,
  getCanonicalThreadId,
  isFakeAccountId,
  isFakeUsername,
} from '../utils/movixaMessages';
import {
  getConversationDisplayName,
  getMyChatFlags,
  getThemePreset,
  isDisappearingMessageExpired,
  resolvePresenceDisplay,
  subscribeChatTheme,
} from '../utils/movixaRealtimeChat';
import { useBackHandler } from '../utils/backNavigation';
import { audioFocusManager } from '../utils/audioFocusManager';
import { formatStoryTimestamp } from '../utils/postTimestamp';
import { getNoteTimeRemainingLabel, isNoteExpired } from '../utils/movixaNotes';
import { NoteCreatorModal } from './NoteCreatorModal';
import { ChatDetailsModal } from './ChatDetailsModal';
import confetti from 'canvas-confetti';

const NOTE_VIEWER_AUDIO_ID = 'dm_note_viewer_audio';

interface DirectMessagesProps {
  currentUser: User;
  conversations: Conversation[];
  users: User[];
  followingIds: Set<string>;
  followerIds: Set<string>;
  blockedIds?: Set<string>;
  groupChats?: GroupChatItem[];
  activeConvId?: string;
  currentNote?: UserNote | null;
  presenceByUserId?: Record<string, UserPresenceState>;
  sendError?: string | null;
  onDismissSendError?: () => void;
  onOpenConversation?: (conv: Conversation) => void;
  onCloseConversation?: () => void;
  onOpenOrStartChatWithUser?: (user: User) => void;
  onOpenUserProfile?: (user: User) => void;
  onToggleFollow?: (userId: string) => void;
  onToggleBlock?: (userId: string) => Promise<void>;
  onSendMessage: (conversationId: string, text: string, mediaUrl?: string) => void;
  onRetryMessage?: (conversationId: string, message: DirectMessage) => void;
  onReactMessage: (conversationId: string, messageId: string, emoji: string) => void;
  onUpdateUserStatusNote?: (note: string) => void;
  onSaveNote?: (note: UserNote) => void;
  onDeleteNote?: () => void;
}

export const DirectMessages: React.FC<DirectMessagesProps> = ({
  currentUser,
  conversations,
  users,
  followingIds,
  followerIds,
  blockedIds = new Set<string>(),
  groupChats = [],
  activeConvId,
  currentNote,
  presenceByUserId = {},
  sendError,
  onDismissSendError,
  onOpenConversation,
  onCloseConversation,
  onOpenOrStartChatWithUser,
  onOpenUserProfile,
  onToggleFollow,
  onToggleBlock,
  onSendMessage,
  onRetryMessage,
  onReactMessage,
  onUpdateUserStatusNote,
  onSaveNote,
  onDeleteNote,
}) => {
  const [selectedConvId, setSelectedConvId] = useState<string>(activeConvId || '');
  const [showChatDetails, setShowChatDetails] = useState(false);
  const [activeChatTheme, setActiveChatTheme] = useState<ChatThemeData | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showNoteEditor, setShowNoteEditor] = useState(false);
  const [showNoteViewer, setShowNoteViewer] = useState(false);
  const [isNoteAudioMuted, setIsNoteAudioMuted] = useState(false);
  const [isNoteAudioPlaying, setIsNoteAudioPlaying] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const noteAudioRef = useRef<HTMLAudioElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Refresh clock every 30s & on visibility change for live presence staleness, timestamps & 24h expiry
  useEffect(() => {
    const updateTick = () => setNowTick(Date.now());
    const timer = window.setInterval(updateTick, 30_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') updateTick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const activeNote = useMemo(() => {
    if (!currentNote || isNoteExpired(currentNote, nowTick)) return null;
    return currentNote;
  }, [currentNote, nowTick]);

  // Register Note Viewer audio with global audioFocusManager (zero overlapping audio)
  useEffect(() => {
    const unregister = audioFocusManager.register('music_preview', NOTE_VIEWER_AUDIO_ID, () => {
      if (noteAudioRef.current) {
        noteAudioRef.current.pause();
      }
      setIsNoteAudioPlaying(false);
    });
    return () => {
      unregister();
      if (noteAudioRef.current) {
        noteAudioRef.current.pause();
        noteAudioRef.current.removeAttribute('src');
        noteAudioRef.current.load();
        noteAudioRef.current = null;
      }
    };
  }, []);

  // Auto-play Note song only when Note Viewer is open and unmuted
  useEffect(() => {
    const previewUrl = activeNote?.musicPreviewUrl;
    if (!showNoteViewer || showNoteEditor || !previewUrl || isNoteAudioMuted) {
      if (noteAudioRef.current) {
        noteAudioRef.current.pause();
      }
      setIsNoteAudioPlaying(false);
      if (!showNoteViewer || isNoteAudioMuted) {
        audioFocusManager.releaseFocus(NOTE_VIEWER_AUDIO_ID);
      }
      return;
    }

    if (!noteAudioRef.current) {
      const audio = new Audio();
      audio.loop = true;
      audio.addEventListener('playing', () => setIsNoteAudioPlaying(true));
      audio.addEventListener('pause', () => setIsNoteAudioPlaying(false));
      audio.addEventListener('error', () => setIsNoteAudioPlaying(false));
      noteAudioRef.current = audio;
    }

    audioFocusManager.requestFocus('music_preview', NOTE_VIEWER_AUDIO_ID, () => {
      if (noteAudioRef.current) {
        noteAudioRef.current.pause();
      }
      setIsNoteAudioPlaying(false);
    });

    const el = noteAudioRef.current;
    if (el.src !== previewUrl) {
      el.src = previewUrl;
      el.currentTime = 0;
    }
    el.muted = false;
    el.play().catch(() => setIsNoteAudioPlaying(false));
  }, [showNoteViewer, showNoteEditor, activeNote?.musicPreviewUrl, isNoteAudioMuted]);

  // VOICE & VIDEO CALL STATE
  const [callType, setCallType] = useState<'voice' | 'video' | null>(null);
  const [callStatus, setCallStatus] = useState<'calling' | 'connected' | 'ended'>('calling');
  const [callSeconds, setCallSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [isVideoCamOn, setIsVideoCamOn] = useState(true);
  const [isFrontCamera, setIsFrontCamera] = useState(true);
  const [floatingReactions, setFloatingReactions] = useState<{ id: number; emoji: string; left: number }[]>([]);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  // Strict defense-in-depth: never display fake/mock threads or duplicate "Movixa" entries
  const cleanConversations = useMemo(
    () => deduplicateConversations(conversations, currentUser.id),
    [conversations, currentUser.id]
  );

  const realNoteUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          u.id !== currentUser.id &&
          !isFakeAccountId(u.id) &&
          !isFakeUsername(u.username)
      ),
    [users, currentUser.id]
  );

  // Strict mutual-follow DM gating: non-mutual threads never appear in inbox
  const mutualConversations = useMemo(
    () =>
      cleanConversations.filter((c) => {
        const pid = c.participant.id;
        return followingIds.has(pid) && followerIds.has(pid) && !blockedIds.has(pid);
      }),
    [cleanConversations, followingIds, followerIds, blockedIds]
  );

  const activeConversation = cleanConversations.find((c) => c.id === selectedConvId);

  // Sync activeConvId prop when jumping from a user profile
  useEffect(() => {
    if (activeConvId) {
      setSelectedConvId(activeConvId);
    }
  }, [activeConvId]);

  // Subscribe to real-time custom/preset chat theme for the active thread
  useEffect(() => {
    if (!selectedConvId) {
      setActiveChatTheme(null);
      return;
    }
    const unsub = subscribeChatTheme(selectedConvId, (theme) => {
      setActiveChatTheme(theme);
    });
    return () => {
      unsub();
    };
  }, [selectedConvId]);

  // Notify parent when opening/closing a conversation for live subcollection sync & read receipts
  useEffect(() => {
    if (selectedConvId && activeConversation) {
      onOpenConversation?.(activeConversation);
    } else if (!selectedConvId) {
      onCloseConversation?.();
      setShowChatDetails(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConvId, activeConversation?.id]);

  // Auto-scroll to latest message smoothly
  useEffect(() => {
    if (activeConversation?.messages?.length) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [activeConversation?.id, activeConversation?.messages?.length]);

  const trimmedSearch = searchQuery.trim().toLowerCase();

  const filteredConversations = mutualConversations.filter((c) => {
    if (!trimmedSearch) return true;
    const displayName = getConversationDisplayName(c, currentUser.id).toLowerCase();
    return (
      displayName.includes(trimmedSearch) ||
      c.participant.name.toLowerCase().includes(trimmedSearch) ||
      c.participant.username.toLowerCase().includes(trimmedSearch) ||
      c.lastMessage.toLowerCase().includes(trimmedSearch)
    );
  });

  // Live search across followed users so users can jump straight into messaging them
  const existingThreadParticipantIds = useMemo(
    () => new Set(filteredConversations.map((c) => c.participant.id)),
    [filteredConversations]
  );

  const matchingFollowedUsers = useMemo(() => {
    if (!trimmedSearch) return [];
    return realNoteUsers.filter((u) => {
      if (!followingIds.has(u.id)) return false;
      if (blockedIds.has(u.id)) return false;
      if (existingThreadParticipantIds.has(u.id)) return false;
      return (
        u.username.toLowerCase().includes(trimmedSearch) ||
        u.name.toLowerCase().includes(trimmedSearch)
      );
    });
  }, [trimmedSearch, realNoteUsers, followingIds, blockedIds, existingThreadParticipantIds]);

  const filteredGroups = useMemo(() => {
    if (!trimmedSearch) return groupChats;
    return groupChats.filter((g) => g.name.toLowerCase().includes(trimmedSearch));
  }, [groupChats, trimmedSearch]);

  // Back navigation stack: close details -> close call -> close note modal -> exit chat back to inbox list
  useBackHandler(showChatDetails, () => setShowChatDetails(false), 34);
  useBackHandler(callType !== null, () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setCallType(null);
    setCallStatus('ended');
    setCallSeconds(0);
  }, 30);
  useBackHandler(showNoteViewer, () => {
    setShowNoteViewer(false);
    audioFocusManager.releaseFocus(NOTE_VIEWER_AUDIO_ID);
  }, 29);
  useBackHandler(Boolean(selectedConvId), () => setSelectedConvId(''), 10);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !selectedConvId || !activeConversation) return;
    const pid = activeConversation.participant.id;
    const isMutual = followingIds.has(pid) && followerIds.has(pid);
    if (!isMutual || blockedIds.has(pid)) return;
    onSendMessage(selectedConvId, inputText.trim());
    setInputText('');
  };

  const quickPhotoIndexRef = useRef(0);
  const sendQuickPhoto = () => {
    if (!selectedConvId) return;
    const samplePhotos = [
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80',
      'https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=600&q=80',
      'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=600&q=80',
    ];
    const picked = samplePhotos[quickPhotoIndexRef.current % samplePhotos.length];
    quickPhotoIndexRef.current += 1;
    onSendMessage(selectedConvId, 'Sent a photo 📸', picked);
  };

  const sendHeartReact = () => {
    if (!selectedConvId) return;
    onSendMessage(selectedConvId, '❤️');
    try {
      confetti({
        particleCount: 20,
        spread: 40,
        origin: { y: 0.8 },
        colors: ['#ff2d55', '#ff375f'],
      });
    } catch {
      // ignore
    }
  };

  const handlePersistNote = (note: UserNote) => {
    if (onSaveNote) {
      onSaveNote(note);
    } else if (onUpdateUserStatusNote) {
      onUpdateUserStatusNote(note.text);
    }
  };

  const handleRemoveNote = () => {
    audioFocusManager.releaseFocus(NOTE_VIEWER_AUDIO_ID);
    setShowNoteViewer(false);
    if (onDeleteNote) {
      onDeleteNote();
    } else if (onUpdateUserStatusNote) {
      onUpdateUserStatusNote('');
    }
  };

  // Telephone Ring Tone Generator using Web Audio API
  const playTelephoneTone = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return () => {};
      const ctx = new AudioCtx();
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.frequency.value = 440;
      osc2.frequency.value = 480;
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.setValueAtTime(0, ctx.currentTime + 1.0);
      gain.gain.setValueAtTime(0.04, ctx.currentTime + 1.5);
      gain.gain.setValueAtTime(0, ctx.currentTime + 2.5);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start();
      osc2.start();

      return () => {
        try {
          osc1.stop();
          osc2.stop();
          ctx.close();
        } catch {
          // ignore
        }
      };
    } catch {
      return () => {};
    }
  };

  // Play ringtone only while explicitly calling (no fake auto-connect simulation)
  useEffect(() => {
    let ringStop: (() => void) | null = null;
    if (callType && callStatus === 'calling') {
      ringStop = playTelephoneTone();
    }
    return () => {
      if (ringStop) ringStop();
    };
  }, [callType, callStatus]);

  // Handle active call duration timer
  useEffect(() => {
    let interval: any;
    if (callType && callStatus === 'connected') {
      interval = setInterval(() => {
        setCallSeconds((s) => s + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [callType, callStatus]);

  // Handle Local Webcam stream for Video Call
  useEffect(() => {
    if (callType === 'video' && isVideoCamOn) {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices
          .getUserMedia({ video: true, audio: false })
          .then((stream) => {
            localStreamRef.current = stream;
            if (localVideoRef.current) {
              localVideoRef.current.srcObject = stream;
            }
          })
          .catch(() => {
            // Gracefully handled - uses high-definition camera avatar preview
          });
      }
    } else {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
    }

    return () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
    };
  }, [callType, isVideoCamOn]);

  const startCall = (type: 'voice' | 'video') => {
    if (!activeConversation) return;
    setCallType(type);
    setCallStatus('calling');
    setCallSeconds(0);
    setIsMuted(false);
    setIsSpeakerOn(true);
    setIsVideoCamOn(true);
  };

  const endCall = () => {
    if (!callType || !activeConversation) return;
    const formatDur = `${Math.floor(callSeconds / 60)
      .toString()
      .padStart(2, '0')}:${(callSeconds % 60).toString().padStart(2, '0')}`;

    const callSummary =
      callType === 'video'
        ? `📹 Video call ended (${formatDur})`
        : `📞 Voice call ended (${formatDur})`;

    onSendMessage(activeConversation.id, callSummary);

    setCallStatus('ended');
    setTimeout(() => {
      setCallType(null);
      setCallSeconds(0);
    }, 350);

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
  };

  const reactionCounterRef = useRef(0);
  const addFloatingEmoji = (emoji: string) => {
    reactionCounterRef.current += 1;
    const id = Date.now() + reactionCounterRef.current;
    const left = 25 + ((reactionCounterRef.current * 17) % 50);
    setFloatingReactions((prev) => [...prev, { id, emoji, left }]);
    try {
      confetti({
        particleCount: 15,
        spread: 40,
        origin: { y: 0.7 },
      });
    } catch {
      // ignore
    }
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2200);
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60)
      .toString()
      .padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="w-full h-full bg-black flex overflow-hidden select-none">
      {/* LEFT INBOX / CONVERSATIONS VIEW (Full-screen edge-to-edge) */}
      <div
        className={`w-full h-full min-h-0 flex flex-col shrink-0 ${
          selectedConvId ? 'hidden' : 'flex'
        }`}
      >
        {/* SINGLE TOP MESSAGES HEADER WITH MOVIXA BRANDING */}
        <header className="px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 border-b border-zinc-800/80 flex items-center justify-between bg-black shrink-0">
          <span className="font-instagram text-3xl leading-none font-bold tracking-wide bg-gradient-to-r from-pink-400 via-rose-300 to-amber-200 bg-clip-text text-transparent">
            Movixa
          </span>

          <button
            type="button"
            onClick={() => setShowNoteEditor(true)}
            className="text-white hover:text-pink-400 p-1.5 -mr-1 rounded-full hover:bg-zinc-900 transition-colors active:scale-90"
            title="Share a Vibe Note"
            aria-label="Share a Vibe Note"
          >
            <Edit size={20} />
          </button>
        </header>

        {/* INSTAGRAM NOTES / TODAY VIBE BUBBLE ROW (Placed above search bar) */}
        <div className="px-3 pt-6 pb-3 border-b border-zinc-900 overflow-x-auto no-scrollbar shrink-0 bg-black">
          <div className="flex items-start gap-4 min-w-max">
            {/* Current user Note */}
            <div
              onClick={() => {
                if (activeNote) {
                  setIsNoteAudioMuted(false);
                  setShowNoteViewer(true);
                } else {
                  setShowNoteEditor(true);
                }
              }}
              className="flex flex-col items-center gap-1 cursor-pointer group w-[74px]"
            >
              <div className="relative pt-1">
                {/* Floating Note Bubble */}
                <div
                  className={`absolute -top-4.5 left-1/2 -translate-x-1/2 bg-[#262626] border border-zinc-700/80 text-[10px] px-2.5 py-1 rounded-2xl shadow-lg max-w-[82px] min-w-[48px] flex items-center justify-center gap-1 z-10 ${
                    activeNote ? 'text-white font-medium' : 'text-zinc-400'
                  }`}
                >
                  {activeNote ? (
                    <>
                      {activeNote.musicTrack && (
                        <Music size={9} className="text-pink-400 shrink-0" />
                      )}
                      {activeNote.gifEmoji && !activeNote.text && (
                        <span className="leading-none">{activeNote.gifEmoji}</span>
                      )}
                      <span className="truncate leading-tight">
                        {activeNote.text
                          ? activeNote.text
                          : activeNote.musicTrack
                          ? activeNote.musicTrack
                          : activeNote.location
                          ? activeNote.location
                          : activeNote.gifLabel || 'Note'}
                      </span>
                    </>
                  ) : (
                    <span className="truncate">Note...</span>
                  )}
                </div>

                {/* Bubble tail dot */}
                <span className="absolute -top-0.5 left-3 w-2 h-2 rounded-full bg-[#262626] border border-zinc-700/80 z-10" />

                <div
                  className={`w-14 h-14 rounded-full overflow-hidden border-2 transition-colors ${
                    activeNote?.audience === 'close_friends'
                      ? 'border-emerald-400'
                      : activeNote
                      ? 'border-zinc-600 group-hover:border-pink-500'
                      : 'border-zinc-800 group-hover:border-zinc-600'
                  }`}
                >
                  {activeNote?.mediaUrl && activeNote.mediaType === 'video' ? (
                    <video
                      src={activeNote.mediaUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={activeNote?.mediaUrl || currentUser.avatar}
                      alt={currentUser.name}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>

                {activeNote?.location && (
                  <span
                    className="absolute bottom-0 right-0 w-4.5 h-4.5 rounded-full bg-purple-600 border-2 border-black flex items-center justify-center"
                    title={activeNote.location}
                  >
                    <MapPin size={9} className="text-white" />
                  </span>
                )}
              </div>
              <span className="text-[11px] text-zinc-400 mt-0.5 truncate max-w-[74px]">
                {activeNote ? 'Your note' : 'Your note'}
              </span>
            </div>

            {/* Real users' notes only (empty when no other real accounts exist yet) */}
            {realNoteUsers.map((u) => {
              const peerNote = u.note && !isNoteExpired(u.note, nowTick) ? u.note : null;
              const bubbleText = peerNote?.text || peerNote?.musicTrack || u.todayVibeStatus;
              if (!bubbleText) return null;
              const peerPresence = resolvePresenceDisplay(presenceByUserId[u.id], nowTick);
              return (
                <div
                  key={u.id}
                  onClick={() => {
                    const match = cleanConversations.find((c) => c.participant.id === u.id);
                    if (match) setSelectedConvId(match.id);
                  }}
                  className="flex flex-col items-center gap-1 cursor-pointer group w-[74px]"
                >
                  <div className="relative pt-1">
                    <div className="absolute -top-4.5 left-1/2 -translate-x-1/2 bg-[#262626] text-[10px] text-pink-200 font-medium px-2.5 py-1 rounded-2xl border border-zinc-700/80 shadow-lg max-w-[82px] flex items-center gap-1 z-10">
                      {peerNote?.musicTrack && <Music size={9} className="text-pink-400 shrink-0" />}
                      <span className="truncate leading-tight">{bubbleText}</span>
                    </div>
                    <span className="absolute -top-0.5 left-3 w-2 h-2 rounded-full bg-[#262626] border border-zinc-700/80 z-10" />
                    <img
                      src={peerNote?.mediaUrl || u.avatar}
                      alt={u.name}
                      className="w-14 h-14 rounded-full object-cover border-2 border-zinc-800 group-hover:border-purple-500 transition-colors"
                    />
                    {peerPresence.showGreenDot && (
                      <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-black rounded-full" />
                    )}
                  </div>
                  <span className="text-[11px] text-zinc-300 mt-0.5 max-w-[70px] truncate">
                    {u.username}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* SEARCH BAR */}
        <div className="px-3 py-2.5 border-b border-zinc-900 shrink-0">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search messages..."
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
            />
          </div>
        </div>

        {/* CONVERSATION LIST (Mutual-follow threads + followed search + persisted groups) */}
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-zinc-950 no-scrollbar">
          {filteredGroups.length > 0 && (
            <div className="divide-y divide-zinc-950 border-b border-zinc-900">
              {filteredGroups.map((grp) => (
                <div
                  key={grp.id}
                  className="flex items-center gap-3 p-3.5 bg-zinc-950/60"
                >
                  <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-blue-600 to-purple-600 flex items-center justify-center shrink-0">
                    <Users size={20} className="text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-white truncate">{grp.name}</p>
                    <p className="text-xs text-zinc-400 truncate">
                      Group chat • {grp.memberIds.length} members
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {filteredConversations.length === 0 &&
          matchingFollowedUsers.length === 0 &&
          filteredGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 px-6 text-center space-y-2">
              <div className="w-12 h-12 rounded-full border border-zinc-800 bg-zinc-900/60 flex items-center justify-center text-zinc-400">
                <Send size={20} className="-rotate-12" />
              </div>
              <p className="text-sm font-semibold text-white">No messages yet</p>
              <p className="text-xs text-zinc-500 max-w-[250px] leading-relaxed">
                {trimmedSearch
                  ? 'No mutual chats or followed users match your search.'
                  : 'Follow each other with Movixa accounts to unlock direct messages here.'}
              </p>
            </div>
          ) : (
            <>
              {filteredConversations.map((conv) => {
                const isSelected = conv.id === selectedConvId;
                const convPresence = resolvePresenceDisplay(
                  presenceByUserId[conv.participant.id],
                  nowTick
                );
                const convFlags = getMyChatFlags(conv, currentUser.id);
                const displayName = getConversationDisplayName(conv, currentUser.id);
                const lastIsFromMe = conv.lastSenderId === currentUser.id;
                const lastSeen = conv.lastMessageStatus === 'read';
                return (
                  <div
                    key={conv.id}
                    onClick={() => setSelectedConvId(conv.id)}
                    className={`flex items-center gap-3 p-3.5 cursor-pointer transition-colors ${
                      isSelected ? 'bg-zinc-900/90' : 'hover:bg-zinc-900/50'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <img
                        src={conv.participant.avatar}
                        alt={displayName}
                        className="w-12 h-12 rounded-full object-cover"
                      />
                      {convPresence.showGreenDot && (
                        <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-black rounded-full" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold text-sm text-white truncate">
                            {displayName}
                          </span>
                          {convFlags.isMuted && (
                            <BellOff size={12} className="text-zinc-500 shrink-0" />
                          )}
                          {convFlags.chatLocked && (
                            <Lock size={12} className="text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <span className="text-[11px] text-zinc-500 shrink-0">
                          {conv.lastMessageTimestamp}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          {lastIsFromMe && conv.lastMessage && (
                            <span
                              className={`inline-flex items-center justify-center rounded-full shrink-0 ${
                                lastSeen
                                  ? 'text-emerald-400'
                                  : 'bg-zinc-300/75 text-[#111111] px-0.5'
                              }`}
                              title={lastSeen ? 'Seen' : 'Sent'}
                            >
                              <CheckCheck size={12} strokeWidth={2.5} />
                            </span>
                          )}
                          <p
                            className={`text-xs truncate ${
                              conv.unreadCount > 0 ? 'text-white font-semibold' : 'text-zinc-400'
                            }`}
                          >
                            {conv.lastMessage || convPresence.statusText}
                          </p>
                        </div>
                        {conv.unreadCount > 0 && !convFlags.isMuted && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-pink-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {matchingFollowedUsers.length > 0 && (
                <div className="pt-2">
                  <p className="px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    People you follow
                  </p>
                  {matchingFollowedUsers.map((u) => {
                    const isMutual = followerIds.has(u.id);
                    const p = resolvePresenceDisplay(presenceByUserId[u.id], nowTick);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          if (onOpenOrStartChatWithUser) {
                            onOpenOrStartChatWithUser(u);
                          } else {
                            setSelectedConvId(getCanonicalThreadId(currentUser.id, u.id));
                          }
                        }}
                        className="w-full flex items-center justify-between gap-3 p-3.5 hover:bg-zinc-900/50 transition-colors text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <img
                              src={u.avatar}
                              alt={u.name}
                              className="w-11 h-11 rounded-full object-cover"
                            />
                            {p.showGreenDot && (
                              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-black rounded-full" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">{u.name}</p>
                            <p className="text-xs text-zinc-400 truncate">@{u.username}</p>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                            isMutual
                              ? 'bg-pink-500/15 text-pink-300 border border-pink-500/30'
                              : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                          }`}
                        >
                          {isMutual ? 'Message' : 'Pending follow back'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ACTIVE CHAT VIEW (Full-screen edge-to-edge) */}
      <div
        className={`w-full h-full min-h-0 flex-1 flex-col bg-zinc-950 relative overflow-hidden ${
          !selectedConvId ? 'hidden' : 'flex'
        }`}
      >
        {activeConversation ? (
          (() => {
            const activePresence = resolvePresenceDisplay(
              presenceByUserId[activeConversation.participant.id],
              nowTick
            );
            const activeFlags = getMyChatFlags(activeConversation, currentUser.id);
            const displayName = getConversationDisplayName(activeConversation, currentUser.id);
            const pid = activeConversation.participant.id;
            const iFollow = followingIds.has(pid);
            const followsMe = followerIds.has(pid);
            const isMutual = iFollow && followsMe;
            const isBlockedByMe = blockedIds.has(pid);
            const themePreset = getThemePreset(activeChatTheme?.themeId || activeConversation.themeId);
            const customBgUrl =
              (activeChatTheme?.themeId === 'custom' || activeConversation.themeId === 'custom') &&
              activeChatTheme?.themeImageData
                ? activeChatTheme.themeImageData
                : null;
            const visibleMessages = activeConversation.messages.filter(
              (m) => !isDisappearingMessageExpired(m, activeConversation.disappearingMode, nowTick)
            );
            return (
          <>
            {/* Custom Uploaded Photo Background OR Preset Theme Background */}
            {customBgUrl ? (
              <div className="pointer-events-none absolute inset-0 z-0">
                <img
                  src={customBgUrl}
                  alt="Chat wallpaper"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/55" />
              </div>
            ) : (
              <div className={`pointer-events-none absolute inset-0 z-0 ${themePreset.bgClass}`} />
            )}

            {/* CHAT HEADER */}
            <div className="relative z-10 px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-zinc-800/80 flex items-center justify-between bg-black/75 backdrop-blur-md shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedConvId('')}
                  className="text-zinc-300 hover:text-white p-1 -ml-1 rounded-full hover:bg-zinc-900 transition-colors"
                  aria-label="Back to messages"
                >
                  <ChevronLeft size={22} />
                </button>

                <button
                  type="button"
                  onClick={() => setShowChatDetails(true)}
                  className="flex items-center gap-3 min-w-0 text-left"
                >
                  <div className="relative shrink-0">
                    <img
                      src={activeConversation.participant.avatar}
                      alt={displayName}
                      className="w-10 h-10 rounded-full object-cover"
                    />
                    {activePresence.showGreenDot && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-black rounded-full" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-semibold text-sm text-white truncate">
                        {displayName}
                      </span>
                      {activeConversation.participant.verified && (
                        <span className="w-3 h-3 bg-blue-500 text-white rounded-full flex items-center justify-center text-[8px] font-bold shrink-0">
                          ✓
                        </span>
                      )}
                      {activeFlags.isMuted && <BellOff size={12} className="text-zinc-400 shrink-0" />}
                    </div>
                    <span
                      className={`text-[11px] block truncate ${
                        activePresence.isOnline
                          ? 'text-emerald-400 font-medium'
                          : 'text-zinc-400'
                      }`}
                    >
                      {activePresence.statusText}
                    </span>
                  </div>
                </button>
              </div>

              {/* ACTION ICONS: CALL, VIDEO CALL & CHAT DETAILS */}
              <div className="flex items-center gap-2 text-zinc-300 shrink-0">
                <button
                  type="button"
                  disabled={activeFlags.restrictCalls || isBlockedByMe || !isMutual}
                  onClick={() => startCall('voice')}
                  className="hover:text-pink-400 p-2 rounded-full hover:bg-zinc-900 transition-all active:scale-90 disabled:opacity-40"
                  title="Voice Call"
                >
                  <Phone size={20} />
                </button>
                <button
                  type="button"
                  disabled={activeFlags.restrictCalls || isBlockedByMe || !isMutual}
                  onClick={() => startCall('video')}
                  className="hover:text-pink-400 p-2 rounded-full hover:bg-zinc-900 transition-all active:scale-90 disabled:opacity-40"
                  title="Video Call"
                >
                  <Video size={21} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowChatDetails(true)}
                  className="hover:text-white p-2 rounded-full hover:bg-zinc-900 transition-colors"
                  title="Chat details"
                  aria-label="Chat details"
                >
                  <Info size={19} />
                </button>
              </div>
            </div>

            {/* MESSAGES THREAD */}
            <div className="relative z-10 flex-1 overflow-y-auto p-4 space-y-4">
              {/* Profile summary in chat */}
              <div className="flex flex-col items-center justify-center py-6 text-center border-b border-white/10 mb-4">
                <button
                  type="button"
                  onClick={() => setShowChatDetails(true)}
                  className="relative mb-2"
                >
                  <img
                    src={activeConversation.participant.avatar}
                    alt={displayName}
                    className="w-20 h-20 rounded-full object-cover border-2 border-pink-500/50"
                  />
                  {activePresence.showGreenDot && (
                    <span className="absolute bottom-1 right-1 w-4 h-4 bg-emerald-500 border-2 border-black rounded-full" />
                  )}
                </button>
                <h3 className="font-bold text-white text-base">{displayName}</h3>
                <p className="text-xs text-zinc-300">
                  @{activeConversation.participant.username}
                </p>
                <p
                  className={`text-[11px] mt-1 ${
                    activePresence.isOnline ? 'text-emerald-400 font-medium' : 'text-zinc-400'
                  }`}
                >
                  {activePresence.statusText}
                </p>
                {activeConversation.disappearingMode &&
                  activeConversation.disappearingMode !== 'off' && (
                    <span className="mt-2 inline-flex items-center gap-1 text-[10px] text-sky-300 bg-sky-500/15 border border-sky-500/30 px-2.5 py-0.5 rounded-full">
                      Disappearing messages: {activeConversation.disappearingMode}
                    </span>
                  )}
              </div>

              {/* Messages List */}
              {visibleMessages.map((msg) => {
                if (msg.isSystem) {
                  return (
                    <div
                      key={msg.id}
                      className="flex justify-center my-2"
                    >
                      <span className="text-[11px] text-zinc-200 bg-black/55 border border-white/10 px-3 py-1 rounded-full text-center max-w-[85%]">
                        {msg.text}
                      </span>
                    </div>
                  );
                }

                const isMe = msg.senderId === currentUser.id;
                const isSeen = Boolean(msg.seenAt) || msg.status === 'read';
                const isFailed = msg.status === 'failed';
                const isHighlighted = highlightedMsgId === msg.id;
                return (
                  <div
                    key={msg.id}
                    id={`dm-msg-${msg.id}`}
                    className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} ${
                      isHighlighted ? 'ring-2 ring-pink-400 rounded-2xl p-1 -m-1' : ''
                    }`}
                  >
                    <div className="relative group max-w-[78%] md:max-w-[60%]">
                      {msg.mediaUrl ? (
                        <div className="rounded-2xl overflow-hidden border border-zinc-800 shadow-md">
                          <img
                            src={msg.mediaUrl}
                            alt="Media attachment"
                            className="max-h-64 object-cover"
                          />
                          {(msg.text || isMe) && (
                            <div
                              className={`px-3 py-2 text-xs flex items-end justify-between gap-2 ${
                                isMe
                                  ? `bg-gradient-to-r ${themePreset.bubbleGradient} text-white`
                                  : 'bg-zinc-900/90 text-white'
                              }`}
                            >
                              <p className="break-words">{msg.text}</p>
                              {isMe && !isFailed && (
                                <CheckCheck
                                  size={14}
                                  strokeWidth={2.5}
                                  aria-label={isSeen ? 'Seen' : 'Sent'}
                                  className={`shrink-0 mb-0.5 ${
                                    isSeen ? 'text-emerald-400' : 'text-[#111111]'
                                  }`}
                                />
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div
                          className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed shadow-sm flex items-end gap-2 ${
                            isMe
                              ? isFailed
                                ? 'bg-rose-950/90 border border-rose-500/60 text-white rounded-br-xs'
                                : `bg-gradient-to-r ${themePreset.bubbleGradient} text-white rounded-br-xs`
                              : 'bg-zinc-900/90 text-zinc-100 rounded-bl-xs border border-white/10'
                          }`}
                        >
                          <p className="break-words">{msg.text}</p>
                          {isMe && !isFailed && (
                            <CheckCheck
                              size={14}
                              strokeWidth={2.5}
                              aria-label={isSeen ? 'Seen' : 'Sent'}
                              className={`shrink-0 mb-0.5 ${
                                isSeen ? 'text-emerald-400' : 'text-[#111111]'
                              }`}
                            />
                          )}
                        </div>
                      )}

                      {msg.reaction && (
                        <span className="absolute -bottom-2 -right-1 bg-zinc-900 border border-zinc-700 text-xs px-1.5 py-0.5 rounded-full shadow">
                          {msg.reaction}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onReactMessage(
                            activeConversation.id,
                            msg.id,
                            msg.reaction === '❤️' ? '' : '❤️'
                          )
                        }
                        className={`absolute top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity p-1 text-zinc-500 hover:text-red-500 ${
                          isMe ? '-left-7' : '-right-7'
                        }`}
                        title="React with heart"
                      >
                        <Heart size={14} className="fill-current" />
                      </button>
                    </div>

                    {isFailed ? (
                      <button
                        type="button"
                        onClick={() => onRetryMessage?.(activeConversation.id, msg)}
                        className="mt-1 px-1 flex items-center gap-1 text-[11px] font-medium text-rose-400 hover:text-rose-300"
                      >
                        <AlertCircle size={12} />
                        <span>Failed to send • Tap to retry</span>
                      </button>
                    ) : (
                      <span className="text-[10px] text-zinc-400 mt-1 px-1 flex items-center gap-1">
                        <span>{msg.timestamp}</span>
                        {isMe && isSeen && (
                          <span className="text-emerald-400 font-medium">Seen</span>
                        )}
                        {isMe && !isSeen && msg.status === 'delivered' && (
                          <span>Delivered</span>
                        )}
                        {isMe && !isSeen && msg.status === 'sending' && (
                          <span>Sending…</span>
                        )}
                      </span>
                    )}
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Inline delivery error banner (never silent failure) */}
            {sendError && (
              <div className="relative z-10 px-3 py-2 bg-rose-950/90 border-t border-rose-500/40 flex items-center justify-between gap-2 text-xs text-rose-200">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle size={14} className="text-rose-400 shrink-0" />
                  <span className="truncate">{sendError}</span>
                </div>
                {onDismissSendError && (
                  <button
                    type="button"
                    onClick={onDismissSendError}
                    className="p-0.5 text-rose-300 hover:text-white shrink-0"
                    aria-label="Dismiss error"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            )}

            {/* MESSAGE INPUT BAR — gated by mutual follow & block status */}
            {isBlockedByMe ? (
              <div className="relative z-10 p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-zinc-800 bg-black/90 text-center space-y-2">
                <p className="text-xs text-zinc-300">
                  You blocked @{activeConversation.participant.username}.
                </p>
                <button
                  type="button"
                  onClick={() => onToggleBlock?.(pid)}
                  className="px-4 py-1.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white"
                >
                  Unblock
                </button>
              </div>
            ) : !isMutual ? (
              <div className="relative z-10 p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-zinc-800 bg-black/90 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0 text-xs text-zinc-300">
                  <Lock size={15} className="text-pink-400 shrink-0" />
                  <span className="truncate">
                    {iFollow
                      ? `Waiting for @${activeConversation.participant.username} to follow back.`
                      : followsMe
                      ? `Follow back @${activeConversation.participant.username} to unlock chat.`
                      : 'Mutual follow required to send messages.'}
                  </span>
                </div>
                {!iFollow && onToggleFollow && (
                  <button
                    type="button"
                    onClick={() => onToggleFollow(pid)}
                    className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 text-xs font-semibold text-white shrink-0"
                  >
                    {followsMe ? 'Follow Back' : 'Follow'}
                  </button>
                )}
              </div>
            ) : (
              <form
                onSubmit={handleSend}
                className="relative z-10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-zinc-800/80 bg-black/80 backdrop-blur-md"
              >
                <div className="flex items-center gap-2 bg-zinc-900/90 border border-zinc-700/80 rounded-full px-3 py-1.5">
                  <button
                    type="button"
                    onClick={sendQuickPhoto}
                    className="text-zinc-400 hover:text-white p-1"
                    title="Attach Photo"
                  >
                    <ImageIcon size={20} />
                  </button>

                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Message..."
                    className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
                  />

                  {inputText.trim() ? (
                    <button
                      type="submit"
                      className="text-pink-500 hover:text-pink-400 font-semibold text-xs px-2 py-1"
                    >
                      Send
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 text-zinc-400">
                      <button
                        type="button"
                        onClick={() => onSendMessage(activeConversation.id, '🎤 [Voice message 0:14]')}
                        className="hover:text-white p-1"
                        title="Send voice note"
                      >
                        <Mic size={19} />
                      </button>
                      <button
                        type="button"
                        onClick={sendHeartReact}
                        className="hover:text-red-500 p-1"
                        title="Send heart"
                      >
                        <Heart size={20} />
                      </button>
                    </div>
                  )}
                </div>
              </form>
            )}

            {showChatDetails && (
              <ChatDetailsModal
                currentUser={currentUser}
                conversation={activeConversation}
                chatTheme={activeChatTheme}
                allUsers={users}
                isBlockedByMe={isBlockedByMe}
                onClose={() => setShowChatDetails(false)}
                onOpenProfile={(targetUser) => {
                  setShowChatDetails(false);
                  onOpenUserProfile?.(targetUser);
                }}
                onToggleBlock={async (targetUserId) => {
                  await onToggleBlock?.(targetUserId);
                }}
                onJumpToMessage={(msgId) => {
                  setHighlightedMsgId(msgId);
                  window.setTimeout(() => {
                    document
                      .getElementById(`dm-msg-${msgId}`)
                      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }, 120);
                  window.setTimeout(() => setHighlightedMsgId(null), 2400);
                }}
              />
            )}
          </>
            );
          })()
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-zinc-500">
            <div className="w-20 h-20 rounded-full border-2 border-dashed border-zinc-700 flex items-center justify-center mb-3 text-zinc-400">
              <Send size={32} className="-rotate-12" />
            </div>
            <h3 className="font-bold text-lg text-white mb-1">Your Movixa Messages</h3>
            <p className="text-xs text-zinc-400 max-w-xs">
              Send private photos, Today Vibes ✨ and direct messages to your mutual followers.
            </p>
          </div>
        )}
      </div>

      {/* FULL-SCREEN NOTE VIEWER SHEET (Tap on active Note bubble) */}
      {showNoteViewer && activeNote && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col justify-end animate-in fade-in duration-150"
          onClick={() => {
            setShowNoteViewer(false);
            audioFocusManager.releaseFocus(NOTE_VIEWER_AUDIO_ID);
          }}
        >
          <div
            className="w-full bg-[#121212] border-t border-zinc-800 rounded-t-3xl px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center">
              <div className="w-10 h-1 rounded-full bg-zinc-700" />
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                {activeNote.audience === 'close_friends' ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <Star size={12} className="fill-emerald-400" /> Close Friends
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-zinc-300 font-medium">
                    <Users size={12} /> Friends
                  </span>
                )}
                <span>•</span>
                <span>{formatStoryTimestamp(activeNote.createdAt, nowTick)}</span>
                <span>•</span>
                <span className="text-zinc-500">{getNoteTimeRemainingLabel(activeNote, nowTick)}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowNoteViewer(false);
                  audioFocusManager.releaseFocus(NOTE_VIEWER_AUDIO_ID);
                }}
                aria-label="Close note viewer"
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            {/* Centered Bubble + Avatar Preview */}
            <div className="flex flex-col items-center py-2">
              <div className="max-w-[280px] bg-[#262626] border border-zinc-700/80 rounded-3xl px-5 py-3.5 text-center space-y-2 shadow-xl">
                {(activeNote.gifUrl || activeNote.gifLabel) && (
                  <div className="flex justify-center">
                    {activeNote.gifUrl ? (
                      <img
                        src={activeNote.gifUrl}
                        alt={activeNote.gifLabel || 'Note GIF'}
                        className="h-20 max-w-[200px] rounded-xl object-cover border border-white/10"
                      />
                    ) : (
                      <div
                        className={`px-3 py-1.5 rounded-2xl bg-gradient-to-r ${
                          activeNote.gifBg || 'from-pink-600 to-purple-600'
                        } flex items-center gap-1.5`}
                      >
                        <span className="text-xl animate-bounce">{activeNote.gifEmoji || '✨'}</span>
                        <span className="text-xs font-bold text-white">{activeNote.gifLabel}</span>
                      </div>
                    )}
                  </div>
                )}

                {activeNote.text && (
                  <p className="text-[15px] font-medium text-white leading-snug break-words">
                    {activeNote.text}
                  </p>
                )}

                {activeNote.location && (
                  <div className="inline-flex items-center gap-1 text-[11px] text-purple-300 bg-purple-500/15 border border-purple-500/30 px-2.5 py-0.5 rounded-full">
                    <MapPin size={11} className="text-purple-400" />
                    <span>{activeNote.location}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-col items-start self-start ml-[38%] -mt-0.5 mb-1 gap-1 pointer-events-none">
                <span className="w-2.5 h-2.5 rounded-full bg-[#262626] border border-zinc-700/70" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#262626] border border-zinc-700/70 -ml-1" />
              </div>

              <div
                className={`w-24 h-24 rounded-full overflow-hidden border-2 ${
                  activeNote.audience === 'close_friends' ? 'border-emerald-400' : 'border-zinc-700'
                }`}
              >
                {activeNote.mediaUrl && activeNote.mediaType === 'video' ? (
                  <video
                    src={activeNote.mediaUrl}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={activeNote.mediaUrl || currentUser.avatar}
                    alt={currentUser.name}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <p className="text-xs font-semibold text-white mt-2">@{currentUser.username}</p>
            </div>

            {/* Attached Music Bar with Single Audio Focus Mute/Unmute */}
            {activeNote.musicTrack && (
              <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3 flex items-center gap-3">
                <img
                  src={activeNote.musicCoverUrl || currentUser.avatar}
                  alt={activeNote.musicTrack}
                  className={`w-11 h-11 rounded-xl object-cover shrink-0 ${
                    isNoteAudioPlaying && !isNoteAudioMuted ? 'ring-2 ring-pink-500/70' : ''
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {activeNote.musicTrack}
                  </p>
                  <p className="text-xs text-zinc-400 truncate">
                    {activeNote.musicArtist || 'Unknown Artist'}
                  </p>
                </div>
                {activeNote.musicPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => setIsNoteAudioMuted((m) => !m)}
                    aria-label={isNoteAudioMuted ? 'Unmute note song' : 'Mute note song'}
                    className="w-9 h-9 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center shrink-0"
                  >
                    {isNoteAudioMuted ? (
                      <VolumeX size={16} />
                    ) : (
                      <Volume2 size={16} className="text-pink-400" />
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowNoteViewer(false);
                  audioFocusManager.releaseFocus(NOTE_VIEWER_AUDIO_ID);
                  setShowNoteEditor(true);
                }}
                className="w-full py-3 rounded-xl bg-[#0095f6] hover:bg-[#1aa1f7] text-white text-sm font-semibold transition-colors"
              >
                Leave a new note
              </button>
              <button
                type="button"
                onClick={handleRemoveNote}
                className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-rose-400 text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Trash2 size={15} />
                <span>Delete note</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL-SCREEN INSTAGRAM-STYLE NOTE CREATOR */}
      {showNoteEditor && (
        <NoteCreatorModal
          currentUser={currentUser}
          existingNote={activeNote}
          onSaveNote={handlePersistNote}
          onDeleteNote={handleRemoveNote}
          onClose={() => setShowNoteEditor(false)}
        />
      )}

      {/* VOICE CALL MODAL */}
      {callType === 'voice' && activeConversation && (
        <div className="fixed inset-0 z-50 bg-zinc-950 flex flex-col justify-between p-6 select-none animate-in fade-in duration-300">
          {/* Top Bar */}
          <div className="flex items-center justify-between text-zinc-400 pt-4">
            <span className="text-xs bg-zinc-900 px-3 py-1 rounded-full border border-zinc-800 text-zinc-300">
              End-to-End Encrypted 🔒
            </span>
            <span className="text-xs font-mono font-semibold text-pink-400">
              {callStatus === 'connected' ? formatTimer(callSeconds) : 'Connecting...'}
            </span>
          </div>

          {/* Center: Calling Avatar & Status */}
          <div className="flex flex-col items-center gap-4 text-center my-auto">
            <div className="relative">
              <div className={`w-32 h-32 rounded-full p-1 bg-gradient-to-tr from-pink-500 via-purple-600 to-amber-400 shadow-2xl ${
                callStatus === 'calling' ? 'animate-pulse' : 'ring-4 ring-pink-500/20'
              }`}>
                <img
                  src={activeConversation.participant.avatar}
                  alt={activeConversation.participant.name}
                  className="w-full h-full object-cover rounded-full border-4 border-black"
                />
              </div>

              {callStatus === 'calling' && (
                <span className="absolute -inset-3 rounded-full border border-pink-500/40 animate-ping pointer-events-none" />
              )}
            </div>

            <div>
              <h2 className="text-2xl font-bold text-white tracking-tight">
                {activeConversation.participant.name}
              </h2>
              <p className="text-sm text-zinc-400 mt-0.5">
                @{activeConversation.participant.username}
              </p>
              <p className="text-xs font-semibold text-pink-400 mt-2">
                {callStatus === 'calling' ? 'Calling...' : 'Movixa Audio Call'}
              </p>
            </div>

            {/* Audio Waveform Simulator */}
            {callStatus === 'connected' && (
              <div className="flex items-center gap-1.5 h-8">
                {[40, 75, 100, 60, 90, 45, 80, 65, 95, 50, 70].map((h, i) => (
                  <div
                    key={i}
                    className="w-1 bg-gradient-to-t from-pink-500 to-purple-400 rounded-full animate-pulse"
                    style={{
                      height: `${h}%`,
                      animationDelay: `${i * 0.1}s`,
                      animationDuration: '0.8s',
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Bottom Action Controls */}
          <div className="pb-8 space-y-4">
            <div className="flex items-center justify-center gap-6">
              {/* Mute */}
              <button
                onClick={() => setIsMuted(!isMuted)}
                className={`w-14 h-14 rounded-full flex items-center justify-center transition-all ${
                  isMuted ? 'bg-red-500 text-white' : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                }`}
                title="Mute"
              >
                {isMuted ? <MicOff size={24} /> : <Mic size={24} />}
              </button>

              {/* End Call */}
              <button
                onClick={endCall}
                className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shadow-xl shadow-red-600/30 active:scale-95 transition-all"
                title="End Call"
              >
                <PhoneOff size={28} />
              </button>

              {/* Speaker */}
              <button
                onClick={() => setIsSpeakerOn(!isSpeakerOn)}
                className={`w-14 h-14 rounded-full flex items-center justify-center transition-all ${
                  isSpeakerOn ? 'bg-zinc-700 text-white' : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800'
                }`}
                title="Speaker"
              >
                {isSpeakerOn ? <Volume2 size={24} /> : <VolumeX size={24} />}
              </button>
            </div>

            <div className="flex justify-center">
              <button
                onClick={() => setCallType('video')}
                className="flex items-center gap-2 text-xs font-semibold text-zinc-400 hover:text-white px-4 py-2 rounded-full bg-zinc-900 border border-zinc-800 transition-colors"
              >
                <Video size={16} className="text-pink-400" />
                <span>Switch to Video Call</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIDEO CALL MODAL */}
      {callType === 'video' && activeConversation && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between select-none overflow-hidden animate-in fade-in duration-300">
          {/* Main Remote Video Stream (Full Background) */}
          <div className="absolute inset-0 z-0">
            <img
              src={activeConversation.participant.avatar}
              alt={activeConversation.participant.name}
              className="w-full h-full object-cover filter brightness-75 scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/85" />
          </div>

          {/* Floating Emoji Reactions Stream */}
          <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden">
            {floatingReactions.map((r) => (
              <span
                key={r.id}
                className="absolute text-4xl animate-in fade-in zoom-in slide-out-to-top-96 duration-1000"
                style={{ left: `${r.left}%`, bottom: '20%' }}
              >
                {r.emoji}
              </span>
            ))}
          </div>

          {/* Top Bar Header */}
          <div className="relative z-10 px-5 pt-8 pb-3 flex items-center justify-between text-white">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full border border-white/30 overflow-hidden">
                <img
                  src={activeConversation.participant.avatar}
                  alt={activeConversation.participant.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <h3 className="font-bold text-sm text-white drop-shadow">
                  {activeConversation.participant.name}
                </h3>
                <span className="text-[11px] font-mono text-zinc-300 drop-shadow">
                  {callStatus === 'connected' ? formatTimer(callSeconds) : 'Connecting video...'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 bg-green-500 rounded-full animate-pulse" />
              <span className="text-xs bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/20 text-white font-medium">
                HD Video
              </span>
            </div>
          </div>

          {/* PiP Selfie Camera Preview (Draggable / Fixed in corner) */}
          <div className="relative z-10 self-end mr-4 mb-2">
            <div className="w-28 h-40 bg-zinc-900 border-2 border-white/40 rounded-2xl overflow-hidden shadow-2xl relative">
              {isVideoCamOn ? (
                <>
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  {/* Fallback avatar overlay if camera permissions not granted */}
                  <img
                    src={currentUser.avatar}
                    alt={currentUser.name}
                    className="w-full h-full object-cover absolute inset-0 -z-10"
                  />
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-950 p-2 text-center">
                  <img
                    src={currentUser.avatar}
                    alt={currentUser.name}
                    className="w-12 h-12 rounded-full object-cover opacity-60 mb-1"
                  />
                  <span className="text-[10px] text-zinc-400">Camera Off</span>
                </div>
              )}

              <span className="absolute bottom-1 left-2 text-[10px] font-semibold text-white/90 drop-shadow">
                You
              </span>
            </div>
          </div>

          {/* Quick Reaction Bar */}
          <div className="relative z-10 flex justify-center gap-3 py-2">
            {['❤️', '😂', '🔥', '👏', '🎉'].map((emoji) => (
              <button
                key={emoji}
                onClick={() => addFloatingEmoji(emoji)}
                className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md border border-white/20 hover:scale-125 active:scale-95 transition-all text-xl flex items-center justify-center shadow"
              >
                {emoji}
              </button>
            ))}
          </div>

          {/* Bottom Action Controls */}
          <div className="relative z-10 pb-8 px-6">
            <div className="flex items-center justify-around max-w-sm mx-auto bg-black/60 backdrop-blur-lg border border-white/10 rounded-3xl p-3 shadow-2xl">
              {/* Flip Camera */}
              <button
                onClick={() => setIsFrontCamera(!isFrontCamera)}
                className="p-3 text-white hover:text-pink-400 transition-colors"
                title="Flip Camera"
              >
                <RefreshCw size={22} className={isFrontCamera ? '' : 'rotate-180 transition-transform'} />
              </button>

              {/* Camera Video Toggle */}
              <button
                onClick={() => setIsVideoCamOn(!isVideoCamOn)}
                className={`p-3 rounded-full transition-colors ${
                  isVideoCamOn ? 'text-white' : 'bg-red-500 text-white'
                }`}
                title="Toggle Video"
              >
                {isVideoCamOn ? <Video size={22} /> : <VideoOff size={22} />}
              </button>

              {/* Mic Mute Toggle */}
              <button
                onClick={() => setIsMuted(!isMuted)}
                className={`p-3 rounded-full transition-colors ${
                  isMuted ? 'bg-red-500 text-white' : 'text-white'
                }`}
                title="Mute Mic"
              >
                {isMuted ? <MicOff size={22} /> : <Mic size={22} />}
              </button>

              {/* End Call Button */}
              <button
                onClick={endCall}
                className="p-3 bg-red-600 hover:bg-red-700 text-white rounded-full shadow-lg shadow-red-600/40 active:scale-90 transition-all"
                title="End Call"
              >
                <PhoneOff size={24} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
