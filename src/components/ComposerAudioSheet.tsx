import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Search,
  X,
  Play,
  Pause,
  Bookmark,
  Loader2,
  RotateCcw,
  Music,
  VolumeX,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  StoryMusicTrack,
  fetchCategoryTracksPage,
  searchMusicCatalogPage,
  mergeUniqueTracks,
} from '../utils/musicCatalog';
import { useBackHandler } from '../utils/backNavigation';
import { audioFocusManager } from '../utils/audioFocusManager';

type AudioTab = 'for_you' | 'trending' | 'saved' | 'original';

const SAVED_AUDIO_KEY = 'movixa_saved_audio_v1';

export function loadSavedAudioTracks(): StoryMusicTrack[] {
  try {
    const raw = localStorage.getItem(SAVED_AUDIO_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAudioTracks(tracks: StoryMusicTrack[]) {
  try {
    localStorage.setItem(SAVED_AUDIO_KEY, JSON.stringify(tracks));
  } catch {
    // ignore storage quota errors
  }
}

interface ComposerAudioSheetProps {
  selectedTrackId?: string;
  onSelectTrack: (track: StoryMusicTrack | null) => void;
  onOpenFullCatalog: () => void;
  onClose: () => void;
  currentUsername?: string;
}

export const ComposerAudioSheet: React.FC<ComposerAudioSheetProps> = ({
  selectedTrackId,
  onSelectTrack,
  onOpenFullCatalog,
  onClose,
  currentUsername = 'movixa',
}) => {
  const [activeTab, setActiveTab] = useState<AudioTab>('for_you');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [tracks, setTracks] = useState<StoryMusicTrack[]>([]);
  const [savedTracks, setSavedTracks] = useState<StoryMusicTrack[]>(() =>
    loadSavedAudioTracks()
  );
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nextPage, setNextPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [bufferingId, setBufferingId] = useState<string | null>(null);
  const [previewErrorId, setPreviewErrorId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useBackHandler(true, onClose, 40);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 320);
    return () => window.clearTimeout(timer);
  }, [query]);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingId(null);
    setBufferingId(null);
    setPreviewErrorId(null);
    audioFocusManager.releaseFocus('composer_audio_sheet');
  }, []);

  useEffect(() => {
    const unregister = audioFocusManager.register('music_preview', 'composer_audio_sheet', () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setPlayingId(null);
      setBufferingId(null);
    });
    return () => {
      unregister();
      if (abortRef.current) abortRef.current.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
        audioRef.current = null;
      }
    };
  }, []);

  const loadPage = useCallback(
    async (pageIdx: number, append: boolean) => {
      if (activeTab === 'saved' || activeTab === 'original') {
        setLoading(false);
        setLoadingMore(false);
        setHasMore(false);
        setError(null);
        return;
      }

      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const res = debouncedQuery
          ? await searchMusicCatalogPage(debouncedQuery, pageIdx, {
              signal: controller.signal,
            })
          : await fetchCategoryTracksPage(
              activeTab === 'trending' ? 'trending' : 'hindi',
              pageIdx,
              controller.signal
            );

        if (controller.signal.aborted) return;

        setTracks((prev) =>
          append ? mergeUniqueTracks(prev, res.tracks) : res.tracks
        );
        setNextPage(res.nextPage);
        setHasMore(res.hasMore);
      } catch (err: any) {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        setError('Could not load tracks. Check your connection and retry.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [activeTab, debouncedQuery]
  );

  useEffect(() => {
    stopAudio();
    if (activeTab === 'saved' || activeTab === 'original') {
      setTracks([]);
      setError(null);
      setHasMore(false);
      return;
    }
    loadPage(0, false);
  }, [activeTab, debouncedQuery, loadPage, stopAudio]);

  const handleTogglePlay = (track: StoryMusicTrack) => {
    if (!track.previewUrl) {
      setPreviewErrorId(track.id);
      return;
    }

    if (playingId === track.id || bufferingId === track.id) {
      stopAudio();
      return;
    }

    if (!audioRef.current) {
      const audio = new Audio();
      audio.addEventListener('playing', () => {
        setBufferingId(null);
        setPreviewErrorId(null);
      });
      audio.addEventListener('ended', () => {
        setPlayingId(null);
        setBufferingId(null);
      });
      audio.addEventListener('error', () => {
        setPlayingId((prev) => {
          setPreviewErrorId(prev);
          return null;
        });
        setBufferingId(null);
      });
      audioRef.current = audio;
    }

    audioFocusManager.requestFocus('music_preview', 'composer_audio_sheet', () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setPlayingId(null);
      setBufferingId(null);
    });

    setPreviewErrorId(null);
    setBufferingId(track.id);
    setPlayingId(track.id);
    audioRef.current.src = track.previewUrl;
    audioRef.current.currentTime = 0;
    audioRef.current.load();
    audioRef.current
      .play()
      .then(() => {
        setBufferingId(null);
        setPlayingId(track.id);
      })
      .catch(() => {
        setBufferingId(null);
        setPlayingId(null);
        setPreviewErrorId(track.id);
      });
  };

  const handleToggleSave = (track: StoryMusicTrack, e: React.MouseEvent) => {
    e.stopPropagation();
    setSavedTracks((prev) => {
      const exists = prev.some((t) => t.trackId === track.trackId);
      const next = exists
        ? prev.filter((t) => t.trackId !== track.trackId)
        : [track, ...prev];
      saveAudioTracks(next);
      return next;
    });
  };

  const handleScroll = () => {
    if (
      !listRef.current ||
      loading ||
      loadingMore ||
      !hasMore ||
      activeTab === 'saved' ||
      activeTab === 'original'
    ) {
      return;
    }
    const { scrollTop, scrollHeight, clientHeight } = listRef.current;
    if (scrollHeight - scrollTop - clientHeight < 220) {
      loadPage(nextPage, true);
    }
  };

  const savedFiltered = debouncedQuery
    ? savedTracks.filter((t) =>
        `${t.title} ${t.artist}`
          .toLowerCase()
          .includes(debouncedQuery.toLowerCase())
      )
    : savedTracks;

  const displayedTracks =
    activeTab === 'saved' ? savedFiltered : activeTab === 'original' ? [] : tracks;

  const savedIdSet = new Set(savedTracks.map((t) => t.trackId));

  return (
    <div className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex flex-col justify-end animate-in fade-in duration-150">
      <div
        className="w-full h-[78dvh] bg-[#111111] border-t border-zinc-800 rounded-t-3xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-zinc-700" />
        </div>

        {/* Header */}
        <div className="px-4 py-2 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              stopAudio();
              onClose();
            }}
            className="p-1.5 text-zinc-300 hover:text-white rounded-full"
            aria-label="Close audio picker"
          >
            <X size={20} />
          </button>
          <span className="text-sm font-bold text-white">Audio</span>
          <button
            type="button"
            onClick={() => {
              stopAudio();
              onOpenFullCatalog();
            }}
            className="text-xs font-semibold text-[#0095f6] hover:text-sky-400"
          >
            All songs
          </button>
        </div>

        {/* Search */}
        <div className="px-4 pb-2.5 shrink-0">
          <div className="relative flex items-center">
            <Search
              size={15}
              className="absolute left-3.5 text-zinc-500 pointer-events-none"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (activeTab === 'original') setActiveTab('for_you');
              }}
              placeholder="Search music"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-8 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 text-zinc-500 hover:text-white p-0.5"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="px-4 border-b border-zinc-900 flex items-center gap-5 overflow-x-auto no-scrollbar shrink-0">
          {(
            [
              { id: 'for_you', label: 'For you' },
              { id: 'trending', label: 'Trending' },
              { id: 'saved', label: `Saved${savedTracks.length ? ` (${savedTracks.length})` : ''}` },
              { id: 'original', label: 'Original audio' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`pb-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
                  active
                    ? 'border-white text-white'
                    : 'border-transparent text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Track list */}
        <div
          ref={listRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto no-scrollbar px-3 py-2"
        >
          {activeTab === 'original' ? (
            <div className="p-4 space-y-3">
              <button
                type="button"
                onClick={() => {
                  stopAudio();
                  onSelectTrack(null);
                  onClose();
                }}
                className={`w-full p-3.5 rounded-2xl border flex items-center justify-between text-left transition-colors ${
                  !selectedTrackId
                    ? 'bg-zinc-900 border-white/40'
                    : 'bg-zinc-950 border-zinc-800 hover:bg-zinc-900'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-zinc-800 flex items-center justify-center text-white">
                    <VolumeX size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Original audio
                    </p>
                    <p className="text-xs text-zinc-400">
                      @{currentUsername} • Keep media audio or silent photo
                    </p>
                  </div>
                </div>
                {!selectedTrackId && (
                  <Check size={18} className="text-[#0095f6]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  stopAudio();
                  onOpenFullCatalog();
                }}
                className="w-full py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2"
              >
                <Sparkles size={14} className="text-[#0095f6]" />
                <span>Explore full global catalog (9 categories)</span>
              </button>
            </div>
          ) : loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-zinc-400">
              <Loader2 size={22} className="animate-spin text-white" />
              <span className="text-xs">Loading tracks…</span>
            </div>
          ) : error ? (
            <div className="py-16 px-6 text-center space-y-3">
              <p className="text-xs text-zinc-400">{error}</p>
              <button
                type="button"
                onClick={() => loadPage(0, false)}
                className="px-4 py-1.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                <RotateCcw size={13} />
                <span>Retry</span>
              </button>
            </div>
          ) : displayedTracks.length === 0 ? (
            <div className="py-16 px-6 text-center space-y-2">
              <div className="w-11 h-11 mx-auto rounded-full bg-zinc-900 flex items-center justify-center text-zinc-500">
                <Music size={18} />
              </div>
              <p className="text-sm font-semibold text-white">
                {activeTab === 'saved' ? 'No saved audio yet' : 'No songs found'}
              </p>
              <p className="text-xs text-zinc-500">
                {activeTab === 'saved'
                  ? 'Tap the bookmark icon on any song to save it here.'
                  : 'Try another song title, artist, or language.'}
              </p>
            </div>
          ) : (
            <div className="space-y-1 pb-6">
              {displayedTracks.map((track) => {
                const isSelected = selectedTrackId === track.id;
                const isPlaying = playingId === track.id && bufferingId !== track.id;
                const isBuffering = bufferingId === track.id;
                const hasError = previewErrorId === track.id;
                const isSaved = savedIdSet.has(track.trackId);

                return (
                  <div
                    key={track.trackId}
                    onClick={() => {
                      stopAudio();
                      onSelectTrack(track);
                      onClose();
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-3 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-white/10 ring-1 ring-[#0095f6]/60'
                        : 'hover:bg-zinc-900/90'
                    }`}
                  >
                    <div className="relative w-12 h-12 rounded-lg overflow-hidden bg-zinc-800 shrink-0">
                      <img
                        src={track.coverUrl}
                        alt={track.title}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-white truncate">
                        {track.title}
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {track.artist}
                        {track.durationLabel ? ` • ${track.durationLabel}` : ''}
                      </p>
                      {hasError && (
                        <p className="text-[10px] text-rose-400">
                          Preview unavailable
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleToggleSave(track, e)}
                      aria-label={isSaved ? 'Remove saved audio' : 'Save audio'}
                      className={`p-2 rounded-full shrink-0 transition-colors ${
                        isSaved
                          ? 'text-white'
                          : 'text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      <Bookmark
                        size={16}
                        className={isSaved ? 'fill-white' : ''}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTogglePlay(track);
                      }}
                      aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        isPlaying || isBuffering
                          ? 'bg-white text-black'
                          : hasError
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-zinc-800 hover:bg-zinc-700 text-white'
                      }`}
                    >
                      {isBuffering ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : hasError ? (
                        <RotateCcw size={14} />
                      ) : isPlaying ? (
                        <Pause size={14} className="fill-current" />
                      ) : (
                        <Play size={14} className="fill-current ml-0.5" />
                      )}
                    </button>
                  </div>
                );
              })}

              {loadingMore && (
                <div className="py-4 flex items-center justify-center gap-2 text-xs text-zinc-500">
                  <Loader2 size={14} className="animate-spin" />
                  <span>Loading more songs…</span>
                </div>
              )}

              {!loadingMore && hasMore && (
                <button
                  type="button"
                  onClick={() => loadPage(nextPage, true)}
                  className="w-full py-2.5 text-xs font-semibold text-[#0095f6] hover:text-sky-400"
                >
                  Load more songs
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
