import { UserNote } from '../types';

export const NOTE_TTL_MS = 24 * 60 * 60 * 1000; // Exactly 24 hours
export const NOTE_MAX_LENGTH = 60;

function getNoteStorageKey(userId: string): string {
  return `movixa_note_v1_${userId}`;
}

function parseCreatedAtMs(createdAt?: string | null): number | null {
  if (!createdAt || typeof createdAt !== 'string') return null;
  const parsed = Date.parse(createdAt);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function isNoteExpired(
  note: Pick<UserNote, 'createdAt'> | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!note) return true;
  const createdMs = parseCreatedAtMs(note.createdAt);
  if (createdMs === null) return true;
  return nowMs - createdMs >= NOTE_TTL_MS;
}

export function getNoteTimeRemainingLabel(
  note: Pick<UserNote, 'createdAt'> | null | undefined,
  nowMs: number = Date.now()
): string {
  if (!note) return '';
  const createdMs = parseCreatedAtMs(note.createdAt);
  if (createdMs === null) return '';
  const remainingMs = NOTE_TTL_MS - Math.max(0, nowMs - createdMs);
  if (remainingMs <= 0) return 'Expired';
  const hours = Math.floor(remainingMs / (60 * 60 * 1000));
  const mins = Math.floor((remainingMs % (60 * 60 * 1000)) / (60 * 1000));
  if (hours >= 1) return `${hours}h left`;
  return `${Math.max(1, mins)}m left`;
}

export function hasNoteContent(note: Partial<UserNote> | null | undefined): boolean {
  if (!note) return false;
  return Boolean(
    note.text?.trim() ||
      note.mediaUrl ||
      note.musicTrack ||
      note.musicPreviewUrl ||
      note.location?.trim() ||
      note.gifUrl ||
      note.gifLabel
  );
}

/**
 * Loads the persisted note for a given account.
 * Automatically deletes and returns null once 24 hours have passed.
 */
export function loadPersistedNote(userId: string, nowMs: number = Date.now()): UserNote | null {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(getNoteStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserNote;
    if (!parsed || typeof parsed !== 'object' || isNoteExpired(parsed, nowMs)) {
      localStorage.removeItem(getNoteStorageKey(userId));
      return null;
    }
    if (!hasNoteContent(parsed)) {
      localStorage.removeItem(getNoteStorageKey(userId));
      return null;
    }
    return {
      ...parsed,
      userId,
      text: typeof parsed.text === 'string' ? parsed.text.slice(0, NOTE_MAX_LENGTH) : '',
      audience: parsed.audience === 'close_friends' ? 'close_friends' : 'mutual_followers',
      createdAt: new Date(parseCreatedAtMs(parsed.createdAt) as number).toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * Persists a note scoped to userId.
 * Preserves the original immutable createdAt when updating the same note ID.
 */
export function savePersistedNote(userId: string, note: UserNote): UserNote {
  const existing = loadPersistedNote(userId);
  const preserveCreatedAt =
    existing && existing.id === note.id && parseCreatedAtMs(existing.createdAt) !== null
      ? existing.createdAt
      : parseCreatedAtMs(note.createdAt) !== null
      ? new Date(parseCreatedAtMs(note.createdAt) as number).toISOString()
      : new Date().toISOString();

  const normalized: UserNote = {
    ...note,
    userId,
    text: (note.text || '').slice(0, NOTE_MAX_LENGTH),
    audience: note.audience === 'close_friends' ? 'close_friends' : 'mutual_followers',
    createdAt: preserveCreatedAt,
  };

  try {
    localStorage.setItem(getNoteStorageKey(userId), JSON.stringify(normalized));
  } catch {
    // Handle storage quota limits gracefully
  }
  return normalized;
}

export function deletePersistedNote(userId: string): void {
  if (!userId) return;
  try {
    localStorage.removeItem(getNoteStorageKey(userId));
  } catch {
    // ignore
  }
}
