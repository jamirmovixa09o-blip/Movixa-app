import React, { useState, useEffect, useMemo } from 'react';
import { X, Search, Check, Link as LinkIcon, Loader2, UserX } from 'lucide-react';
import { Post, Reel, User } from '../types';
import { filterAndRankProfiles, searchPublicProfiles } from '../utils/movixaAuth';
import confetti from 'canvas-confetti';

interface ShareModalProps {
  target: Post | Reel | null;
  users: User[];
  currentUser?: User;
  onClose: () => void;
  onSendDM: (recipientId: string, text: string, mediaUrl?: string) => void;
  onShareCompleted?: (target: Post | Reel, channel: 'dm' | 'copy_link', recipientId?: string) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  target,
  users,
  currentUser,
  onClose,
  onSendDM,
  onShareCompleted,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [remoteUsers, setRemoteUsers] = useState<User[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasResolvedQuery, setHasResolvedQuery] = useState('');
  const [sentUsers, setSentUsers] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const localCandidates = useMemo<User[]>(() => {
    const list: User[] = [];
    if (currentUser) list.push(currentUser);
    if (users.length > 0) list.push(...users);
    return list;
  }, [currentUser, users]);

  useEffect(() => {
    if (!target) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedQuery('');
      setIsSearching(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery, target]);

  useEffect(() => {
    if (!target) return;
    const trimmed = debouncedQuery.trim();
    let cancelled = false;
    setIsSearching(true);
    searchPublicProfiles(trimmed, localCandidates)
      .then((results) => {
        if (!cancelled) {
          setRemoteUsers(results);
          setHasResolvedQuery(trimmed.toLowerCase());
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsSearching(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [target, debouncedQuery, localCandidates]);

  const filteredUsers = useMemo(
    () => filterAndRankProfiles([...localCandidates, ...remoteUsers], searchQuery),
    [localCandidates, remoteUsers, searchQuery]
  );

  if (!target) return null;

  const isTyping = searchQuery.trim().length > 0;
  const isWaiting =
    isTyping &&
    (isSearching ||
      debouncedQuery.trim().toLowerCase() !== searchQuery.trim().toLowerCase() ||
      hasResolvedQuery !== debouncedQuery.trim().toLowerCase());

  const handleSendToUser = (user: User) => {
    if (sentUsers[user.id]) return;
    const media =
      'images' in target ? target.images[0] : (target as Reel).posterUrl;
    onSendDM(
      user.id,
      `Shared a Movixa ${'images' in target ? 'Post' : 'Reel'} from @${target.username} ✨`,
      media
    );
    if (onShareCompleted) {
      onShareCompleted(target, 'dm', user.id);
    }
    setSentUsers((prev) => ({ ...prev, [user.id]: true }));
    try {
      confetti({
        particleCount: 20,
        spread: 40,
        origin: { y: 0.6 },
      });
    } catch {
      // ignore
    }
  };

  const copyShareLink = () => {
    const shareUrl = `${window.location.origin}/?item=${encodeURIComponent(target.id)}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    if (!copied && onShareCompleted) {
      onShareCompleted(target, 'copy_link');
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[80vh]">
        {/* HEADER */}
        <div className="p-3.5 border-b border-zinc-800 flex items-center justify-between">
          <span className="font-bold text-sm text-white">Share</span>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 rounded-full hover:bg-zinc-900"
          >
            <X size={18} />
          </button>
        </div>

        {/* SEARCH RECIPIENTS */}
        <div className="p-3 border-b border-zinc-900">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search people..."
              aria-label="Search people"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-8 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDebouncedQuery('');
                  setHasResolvedQuery('');
                }}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* USER LIST */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredUsers.length === 0 ? (
            isWaiting ? (
              <div className="py-10 px-4 flex flex-col items-center gap-2 text-zinc-400">
                <Loader2 size={18} className="animate-spin" />
                <p className="text-xs">Searching accounts...</p>
              </div>
            ) : isTyping ? (
              <div className="py-10 px-4 text-center space-y-1.5">
                <div className="w-10 h-10 mx-auto rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400">
                  <UserX size={18} />
                </div>
                <p className="text-xs font-semibold text-white">
                  No profile or account exists with this name.
                </p>
                <p className="text-[11px] text-zinc-500">
                  Try checking the spelling or searching another username.
                </p>
              </div>
            ) : (
              <div className="py-10 px-4 text-center space-y-1">
                <p className="text-xs font-semibold text-zinc-300">No other accounts found</p>
                <p className="text-[11px] text-zinc-500">
                  Use Copy Movixa Link below to share.
                </p>
              </div>
            )
          ) : (
            filteredUsers.map((user) => {
              const isSent = sentUsers[user.id];
              const isSelf =
                currentUser &&
                (user.id === currentUser.id ||
                  user.username.toLowerCase() === currentUser.username.toLowerCase());
              return (
                <div
                  key={user.id}
                  className="flex items-center justify-between p-2 rounded-xl hover:bg-zinc-900/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-white truncate">
                        {user.name}
                        {isSelf && <span className="text-zinc-400 font-normal"> · You</span>}
                      </p>
                      <p className="text-[11px] text-zinc-500 truncate">@{user.username}</p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleSendToUser(user)}
                    disabled={isSent}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      isSent
                        ? 'bg-zinc-800 text-zinc-400 cursor-default flex items-center gap-1'
                        : 'bg-gradient-to-r from-pink-500 to-purple-600 text-white hover:from-pink-600 hover:to-purple-700'
                    }`}
                  >
                    {isSent ? (
                      <>
                        <Check size={12} />
                        <span>Sent</span>
                      </>
                    ) : (
                      'Send'
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* FOOTER: COPY LINK */}
        <div className="p-3 border-t border-zinc-800 bg-zinc-950 flex items-center justify-between">
          <button
            onClick={copyShareLink}
            className="w-full py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors"
          >
            {copied ? <Check size={14} className="text-green-400" /> : <LinkIcon size={14} />}
            <span>{copied ? 'Link Copied!' : 'Copy Movixa Link'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
