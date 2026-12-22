import React from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { TodayVibeStory, User } from '../types';

interface TodayVibesBarProps {
  currentUser: User;
  stories: TodayVibeStory[];
  onOpenStory: (index: number) => void;
  onCreateVibe: () => void;
}

export const TodayVibesBar: React.FC<TodayVibesBarProps> = ({
  currentUser,
  stories,
  onOpenStory,
  onCreateVibe,
}) => {
  const userStoryIndex = stories.findIndex((s) => s.userId === currentUser.id);
  const hasUserStory = userStoryIndex !== -1;

  return (
    <div className="w-full bg-black border-b border-zinc-800/80 py-4 px-2 select-none overflow-x-auto no-scrollbar">
      <div className="flex items-center gap-4 min-w-max px-2">
        {/* Your Vibe Circle */}
        <div className="flex flex-col items-center gap-1.5 cursor-pointer group">
          <div className="relative">
            <div
              onClick={() => {
                if (hasUserStory) {
                  onOpenStory(userStoryIndex);
                } else {
                  onCreateVibe();
                }
              }}
              className={`w-17 h-17 rounded-full p-[2.5px] transition-transform duration-200 group-hover:scale-105 ${
                hasUserStory
                  ? 'bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 shadow-lg shadow-pink-500/20'
                  : 'border-2 border-dashed border-zinc-600 group-hover:border-zinc-400'
              }`}
            >
              <img
                src={currentUser.avatar}
                alt={currentUser.username}
                className="w-full h-full object-cover rounded-full border-2 border-black"
              />
            </div>

            {/* Plus button to add Today Vibe */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onCreateVibe();
              }}
              className="absolute bottom-0 right-0 w-5 h-5 bg-gradient-to-r from-pink-500 to-fuchsia-600 rounded-full flex items-center justify-center text-white border-2 border-black hover:scale-115 transition-transform shadow-md"
              title="Add Today Vibe ✨"
            >
              <Plus size={12} strokeWidth={3} />
            </button>

            {/* Mood status sticker */}
            {currentUser.statusEmoji && (
              <span className="absolute -top-1 -right-1 text-xs bg-zinc-900 border border-zinc-700 rounded-full w-5 h-5 flex items-center justify-center shadow">
                {currentUser.statusEmoji}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <span className="text-xs font-medium text-zinc-300 max-w-[70px] truncate">
              Your Vibe
            </span>
            <Sparkles size={11} className="text-amber-400" />
          </div>
        </div>

        {/* Friends' Today Vibes */}
        {stories
          .filter((s) => s.userId !== currentUser.id)
          .map((story) => {
            const storyIndex = stories.findIndex((s) => s.id === story.id);
            return (
              <div
                key={story.id}
                onClick={() => onOpenStory(storyIndex)}
                className="flex flex-col items-center gap-1.5 cursor-pointer group"
              >
                <div className="relative">
                  <div
                    className={`w-17 h-17 rounded-full p-[2.5px] transition-transform duration-200 group-hover:scale-105 ${
                      story.viewed
                        ? 'bg-zinc-700'
                        : 'bg-gradient-to-tr from-yellow-400 via-rose-500 to-purple-600 shadow-md shadow-purple-500/10'
                    }`}
                  >
                    <img
                      src={story.userAvatar}
                      alt={story.username}
                      className="w-full h-full object-cover rounded-full border-2 border-black"
                    />
                  </div>

                  {/* Location or mood badge */}
                  {story.statusMood && (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-[9px] font-semibold bg-zinc-900/95 border border-zinc-700 text-pink-400 px-1.5 py-0.2 rounded-full whitespace-nowrap shadow max-w-[68px] truncate">
                      {story.statusMood.split(' ')[0]}
                    </span>
                  )}
                </div>

                <span className="text-xs text-zinc-300 group-hover:text-white max-w-[72px] truncate transition-colors text-center">
                  {story.username}
                </span>
              </div>
            );
          })}
      </div>
    </div>
  );
};
