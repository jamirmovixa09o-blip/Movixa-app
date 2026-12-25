import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  User as UserIcon,
  Search,
  Bell,
  BellOff,
  MoreHorizontal,
  Palette,
  Clock,
  SlidersHorizontal,
  Shield,
  Tag,
  Users,
  Check,
  Upload,
  Lock,
  Ban,
  ChevronRight,
  Loader2,
  X,
} from 'lucide-react';
import {
  ChatThemeData,
  Conversation,
  DirectMessage,
  DisappearingMode,
  User,
} from '../types';
import {
  PRESET_CHAT_THEMES,
  compressThemeImageFile,
  createRealGroupChat,
  getConversationDisplayName,
  getMyChatFlags,
  saveChatThemeAndPostUpdate,
  updateConversationSettings,
} from '../utils/movixaRealtimeChat';
import { useBackHandler } from '../utils/backNavigation';

type SubView =
  | 'main'
  | 'search'
  | 'options'
  | 'theme'
  | 'disappearing'
  | 'controls'
  | 'privacy'
  | 'nicknames'
  | 'group';

interface ChatDetailsModalProps {
  currentUser: User;
  conversation: Conversation;
  chatTheme: ChatThemeData | null;
  allUsers: User[];
  isBlockedByMe: boolean;
  onClose: () => void;
  onOpenProfile: (user: User) => void;
  onToggleBlock: (targetUserId: string) => Promise<void>;
  onJumpToMessage?: (messageId: string) => void;
  onGroupCreated?: (groupName: string) => void;
}

