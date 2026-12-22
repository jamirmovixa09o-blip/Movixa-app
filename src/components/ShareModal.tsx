import React, { useState } from 'react';
import { X, Search, Check, Send, Link as LinkIcon, Sparkles } from 'lucide-react';
import { Post, Reel, User } from '../types';
import confetti from 'canvas-confetti';

interface ShareModalProps {
  target: Post | Reel | null;
  users: User[];
  onClose: () => void;
  onSendDM: (recipientId: string, text: string, mediaUrl?: string) => void;
  onShareCompleted?: (target: Post | Reel, channel: 'dm' | 'copy_link', recipientId?: string) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  target,
  users,
  onClose,
  onSendDM,
  onShareCompleted,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sentUsers, setSentUsers] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  if (!target) return null;

  const filteredUsers = users.filter((u) => {
    if (!searchQuery.trim()) return true;
    return (
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.username.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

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
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
            />
          </div>
        </div>

        {/* USER LIST */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredUsers.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-1">
              <p className="text-xs font-semibold text-zinc-300">No other accounts found</p>
              <p className="text-[11px] text-zinc-500">
                Use Copy Movixa Link below to share.
              </p>
            </div>
          ) : (
            filteredUsers.map((user) => {
              const isSent = sentUsers[user.id];
              return (
                <div
                  key={user.id}
                  className="flex items-center justify-between p-2 rounded-xl hover:bg-zinc-900/60 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-10 h-10 rounded-full object-cover"
                    />
                    <div>
                      <p className="font-semibold text-xs text-white">{user.name}</p>
                      <p className="text-[11px] text-zinc-500">@{user.username}</p>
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
