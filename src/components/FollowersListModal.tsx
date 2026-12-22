import React, { useState } from 'react';
import { X, Search, Check, UserMinus } from 'lucide-react';
import { User } from '../types';

interface FollowersListModalProps {
  initialTab: 'followers' | 'following';
  username: string;
  followers: User[];
  following: User[];
  onClose: () => void;
  onToggleFollow: (userId: string) => void;
  onRemoveFollower?: (userId: string) => void;
}

export const FollowersListModal: React.FC<FollowersListModalProps> = ({
  initialTab,
  username,
  followers,
  following,
  onClose,
  onToggleFollow,
  onRemoveFollower,
}) => {
  const [activeTab, setActiveTab] = useState<'followers' | 'following'>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');

  const currentList = activeTab === 'followers' ? followers : following;

  const filteredList = currentList.filter(
    (u) =>
      u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 select-none">
      <div className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col h-[560px] animate-in zoom-in-95 duration-200">
        {/* HEADER */}
        <div className="p-3.5 border-b border-zinc-900 flex items-center justify-between">
          <span className="font-bold text-sm text-white">{username}</span>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 rounded-full hover:bg-zinc-900 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* TABS: FOLLOWERS vs FOLLOWING */}
        <div className="grid grid-cols-2 border-b border-zinc-900 text-xs font-semibold text-center">
          <button
            onClick={() => setActiveTab('followers')}
            className={`py-3 border-b-2 transition-all ${
              activeTab === 'followers'
                ? 'border-white text-white font-bold'
                : 'border-transparent text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {followers.length} Followers
          </button>

          <button
            onClick={() => setActiveTab('following')}
            className={`py-3 border-b-2 transition-all ${
              activeTab === 'following'
                ? 'border-white text-white font-bold'
                : 'border-transparent text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {following.length} Following
          </button>
        </div>

        {/* SEARCH BAR */}
        <div className="p-3 border-b border-zinc-900">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search..."
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500 transition-colors"
            />
          </div>
        </div>

        {/* USER LIST */}
        <div className="flex-1 overflow-y-auto divide-y divide-zinc-950 p-2 no-scrollbar">
          {filteredList.length > 0 ? (
            filteredList.map((user) => {
              return (
                <div
                  key={user.id}
                  className="flex items-center justify-between p-2 rounded-xl hover:bg-zinc-900/60 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-11 h-11 rounded-full object-cover border border-zinc-800"
                    />
                    <div>
                      <div className="flex items-center gap-1">
                        <span className="font-semibold text-xs text-white">
                          {user.username}
                        </span>
                        {user.verified && (
                          <span className="w-3 h-3 bg-blue-500 text-white rounded-full flex items-center justify-center text-[8px] font-bold">
                            ✓
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-400">{user.name}</p>
                    </div>
                  </div>

                  {activeTab === 'followers' ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => onToggleFollow(user.id)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                          user.isFollowing
                            ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                            : 'bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white'
                        }`}
                      >
                        {user.isFollowing ? 'Following' : 'Follow back'}
                      </button>

                      {onRemoveFollower && (
                        <button
                          onClick={() => onRemoveFollower(user.id)}
                          className="px-2 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-red-400 rounded-lg text-xs font-semibold transition-colors"
                          title="Remove follower"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      onClick={() => onToggleFollow(user.id)}
                      className={`px-3.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                        user.isFollowing
                          ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                          : 'bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white'
                      }`}
                    >
                      {user.isFollowing ? 'Following' : 'Follow'}
                    </button>
                  )}
                </div>
              );
            })
          ) : (
            <div className="py-12 text-center text-zinc-500 text-xs">
              No users found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
