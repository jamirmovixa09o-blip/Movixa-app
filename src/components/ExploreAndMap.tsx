import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  MapPin,
  Play,
  Heart,
  MessageCircle,
  Compass,
  Layers,
  X,
  ExternalLink,
  UserX,
  Loader2,
  Eye,
  Copy,
  ArrowLeft,
} from 'lucide-react';
import { APIProvider, Map, AdvancedMarker } from '@vis.gl/react-google-maps';
import { Post, Reel, TodayVibeStory, LocationTag, User } from '../types';
import { getCropMediaStyle } from '../utils/cropTransform';
import { filterAndRankProfiles, searchPublicProfiles } from '../utils/movixaAuth';
import { popularLocations } from '../data/mockData';
import { useBackHandler } from '../utils/backNavigation';

interface ExploreAndMapProps {
  currentUser?: User;
  users?: User[];
  followingIds?: Set<string>;
  posts: Post[];
  reels: Reel[];
  stories: TodayVibeStory[];
  initialLocation?: LocationTag | null;
  onOpenPost: (post: Post) => void;
  onOpenReel: (reel: Reel) => void;
  onOpenStory: (story: TodayVibeStory) => void;
  onOpenUserProfile?: (user: User) => void;
  onToggleFollow?: (userId: string) => void;
}

