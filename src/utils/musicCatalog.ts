export interface StoryMusicTrack {
  id: string;
  trackId: string;
  title: string;
  artist: string;
  album?: string;
  coverUrl: string;
  artworkUrl: string;
  previewUrl: string;
  durationLabel: string;
  category?: MusicCategoryId;
}

export type MusicCategoryId =
  | 'trending'
  | 'bengali'
  | 'hindi'
  | 'english'
  | 'punjabi'
  | 'tamil'
  | 'lofi'
  | 'party'
  | 'devotional';

export interface MusicCategoryConfig {
  id: MusicCategoryId;
  label: string;
  country?: string;
  seeds: string[];
  /** Optional parallel blend seeds fetched on initial page open for maximum variety */
  initialBlend?: Array<{ term: string; country?: string }>;
}

export const MUSIC_CATEGORIES: MusicCategoryConfig[] = [
  {
    id: 'trending',
    label: 'All / Trending',
    initialBlend: [
      { term: 'bollywood hits 2025', country: 'IN' },
      { term: 'bengali hit songs', country: 'IN' },
      { term: 'top pop hits 2025', country: 'US' },
      { term: 'punjabi hit songs', country: 'IN' },
      { term: 'arijit singh', country: 'IN' },
    ],
    seeds: [
      'viral songs 2025',
      'global top hits',
      'hindi trending songs',
      'bangla romantic songs',
      'punjabi trending',
      'tamil hit songs',
      'the weeknd',
      'shreya ghoshal',
      'diljit dosanjh',
      'dua lipa',
      'pritam bollywood',
      'anirudh ravichander',
      'coldplay',
      'anupam roy',
      'billie eilish',
      'ap dhillon',
      'atif aslam',
      'ed sheeran',
      'jubin nautiyal',
      'taylor swift',
      'bruno mars',
      'ar rahman',
    ],
  },
  {
    id: 'bengali',
    label: 'Bengali',
    country: 'IN',
    initialBlend: [
      { term: 'bengali songs', country: 'IN' },
      { term: 'coke studio bangla', country: 'IN' },
      { term: 'anupam roy', country: 'IN' },
    ],
    seeds: [
      'bangla romantic song',
      'arijit singh bengali',
      'fossils bangla',
      'rabindra sangeet',
      'bangla band songs',
      'nachiketa bengali',
      'shreya ghoshal bengali',
      'imran bangla song',
      'tahsan bangla',
      'artcell bangla',
      'habib wahid',
      'warfeze bangla',
      'bengali movie songs',
      'kailash kher bengali',
      'lagnajita chakraborty',
      'monali thakur bengali',
    ],
  },
  {
    id: 'hindi',
    label: 'Hindi / Bollywood',
    country: 'IN',
    initialBlend: [
      { term: 'bollywood hits', country: 'IN' },
      { term: 'arijit singh', country: 'IN' },
      { term: 'hindi romantic songs', country: 'IN' },
    ],
    seeds: [
      'new hindi songs 2025',
      'shreya ghoshal hindi',
      'pritam hindi',
      'jubin nautiyal',
      'atif aslam hindi',
      'vishal mishra',
      'armaan malik',
      'ar rahman hindi',
      'kk hindi songs',
      'sonu nigam',
      'nehakakkar',
      'sachin jigar',
      'mohit chauhan',
      'darshan raval',
      'old bollywood classics',
      'kishore kumar',
      'lata mangeshkar',
      'sunidhi chauhan',
    ],
  },
  {
    id: 'english',
    label: 'English',
    country: 'US',
    initialBlend: [
      { term: 'english pop hits', country: 'US' },
      { term: 'billboard hits', country: 'US' },
      { term: 'the weeknd', country: 'US' },
    ],
    seeds: [
      'ed sheeran',
      'taylor swift',
      'coldplay',
      'billie eilish',
      'bruno mars',
      'dua lipa',
      'justin bieber',
      'ariana grande',
      'shawn mendes',
      'imagine dragons',
      'charlie puth',
      'sza',
      'sabrina carpenter',
      'post malone',
      'eminem',
      'drake',
    ],
  },
  {
    id: 'punjabi',
    label: 'Punjabi',
    country: 'IN',
    initialBlend: [
      { term: 'punjabi hits', country: 'IN' },
      { term: 'diljit dosanjh', country: 'IN' },
      { term: 'ap dhillon', country: 'IN' },
    ],
    seeds: [
      'karan aujla',
      'sidhu moose wala',
      'shubh punjabi',
      'ammy virk',
      'b praak',
      'guru randhawa',
      'jass manak',
      'hardy sandhu',
      'honey singh',
      'badshah punjabi',
      'satinder sartaaj',
      'parmish verma',
      'garry sandhu',
      'gippy grewal',
    ],
  },
  {
    id: 'tamil',
    label: 'Tamil',
    country: 'IN',
    initialBlend: [
      { term: 'tamil hits', country: 'IN' },
      { term: 'anirudh ravichander', country: 'IN' },
      { term: 'ar rahman tamil', country: 'IN' },
    ],
    seeds: [
      'new tamil songs 2025',
      'ilaiyaraaja tamil',
      'yuvan shankar raja',
      'sid sriram tamil',
      'harris jayaraj',
      'gv prakash tamil',
      'tamil love songs',
      'tamil mass songs',
      'shreya ghoshal tamil',
      'sp balasubrahmanyam',
      'vijay antony',
      'santosh narayanan',
    ],
  },
  {
    id: 'lofi',
    label: 'Lo-fi / Sad',
    initialBlend: [
      { term: 'lofi chill beats' },
      { term: 'hindi lofi', country: 'IN' },
      { term: 'sad hindi songs', country: 'IN' },
    ],
    seeds: [
      'lofi hip hop',
      'sad bengali songs',
      'lofi study beats',
      'chillhop instrumental',
      'sad english songs',
      'slowed reverb hindi',
      'rain lofi beats',
      'punjabi sad songs',
      'acoustic sad love',
      'night drive lofi',
      'sleep ambient piano',
      'indie sad songs',
    ],
  },
  {
    id: 'party',
    label: 'Party / DJ',
    initialBlend: [
      { term: 'bollywood party songs', country: 'IN' },
      { term: 'party dance hits', country: 'US' },
      { term: 'dj remix hindi', country: 'IN' },
    ],
    seeds: [
      'punjabi party songs',
      'edm festival hits',
      'club dance remix',
      'badshah party',
      'yo yo honey singh',
      'dj snake',
      'david guetta',
      'calvin harris',
      'martin garrix',
      'hindi wedding dance',
      'hip hop party',
      'electronic dance music',
    ],
  },
  {
    id: 'devotional',
    label: 'Devotional',
    country: 'IN',
    initialBlend: [
      { term: 'hindi bhajan', country: 'IN' },
      { term: 'sufi devotional', country: 'IN' },
      { term: 'islamic nasheed' },
    ],
    seeds: [
      'krishna bhajan',
      'shiva bhajan',
      'hanuman chalisa',
      'qawwali sufi',
      'nusrat fateh ali khan',
      'maher zain nasheed',
      'bengali devotional song',
      'shayama sangeet',
      'gospel worship songs',
      'durga mantra',
      'ram bhajan',
      'arijit devotional',
    ],
  },
];

