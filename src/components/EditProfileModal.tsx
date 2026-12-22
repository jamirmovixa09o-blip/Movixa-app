import React, { useState } from 'react';
import { X, Check, Sparkles, Camera } from 'lucide-react';
import { User } from '../types';

interface EditProfileModalProps {
  currentUser: User;
  onClose: () => void;
  onSaveProfile: (updated: Partial<User>) => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  currentUser,
  onClose,
  onSaveProfile,
}) => {
  const [name, setName] = useState(currentUser.name);
  const [username, setUsername] = useState(currentUser.username);
  const [bio, setBio] = useState(currentUser.bio);
  const [website, setWebsite] = useState(currentUser.website || '');
  const [avatar, setAvatar] = useState(currentUser.avatar);
  const [todayVibeStatus, setTodayVibeStatus] = useState(currentUser.todayVibeStatus || '');
  const [statusEmoji, setStatusEmoji] = useState(currentUser.statusEmoji || '✨');

  const avatarOptions = [
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=400&q=80',
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
    'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=400&q=80',
  ];

  const emojis = ['✨', '🚀', '🎧', '☕', '💪', '🌊', '⚡', '🌸', '💻', '🎨'];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile({
      name: name.trim(),
      username: username.trim(),
      bio: bio.trim(),
      website: website.trim(),
      avatar,
      todayVibeStatus: todayVibeStatus.trim(),
      statusEmoji,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none overflow-y-auto">
      <div className="w-full max-w-lg bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl my-auto">
        {/* HEADER */}
        <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
          <span className="font-bold text-sm text-white">Edit Movixa Profile</span>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 rounded-full hover:bg-zinc-900"
          >
            <X size={18} />
          </button>
        </div>

        {/* FORM */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Avatar Selector */}
          <div className="flex flex-col items-center gap-3 pb-3 border-b border-zinc-800">
            <div className="w-20 h-20 rounded-full p-[2px] bg-gradient-to-tr from-pink-500 to-amber-400">
              <img
                src={avatar}
                alt="Profile Preview"
                className="w-full h-full object-cover rounded-full border-2 border-black"
              />
            </div>

            <div className="flex gap-2">
              {avatarOptions.map((optUrl, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => setAvatar(optUrl)}
                  className={`w-8 h-8 rounded-full overflow-hidden border-2 transition-all ${
                    avatar === optUrl ? 'border-pink-500 scale-110' : 'border-transparent opacity-60'
                  }`}
                >
                  <img src={optUrl} alt="option" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>

          {/* Name & Username */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-300">Display Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-300">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
              />
            </div>
          </div>

          {/* Bio */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-zinc-300">Bio</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-pink-500"
            />
          </div>

          {/* Website */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-zinc-300">Website URL</label>
            <input
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
            />
          </div>

          {/* Today Vibe Status Note & Emoji */}
          <div className="space-y-2 p-3 bg-zinc-900/50 rounded-xl border border-zinc-800">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-pink-400">
              <Sparkles size={14} />
              <span>Today Vibe ✨ Status Note</span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={todayVibeStatus}
                onChange={(e) => setTodayVibeStatus(e.target.value)}
                placeholder="e.g. Building the next gen social vibe 🚀"
                maxLength={60}
                className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
              />

              <div className="flex items-center gap-1">
                {emojis.slice(0, 5).map((em) => (
                  <button
                    type="button"
                    key={em}
                    onClick={() => setStatusEmoji(em)}
                    className={`p-1 text-sm rounded-md ${
                      statusEmoji === em ? 'bg-pink-500/20 ring-1 ring-pink-500' : ''
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* SAVE BUTTON */}
          <div className="pt-2">
            <button
              type="submit"
              className="w-full py-2.5 bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white font-bold text-xs rounded-xl shadow-lg transition-all"
            >
              Save Profile Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
