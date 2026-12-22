import React, { useState } from 'react';
import {
  X,
  Sparkles,
  Camera,
  Film,
  Smile,
  MapPin,
  Music,
  Check,
  Upload,
  Play,
  Pause,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { LocationTag, Post, Reel, TodayVibeStory, User } from '../types';
import { popularLocations, vibeMoodPresets } from '../data/mockData';
import { StoryMusicPickerModal, StoryMusicTrack } from './StoryMusicPickerModal';
import confetti from 'canvas-confetti';

interface CreateModalProps {
  currentUser: User;
  initialTab?: 'vibe' | 'post' | 'reel' | 'status';
  onClose: () => void;
  onAddStory: (story: TodayVibeStory) => void;
  onAddPost: (post: Post) => void;
  onAddReel: (reel: Reel) => void;
  onUpdateStatusNote: (note: string, emoji?: string) => void;
  onOpenReelsStudio?: () => void;
  onOpenStoryCreator?: () => void;
}

const aestheticPresets = [
  {
    name: 'Ocean Sunset',
    url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1080&q=85',
  },
  {
    name: 'Cyberpunk Neon',
    url: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1080&q=85',
  },
  {
    name: 'Cozy Coffee',
    url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1080&q=85',
  },
  {
    name: 'Minimalist Architecture',
    url: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=1080&q=85',
  },
  {
    name: 'Santorini Blue',
    url: 'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=1080&q=85',
  },
  {
    name: 'Midnight Run',
    url: 'https://images.unsplash.com/photo-1520045892732-304bc3ac5d8e?auto=format&fit=crop&w=1080&q=85',
  },
];

const reelVideoPresets = [
  {
    name: 'Cox’s Bazar Ocean Wave',
    videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-waves-coming-to-the-beach-5016-large.mp4',
    posterUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Tech & Smartphone Flow',
    videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-hands-holding-a-smartphone-with-a-green-screen-40742-large.mp4',
    posterUrl: 'https://images.unsplash.com/photo-1520045892732-304bc3ac5d8e?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Espresso Extraction Barista',
    videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-coffee-maker-pouring-espresso-in-a-cup-42861-large.mp4',
    posterUrl: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Alpine Mountain Clouds',
    videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-aerial-view-of-a-winding-mountain-road-42654-large.mp4',
    posterUrl: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=600&q=80',
  },
];

const filters = [
  { name: 'Normal', filterClass: '' },
  { name: 'Clarendon', filterClass: 'contrast-125 saturate-125' },
  { name: 'Juno', filterClass: 'contrast-115 hue-rotate-[-10deg] saturate-150' },
  { name: 'Valencia', filterClass: 'sepia-25 contrast-110 brightness-105' },
  { name: 'Vintage B&W', filterClass: 'grayscale contrast-125' },
];

export const CreateModal: React.FC<CreateModalProps> = ({
  currentUser,
  initialTab = 'vibe',
  onClose,
  onAddStory,
  onAddPost,
  onAddReel,
  onUpdateStatusNote,
  onOpenReelsStudio,
  onOpenStoryCreator,
}) => {
  const [activeTab, setActiveTab] = useState<'vibe' | 'post' | 'reel' | 'status'>(initialTab);

  // Common form fields
  const [selectedImage, setSelectedImage] = useState<string>(aestheticPresets[0].url);
  const [selectedVideo, setSelectedVideo] = useState(reelVideoPresets[0]);
  const [selectedFilter, setSelectedFilter] = useState('');
  const [caption, setCaption] = useState('');
  const [statusText, setStatusText] = useState('');
  const [selectedMood, setSelectedMood] = useState(vibeMoodPresets[0]);
  const [selectedMusic, setSelectedMusic] = useState<StoryMusicTrack | null>(null);
  const [showMusicPicker, setShowMusicPicker] = useState(false);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [isPreviewBuffering, setIsPreviewBuffering] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<LocationTag>(popularLocations[0]);
  const [customLocationName, setCustomLocationName] = useState('');

  React.useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.removeAttribute('src');
        previewAudioRef.current.load();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const stopSelectedPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setIsPreviewPlaying(false);
    setIsPreviewBuffering(false);
    setPreviewError(null);
  };

  const toggleSelectedPreview = () => {
    if (!selectedMusic) return;
    if (isPreviewPlaying || isPreviewBuffering) {
      stopSelectedPreview();
      return;
    }
    if (!previewAudioRef.current) {
      const audio = new Audio();
      audio.addEventListener('playing', () => {
        setIsPreviewBuffering(false);
        setIsPreviewPlaying(true);
        setPreviewError(null);
      });
      audio.addEventListener('ended', () => {
        setIsPreviewPlaying(false);
        setIsPreviewBuffering(false);
      });
      audio.addEventListener('error', () => {
        setIsPreviewPlaying(false);
        setIsPreviewBuffering(false);
        setPreviewError('Preview failed to play');
      });
      previewAudioRef.current = audio;
    }
    setPreviewError(null);
    setIsPreviewBuffering(true);
    previewAudioRef.current.src = selectedMusic.previewUrl;
    previewAudioRef.current.currentTime = 0;
    previewAudioRef.current.load();
    previewAudioRef.current
      .play()
      .then(() => {
        setIsPreviewBuffering(false);
        setIsPreviewPlaying(true);
      })
      .catch(() => {
        setIsPreviewBuffering(false);
        setIsPreviewPlaying(false);
        setPreviewError('Preview failed to play');
      });
  };

  // Handle local image upload preview
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setSelectedImage(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Handle local video upload preview for Reels
  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setSelectedVideo({
        name: file.name.slice(0, 24),
        videoUrl: url,
        posterUrl: 'https://images.unsplash.com/photo-1520045892732-304bc3ac5d8e?auto=format&fit=crop&w=600&q=80',
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const loc: LocationTag = customLocationName.trim()
      ? {
          name: customLocationName.trim(),
          lat: 23.7925,
          lng: 90.4078,
        }
      : selectedLocation;

    if (activeTab === 'vibe') {
      const newVibe: TodayVibeStory = {
        id: `vibe_${Date.now()}`,
        userId: currentUser.id,
        username: currentUser.username,
        userAvatar: currentUser.avatar,
        verified: true,
        mediaUrl: selectedImage,
        mediaType: 'image',
        statusText: statusText.trim() || 'Living in the moment ✨',
        statusMood: `${selectedMood.label}`,
        musicTrackId: selectedMusic?.trackId,
        musicTrack: selectedMusic
          ? `${selectedMusic.title} - ${selectedMusic.artist}`
          : undefined,
        musicArtist: selectedMusic?.artist,
        musicPreviewUrl: selectedMusic?.previewUrl,
        musicCoverUrl: selectedMusic?.artworkUrl || selectedMusic?.coverUrl,
        location: loc,
        createdAt: 'Just now',
        viewed: false,
        likesCount: 0,
        isLiked: false,
      };
      onAddStory(newVibe);
    } else if (activeTab === 'post') {
      const newPost: Post = {
        id: `post_${Date.now()}`,
        userId: currentUser.id,
        username: currentUser.username,
        userAvatar: currentUser.avatar,
        verified: Boolean(currentUser.verified),
        location: loc,
        images: [selectedImage],
        caption: caption.trim() || 'New post on Movixa ✨ #Movixa #Vibes',
        likesCount: 0,
        isLiked: false,
        isSaved: false,
        commentsCount: 0,
        timestamp: 'JUST NOW',
        comments: [],
        musicTrackId: selectedMusic?.trackId,
        musicTrack: selectedMusic
          ? `${selectedMusic.title} - ${selectedMusic.artist}`
          : undefined,
        musicArtist: selectedMusic?.artist,
        musicPreviewUrl: selectedMusic?.previewUrl,
        musicCoverUrl: selectedMusic?.artworkUrl || selectedMusic?.coverUrl,
      };
      onAddPost(newPost);
    } else if (activeTab === 'reel') {
      const newReel: Reel = {
        id: `reel_${Date.now()}`,
        userId: currentUser.id,
        username: currentUser.username,
        userAvatar: currentUser.avatar,
        verified: Boolean(currentUser.verified),
        videoUrl: selectedVideo.videoUrl,
        posterUrl: selectedVideo.posterUrl,
        caption: caption.trim() || 'Testing out the new Movixa Reels vibe ⚡ #Reels',
        likesCount: 0,
        isLiked: false,
        commentsCount: 0,
        sharesCount: 0,
        viewsCount: 0,
        isSaved: false,
        musicTrackId: selectedMusic?.trackId,
        musicTrack: selectedMusic ? selectedMusic.title : 'Original Audio',
        musicArtist: selectedMusic ? selectedMusic.artist : currentUser.name,
        musicPreviewUrl: selectedMusic?.previewUrl,
        musicCoverUrl: selectedMusic?.artworkUrl || selectedMusic?.coverUrl,
        location: loc,
        comments: [],
      };
      onAddReel(newReel);
    } else if (activeTab === 'status') {
      onUpdateStatusNote(statusText.trim(), selectedMood.emoji);
    }

    try {
      confetti({
        particleCount: 50,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#f43f5e', '#ec4899', '#8b5cf6'],
      });
    } catch {
      // ignore
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 md:p-6 select-none overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl my-auto">
        {/* MODAL HEADER */}
        <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/60">
          <div className="flex items-center gap-2">
            <span className="font-bold text-white text-base">Create on Movixa</span>
            <Sparkles size={16} className="text-pink-400" />
          </div>

          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 rounded-full hover:bg-zinc-800"
          >
            <X size={20} />
          </button>
        </div>

        {/* TABS SELECTOR */}
        <div className="grid grid-cols-4 border-b border-zinc-800 text-xs font-semibold text-center">
          <button
            type="button"
            onClick={() => setActiveTab('vibe')}
            className={`py-3 flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'vibe'
                ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-pink-400 border-b-2 border-pink-500'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Sparkles size={14} />
            <span>Today Vibe ✨</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('post')}
            className={`py-3 flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'post'
                ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-pink-400 border-b-2 border-pink-500'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Camera size={14} />
            <span>Post</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reel')}
            className={`py-3 flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'reel'
                ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-pink-400 border-b-2 border-pink-500'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Film size={14} />
            <span>Reel</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('status')}
            className={`py-3 flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'status'
                ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-pink-400 border-b-2 border-pink-500'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Smile size={14} />
            <span>Status Note</span>
          </button>
        </div>

        {/* MODAL BODY */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* MEDIA PREVIEW / SELECTOR (For Vibe, Post, Reel) */}
          {activeTab !== 'status' && (
            <div className="space-y-3">
              {activeTab === 'vibe' && onOpenStoryCreator && (
                <button
                  type="button"
                  onClick={onOpenStoryCreator}
                  className="w-full py-2.5 px-3.5 bg-gradient-to-r from-amber-500 via-pink-500 to-purple-600 hover:opacity-95 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-pink-500/20 transition-all active:scale-98 border border-white/20"
                >
                  <Sparkles size={15} className="text-amber-200" />
                  <span>Open Add to Story Editor (Music, Draw, Stickers & Effects)</span>
                </button>
              )}

              {activeTab === 'reel' && onOpenReelsStudio && (
                <button
                  type="button"
                  onClick={onOpenReelsStudio}
                  className="w-full py-2.5 px-3.5 bg-gradient-to-r from-pink-600 via-purple-600 to-indigo-600 hover:from-pink-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-pink-500/20 transition-all active:scale-98 border border-white/20"
                >
                  <Sparkles size={15} className="text-amber-300 animate-spin" />
                  <span>Open Full Instagram Reels Studio (Camera, Audio & Multi-clip)</span>
                </button>
              )}

              <label className="block text-xs font-semibold text-zinc-300">
                {activeTab === 'reel' ? 'Or Choose Quick Reel Video' : 'Choose Photo or Upload'}
              </label>

              {/* Main Media Preview Frame */}
              <div className="relative w-full h-56 bg-zinc-900 rounded-xl overflow-hidden border border-zinc-800 flex items-center justify-center">
                {activeTab === 'reel' ? (
                  <video
                    src={selectedVideo.videoUrl}
                    poster={selectedVideo.posterUrl}
                    autoPlay
                    loop
                    muted
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={selectedImage}
                    alt="Preview"
                    className={`w-full h-full object-cover transition-all ${selectedFilter}`}
                  />
                )}

                {/* Upload Button Overlay */}
                <label className="absolute bottom-3 right-3 bg-black/75 hover:bg-black/95 backdrop-blur-md px-3 py-1.5 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer border border-white/20 transition-all shadow-lg active:scale-95">
                  <Upload size={13} />
                  <span>{activeTab === 'reel' ? 'Upload Reel Video' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept={activeTab === 'reel' ? 'video/*' : 'image/*'}
                    onChange={activeTab === 'reel' ? handleVideoUpload : handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Aesthetic Presets Picker */}
              {activeTab !== 'reel' ? (
                <div className="space-y-1.5">
                  <span className="text-[11px] text-zinc-500">Or pick an aesthetic vibe preset:</span>
                  <div className="grid grid-cols-6 gap-2">
                    {aestheticPresets.map((preset) => (
                      <div
                        key={preset.name}
                        onClick={() => setSelectedImage(preset.url)}
                        className={`relative aspect-square rounded-lg overflow-hidden cursor-pointer border-2 transition-all ${
                          selectedImage === preset.url
                            ? 'border-pink-500 scale-105'
                            : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <span className="text-[11px] text-zinc-500">Pick video preset:</span>
                  <div className="grid grid-cols-4 gap-2">
                    {reelVideoPresets.map((vp) => (
                      <div
                        key={vp.name}
                        onClick={() => setSelectedVideo(vp)}
                        className={`p-2 rounded-lg bg-zinc-900 border cursor-pointer text-xs truncate transition-all ${
                          selectedVideo.name === vp.name
                            ? 'border-pink-500 text-pink-400 bg-pink-500/10'
                            : 'border-zinc-800 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {vp.name}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Filter Row for Post */}
              {activeTab === 'post' && (
                <div className="space-y-1.5 pt-1">
                  <span className="text-[11px] text-zinc-500">Filter:</span>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar">
                    {filters.map((f) => (
                      <button
                        type="button"
                        key={f.name}
                        onClick={() => setSelectedFilter(f.filterClass)}
                        className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${
                          selectedFilter === f.filterClass
                            ? 'bg-white text-black border-white'
                            : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                        }`}
                      >
                        {f.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VIBE MOOD TAGS (For Today Vibe & Status Note) */}
          {(activeTab === 'vibe' || activeTab === 'status') && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-zinc-300">
                Pick your Mood / Status Sticker:
              </label>
              <div className="flex flex-wrap gap-2">
                {vibeMoodPresets.map((mood) => (
                  <button
                    type="button"
                    key={mood.label}
                    onClick={() => setSelectedMood(mood)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all flex items-center gap-1.5 ${
                      selectedMood.label === mood.label
                        ? 'bg-gradient-to-r from-pink-600 to-purple-600 text-white border-pink-400 shadow-md scale-105'
                        : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                    }`}
                  >
                    <span>{mood.emoji}</span>
                    <span>{mood.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* CAPTION / STATUS TEXT */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-zinc-300">
              {activeTab === 'status'
                ? 'Your 24h Status Note'
                : activeTab === 'vibe'
                ? 'Vibe Story Text'
                : 'Caption'}
            </label>
            <textarea
              value={activeTab === 'vibe' || activeTab === 'status' ? statusText : caption}
              onChange={(e) =>
                activeTab === 'vibe' || activeTab === 'status'
                  ? setStatusText(e.target.value)
                  : setCaption(e.target.value)
              }
              rows={activeTab === 'status' ? 2 : 3}
              placeholder={
                activeTab === 'vibe'
                  ? 'Say something about your today vibe ✨...'
                  : activeTab === 'status'
                  ? 'What’s your current vibe? e.g. Studio session 🎧'
                  : 'Write a caption, tags #movixa #vibes...'
              }
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
            />

            {/* Quick Hashtag Chips for Reels and Posts */}
            {(activeTab === 'reel' || activeTab === 'post') && (
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <span className="text-[10px] text-zinc-500 font-medium">Add Tags:</span>
                {['#reels', '#movixa', '#vibe', '#trending', '#dhaka', '#viral'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setCaption((prev) => `${prev} ${tag}`.trim())}
                    className="text-[10px] bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-pink-500/50 text-pink-400 px-2 py-0.5 rounded-full transition-colors active:scale-95"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* GOOGLE MAPS LOCATION TAG (For Vibe, Post, Reel) */}
          {activeTab !== 'status' && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-zinc-300 flex items-center gap-1">
                <MapPin size={13} className="text-pink-400" />
                <span>Tag Location (Google Maps)</span>
              </label>

              <div className="flex gap-2">
                <select
                  value={selectedLocation.name}
                  onChange={(e) => {
                    const match = popularLocations.find((l) => l.name === e.target.value);
                    if (match) setSelectedLocation(match);
                  }}
                  className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
                >
                  {popularLocations.map((loc) => (
                    <option key={loc.name} value={loc.name}>
                      📍 {loc.name}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={customLocationName}
                  onChange={(e) => setCustomLocationName(e.target.value)}
                  placeholder="Or enter place name..."
                  className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
                />
              </div>
            </div>
          )}

          {/* MUSIC TRACK PICKER (Full Catalog Search, Categories & Real Previews) */}
          {activeTab !== 'status' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                  <Music size={14} className="text-pink-400" />
                  <span>Add Music / Song</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    stopSelectedPreview();
                    setShowMusicPicker(true);
                  }}
                  className="text-[11px] text-pink-400 hover:text-pink-300 font-semibold"
                >
                  {selectedMusic ? 'Change song' : 'Browse all songs'}
                </button>
              </div>

              {selectedMusic ? (
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-pink-500/40 flex items-center gap-3">
                  <img
                    src={selectedMusic.coverUrl}
                    alt={selectedMusic.title}
                    className="w-11 h-11 rounded-lg object-cover shrink-0 bg-zinc-800"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-white truncate">
                      {selectedMusic.title}
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {selectedMusic.artist} • {selectedMusic.durationLabel}
                    </p>
                    {previewError && (
                      <p className="text-[10px] text-rose-400 mt-0.5">{previewError}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={toggleSelectedPreview}
                    aria-label={isPreviewPlaying ? 'Pause song preview' : 'Play song preview'}
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      previewError
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : isPreviewPlaying || isPreviewBuffering
                        ? 'bg-pink-500 text-white'
                        : 'bg-zinc-800 hover:bg-zinc-700 text-white'
                    }`}
                  >
                    {isPreviewBuffering ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : previewError ? (
                      <RotateCcw size={13} />
                    ) : isPreviewPlaying ? (
                      <Pause size={13} className="fill-white" />
                    ) : (
                      <Play size={13} className="fill-white ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      stopSelectedPreview();
                      setSelectedMusic(null);
                    }}
                    aria-label="Remove selected song"
                    className="p-1.5 text-zinc-400 hover:text-white rounded-full hover:bg-zinc-800 shrink-0"
                  >
                    <X size={15} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    stopSelectedPreview();
                    setShowMusicPicker(true);
                  }}
                  className="w-full p-3 rounded-xl bg-zinc-900 hover:bg-zinc-800/90 border border-dashed border-zinc-700 hover:border-pink-500/60 flex items-center justify-between transition-colors text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-pink-500/15 text-pink-400 flex items-center justify-center shrink-0">
                      <Music size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">Choose from full music catalog</p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        All / Trending, Bengali, Hindi, English, Punjabi, Tamil, Lo-fi, Party &amp; Devotional
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-pink-400 shrink-0 pl-2">
                    Browse
                  </span>
                </button>
              )}
            </div>
          )}

          {/* SUBMIT BUTTON */}
          <div className="pt-3">
            <button
              type="submit"
              onClick={() => stopSelectedPreview()}
              className="w-full py-3 bg-gradient-to-r from-pink-500 via-rose-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white font-bold text-sm rounded-xl shadow-lg shadow-pink-500/25 transition-all flex items-center justify-center gap-2"
            >
              <Sparkles size={16} />
              <span>
                {activeTab === 'vibe'
                  ? 'Share to Today Vibe ✨'
                  : activeTab === 'post'
                  ? 'Share Post'
                  : activeTab === 'reel'
                  ? 'Publish Reel'
                  : 'Update Status Note'}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* FULL PAGINATED MUSIC PICKER MODAL */}
      {showMusicPicker && (
        <StoryMusicPickerModal
          title={
            activeTab === 'post'
              ? 'Add music to Post'
              : activeTab === 'reel'
              ? 'Add music to Reel'
              : 'Add music to Story'
          }
          selectedTrackId={selectedMusic?.id}
          onSelectTrack={(track) => {
            setSelectedMusic(track);
            setPreviewError(null);
            setShowMusicPicker(false);
          }}
          onClearTrack={() => {
            stopSelectedPreview();
            setSelectedMusic(null);
            setShowMusicPicker(false);
          }}
          onClose={() => setShowMusicPicker(false)}
        />
      )}
    </div>
  );
};