interface ITunesSearchItem {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

interface ITunesSearchResponse {
  resultCount?: number;
  results?: ITunesSearchItem[];
}

export const CATALOG_PAGE_SIZE = 50;
const FALLBACK_COVER =
  'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=200&q=80';

function normalizeHttpsUrl(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  const upgraded = trimmed.replace(/^http:\/\//i, 'https://');
  try {
    const parsed = new URL(upgraded);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function mapITunesItem(
  item: ITunesSearchItem,
  category?: MusicCategoryId
): StoryMusicTrack | null {
  const previewUrl = normalizeHttpsUrl(item.previewUrl);
  if (
    !item.trackId ||
    !item.trackName?.trim() ||
    !item.artistName?.trim() ||
    !previewUrl
  ) {
    return null;
  }

  const rawArtwork = item.artworkUrl100?.replace(/100x100(bb)?/i, '200x200$1');
  const artworkUrl =
    normalizeHttpsUrl(rawArtwork) ||
    normalizeHttpsUrl(item.artworkUrl100) ||
    FALLBACK_COVER;

  const trackId = String(item.trackId);

  return {
    id: `itunes_${trackId}`,
    trackId,
    title: item.trackName.trim(),
    artist: item.artistName.trim(),
    album: item.collectionName?.trim(),
    coverUrl: artworkUrl,
    artworkUrl,
    previewUrl,
    durationLabel: '0:30',
    category,
  };
}

/** Round-robin interleave multiple track lists so blended feeds show rich variety immediately */
function interleaveLists(lists: StoryMusicTrack[][]): StoryMusicTrack[] {
  const result: StoryMusicTrack[] = [];
  const maxLen = lists.reduce((max, arr) => Math.max(max, arr.length), 0);
  for (let i = 0; i < maxLen; i += 1) {
    for (const list of lists) {
      if (i < list.length) {
        result.push(list[i]);
      }
    }
  }
  return result;
}

const queryCache = new Map<string, StoryMusicTrack[]>();

async function fetchITunesBatch(
  term: string,
  options: { limit?: number; offset?: number; country?: string; signal?: AbortSignal }
): Promise<StoryMusicTrack[]> {
  const limit = Math.min(200, Math.max(CATALOG_PAGE_SIZE, options.limit ?? 200));
  const offset = Math.max(0, options.offset ?? 0);
  const cacheKey = `${options.country || 'GLOBAL'}::${term.trim().toLowerCase()}::${limit}::${offset}`;
  const cached = queryCache.get(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    term,
    media: 'music',
    entity: 'song',
    limit: String(limit),
    offset: String(offset),
  });
  if (options.country) {
    params.set('country', options.country);
  }

  const url = `https://itunes.apple.com/search?${params.toString()}`;
  const res = await fetch(url, { signal: options.signal });
  if (!res.ok) {
    throw new Error(`Music catalog request failed (${res.status})`);
  }

  const data = (await res.json()) as ITunesSearchResponse;
  const results = Array.isArray(data.results) ? data.results : [];
  const tracks = mergeUniqueTracks(
    [],
    results
      .map((item) => mapITunesItem(item))
      .filter((t): t is StoryMusicTrack => t !== null)
  );

  queryCache.set(cacheKey, tracks);
  return tracks;
}

export interface CatalogPageResult {
  tracks: StoryMusicTrack[];
  nextPage: number;
  hasMore: boolean;
}

const PAGES_PER_SEED = 2; // 100 tracks per seed (2 × 50) before rotating to next seed

/**
 * Fetches rich paginated batches of 50+ unique playable songs for any category.
 * On initial open (pageIndex === 0), blends multiple parallel regional/genre queries
 * so the picker immediately displays a diverse catalog of 100+ songs without duplicates.
 * Subsequent pages rotate smoothly across all category seed terms (hundreds/1000+ songs).
 */
export async function fetchCategoryTracksPage(
  categoryId: MusicCategoryId,
  pageIndex: number,
  signal?: AbortSignal
): Promise<CatalogPageResult> {
  const category =
    MUSIC_CATEGORIES.find((c) => c.id === categoryId) || MUSIC_CATEGORIES[0];

  const seeds = category.seeds;
  const hasBlend = Boolean(category.initialBlend?.length);
  const offsetIndex = hasBlend ? 1 : 0;
  const totalPages = offsetIndex + seeds.length * PAGES_PER_SEED;

  if (pageIndex === 0 && hasBlend && category.initialBlend) {
    const settled = await Promise.allSettled(
      category.initialBlend.map((entry) =>
        fetchITunesBatch(entry.term, {
          limit: CATALOG_PAGE_SIZE,
          offset: 0,
          country: entry.country ?? category.country,
          signal,
        })
      )
    );

    const lists: StoryMusicTrack[][] = [];
    let anySucceeded = false;
    for (const s of settled) {
      if (s.status === 'fulfilled') {
        anySucceeded = true;
        lists.push(s.value);
      }
    }

    if (!anySucceeded) {
      throw new Error('Music catalog unavailable right now.');
    }

    const blended = mergeUniqueTracks([], interleaveLists(lists)).map((t) => ({
      ...t,
      category: categoryId,
    }));

    return {
      tracks: blended,
      nextPage: 1,
      hasMore: totalPages > 1,
    };
  }

  const adjusted = pageIndex - offsetIndex;
  if (adjusted < 0 || adjusted >= seeds.length * PAGES_PER_SEED) {
    return { tracks: [], nextPage: pageIndex, hasMore: false };
  }

  const seedIdx = Math.floor(adjusted / PAGES_PER_SEED);
  const subPage = adjusted % PAGES_PER_SEED;
  const seedTerm = seeds[seedIdx];

  const fullBatch = await fetchITunesBatch(seedTerm, {
    limit: 200,
    offset: 0,
    country: category.country,
    signal,
  });

  const start = subPage * CATALOG_PAGE_SIZE;
  const pageTracks = fullBatch
    .slice(start, start + CATALOG_PAGE_SIZE)
    .map((t) => ({ ...t, category: categoryId }));

  const nextPage = pageIndex + 1;
  return {
    tracks: pageTracks,
    nextPage,
    hasMore: nextPage < totalPages,
  };
}

/**
 * Global real-time search across the live iTunes Search API.
 * Queries multiple expanded regional variants as the user scrolls past 200 songs
 * so searches uncover the widest possible catalog of real playable tracks.
 */
export async function searchMusicCatalogPage(
  query: string,
  pageIndex: number,
  options?: { categoryId?: MusicCategoryId; signal?: AbortSignal }
): Promise<CatalogPageResult> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { tracks: [], nextPage: 0, hasMore: false };
  }

  const category = options?.categoryId
    ? MUSIC_CATEGORIES.find((c) => c.id === options.categoryId)
    : undefined;

  const baseTerm =
    category &&
    category.id !== 'trending' &&
    !trimmed.toLowerCase().includes(category.label.split(' ')[0].toLowerCase())
      ? `${trimmed} ${category.label.split(' ')[0]}`
      : trimmed;

  // Build multi-variant search strategy to go well beyond a single 200-song cap
  const searchVariants: Array<{ term: string; country?: string }> = [
    { term: baseTerm, country: category?.country },
    { term: baseTerm, country: category?.country === 'IN' ? 'US' : 'IN' },
    { term: `${baseTerm} song`, country: category?.country },
    { term: `${baseTerm} remix`, country: category?.country },
  ];

  // Fetch 200 tracks per variant and slice into 50-track pages (4 pages per variant)
  const pagesPerVariant = 4;
  const variantIdx = Math.floor(pageIndex / pagesPerVariant);
  const subPage = pageIndex % pagesPerVariant;

  if (variantIdx >= searchVariants.length) {
    return { tracks: [], nextPage: pageIndex, hasMore: false };
  }

  const variant = searchVariants[variantIdx];
  const fullBatch = await fetchITunesBatch(variant.term, {
    limit: 200,
    offset: subPage * CATALOG_PAGE_SIZE,
    country: variant.country,
    signal: options?.signal,
  });

  // Prioritize exact title/artist matches first while preserving all real mood/movie/language hits
  const qLower = trimmed.toLowerCase();
  const tokens = qLower.split(/\s+/).filter(Boolean);
  const scoreTrack = (t: StoryMusicTrack): number => {
    const title = t.title.toLowerCase();
    const artist = t.artist.toLowerCase();
    const haystack = `${title} ${artist} ${(t.album || '').toLowerCase()}`;
    let score = 0;
    if (title === qLower) score += 100;
    else if (title.startsWith(qLower)) score += 60;
    else if (title.includes(qLower)) score += 40;
    if (artist.includes(qLower)) score += 30;
    if (tokens.every((tok) => haystack.includes(tok))) score += 20;
    return score;
  };

  const ranked = [...fullBatch].sort((a, b) => scoreTrack(b) - scoreTrack(a));
  const start = subPage * CATALOG_PAGE_SIZE;
  const pageTracks = ranked.slice(start, start + CATALOG_PAGE_SIZE);

  // Move directly to next variant if this batch didn't fill the sub-page
  let nextPage = pageIndex + 1;
  if (start + CATALOG_PAGE_SIZE >= ranked.length) {
    nextPage = (variantIdx + 1) * pagesPerVariant;
  }

  const hasMore = Math.floor(nextPage / pagesPerVariant) < searchVariants.length;

  return {
    tracks: pageTracks,
    nextPage,
    hasMore,
  };
}

/**
 * Deduplicates tracks strictly by trackId while preserving order.
 */
export function mergeUniqueTracks(
  existing: StoryMusicTrack[],
  incoming: StoryMusicTrack[]
): StoryMusicTrack[] {
  const seen = new Set(existing.map((t) => t.trackId));
  const merged = [...existing];
  for (const track of incoming) {
    if (!seen.has(track.trackId)) {
      seen.add(track.trackId);
      merged.push(track);
    }
  }
  return merged;
}