export const ChatDetailsModal: React.FC<ChatDetailsModalProps> = ({
  currentUser,
  conversation,
  chatTheme,
  allUsers,
  isBlockedByMe,
  onClose,
  onOpenProfile,
  onToggleBlock,
  onJumpToMessage,
  onGroupCreated,
}) => {
  const [subView, setSubView] = useState<SubView>('main');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const flags = getMyChatFlags(conversation, currentUser.id);
  const displayName = getConversationDisplayName(conversation, currentUser.id);
  const activeThemeId = chatTheme?.themeId || conversation.themeId || 'default';

  const [peerNickDraft, setPeerNickDraft] = useState(flags.peerNickname);
  const [myNickDraft, setMyNickDraft] = useState(flags.myNickname);
  const [groupName, setGroupName] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([
    conversation.participant.id,
  ]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useBackHandler(subView !== 'main', () => setSubView('main'), 35);

  const flash = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 2600);
  };

  const handleToggleMute = async () => {
    if (busy) return;
    setBusy(true);
    const nextMuted = !flags.isMuted;
    const key = flags.iAmA ? 'mutedByA' : 'mutedByB';
    const res = await updateConversationSettings({
      sender: currentUser,
      recipient: conversation.participant,
      patch: { [key]: nextMuted },
    });
    setBusy(false);
    if (res.ok) {
      flash('ok', nextMuted ? 'Notifications muted' : 'Notifications unmuted');
    } else {
      flash('err', res.error || 'Could not update mute setting.');
    }
  };

  const handleSelectPresetTheme = async (themeId: string, label: string) => {
    if (busy) return;
    setBusy(true);
    const res = await saveChatThemeAndPostUpdate({
      sender: currentUser,
      recipient: conversation.participant,
      themeId,
      themeLabel: label,
      themeImageData: null,
    });
    setBusy(false);
    if (res.ok) {
      flash('ok', `Theme updated to ${label}`);
    } else {
      flash('err', res.error || 'Failed to save theme.');
    }
  };

  const handleUploadThemePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busy) return;
    if (!file.type.startsWith('image/')) {
      flash('err', 'Please select a valid image file.');
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await compressThemeImageFile(file);
      const res = await saveChatThemeAndPostUpdate({
        sender: currentUser,
        recipient: conversation.participant,
        themeId: 'custom',
        themeLabel: 'a custom photo',
        themeImageData: dataUrl,
      });
      if (res.ok) {
        flash('ok', 'Custom photo theme saved');
      } else {
        flash('err', res.error || 'Failed to upload theme photo.');
      }
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Unable to process photo.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetDisappearing = async (mode: DisappearingMode, label: string) => {
    if (busy) return;
    setBusy(true);
    const res = await updateConversationSettings({
      sender: currentUser,
      recipient: conversation.participant,
      patch: { disappearingMode: mode },
      systemMessageText: `${currentUser.name || currentUser.username} set disappearing messages to ${label}.`,
    });
    setBusy(false);
    if (res.ok) {
      flash('ok', `Disappearing messages: ${label}`);
    } else {
      flash('err', res.error || 'Could not update disappearing messages.');
    }
  };

  const handleToggleControl = async (
    field: 'readReceiptsEnabled' | 'restrictCalls' | 'chatLocked',
    nextVal: boolean,
    label: string
  ) => {
    if (busy) return;
    setBusy(true);
    const key =
      field === 'readReceiptsEnabled'
        ? flags.iAmA
          ? 'readReceiptsEnabledA'
          : 'readReceiptsEnabledB'
        : field === 'restrictCalls'
        ? flags.iAmA
          ? 'restrictCallsA'
          : 'restrictCallsB'
        : flags.iAmA
        ? 'chatLockedA'
        : 'chatLockedB';

    const res = await updateConversationSettings({
      sender: currentUser,
      recipient: conversation.participant,
      patch: { [key]: nextVal },
    });
    setBusy(false);
    if (res.ok) {
      flash('ok', label);
    } else {
      flash('err', res.error || 'Unable to save setting.');
    }
  };

  const handleSaveNicknames = async () => {
    if (busy) return;
    const cleanPeer = peerNickDraft.trim().slice(0, 40);
    const cleanMe = myNickDraft.trim().slice(0, 40);
    setBusy(true);
    const patch = flags.iAmA
      ? { nicknameA: cleanMe, nicknameB: cleanPeer }
      : { nicknameA: cleanPeer, nicknameB: cleanMe };

    const sysMsg =
      cleanPeer !== flags.peerNickname
        ? cleanPeer
          ? `${currentUser.name || currentUser.username} set ${conversation.participant.name}'s nickname to "${cleanPeer}".`
          : `${currentUser.name || currentUser.username} cleared ${conversation.participant.name}'s nickname.`
        : cleanMe !== flags.myNickname
        ? cleanMe
          ? `${currentUser.name || currentUser.username} set their nickname to "${cleanMe}".`
          : `${currentUser.name || currentUser.username} cleared their nickname.`
        : undefined;

    const res = await updateConversationSettings({
      sender: currentUser,
      recipient: conversation.participant,
      patch,
      systemMessageText: sysMsg,
    });
    setBusy(false);
    if (res.ok) {
      flash('ok', 'Nicknames updated');
      setSubView('main');
    } else {
      flash('err', res.error || 'Failed to save nicknames.');
    }
  };

  const handleCreateGroup = async () => {
    if (busy) return;
    setBusy(true);
    const res = await createRealGroupChat({
      creator: currentUser,
      name: groupName,
      memberIds: selectedMemberIds,
    });
    setBusy(false);
    if (res.ok && res.group) {
      flash('ok', `Group "${res.group.name}" created`);
      onGroupCreated?.(res.group.name);
      setGroupName('');
      setSubView('main');
    } else {
      flash('err', res.error || 'Could not create group chat.');
    }
  };

  const matchedMessages: DirectMessage[] = searchTerm.trim()
    ? conversation.messages.filter(
        (m) =>
          !m.isSystem &&
          (m.text || '').toLowerCase().includes(searchTerm.trim().toLowerCase())
      )
    : [];

  const disappearingOptions: Array<{ mode: DisappearingMode; label: string; desc: string }> = [
    { mode: 'off', label: 'Off', desc: 'Messages stay in this chat until deleted.' },
    { mode: '24h', label: '24 hours', desc: 'Messages disappear 24 hours after sending.' },
    { mode: '7d', label: '7 days', desc: 'Messages disappear 7 days after sending.' },
    {
      mode: 'after_read',
      label: 'After seen',
      desc: 'Messages disappear 1 minute after being read.',
    },
  ];

  const candidateMembers = allUsers.filter((u) => u.id !== currentUser.id);
  const currentDisappearing = conversation.disappearingMode || 'off';
  const disappearingLabel =
    disappearingOptions.find((o) => o.mode === currentDisappearing)?.label || 'Off';

  const headerTitle =
    subView === 'main'
      ? ''
      : subView === 'theme'
      ? 'Theme'
      : subView === 'search'
      ? 'Search in conversation'
      : subView === 'options'
      ? 'Options'
      : subView === 'disappearing'
      ? 'Disappearing messages'
      : subView === 'controls'
      ? 'Chat controls'
      : subView === 'privacy'
      ? 'Privacy & safety'
      : subView === 'nicknames'
      ? 'Nicknames'
      : 'Create a group chat';

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col select-none animate-in slide-in-from-right-6 duration-200">
      {/* Header */}
      <div className="px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-zinc-900 flex items-center justify-between bg-black shrink-0">
        <button
          type="button"
          onClick={() => (subView === 'main' ? onClose() : setSubView('main'))}
          className="p-1.5 -ml-1 text-zinc-200 hover:text-white rounded-full hover:bg-zinc-900 transition-colors"
          aria-label="Back"
        >
          <ChevronLeft size={22} />
        </button>
        <span className="font-semibold text-sm text-white truncate">{headerTitle}</span>
        <div className="w-8 flex items-center justify-end">
          {busy && <Loader2 size={16} className="animate-spin text-pink-400" />}
        </div>
      </div>

      {/* Inline feedback banner */}
      {feedback && (
        <div
          className={`mx-4 mt-3 px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
              : 'bg-rose-500/15 border border-rose-500/40 text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss">
            <X size={13} />
          </button>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] no-scrollbar">
        {subView === 'main' && (
          <div className="space-y-5 pt-5">
            {/* Avatar & Name */}
            <div className="flex flex-col items-center text-center space-y-2">
              <img
                src={conversation.participant.avatar}
                alt={displayName}
                className="w-22 h-22 rounded-full object-cover border-2 border-zinc-800 shadow-lg"
              />
              <div>
                <h2 className="text-lg font-bold text-white">{displayName}</h2>
                <p className="text-xs text-zinc-400">@{conversation.participant.username}</p>
              </div>
            </div>

            {/* 4 Quick Action Buttons: Profile, Search, Mute, Options */}
            <div className="grid grid-cols-4 gap-2 py-2">
              <button
                type="button"
                onClick={() => onOpenProfile(conversation.participant)}
                className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-zinc-900/70 transition-colors"
              >
                <span className="w-10 h-10 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-white">
                  <UserIcon size={18} />
                </span>
                <span className="text-[11px] text-zinc-300 font-medium">Profile</span>
              </button>

              <button
                type="button"
                onClick={() => setSubView('search')}
                className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-zinc-900/70 transition-colors"
              >
                <span className="w-10 h-10 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-white">
                  <Search size={18} />
                </span>
                <span className="text-[11px] text-zinc-300 font-medium">Search</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleToggleMute}
                className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-zinc-900/70 transition-colors disabled:opacity-60"
              >
                <span
                  className={`w-10 h-10 rounded-full border flex items-center justify-center ${
                    flags.isMuted
                      ? 'bg-pink-500/20 border-pink-500/50 text-pink-300'
                      : 'bg-zinc-900 border-zinc-800 text-white'
                  }`}
                >
                  {flags.isMuted ? <BellOff size={18} /> : <Bell size={18} />}
                </span>
                <span className="text-[11px] text-zinc-300 font-medium">
                  {flags.isMuted ? 'Muted' : 'Mute'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSubView('options')}
                className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-zinc-900/70 transition-colors"
              >
                <span className="w-10 h-10 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-white">
                  <MoreHorizontal size={18} />
                </span>
                <span className="text-[11px] text-zinc-300 font-medium">Options</span>
              </button>
            </div>

            {/* Settings Rows */}
            <div className="divide-y divide-zinc-900 border-t border-b border-zinc-900">
              <button
                type="button"
                onClick={() => setSubView('theme')}
                className="w-full py-3.5 flex items-center justify-between text-left hover:bg-zinc-950 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Palette size={19} className="text-pink-400" />
                  <div>
                    <p className="text-sm font-medium text-white">Customize</p>
                    <p className="text-[11px] text-zinc-500">
                      Theme •{' '}
                      {activeThemeId === 'custom'
                        ? 'Custom photo'
                        : PRESET_CHAT_THEMES.find((t) => t.id === activeThemeId)?.label ||
                          'Movixa Dark'}
                    </p>
                  </div>
                </div>
                <ChevronRight size={17} className="text-zinc-500" />
              </button>

              <button
                type="button"
                onClick={() => setSubView('nicknames')}
                className="w-full py-3.5 flex items-center justify-between text-left hover:bg-zinc-950 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Tag size={19} className="text-amber-400" />
                  <div>
                    <p className="text-sm font-medium text-white">Nicknames</p>
                    <p className="text-[11px] text-zinc-500">
                      {flags.peerNickname ? `Set to "${flags.peerNickname}"` : 'Not set'}
                    </p>
                  </div>
                </div>
                <ChevronRight size={17} className="text-zinc-500" />
              </button>

              <button
                type="button"
                onClick={() => setSubView('disappearing')}
                className="w-full py-3.5 flex items-center justify-between text-left hover:bg-zinc-950 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Clock size={19} className="text-sky-400" />
                  <div>
                    <p className="text-sm font-medium text-white">Disappearing messages</p>
                    <p className="text-[11px] text-zinc-500">{disappearingLabel}</p>
                  </div>
                </div>
                <ChevronRight size={17} className="text-zinc-500" />
              </button>

              <button
                type="button"
                onClick={() => setSubView('controls')}
                className="w-full py-3.5 flex items-center justify-between text-left hover:bg-zinc-950 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <SlidersHorizontal size={19} className="text-purple-400" />
                  <div>
                    <p className="text-sm font-medium text-white">Chat controls</p>
                    <p className="text-[11px] text-zinc-500">
                      Read receipts {flags.readReceiptsEnabled ? 'on' : 'off'}
                    </p>
                  </div>
                </div>
                <ChevronRight size={17} className="text-zinc-500" />
              </button>

              <button
                type="button"
                onClick={() => setSubView('privacy')}
                className="w-full py-3.5 flex items-center justify-between text-left hover:bg-zinc-950 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Shield size={19} className="text-emerald-400" />
                  <div>
                    <p className="text-sm font-medium text-white">Privacy &amp; safety</p>
                    <p className="text-[11px] text-zinc-500">
                      {isBlockedByMe
                        ? 'Blocked'
                        : flags.chatLocked
                        ? 'Chat locked'
                        : 'Block, lock chat & safety'}
                    </p>
                  </div>
                </div>
                <ChevronRight size={17} className="text-zinc-500" />
              </button>

              <button
                type="button"
                onClick={() => setSubView('group')}
                className="w-full py-3.5 flex items-center justify-between text-left hover:bg-zinc-950 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Users size={19} className="text-blue-400" />
                  <div>
                    <p className="text-sm font-medium text-white">Create a group chat</p>
                    <p className="text-[11px] text-zinc-500">
                      Start a real group with {conversation.participant.username}
                    </p>
                  </div>
                </div>
                <ChevronRight size={17} className="text-zinc-500" />
              </button>
            </div>
          </div>
        )}

        {subView === 'theme' && (
          <div className="pt-4 space-y-4">
            <p className="text-xs text-zinc-400">
              Choose a preset theme or upload a photo from your device. Changes apply for both
              participants and post an update in the chat.
            </p>

            {/* Upload custom photo button */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadThemePhoto}
              className="hidden"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-3.5 px-4 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-dashed border-zinc-700 flex items-center justify-between transition-colors disabled:opacity-60"
            >
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-pink-500/20 text-pink-400 flex items-center justify-center">
                  <Upload size={18} />
                </span>
                <div className="text-left">
                  <p className="text-sm font-semibold text-white">Upload</p>
                  <p className="text-[11px] text-zinc-400">Pick a photo from your device</p>
                </div>
              </div>
              {activeThemeId === 'custom' && (
                <Check size={18} className="text-emerald-400 shrink-0" />
              )}
            </button>

            {activeThemeId === 'custom' && chatTheme?.themeImageData && (
              <div className="rounded-2xl overflow-hidden border border-zinc-800 h-28 relative">
                <img
                  src={chatTheme.themeImageData}
                  alt="Current chat theme"
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-2 left-2 text-[10px] font-semibold bg-black/70 text-white px-2 py-0.5 rounded-full">
                  Active custom photo
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              {PRESET_CHAT_THEMES.map((preset) => {
                const selected = activeThemeId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={busy}
                    onClick={() => handleSelectPresetTheme(preset.id, preset.label)}
                    className={`rounded-2xl overflow-hidden border transition-all text-left disabled:opacity-60 ${
                      selected
                        ? 'border-pink-500 ring-1 ring-pink-500'
                        : 'border-zinc-800 hover:border-zinc-600'
                    }`}
                  >
                    <div
                      className="h-20 relative flex items-center justify-center"
                      style={{ background: preset.previewGradient }}
                    >
                      {selected && (
                        <span className="w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center">
                          <Check size={15} />
                        </span>
                      )}
                    </div>
                    <div className="px-3 py-2 bg-zinc-950 text-xs font-medium text-white">
                      {preset.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {subView === 'nicknames' && (
          <div className="pt-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">
                Nickname for @{conversation.participant.username}
              </label>
              <input
                type="text"
                maxLength={40}
                value={peerNickDraft}
                onChange={(e) => setPeerNickDraft(e.target.value)}
                placeholder={conversation.participant.name}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">
                Your nickname in this chat
              </label>
              <input
                type="text"
                maxLength={40}
                value={myNickDraft}
                onChange={(e) => setMyNickDraft(e.target.value)}
                placeholder={currentUser.name}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
              />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleSaveNicknames}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-purple-600 text-white text-sm font-semibold disabled:opacity-60"
            >
              {busy ? 'Saving...' : 'Save nicknames'}
            </button>
          </div>
        )}

        {subView === 'disappearing' && (
          <div className="pt-4 space-y-2">
            {disappearingOptions.map((opt) => {
              const selected = currentDisappearing === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  disabled={busy}
                  onClick={() => handleSetDisappearing(opt.mode, opt.label)}
                  className={`w-full p-3.5 rounded-2xl border flex items-center justify-between text-left transition-colors disabled:opacity-60 ${
                    selected
                      ? 'bg-sky-500/10 border-sky-500/50'
                      : 'bg-zinc-950 border-zinc-800 hover:bg-zinc-900'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-white">{opt.label}</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">{opt.desc}</p>
                  </div>
                  {selected && <Check size={17} className="text-sky-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}

        {subView === 'controls' && (
          <div className="pt-4 divide-y divide-zinc-900">
            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">Read receipts</p>
                <p className="text-[11px] text-zinc-400">
                  Show green checkmarks when you read messages in this chat.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleToggleControl(
                    'readReceiptsEnabled',
                    !flags.readReceiptsEnabled,
                    !flags.readReceiptsEnabled ? 'Read receipts turned on' : 'Read receipts turned off'
                  )
                }
                className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                  flags.readReceiptsEnabled ? 'bg-pink-500' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    flags.readReceiptsEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">Restrict calls</p>
                <p className="text-[11px] text-zinc-400">
                  Silence incoming voice &amp; video calls in this conversation.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleToggleControl(
                    'restrictCalls',
                    !flags.restrictCalls,
                    !flags.restrictCalls ? 'Calls restricted' : 'Calls allowed'
                  )
                }
                className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                  flags.restrictCalls ? 'bg-pink-500' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    flags.restrictCalls ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        {subView === 'privacy' && (
          <div className="pt-4 space-y-3">
            <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Lock size={18} className="text-emerald-400 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-white">Lock chat</p>
                  <p className="text-[11px] text-zinc-400">
                    Hide this chat behind a lock badge in your inbox.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleToggleControl(
                    'chatLocked',
                    !flags.chatLocked,
                    !flags.chatLocked ? 'Chat locked' : 'Chat unlocked'
                  )
                }
                className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                  flags.chatLocked ? 'bg-emerald-500' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    flags.chatLocked ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await onToggleBlock(conversation.participant.id);
                setBusy(false);
                flash(
                  'ok',
                  isBlockedByMe
                    ? `Unblocked @${conversation.participant.username}`
                    : `Blocked @${conversation.participant.username}`
                );
              }}
              className="w-full p-3.5 rounded-2xl bg-rose-950/30 hover:bg-rose-950/50 border border-rose-500/30 flex items-center gap-3 text-left transition-colors disabled:opacity-60"
            >
              <Ban size={18} className="text-rose-400 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-rose-300">
                  {isBlockedByMe
                    ? `Unblock @${conversation.participant.username}`
                    : `Block @${conversation.participant.username}`}
                </p>
                <p className="text-[11px] text-rose-300/70">
                  {isBlockedByMe
                    ? 'Allow direct messages again.'
                    : 'Stop receiving messages and calls from this account.'}
                </p>
              </div>
            </button>
          </div>
        )}

        {subView === 'options' && (
          <div className="pt-4 space-y-2">
            <button
              type="button"
              onClick={handleToggleMute}
              className="w-full p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-between text-left"
            >
              <span className="text-sm text-white">
                {flags.isMuted ? 'Unmute notifications' : 'Mute notifications'}
              </span>
              {flags.isMuted ? (
                <BellOff size={17} className="text-pink-400" />
              ) : (
                <Bell size={17} className="text-zinc-400" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setSubView('theme')}
              className="w-full p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-between text-left"
            >
              <span className="text-sm text-white">Change chat theme</span>
              <Palette size={17} className="text-zinc-400" />
            </button>
            <button
              type="button"
              onClick={() => setSubView('nicknames')}
              className="w-full p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-between text-left"
            >
              <span className="text-sm text-white">Edit nicknames</span>
              <Tag size={17} className="text-zinc-400" />
            </button>
            <button
              type="button"
              onClick={() => setSubView('privacy')}
              className="w-full p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-between text-left"
            >
              <span className="text-sm text-rose-300">Privacy &amp; blocking</span>
              <Shield size={17} className="text-rose-400" />
            </button>
          </div>
        )}

        {subView === 'search' && (
          <div className="pt-4 space-y-3">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search messages in this chat..."
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
              />
            </div>

            {searchTerm.trim() && matchedMessages.length === 0 && (
              <p className="text-center text-xs text-zinc-500 py-8">
                No matching messages found.
              </p>
            )}

            <div className="divide-y divide-zinc-900">
              {matchedMessages.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onJumpToMessage?.(m.id);
                    onClose();
                  }}
                  className="w-full py-3 px-2 text-left hover:bg-zinc-900/70 rounded-xl transition-colors"
                >
                  <p className="text-xs font-semibold text-zinc-300">
                    {m.senderId === currentUser.id ? 'You' : displayName}{' '}
                    <span className="font-normal text-zinc-500">• {m.timestamp}</span>
                  </p>
                  <p className="text-sm text-white mt-0.5 break-words">{m.text}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {subView === 'group' && (
          <div className="pt-4 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">Group name</label>
              <input
                type="text"
                maxLength={60}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Weekend Crew"
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-400">
                Select members ({selectedMemberIds.length})
              </p>
              <div className="divide-y divide-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden max-h-64 overflow-y-auto">
                {candidateMembers.length === 0 ? (
                  <p className="p-4 text-xs text-zinc-500 text-center">
                    No other Movixa accounts found yet.
                  </p>
                ) : (
                  candidateMembers.map((u) => {
                    const checked = selectedMemberIds.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() =>
                          setSelectedMemberIds((prev) =>
                            checked ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                          )
                        }
                        className="w-full p-3 flex items-center justify-between hover:bg-zinc-900/70 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={u.avatar}
                            alt={u.name}
                            className="w-9 h-9 rounded-full object-cover"
                          />
                          <div className="text-left min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{u.name}</p>
                            <p className="text-[11px] text-zinc-500 truncate">@{u.username}</p>
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-pink-500 border-pink-500 text-white'
                              : 'border-zinc-600'
                          }`}
                        >
                          {checked && <Check size={12} />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={busy || !groupName.trim() || selectedMemberIds.length < 1}
              onClick={handleCreateGroup}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-purple-600 text-white text-sm font-semibold disabled:opacity-50"
            >
              {busy ? 'Creating...' : 'Create group chat'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
