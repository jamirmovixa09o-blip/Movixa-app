import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  X,
  Play,
  Pause,
  Music,
  Loader2,
  Check,
  Disc3,
  RotateCcw,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import {
  MUSIC_CATEGORIES,
  MusicCategoryId,
  StoryMusicTrack,
  fetchCategoryTracksPage,
  mergeUniqueTracks,
  searchMusicCatalogPage,
} from '../utils/musicCatalog';
import { useBackHandler } from '../utils/backNavigation';
import { audioFocusManager } from '../utils/audioFocusManager';

export type { StoryMusicTrack } from '../utils/musicCatalog';

interface StoryMusicPickerModalProps {
  selectedTrackId?: string;
  title?: string;
  onSelectTrack: (track: StoryMusicTrack) => void;
  onClearTrack?: () => void;
  onClose: () => void;
}

export const StoryMusicPickerModal: React.FC<StoryMusicPickerModalProps> = ({
  selectedTrackId,
  title = 'Music',
  onSelectTrack,
  onClearTrack,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<MusicCategoryId>('trending');
  const [searchAllCatalog, setSearchAllCatalog] = useState(true);

  useBackHandler(true, onClose, 40);

  const [tracks, setTracks] = useState<StoryMusicTrack[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Audio preview state (strictly single-track)
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [bufferingTrackId, setBufferingTrackId] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState<{
    trackId: string;
    message: string;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeTrackIdRef = useRef<string | null>(null);
  const playAttemptRef = useRef(0);
  const activeRequestRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const trimmedQuery = query.trim();

  // Cleanup audio and in-flight requests on unmount
  useEffect(() => {
    const unregister = audioFocusManager.register('music_preview', 'music_picker_modal', () => {
      playAttemptRef.current += 1;
      activeTrackIdRef.current = null;
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setPlayingTrackId(null);
      setBufferingTrackId(null);
    });
    return () => {
      unregister();
      abortControllerRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
        audioRef.current = null;
      }
      activeTrackIdRef.current = null;
    };
  }, []);

  const ensureAudioElement = useCallback(() => {
    if (audioRef.current) return audioRef.current;

    const audio = new Audio();
    audio.preload = 'auto';

    audio.addEventListener('waiting', () => {
      if (activeTrackIdRef.current) {
        setBufferingTrackId(activeTrackIdRef.current);
      }
    });

    audio.addEventListener('playing', () => {
      if (activeTrackIdRef.current) {
        setBufferingTrackId(null);
        setPlayingTrackId(activeTrackIdRef.current);
        setPlaybackError(null);
      }
    });

    audio.addEventListener('canplay', () => {
      if (!audio.paused && activeTrackIdRef.current) {
        setBufferingTrackId(null);
      }
    });

    audio.addEventListener('ended', () => {
      setPlayingTrackId(null);
      setBufferingTrackId(null);
      activeTrackIdRef.current = null;
    });

    audio.addEventListener('error', () => {
      const failedId = activeTrackIdRef.current;
      if (!failedId || !audio.getAttribute('src')) return;
      setPlayingTrackId(null);
      setBufferingTrackId(null);
      setPlaybackError({
        trackId: failedId,
        message: 'Preview failed to load. Tap Retry.',
      });
    });

    audioRef.current = audio;
    return audio;
  }, []);

  const stopPreview = useCallback(() => {
    playAttemptRef.current += 1;
    activeTrackIdRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    setPlayingTrackId(null);
    setBufferingTrackId(null);
    setPlaybackError(null);
    audioFocusManager.releaseFocus('music_picker_modal');
  }, []);

  const playTrackPreview = useCallback(
    (track: StoryMusicTrack) => {
      const audio = ensureAudioElement();
      const attemptId = ++playAttemptRef.current;

      audioFocusManager.requestFocus('music_preview', 'music_picker_modal', () => {
        playAttemptRef.current += 1;
        activeTrackIdRef.current = null;
        if (audioRef.current) {
          audioRef.current.pause();
        }
        setPlayingTrackId(null);
        setBufferingTrackId(null);
      });

      // Pause & reset any previous preview cleanly
      audio.pause();
      activeTrackIdRef.current = track.id;
      setPlaybackError(null);
      setPlayingTrackId(null);
      setBufferingTrackId(track.id);

      // Force fresh load on retry or track change
      audio.src = track.previewUrl;
      audio.currentTime = 0;
      audio.load();

      audio
        .play()
        .then(() => {
          if (playAttemptRef.current !== attemptId) {
            audio.pause();
            return;
          }
          setBufferingTrackId(null);
          setPlayingTrackId(track.id);
        })
        .catch(() => {
          if (playAttemptRef.current !== attemptId) return;
          setBufferingTrackId(null);
          setPlayingTrackId(null);
          setPlaybackError({
            trackId: track.id,
            message: 'Could not play this preview. Tap Retry.',
          });
        });
    },
    [ensureAudioElement]
  );

  const togglePreview = (track: StoryMusicTrack) => {
    if (playingTrackId === track.id || bufferingTrackId === track.id) {
      stopPreview();
      return;
    }
    playTrackPreview(track);
  };

  // Initial page load when category, search query, or manual retry changes
  useEffect(() => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const requestId = ++activeRequestRef.current;
    setIsLoadingInitial(true);
    setIsLoadingMore(false);
    setCatalogError(null);
    setLoadMoreError(null);
    setTracks([]);
    setPage(0);
    setHasMore(true);

    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    const delay = trimmedQuery ? 300 : 0;
    const timer = setTimeout(async () => {
      try {
        const result = trimmedQuery
          ? await searchMusicCatalogPage(trimmedQuery, 0, {
              categoryId: searchAllCatalog ? undefined : activeCategory,
              signal: controller.signal,
            })
          : await fetchCategoryTracksPage(activeCategory, 0, controller.signal);

        if (requestId !== activeRequestRef.current) return;

        setTracks(mergeUniqueTracks([], result.tracks));
        setPage(result.nextPage);
        setHasMore(result.hasMore);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        if (requestId !== activeRequestRef.current) return;
        setCatalogError('Unable to load songs right now. Please check your connection and retry.');
        setHasMore(false);
      } finally {
        if (requestId === activeRequestRef.current) {
          setIsLoadingInitial(false);
        }
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeCategory, trimmedQuery, searchAllCatalog, reloadNonce]);

  // Paginated next batch loader (auto-advances past duplicate-only pages so scrolling always adds fresh songs)
  const loadMoreTracks = useCallback(async () => {
    if (isLoadingInitial || isLoadingMore || !hasMore) return;

    const requestId = activeRequestRef.current;
    setIsLoadingMore(true);
    setLoadMoreError(null);

    try {
      let currentPage = page;
      let moreAvailable: boolean = hasMore;
      let collected: StoryMusicTrack[] = [];
      let attempts = 0;

      // Advance up to 3 consecutive pages if duplicates reduce the newly added count below 15
      while (moreAvailable && attempts < 3) {
        const result = trimmedQuery
          ? await searchMusicCatalogPage(trimmedQuery, currentPage, {
              categoryId: searchAllCatalog ? undefined : activeCategory,
            })
          : await fetchCategoryTracksPage(activeCategory, currentPage);

        if (requestId !== activeRequestRef.current) return;

        collected = mergeUniqueTracks(collected, result.tracks);
        currentPage = result.nextPage;
        moreAvailable = result.hasMore;
        attempts += 1;

        if (collected.length >= 25) break;
      }

      setTracks((prev) => mergeUniqueTracks(prev, collected));
      setPage(currentPage);
      setHasMore(moreAvailable);
    } catch {
      if (requestId !== activeRequestRef.current) return;
      setLoadMoreError('Failed to load more songs.');
    } finally {
      if (requestId === activeRequestRef.current) {
        setIsLoadingMore(false);
      }
    }
  }, [
    isLoadingInitial,
    isLoadingMore,
    hasMore,
    trimmedQuery,
    page,
    searchAllCatalog,
    activeCategory,
  ]);

  // Auto-load next batch as user scrolls near the bottom
  useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = scrollContainerRef.current;
    if (!sentinel || !root || !hasMore || isLoadingInitial) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMoreTracks();
        }
      },
      {
        root,
        rootMargin: '220px',
      }
    );

    observer.observe(sentinel);
    return () => {
      observer.disconnect();
    };
  }, [hasMore, isLoadingInitial, loadMoreTracks, tracks.length]);

  const handleSelectCategory = (catId: MusicCategoryId) => {
    setActiveCategory(catId);
    if (trimmedQuery) {
      setSearchAllCatalog(catId === 'trending');
    }
  };

  const handleChooseTrack = (track: StoryMusicTrack) => {
    stopPreview();
    onSelectTrack(track);
  };

  const handleClose = () => {
    stopPreview();
    onClose();
  };

  const activeCategoryLabel =
    MUSIC_CATEGORIES.find((c) => c.id === activeCategory)?.label || 'Trending';

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-end justify-center"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-[430px] h-[84vh] bg-zinc-950 border-t border-zinc-800 rounded-t-3xl flex flex-col overflow-hidden shadow-2xl animate-in slide-in-from-bottom-6 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="w-10 h-1 bg-zinc-700 rounded-full mx-auto mt-3 mb-2 shrink-0" />

        {/* Header */}
        <div className="px-4 pb-2.5 flex items-center justify-between border-b border-zinc-900 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Music size={18} className="text-pink-400 shrink-0" />
            <h3 className="text-sm font-bold text-white truncate">{title}</h3>
          </div>
          <div className="flex items-center gap-1">
            {selectedTrackId && onClearTrack && (
              <button
                type="button"
                onClick={() => {
                  stopPreview();
                  onClearTrack();
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-zinc-400 hover:text-red-400 hover:bg-zinc-900 flex items-center gap-1 transition-colors"
              >
                <Trash2 size={12} />
                <span>Remove</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close music picker"
              className="p-1.5 text-zinc-400 hover:text-white rounded-full hover:bg-zinc-900"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Real-time Search Bar */}
        <div className="px-4 pt-3 pb-2 shrink-0">
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchAllCatalog(true);
              }}
              placeholder="Search any song, artist, movie or language..."
              autoFocus
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-9 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500 transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSearchAllCatalog(true);
                }}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Category Tabs */}
        <div className="px-4 pb-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          {MUSIC_CATEGORIES.map((cat) => {
            const isActive =
              activeCategory === cat.id && (!trimmedQuery || !searchAllCatalog);
            return (
              <button
                type="button"
                key={cat.id}
                onClick={() => handleSelectCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition-all border ${
                  isActive
                    ? 'bg-pink-500 text-white border-pink-400 shadow-sm shadow-pink-500/30'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Section Title + Live Count */}
        <div className="px-4 pb-2 flex items-center justify-between gap-2 shrink-0 border-b border-zinc-900/70">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider truncate">
              {trimmedQuery
                ? searchAllCatalog
                  ? `Results for "${trimmedQuery}"`
                  : `${activeCategoryLabel} · "${trimmedQuery}"`
                : activeCategoryLabel}
            </span>
            {trimmedQuery && !searchAllCatalog && (
              <button
                type="button"
                onClick={() => setSearchAllCatalog(true)}
                className="text-[10px] font-semibold text-pink-400 hover:underline shrink-0"
              >
                Search all
              </button>
            )}
          </div>
          {!isLoadingInitial && tracks.length > 0 && (
            <span className="text-[10px] text-zinc-500 shrink-0 tabular-nums">
              {tracks.length}
              {hasMore ? '+' : ''} songs
            </span>
          )}
        </div>

        {/* Scrollable Tracks List with Infinite Scroll */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto px-3 pt-2 pb-8 no-scrollbar"
        >
          {isLoadingInitial ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2.5 text-zinc-400">
              <Loader2 size={24} className="animate-spin text-pink-400" />
              <span className="text-xs">
                {trimmedQuery
                  ? `Searching catalog for "${trimmedQuery}"...`
                  : `Loading ${activeCategoryLabel} songs...`}
              </span>
            </div>
          ) : catalogError ? (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center gap-3">
              <AlertCircle size={30} className="text-rose-400" />
              <p className="text-sm font-semibold text-white">Couldn&apos;t load music</p>
              <p className="text-xs text-zinc-400 leading-relaxed">{catalogError}</p>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="mt-1 px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw size={13} />
                <span>Retry</span>
              </button>
            </div>
          ) : tracks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center gap-2.5">
              <Disc3 size={30} className="text-zinc-600" />
              <p className="text-sm font-semibold text-white">No songs found</p>
              <p className="text-xs text-zinc-500 leading-relaxed">
                {trimmedQuery
                  ? `No playable previews matched "${trimmedQuery}". Try another title, artist, mood, or language.`
                  : 'No tracks available in this category right now.'}
              </p>
              {trimmedQuery && !searchAllCatalog && (
                <button
                  type="button"
                  onClick={() => setSearchAllCatalog(true)}
                  className="mt-1 px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-xs font-semibold text-white transition-colors"
                >
                  Search entire catalog
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              {tracks.map((track) => {
                const isPlaying = playingTrackId === track.id;
                const isBuffering = bufferingTrackId === track.id;
                const isSelected = selectedTrackId === track.id;
                const trackErr =
                  playbackError?.trackId === track.id ? playbackError.message : null;

                return (
                  <div
                    key={track.trackId}
                    className={`rounded-xl transition-colors ${
                      isSelected
                        ? 'bg-pink-500/15 border border-pink-500/40'
                        : 'hover:bg-zinc-900/90 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-3 p-2">
                      {/* Cover + Select */}
                      <button
                        type="button"
                        onClick={() => handleChooseTrack(track)}
                        className="flex items-center gap-3 flex-1 min-w-0 text-left"
                      >
                        <div className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-zinc-900">
                          <img
                            src={track.artworkUrl || track.coverUrl}
                            alt={track.title}
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.src =
                                'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=200&q=80';
                            }}
                            className="w-full h-full object-cover"
                          />
                          {isSelected && (
                            <div className="absolute inset-0 bg-pink-500/65 flex items-center justify-center text-white">
                              <Check size={16} strokeWidth={3} />
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-white truncate">
                            {track.title}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {track.artist} • {track.durationLabel}
                          </p>
                        </div>
                      </button>

                      {/* Preview Play / Buffering / Retry / Pause */}
                      <button
                        type="button"
                        onClick={() =>
                          trackErr ? playTrackPreview(track) : togglePreview(track)
                        }
                        aria-label={
                          trackErr
                            ? `Retry preview for ${track.title}`
                            : isBuffering
                            ? `Loading preview for ${track.title}`
                            : isPlaying
                            ? `Pause ${track.title}`
                            : `Preview ${track.title}`
                        }
                        title={
                          trackErr
                            ? 'Retry preview'
                            : isBuffering
                            ? 'Buffering...'
                            : isPlaying
                            ? 'Pause preview'
                            : 'Play preview'
                        }
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-90 ${
                          trackErr
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30'
                            : isPlaying || isBuffering
                            ? 'bg-pink-500 text-white'
                            : 'bg-zinc-900 hover:bg-zinc-800 text-white border border-zinc-700'
                        }`}
                      >
                        {isBuffering ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : trackErr ? (
                          <RotateCcw size={14} />
                        ) : isPlaying ? (
                          <Pause size={14} className="fill-white" />
                        ) : (
                          <Play size={14} className="fill-white ml-0.5" />
                        )}
                      </button>
                    </div>

                    {/* Inline Playback Fallback Message with Retry */}
                    {trackErr && (
                      <div className="px-3 pb-2 flex items-center justify-between gap-2 text-[11px] text-rose-300">
                        <span className="flex items-center gap-1.5 min-w-0 truncate">
                          <AlertCircle size={12} className="shrink-0" />
                          <span className="truncate">{trackErr}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => playTrackPreview(track)}
                          className="font-semibold text-white hover:text-pink-300 underline shrink-0"
                        >
                          Retry
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Infinite scroll sentinel & manual load more fallback */}
              <div ref={sentinelRef} className="pt-3 pb-2 flex flex-col items-center gap-2">
                {isLoadingMore && (
                  <div className="flex items-center gap-2 text-xs text-zinc-400 py-2">
                    <Loader2 size={15} className="animate-spin text-pink-400" />
                    <span>Loading more songs...</span>
                  </div>
                )}

                {loadMoreError && (
                  <div className="flex items-center gap-2 text-xs text-rose-300 py-2">
                    <span>{loadMoreError}</span>
                    <button
                      type="button"
                      onClick={() => void loadMoreTracks()}
                      className="font-semibold text-white underline hover:text-pink-300"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {!isLoadingMore && hasMore && !loadMoreError && (
                  <button
                    type="button"
                    onClick={() => void loadMoreTracks()}
                    className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-300 hover:text-white transition-colors"
                  >
                    Load more songs
                  </button>
                )}

                {!hasMore && tracks.length > 0 && (
                  <p className="text-[11px] text-zinc-600 py-2">
                    End of results • {tracks.length} songs loaded
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
