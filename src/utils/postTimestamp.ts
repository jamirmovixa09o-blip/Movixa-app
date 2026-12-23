import { Post } from '../types';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;

const CALENDAR_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function parseValidDateMs(value?: string | null): number | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Ignore legacy non-date placeholders
  if (/^(just now|scheduled|now)$/i.test(trimmed)) return null;
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Resolves an immutable ISO-8601 `createdAt` timestamp for a post.
 * Never overwrites an existing valid `createdAt`.
 * For legacy posts saved with hardcoded "JUST NOW", recovers the exact
 * creation millisecond encoded in `post_<timestampMs>` when present.
 */
export function resolvePostCreatedAt(
  post: Pick<Post, 'id' | 'createdAt' | 'timestamp'>
): string {
  const existingMs = parseValidDateMs(post.createdAt);
  if (existingMs !== null) {
    return new Date(existingMs).toISOString();
  }

  const idMatch = typeof post.id === 'string' ? post.id.match(/^post_(\d{10,})$/) : null;
  if (idMatch) {
    const idMs = Number(idMatch[1]);
    if (Number.isFinite(idMs) && idMs > 0) {
      return new Date(idMs).toISOString();
    }
  }

  const fallbackTimestampMs = parseValidDateMs(post.timestamp);
  if (fallbackTimestampMs !== null) {
    return new Date(fallbackTimestampMs).toISOString();
  }

  return new Date().toISOString();
}

/**
 * Formats a post's immutable `createdAt` ISO timestamp dynamically:
 * - < 1 minute: "Just now"
 * - 1–59 minutes: "<n>m ago"
 * - 1–23 hours: "<n>h ago"
 * - 1–6 days: "1 day ago", "2 days ago" ... "6 days ago"
 * - >= 7 days: "22 Dec 2026"
 */
export function formatPostTimestamp(
  createdAt?: string | null,
  nowMs: number = Date.now(),
  fallbackId?: string,
  scheduledAt?: string | null
): string {
  const scheduledMs = parseValidDateMs(scheduledAt);
  if (scheduledMs !== null && scheduledMs > nowMs) {
    return 'Scheduled';
  }

  let createdMs = parseValidDateMs(createdAt);
  if (createdMs === null && fallbackId) {
    const idMatch = fallbackId.match(/^post_(\d{10,})$/);
    if (idMatch) {
      const idMs = Number(idMatch[1]);
      if (Number.isFinite(idMs) && idMs > 0) {
        createdMs = idMs;
      }
    }
  }

  if (createdMs === null) {
    return 'Just now';
  }

  const diffMs = Math.max(0, nowMs - createdMs);

  if (diffMs < MINUTE_MS) {
    return 'Just now';
  }

  if (diffMs < HOUR_MS) {
    const minutes = Math.floor(diffMs / MINUTE_MS);
    return `${minutes}m ago`;
  }

  if (diffMs < DAY_MS) {
    const hours = Math.floor(diffMs / HOUR_MS);
    return `${hours}h ago`;
  }

  if (diffMs < WEEK_MS) {
    const days = Math.floor(diffMs / DAY_MS);
    return days === 1 ? '1 day ago' : `${days} days ago`;
  }

  return CALENDAR_FORMATTER.format(new Date(createdMs));
}

export function isPostOlderThanWeek(createdAt?: string | null, fallbackId?: string): boolean {
  let createdMs = parseValidDateMs(createdAt);
  if (createdMs === null && fallbackId) {
    const idMatch = fallbackId.match(/^post_(\d{10,})$/);
    if (idMatch) {
      const idMs = Number(idMatch[1]);
      if (Number.isFinite(idMs) && idMs > 0) {
        createdMs = idMs;
      }
    }
  }
  if (createdMs === null) return false;
  return Date.now() - createdMs >= WEEK_MS;
}

export const STORY_TTL_MS = 24 * HOUR_MS;

/**
 * Resolves an immutable ISO-8601 `createdAt` timestamp for a Story.
 * Never overwrites an existing valid `createdAt`.
 * Recovers exact creation ms from `story_<ms>` / `story_cross_<ms>` IDs for legacy stories.
 */
export function resolveStoryCreatedAt(story: { id: string; createdAt?: string }): string {
  const existingMs = parseValidDateMs(story.createdAt);
  if (existingMs !== null) {
    return new Date(existingMs).toISOString();
  }

  const idMatch =
    typeof story.id === 'string' ? story.id.match(/^story(?:_cross)?_(\d{10,})$/) : null;
  if (idMatch) {
    const idMs = Number(idMatch[1]);
    if (Number.isFinite(idMs) && idMs > 0) {
      return new Date(idMs).toISOString();
    }
  }

  return new Date().toISOString();
}

export function isStoryExpired(
  story: { id: string; createdAt?: string },
  nowMs: number = Date.now()
): boolean {
  let createdMs = parseValidDateMs(story.createdAt);
  if (createdMs === null && typeof story.id === 'string') {
    const idMatch = story.id.match(/^story(?:_cross)?_(\d{10,})$/);
    if (idMatch) {
      const idMs = Number(idMatch[1]);
      if (Number.isFinite(idMs) && idMs > 0) {
        createdMs = idMs;
      }
    }
  }
  if (createdMs === null) return false;
  return nowMs - createdMs >= STORY_TTL_MS;
}

/**
 * Formats a Story's immutable `createdAt` timestamp dynamically:
 * - < 1 minute: "Just now"
 * - 1–59 minutes: "<n>m ago"
 * - 1–23 hours: "<n>h ago"
 * (Stories >= 24h are automatically expired/hidden.)
 */
export function formatStoryTimestamp(
  createdAt?: string | null,
  nowMs: number = Date.now(),
  fallbackId?: string
): string {
  let createdMs = parseValidDateMs(createdAt);
  if (createdMs === null && fallbackId) {
    const idMatch = fallbackId.match(/^story(?:_cross)?_(\d{10,})$/);
    if (idMatch) {
      const idMs = Number(idMatch[1]);
      if (Number.isFinite(idMs) && idMs > 0) {
        createdMs = idMs;
      }
    }
  }
  if (createdMs === null) return 'Just now';

  const diffMs = Math.max(0, nowMs - createdMs);
  if (diffMs < MINUTE_MS) return 'Just now';
  if (diffMs < HOUR_MS) return `${Math.floor(diffMs / MINUTE_MS)}m ago`;
  const hours = Math.min(24, Math.floor(diffMs / HOUR_MS));
  return `${hours}h ago`;
}

