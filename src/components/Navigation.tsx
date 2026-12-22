import React from 'react';
import {
  Home,
  Search,
  PlusSquare,
  Film,
  Send,
  Heart,
} from 'lucide-react';
import { User } from '../types';

interface HeaderProps {
  onOpenNotifications: () => void;
  onOpenCreate: () => void;
  onHomeClick: () => void;
  unreadNotificationsCount: number;
}

export const PhoneHeader: React.FC<HeaderProps> = ({
  onOpenNotifications,
  onOpenCreate,
  onHomeClick,
  unreadNotificationsCount,
}) => {
  return (
    <header className="sticky top-0 left-0 right-0 z-40 bg-black/95 backdrop-blur-md border-b border-zinc-800/80 px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 grid grid-cols-3 items-center select-none shrink-0">
      {/* Left: Create (+) Button */}
      <div className="flex items-center justify-start">
        <button
          type="button"
          onClick={onOpenCreate}
          className="text-white hover:text-pink-400 active:scale-90 transition-all p-1.5 rounded-lg hover:bg-white/5"
          title="Create Post or Story"
          aria-label="Create Post or Story"
        >
          <PlusSquare size={24} strokeWidth={2} />
        </button>
      </div>

      {/* Center: Movixa logo/title */}
      <div className="flex items-center justify-center">
        <button
          type="button"
          onClick={onHomeClick}
          className="flex items-center justify-center cursor-pointer active:opacity-75 transition-opacity"
          aria-label="Movixa Home"
        >
          <span className="font-instagram text-3xl font-bold tracking-wide bg-gradient-to-r from-pink-400 via-rose-300 to-amber-200 bg-clip-text text-transparent">
            Movixa
          </span>
        </button>
      </div>

      {/* Right: Heart icon (Notifications / Likes) */}
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={onOpenNotifications}
          className="relative text-white hover:text-pink-400 active:scale-90 transition-all p-1.5 rounded-lg hover:bg-white/5"
          title="Notifications"
          aria-label="Notifications"
        >
          <Heart size={24} strokeWidth={2} />
          {unreadNotificationsCount > 0 && (
            <span className="absolute top-1.5 right-1 w-2 h-2 bg-pink-500 rounded-full ring-2 ring-black" />
          )}
        </button>
      </div>
    </header>
  );
};

export type AppTab = 'home' | 'reels' | 'messages' | 'explore' | 'profile';

interface BottomNavProps {
  currentTab: AppTab;
  setCurrentTab: (tab: AppTab) => void;
  currentUser: User;
  unreadMessagesCount?: number;
}

export const PhoneBottomNav: React.FC<BottomNavProps> = ({
  currentTab,
  setCurrentTab,
  currentUser,
  unreadMessagesCount = 0,
}) => {
  const isHome = currentTab === 'home';
  const isReels = currentTab === 'reels';
  const isMessages = currentTab === 'messages';
  const isSearch = currentTab === 'explore';
  const isProfile = currentTab === 'profile';

  const baseTabClass =
    'relative flex flex-col items-center justify-center w-12 h-11 rounded-xl transition-all duration-200 active:scale-90';

  return (
    <nav
      aria-label="Main navigation"
      className="sticky bottom-0 left-0 right-0 z-40 bg-black/95 backdrop-blur-md border-t border-zinc-800/90 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center justify-around select-none shrink-0 shadow-[0_-4px_20px_rgba(0,0,0,0.85)]"
    >
      {/* 1. Home */}
      <button
        type="button"
        onClick={() => setCurrentTab('home')}
        className={`${baseTabClass} ${
          isHome ? 'text-white bg-white/10' : 'text-zinc-500 hover:text-zinc-200'
        }`}
        title="Home"
        aria-label="Home"
        aria-current={isHome ? 'page' : undefined}
      >
        <Home size={24} strokeWidth={isHome ? 2.6 : 1.9} />
        {isHome && (
          <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-white" />
        )}
      </button>

      {/* 2. Reels */}
      <button
        type="button"
        onClick={() => setCurrentTab('reels')}
        className={`${baseTabClass} ${
          isReels ? 'text-white bg-white/10' : 'text-zinc-500 hover:text-zinc-200'
        }`}
        title="Reels"
        aria-label="Reels"
        aria-current={isReels ? 'page' : undefined}
      >
        <Film size={24} strokeWidth={isReels ? 2.6 : 1.9} />
        {isReels && (
          <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-white" />
        )}
      </button>

      {/* 3. Messages / DM */}
      <button
        type="button"
        onClick={() => setCurrentTab('messages')}
        className={`${baseTabClass} ${
          isMessages ? 'text-white bg-white/10' : 'text-zinc-500 hover:text-zinc-200'
        }`}
        title="Messages"
        aria-label="Messages"
        aria-current={isMessages ? 'page' : undefined}
      >
        <Send
          size={22}
          className="-rotate-12"
          strokeWidth={isMessages ? 2.6 : 1.9}
        />
        {unreadMessagesCount > 0 && (
          <span className="absolute top-0.5 right-0.5 bg-pink-500 text-white text-[9px] font-bold min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full ring-2 ring-black">
            {unreadMessagesCount}
          </span>
        )}
        {isMessages && (
          <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-white" />
        )}
      </button>

      {/* 4. Search */}
      <button
        type="button"
        onClick={() => setCurrentTab('explore')}
        className={`${baseTabClass} ${
          isSearch ? 'text-white bg-white/10' : 'text-zinc-500 hover:text-zinc-200'
        }`}
        title="Search"
        aria-label="Search"
        aria-current={isSearch ? 'page' : undefined}
      >
        <Search size={24} strokeWidth={isSearch ? 2.8 : 1.9} />
        {isSearch && (
          <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-white" />
        )}
      </button>

      {/* 5. Profile */}
      <button
        type="button"
        onClick={() => setCurrentTab('profile')}
        className={`${baseTabClass} ${
          isProfile ? 'bg-white/10' : 'hover:opacity-100 opacity-80'
        }`}
        title="Profile"
        aria-label="Profile"
        aria-current={isProfile ? 'page' : undefined}
      >
        <div
          className={`w-7 h-7 rounded-full overflow-hidden transition-all ${
            isProfile
              ? 'ring-2 ring-white ring-offset-2 ring-offset-black scale-105'
              : 'ring-1 ring-zinc-600'
          }`}
        >
          <img
            src={currentUser.avatar}
            alt={currentUser.name}
            className="w-full h-full object-cover"
          />
        </div>
        {isProfile && (
          <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-white" />
        )}
      </button>
    </nav>
  );
};