export const ExploreAndMap: React.FC<ExploreAndMapProps> = ({
  currentUser,
  users = [],
  followingIds,
  posts,
  reels,
  stories,
  initialLocation,
  onOpenPost,
  onOpenReel,
  onOpenStory,
  onOpenUserProfile,
  onToggleFollow,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'map'>(initialLocation ? 'map' : 'grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [remoteProfiles, setRemoteProfiles] = useState<User[]>([]);
  const [isSearchingProfiles, setIsSearchingProfiles] = useState(false);
  const [hasResolvedQuery, setHasResolvedQuery] = useState<string>('');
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

  // Debounce typing (~180ms) for smooth lag-free live account search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedQuery('');
      setIsSearchingProfiles(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Combine caller-provided accounts including the currently logged-in account
  const localProfileCandidates = useMemo<User[]>(() => {
    const list: User[] = [];
    if (currentUser) list.push(currentUser);
    if (users.length > 0) list.push(...users);
    return list;
  }, [currentUser, users]);

  // Query all real registered profiles in Firestore on debounced search input
  useEffect(() => {
    const trimmed = debouncedQuery.trim();
    if (!trimmed) {
      setRemoteProfiles([]);
      setIsSearchingProfiles(false);
      return;
    }

    let cancelled = false;
    setIsSearchingProfiles(true);
    searchPublicProfiles(trimmed, localProfileCandidates)
      .then((results) => {
        if (!cancelled) {
          setRemoteProfiles(results);
          setHasResolvedQuery(trimmed.toLowerCase());
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsSearchingProfiles(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, localProfileCandidates]);

  // Instant ranked matches merged with latest Firestore results
  const matchedProfiles = useMemo<User[]>(() => {
    const activeQuery = searchQuery.trim();
    if (!activeQuery) return [];
    return filterAndRankProfiles([...localProfileCandidates, ...remoteProfiles], activeQuery);
  }, [searchQuery, localProfileCandidates, remoteProfiles]);

  const isTyping = searchQuery.trim().length > 0;
  const isWaitingForResults =
    isTyping &&
    (isSearchingProfiles ||
      debouncedQuery.trim().toLowerCase() !== searchQuery.trim().toLowerCase() ||
      hasResolvedQuery !== debouncedQuery.trim().toLowerCase());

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

  const formatCompactViews = (count: number): string => {
    const safe = Math.max(0, Math.round(Number(count) || 0));
    if (safe >= 1_000_000) {
      return `${(safe / 1_000_000).toFixed(safe >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`;
    }
    if (safe >= 1_000) {
      return `${(safe / 1_000).toFixed(safe >= 10_000 ? 0 : 1).replace(/\.0$/, '')}K`;
    }
    return String(safe);
  };

  // Build grid items strictly from real posts and reels, ranked highest view count first
  const realGridItems = [
    ...reels.map((r) => ({
      id: r.id,
      type: 'reel' as const,
      mediaUrl: r.posterUrl,
      location: r.location || { name: 'Movixa', lat: 23.7925, lng: 90.4078 },
      creator: r.username,
      title: r.caption,
      likes: r.likesCount,
      comments: r.commentsCount,
      views: r.viewsCount || 0,
      hasMultipleImages: false,
      rawPost: undefined as Post | undefined,
      rawReel: r,
    })),
    ...posts.map((p) => ({
      id: p.id,
      type: 'post' as const,
      mediaUrl: p.images[0],
      location: p.location || { name: 'Movixa', lat: 23.7925, lng: 90.4078 },
      creator: p.username,
      title: p.caption,
      likes: p.likesCount,
      comments: p.commentsCount,
      views: 0,
      hasMultipleImages: p.images.length > 1,
      rawPost: p,
      rawReel: undefined as Reel | undefined,
    })),
  ].sort((a, b) => {
    if (b.views !== a.views) return b.views - a.views;
    if (a.type !== b.type) return a.type === 'reel' ? -1 : 1;
    return b.likes - a.likes;
  });

  // Filter items by search query (still keeps all available items when search is empty)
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
      {/* CLEAN INSTAGRAM-STYLE SEARCH BAR ONLY (No extra top header, no Grid/Map toggles, no category chips) */}
      <div className="sticky top-0 z-30 bg-black/95 backdrop-blur-md px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5">
        <div className="flex items-center gap-2 max-w-4xl mx-auto">
          {viewMode === 'map' && (
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Back to Explore"
              className="p-2 -ml-1 rounded-full text-zinc-200 hover:text-white hover:bg-zinc-900 shrink-0 transition-colors"
            >
              <ArrowLeft size={20} />
            </button>
          )}
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search people..."
              aria-label="Search people"
              className="w-full bg-[#262626] border border-zinc-800/80 rounded-xl pl-10 pr-9 py-2 text-sm text-white placeholder-zinc-400 focus:outline-none focus:border-zinc-600 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDebouncedQuery('');
                  setRemoteProfiles([]);
                  setHasResolvedQuery('');
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-700 transition-colors"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* CONTENT VIEW: EDGE-TO-EDGE 3-COLUMN EXPLORE GRID OR LOCATION MAP */}
      {viewMode === 'grid' ? (
        /* EXPLORE 3-COLUMN EDGE-TO-EDGE GRID & LIVE ACCOUNT SEARCH VIEW */
        <div className="max-w-4xl mx-auto space-y-2.5">
          {/* LIVE ACCOUNT / PROFILE RESULTS (Always visible while typing) */}
          {isTyping && (
            <div className="px-3 pt-2 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Accounts
                </h3>
                {isWaitingForResults && (
                  <span className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <Loader2 size={12} className="animate-spin" />
                    <span>Searching...</span>
                  </span>
                )}
              </div>

              {matchedProfiles.length > 0 ? (
                <div className="divide-y divide-zinc-900 rounded-2xl bg-zinc-950 border border-zinc-800/80 overflow-hidden">
                  {matchedProfiles.map((account) => {
                    const isSelf =
                      currentUser &&
                      (account.id === currentUser.id ||
                        account.username.toLowerCase() === currentUser.username.toLowerCase());
                    const isFollowing = Boolean(followingIds?.has(account.id));
                    return (
                      <div
                        key={account.id}
                        onClick={() => onOpenUserProfile?.(account)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onOpenUserProfile?.(account);
                          }
                        }}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-zinc-900/80 active:bg-zinc-900 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={account.avatar}
                            alt={account.username}
                            className="w-11 h-11 rounded-full object-cover border border-zinc-700 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-sm font-semibold text-white truncate">
                                {account.username}
                              </span>
                              {account.verified && (
                                <span className="w-3.5 h-3.5 rounded-full bg-blue-500 text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                                  ✓
                                </span>
                              )}
                              {isSelf && (
                                <span className="text-[11px] text-zinc-400 font-medium shrink-0">
                                  · You
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-400 truncate">
                              {account.name || account.username}
                            </p>
                          </div>
                        </div>

                        {!isSelf && onToggleFollow && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFollow(account.id);
                            }}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                              isFollowing
                                ? 'bg-zinc-800 text-white hover:bg-zinc-700'
                                : 'bg-blue-500 text-white hover:bg-blue-600'
                            }`}
                          >
                            {isFollowing ? 'Following' : 'Follow'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : !isWaitingForResults ? (
                <div className="py-10 px-6 text-center rounded-2xl bg-zinc-950 border border-zinc-800/80 space-y-2">
                  <div className="w-12 h-12 mx-auto rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400">
                    <UserX size={20} />
                  </div>
                  <p className="text-sm font-semibold text-white">
                    No profile or account exists with this name.
                  </p>
                  <p className="text-xs text-zinc-500 max-w-xs mx-auto leading-relaxed">
                    Try checking the spelling or searching another username.
                  </p>
                </div>
              ) : null}
            </div>
          )}

          {/* MATCHING POSTS & REELS SECTION */}
          {isTyping && filteredGridItems.length > 0 && (
            <div className="px-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Posts &amp; Reels
              </h3>
            </div>
          )}

          {filteredGridItems.length === 0 ? (
            !isTyping ? (
              <div className="py-20 px-6 text-center space-y-2">
                <div className="w-12 h-12 mx-auto rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400">
                  <Search size={20} />
                </div>
                <p className="text-sm font-semibold text-white">Nothing to explore yet</p>
                <p className="text-xs text-zinc-500 max-w-xs mx-auto leading-relaxed">
                  Real posts and Reels shared on Movixa will appear here.
                </p>
              </div>
            ) : null
          ) : (
            <div className="grid grid-cols-3 gap-[2px] bg-black">
              {filteredGridItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.rawReel) onOpenReel(item.rawReel);
                    else if (item.rawPost) onOpenPost(item.rawPost);
                  }}
                  aria-label={
                    item.type === 'reel'
                      ? `Open Reel by @${item.creator}`
                      : `Open post by @${item.creator}`
                  }
                  className="group relative aspect-[3/4] w-full overflow-hidden bg-zinc-950 cursor-pointer text-left focus:outline-none"
                >
                  <img
                    src={item.mediaUrl}
                    alt={item.rawPost?.altText || item.title || item.creator}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    style={getCropMediaStyle(
                      item.rawPost?.cropTransform,
                      item.rawPost?.filterStyle
                    )}
                  />

                  {/* Subtle bottom scrim for crisp view count readability */}
                  {item.type === 'reel' && (
                    <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 via-black/25 to-transparent pointer-events-none" />
                  )}

                  {/* Top-Right Indicator: Reel Play or Multi-image Carousel */}
                  <div className="absolute top-2 right-2 text-white drop-shadow-md z-10 pointer-events-none">
                    {item.type === 'reel' ? (
                      <Play size={16} className="fill-white text-white drop-shadow" />
                    ) : item.hasMultipleImages ? (
                      <Copy size={15} className="text-white drop-shadow" />
                    ) : null}
                  </div>

                  {/* Bottom-Left View Count on Video / Reel tiles */}
                  {item.type === 'reel' && (
                    <div className="absolute bottom-1.5 left-1.5 z-10 flex items-center gap-1 text-white text-[11px] font-semibold drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] pointer-events-none">
                      <Eye size={12} className="text-white shrink-0" />
                      <span>{formatCompactViews(item.views)}</span>
                    </div>
                  )}

                  {/* Dark hover overlay respecting hideLikeCount & commentsDisabled */}
                  <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3.5 text-white font-semibold text-xs pointer-events-none">
                    <div className="flex items-center gap-1">
                      <Heart size={16} className="fill-white" />
                      {!item.rawPost?.hideLikeCount && (
                        <span>{item.likes.toLocaleString()}</span>
                      )}
                    </div>
                    {!item.rawPost?.commentsDisabled && (
                      <div className="flex items-center gap-1">
                        <MessageCircle size={16} className="fill-white" />
                        <span>{item.comments.toLocaleString()}</span>
                      </div>
                    )}
                  </div>
                </button>
              ))}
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
