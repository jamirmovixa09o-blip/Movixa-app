import React, { useState } from 'react';
import {
  Search,
  MapPin,
  Grid,
  Map as MapIcon,
  Play,
  Heart,
  MessageCircle,
  Sparkles,
  Compass,
  Layers,
  X,
  ExternalLink,
} from 'lucide-react';
import { APIProvider, Map, AdvancedMarker, Pin } from '@vis.gl/react-google-maps';
import { Post, Reel, TodayVibeStory, LocationTag } from '../types';
import { exploreCategories, popularLocations } from '../data/mockData';
import { useBackHandler } from '../utils/backNavigation';

interface ExploreAndMapProps {
  posts: Post[];
  reels: Reel[];
  stories: TodayVibeStory[];
  initialLocation?: LocationTag | null;
  onOpenPost: (post: Post) => void;
  onOpenReel: (reel: Reel) => void;
  onOpenStory: (story: TodayVibeStory) => void;
}

export const ExploreAndMap: React.FC<ExploreAndMapProps> = ({
  posts,
  reels,
  stories,
  initialLocation,
  onOpenPost,
  onOpenReel,
  onOpenStory,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'map'>(initialLocation ? 'map' : 'grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('For You');
  const [selectedPlaceItem, setSelectedPlaceItem] = useState<{
    id: string;
    title: string;
    type: 'post' | 'reel' | 'vibe';
    mediaUrl: string;
    location: LocationTag;
    creator: string;
    likes?: number | string;
    rawItem?: Post | Reel | TodayVibeStory;
  } | null>(null);

  // Map camera state
  const defaultCenter = initialLocation
    ? { lat: initialLocation.lat, lng: initialLocation.lng }
    : { lat: 23.7925, lng: 90.4078 }; // Dhaka center default

  const [mapCenter, setMapCenter] = useState(defaultCenter);
  const [mapZoom, setMapZoom] = useState(initialLocation ? 12 : 5);

  useBackHandler(selectedPlaceItem !== null, () => setSelectedPlaceItem(null), 30);
  useBackHandler(viewMode === 'map', () => setViewMode('grid'), 10);

  // Collect all geo-tagged items
  const mapItems: Array<{
    id: string;
    title: string;
    type: 'post' | 'reel' | 'vibe';
    mediaUrl: string;
    location: LocationTag;
    creator: string;
    likes: number | string;
    rawItem: Post | Reel | TodayVibeStory;
  }> = [];

  // From posts
  posts.forEach((p) => {
    if (p.location) {
      mapItems.push({
        id: p.id,
        title: p.caption.slice(0, 40) + '...',
        type: 'post',
        mediaUrl: p.images[0],
        location: p.location,
        creator: p.username,
        likes: p.likesCount,
        rawItem: p,
      });
    }
  });

  // From reels
  reels.forEach((r) => {
    if (r.location) {
      mapItems.push({
        id: r.id,
        title: r.caption.slice(0, 40) + '...',
        type: 'reel',
        mediaUrl: r.posterUrl,
        location: r.location,
        creator: r.username,
        likes: r.likesCount,
        rawItem: r,
      });
    }
  });

  // From stories
  stories.forEach((s) => {
    if (s.location) {
      mapItems.push({
        id: s.id,
        title: s.statusMood || 'Today Vibe ✨',
        type: 'vibe',
        mediaUrl: s.mediaUrl,
        location: s.location,
        creator: s.username,
        likes: s.likesCount,
        rawItem: s,
      });
    }
  });

  // Build grid items strictly from real posts and reels (no mock creators)
  const realGridItems = [
    ...posts.map((p) => ({
      id: p.id,
      type: 'post' as const,
      mediaUrl: p.images[0],
      location: p.location || { name: 'Movixa', lat: 23.7925, lng: 90.4078 },
      creator: p.username,
      title: p.caption,
      likes: p.likesCount,
      comments: p.commentsCount,
      rawPost: p,
      rawReel: undefined as Reel | undefined,
    })),
    ...reels.map((r) => ({
      id: r.id,
      type: 'reel' as const,
      mediaUrl: r.posterUrl,
      location: r.location || { name: 'Movixa', lat: 23.7925, lng: 90.4078 },
      creator: r.username,
      title: r.caption,
      likes: r.likesCount,
      comments: r.commentsCount,
      rawPost: undefined as Post | undefined,
      rawReel: r,
    })),
  ];

  // Filter items by search query
  const filteredGridItems = realGridItems.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.creator.toLowerCase().includes(q) ||
      item.location.name.toLowerCase().includes(q)
    );
  });

  const jumpToLocation = (loc: LocationTag) => {
    setMapCenter({ lat: loc.lat, lng: loc.lng });
    setMapZoom(13);
    setViewMode('map');
  };

  const apiKey = (import.meta as unknown as { env: Record<string, string> }).env?.VITE_GOOGLE_MAPS_API_KEY || '';

  return (
    <div className="w-full min-h-full bg-black pb-12 text-white">
      {/* SEARCH & TOGGLE HEADER */}
      <div className="sticky top-0 z-30 bg-black/90 backdrop-blur-md border-b border-zinc-800/80 px-4 py-3 space-y-3">
        <div className="flex items-center gap-3 max-w-4xl mx-auto">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search people, vibes, tags, or places on map..."
              className="w-full bg-zinc-900 border border-zinc-700/80 rounded-xl pl-10 pr-4 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500 transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* View Mode Toggle: Grid vs Map */}
          <div className="flex items-center bg-zinc-900 border border-zinc-700/80 p-1 rounded-xl">
            <button
              onClick={() => setViewMode('grid')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'grid'
                  ? 'bg-gradient-to-r from-pink-500 to-purple-600 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Grid size={14} />
              <span>Grid</span>
            </button>

            <button
              onClick={() => setViewMode('map')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'map'
                  ? 'bg-gradient-to-r from-pink-500 to-purple-600 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <MapIcon size={14} />
              <span>Map 📍</span>
            </button>
          </div>
        </div>

        {/* Categories Bar */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-4xl mx-auto py-0.5">
          {exploreCategories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition-all ${
                selectedCategory === cat
                  ? 'bg-white text-black border-white'
                  : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:border-zinc-600 hover:text-zinc-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* CONTENT VIEW: GRID OR GOOGLE MAPS */}
      {viewMode === 'grid' ? (
        /* EXPLORE GRID VIEW */
        <div className="max-w-4xl mx-auto px-2 pt-3">
          {filteredGridItems.length === 0 ? (
            <div className="py-20 px-6 text-center space-y-2">
              <div className="w-12 h-12 mx-auto rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400">
                <Search size={20} />
              </div>
              <p className="text-sm font-semibold text-white">Nothing to explore yet</p>
              <p className="text-xs text-zinc-500 max-w-xs mx-auto leading-relaxed">
                {searchQuery.trim()
                  ? 'No posts or Reels match your search.'
                  : 'Real posts and Reels shared on Movixa will appear here.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1 md:gap-2 auto-rows-[130px] md:auto-rows-[220px]">
              {filteredGridItems.map((item, idx) => {
                const isLarge = idx % 7 === 1;
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (item.rawReel) onOpenReel(item.rawReel);
                      else if (item.rawPost) onOpenPost(item.rawPost);
                    }}
                    className={`group relative overflow-hidden bg-zinc-900 cursor-pointer rounded-sm ${
                      isLarge ? 'col-span-2 row-span-2' : 'col-span-1 row-span-1'
                    }`}
                  >
                    <img
                      src={item.mediaUrl}
                      alt={item.title}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />

                    {/* Top-Right Badge: Reel or Map Pin */}
                    <div className="absolute top-2 right-2 text-white drop-shadow-md z-10">
                      {item.type === 'reel' ? (
                        <div className="flex items-center gap-1 bg-black/50 backdrop-blur-sm px-1.5 py-0.5 rounded text-[11px]">
                          <Play size={11} className="fill-white" />
                          <span>Reel</span>
                        </div>
                      ) : (
                        <div className="bg-black/50 backdrop-blur-sm p-1 rounded-full text-pink-400">
                          <MapPin size={12} />
                        </div>
                      )}
                    </div>

                    {/* Location badge on bottom */}
                    <div className="absolute bottom-1.5 left-2 z-10 max-w-[85%] truncate text-[10px] text-zinc-300 drop-shadow flex items-center gap-1">
                      <MapPin size={10} className="text-pink-400 shrink-0" />
                      <span className="truncate">{item.location.name}</span>
                    </div>

                    {/* Dark hover overlay with real likes & comments */}
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-white font-semibold text-sm">
                      <div className="flex items-center gap-1.5">
                        <Heart size={18} className="fill-white" />
                        <span>{item.likes.toLocaleString()}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MessageCircle size={18} className="fill-white" />
                        <span>{item.comments.toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* GOOGLE MAPS PLACE DISCOVERY VIEW */
        <div className="max-w-6xl mx-auto px-4 pt-3 space-y-4">
          {/* Quick city chips to jump on map */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <span className="text-xs text-zinc-400 font-semibold flex items-center gap-1 shrink-0">
              <Compass size={13} className="text-pink-400" /> Hotspots:
            </span>
            {popularLocations.map((loc) => (
              <button
                key={loc.name}
                onClick={() => jumpToLocation(loc)}
                className="px-3 py-1 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 rounded-full text-xs text-zinc-300 hover:text-white shrink-0 transition-colors flex items-center gap-1"
              >
                <MapPin size={11} className="text-pink-400" />
                <span>{loc.name}</span>
              </button>
            ))}
          </div>

          {/* Map View Area */}
          <div className="relative w-full h-[460px] bg-zinc-950 rounded-2xl overflow-hidden border border-zinc-800 shadow-2xl">
            {/* GOOGLE MAP IMPLEMENTATION via @vis.gl/react-google-maps */}
            <APIProvider apiKey={apiKey}>
              <Map
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                mapId="DEMO_MAP_ID"
                center={mapCenter}
                zoom={mapZoom}
                gestureHandling="greedy"
                disableDefaultUI={false}
                className="w-full h-full"
              >
                {/* Advanced Markers for all geo-tagged items */}
                {mapItems.map((item) => (
                  <AdvancedMarker
                    key={item.id}
                    position={{ lat: item.location.lat, lng: item.location.lng }}
                    onClick={() => setSelectedPlaceItem(item)}
                    title={item.location.name}
                  >
                    <div className="relative group cursor-pointer">
                      <div className="w-10 h-10 rounded-full p-[2px] bg-gradient-to-tr from-pink-500 via-purple-600 to-amber-400 shadow-lg shadow-pink-500/30 hover:scale-125 transition-transform">
                        <img
                          src={item.mediaUrl}
                          alt={item.title}
                          className="w-full h-full object-cover rounded-full border border-black"
                        />
                      </div>
                      <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-zinc-900 border border-white text-[9px] flex items-center justify-center font-bold text-pink-400 shadow">
                        {item.type === 'reel' ? '▶' : item.type === 'vibe' ? '✨' : '📸'}
                      </span>
                    </div>
                  </AdvancedMarker>
                ))}
              </Map>
            </APIProvider>

            {/* Floating Info Card for Selected Map Marker */}
            {selectedPlaceItem && (
              <div className="absolute bottom-5 left-4 right-4 md:left-6 md:right-auto md:w-80 bg-zinc-900/95 backdrop-blur-xl border border-zinc-700/80 rounded-2xl p-4 shadow-2xl z-30 animate-in fade-in slide-in-from-bottom-4">
                <button
                  onClick={() => setSelectedPlaceItem(null)}
                  className="absolute top-3 right-3 text-zinc-400 hover:text-white p-1 rounded-full bg-zinc-800/80"
                >
                  <X size={15} />
                </button>

                <div className="flex gap-3">
                  <img
                    src={selectedPlaceItem.mediaUrl}
                    alt={selectedPlaceItem.title}
                    className="w-20 h-20 rounded-xl object-cover border border-zinc-700 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs text-pink-400 font-semibold mb-1">
                      <MapPin size={12} />
                      <span className="truncate">{selectedPlaceItem.location.name}</span>
                    </div>
                    <p className="text-sm font-bold text-white truncate">
                      @{selectedPlaceItem.creator}
                    </p>
                    <p className="text-xs text-zinc-300 line-clamp-2 mt-0.5">
                      {selectedPlaceItem.title}
                    </p>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-zinc-800 flex items-center justify-between">
                  <span className="text-xs text-zinc-400">
                    {selectedPlaceItem.type === 'reel'
                      ? '🎬 Reel'
                      : selectedPlaceItem.type === 'vibe'
                      ? '✨ Today Vibe'
                      : '📸 Post'}
                  </span>

                  <button
                    onClick={() => {
                      if (selectedPlaceItem.type === 'post') {
                        onOpenPost(selectedPlaceItem.rawItem as Post);
                      } else if (selectedPlaceItem.type === 'reel') {
                        onOpenReel(selectedPlaceItem.rawItem as Reel);
                      } else if (selectedPlaceItem.type === 'vibe') {
                        onOpenStory(selectedPlaceItem.rawItem as TodayVibeStory);
                      }
                    }}
                    className="px-3 py-1.5 bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white font-semibold text-xs rounded-lg shadow flex items-center gap-1 transition-all"
                  >
                    <span>View {selectedPlaceItem.type}</span>
                    <ExternalLink size={12} />
                  </button>
                </div>
              </div>
            )}

            {/* Map Legend Overlay */}
            <div className="absolute top-4 left-4 z-20 bg-black/75 backdrop-blur-md border border-zinc-800 px-3 py-2 rounded-xl text-xs flex items-center gap-3">
              <span className="font-semibold text-zinc-300 flex items-center gap-1">
                <Layers size={13} className="text-pink-400" /> Movixa Map:
              </span>
              <span className="flex items-center gap-1 text-zinc-300">
                <span className="w-2 h-2 rounded-full bg-pink-500" /> Vibes ✨
              </span>
              <span className="flex items-center gap-1 text-zinc-300">
                <span className="w-2 h-2 rounded-full bg-purple-500" /> Reels
              </span>
              <span className="flex items-center gap-1 text-zinc-300">
                <span className="w-2 h-2 rounded-full bg-amber-400" /> Posts
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
