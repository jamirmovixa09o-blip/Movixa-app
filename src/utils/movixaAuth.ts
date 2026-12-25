import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { User } from '../types';
import { isFakeAccountId, isFakeUsername } from './movixaMessages';

export interface AuthResult {
  ok: boolean;
  error?: string;
  user?: User;
}

const ACCOUNTS_COLLECTION = 'accounts';
const PUBLIC_PROFILES_COLLECTION = 'publicProfiles';
const KNOWN_ACCOUNTS_STORAGE_KEY = 'movixa_known_accounts_v1';
const PUBLIC_PROFILE_CACHE_TTL_MS = 30_000;
const USERNAME_REGEX = /^[a-z0-9._-]{3,30}$/;
const PBKDF2_ITERATIONS = 120_000;
const SALT_BYTES = 16;
const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80';

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function generateSaltHex(): string {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);
  return bytesToHex(salt);
}

async function derivePasswordHash(
  password: string,
  saltHex: string,
  iterations: number
): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const saltBytes = hexToBytes(saltHex);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return bytesToHex(new Uint8Array(derivedBits));
}

function toAppUser(usernameKey: string, data: Record<string, unknown>): User {
  const username = typeof data.username === 'string' ? data.username : usernameKey;
  const displayName =
    typeof data.displayName === 'string' && data.displayName.trim()
      ? data.displayName
      : username;
  const avatar =
    typeof data.avatar === 'string' && /^https?:\/\//i.test(data.avatar)
      ? data.avatar
      : DEFAULT_AVATAR;

  return {
    id: `acc_${username}`,
    username,
    name: displayName,
    avatar,
    bio: typeof data.bio === 'string' ? data.bio : '',
    verified: false,
    followersCount: typeof data.followersCount === 'number' ? data.followersCount : 0,
    followingCount: typeof data.followingCount === 'number' ? data.followingCount : 0,
    postsCount: typeof data.postsCount === 'number' ? data.postsCount : 0,
    todayVibeStatus:
      typeof data.todayVibeStatus === 'string'
        ? data.todayVibeStatus
        : 'Just joined Movixa!',
    statusEmoji: typeof data.statusEmoji === 'string' ? data.statusEmoji : '✨',
    isPrivate: Boolean(data.isPrivate),
  };
}

/**
 * Registers a new Movixa account in Firestore with a unique username and
 * salted PBKDF2-SHA256 password hash. Plaintext passwords are never stored.
 */
export async function signUpAccount(params: {
  username: string;
  displayName: string;
  password: string;
}): Promise<AuthResult> {
  const cleanUser = normalizeUsername(params.username);
  const cleanName = params.displayName.trim();
  const password = params.password;

  if (!cleanUser || !password || !cleanName) {
    return { ok: false, error: 'Please enter your name, username, and password.' };
  }
  if (!USERNAME_REGEX.test(cleanUser)) {
    return {
      ok: false,
      error:
        'Username must be 3–30 characters using lowercase letters, numbers, dots, underscores, or hyphens.',
    };
  }
  if (cleanName.length > 60) {
    return { ok: false, error: 'Full name must be 60 characters or fewer.' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters long.' };
  }
  if (password.length > 128) {
    return { ok: false, error: 'Password must be 128 characters or fewer.' };
  }

  const accountPath = `${ACCOUNTS_COLLECTION}/${cleanUser}`;
  const accountRef = doc(db, ACCOUNTS_COLLECTION, cleanUser);

  try {
    const existing = await getDoc(accountRef);
    if (existing.exists()) {
      return {
        ok: false,
        error: 'That username is already taken. Please choose another.',
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, accountPath);
  }

  const salt = generateSaltHex();
  const passwordHash = await derivePasswordHash(password, salt, PBKDF2_ITERATIONS);

  const accountData = {
    username: cleanUser,
    displayName: cleanName.slice(0, 60),
    avatar: DEFAULT_AVATAR,
    bio: 'New on Movixa |',
    salt,
    passwordHash,
    iterations: PBKDF2_ITERATIONS,
    followersCount: 0,
    followingCount: 0,
    postsCount: 0,
    todayVibeStatus: 'Just joined Movixa!',
    statusEmoji: '✨',
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(accountRef, accountData);
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : '';
    if (message.includes('permission') || message.includes('already exists')) {
      return {
        ok: false,
        error: 'That username is already taken. Please choose another.',
      };
    }
    handleFirestoreError(error, OperationType.CREATE, accountPath);
  }

  const createdUser = toAppUser(cleanUser, accountData);
  void upsertPublicProfile(createdUser);

  return {
    ok: true,
    user: createdUser,
  };
}

/**
 * Verifies username and password against the persisted Firestore account record.
 * Never allows login with just a username or invalid credentials.
 */
export async function loginAccount(
  username: string,
  password: string
): Promise<AuthResult> {
  const cleanUser = normalizeUsername(username);

  if (!cleanUser || !password) {
    return { ok: false, error: 'Both username and password are required.' };
  }

  if (!USERNAME_REGEX.test(cleanUser)) {
    return { ok: false, error: 'Invalid username or password. Please try again.' };
  }

  const accountPath = `${ACCOUNTS_COLLECTION}/${cleanUser}`;
  const accountRef = doc(db, ACCOUNTS_COLLECTION, cleanUser);

  let snap;
  try {
    snap = await getDoc(accountRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, accountPath);
  }

  if (!snap.exists()) {
    return { ok: false, error: 'Invalid username or password. Please try again.' };
  }

  const data = snap.data() as Record<string, unknown>;
  const salt = typeof data.salt === 'string' ? data.salt : '';
  const storedHash = typeof data.passwordHash === 'string' ? data.passwordHash : '';
  const iterations =
    typeof data.iterations === 'number' && data.iterations >= 100_000
      ? data.iterations
      : PBKDF2_ITERATIONS;

  if (!salt || !storedHash) {
    return { ok: false, error: 'Invalid username or password. Please try again.' };
  }

  const candidateHash = await derivePasswordHash(password, salt, iterations);
  if (!timingSafeEqual(candidateHash, storedHash)) {
    return { ok: false, error: 'Invalid username or password. Please try again.' };
  }

  const loggedInUser = toAppUser(cleanUser, data);
  void upsertPublicProfile(loggedInUser);

  return {
    ok: true,
    user: loggedInUser,
  };
}

const SESSION_STORAGE_KEY = 'movixa_session_v1';

export interface PersistedSession {
  sessionId: string;
  user: User;
  savedAt: string;
}

function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function sanitizeUserForSession(user: User): User {
  const safeAvatar =
    typeof user.avatar === 'string' && /^https?:\/\//i.test(user.avatar)
      ? user.avatar
      : DEFAULT_AVATAR;

  return {
    id: String(user.id),
    username: normalizeUsername(user.username) || String(user.username),
    name: typeof user.name === 'string' && user.name.trim() ? user.name.trim() : user.username,
    avatar: safeAvatar,
    bio: typeof user.bio === 'string' ? user.bio : '',
    website:
      typeof user.website === 'string' && /^https?:\/\//i.test(user.website)
        ? user.website
        : undefined,
    verified: Boolean(user.verified),
    followersCount: typeof user.followersCount === 'number' ? user.followersCount : 0,
    followingCount: typeof user.followingCount === 'number' ? user.followingCount : 0,
    postsCount: typeof user.postsCount === 'number' ? user.postsCount : 0,
    todayVibeStatus: typeof user.todayVibeStatus === 'string' ? user.todayVibeStatus : undefined,
    statusEmoji: typeof user.statusEmoji === 'string' ? user.statusEmoji : undefined,
    isPrivate: Boolean(user.isPrivate),
  };
}

/**
 * Persists only the non-sensitive user profile and an opaque session ID so the
 * user stays logged in across reloads, restarts, and offline states.
 */
export function savePersistedSession(user: User): void {
  try {
    const existingRaw = localStorage.getItem(SESSION_STORAGE_KEY);
    let sessionId = generateSessionId();
    if (existingRaw) {
      const parsed = JSON.parse(existingRaw) as Partial<PersistedSession>;
      if (typeof parsed?.sessionId === 'string' && parsed.sessionId.length >= 16) {
        sessionId = parsed.sessionId;
      }
    }
    const payload: PersistedSession = {
      sessionId,
      user: sanitizeUserForSession(user),
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
    rememberKnownLocalAccount(payload.user);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

/**
 * Restores a previously saved non-sensitive session from localStorage.
 * Returns null if no valid session exists.
 */
export function loadPersistedSession(): PersistedSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedSession>;
    if (
      !parsed ||
      typeof parsed.sessionId !== 'string' ||
      !parsed.user ||
      typeof parsed.user.id !== 'string' ||
      typeof parsed.user.username !== 'string' ||
      !parsed.user.username.trim()
    ) {
      return null;
    }
    return {
      sessionId: parsed.sessionId,
      user: sanitizeUserForSession(parsed.user as User),
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * Clears the active persisted session on explicit Logout or Add account.
 */
export function clearPersistedSession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

let publicProfilesCache: { fetchedAt: number; users: User[] } | null = null;

function sanitizePublicProfileUser(user: User): User | null {
  const username = normalizeUsername(user.username);
  if (!username || !USERNAME_REGEX.test(username)) return null;
  if (isFakeAccountId(user.id) || isFakeUsername(username)) return null;
  return sanitizeUserForSession({ ...user, id: `acc_${username}`, username });
}

export function loadKnownLocalAccounts(): User[] {
  try {
    const raw = localStorage.getItem(KNOWN_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const map = new Map<string, User>();
    parsed.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const clean = sanitizePublicProfileUser(entry as User);
      if (clean && !map.has(clean.username)) {
        map.set(clean.username, clean);
      }
    });
    return Array.from(map.values());
  } catch {
    return [];
  }
}

export function rememberKnownLocalAccount(user: User): void {
  const clean = sanitizePublicProfileUser(user);
  if (!clean) return;
  try {
    const existing = loadKnownLocalAccounts();
    const map = new Map<string, User>();
    existing.forEach((u) => map.set(u.username, u));
    map.set(clean.username, { ...(map.get(clean.username) || clean), ...clean });
    const next = Array.from(map.values()).slice(0, 100);
    localStorage.setItem(KNOWN_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Publishes or refreshes the non-sensitive public profile entry in Firestore
 * so the account is immediately discoverable in live search.
 */
export async function upsertPublicProfile(user: User): Promise<void> {
  const clean = sanitizePublicProfileUser(user);
  if (!clean) return;
  rememberKnownLocalAccount(clean);

  const displayName = (clean.name || clean.username).trim().slice(0, 60) || clean.username;
  const payload = {
    username: clean.username,
    displayName,
    usernameLower: clean.username.toLowerCase(),
    displayNameLower: displayName.toLowerCase(),
    avatar: clean.avatar,
    bio: (clean.bio || '').slice(0, 200),
    verified: Boolean(clean.verified),
    todayVibeStatus: (clean.todayVibeStatus || '').slice(0, 120),
    statusEmoji: (clean.statusEmoji || '').slice(0, 16),
    isPrivate: Boolean(clean.isPrivate),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, PUBLIC_PROFILES_COLLECTION, clean.username), payload);
    publicProfilesCache = null;
  } catch (error) {
    console.warn('Public profile sync skipped:', error instanceof Error ? error.message : String(error));
  }
}

/**
 * Live listener for publicProfiles directory so isPrivate flags, display names,
 * avatars, and follower/following lookups stay synchronized in real time.
 */
export function subscribePublicProfiles(
  onUpdate: (users: User[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, PUBLIC_PROFILES_COLLECTION), limit(100)),
    (snap) => {
      const list: User[] = [];
      snap.forEach((docSnap) => {
        const mapped = toAppUser(docSnap.id, docSnap.data() as Record<string, unknown>);
        const clean = sanitizePublicProfileUser(mapped);
        if (clean) {
          list.push(clean);
          rememberKnownLocalAccount(clean);
        }
      });
      publicProfilesCache = { fetchedAt: Date.now(), users: list };
      onUpdate(list);
    },
    (error) => {
      console.warn('Public profiles listener skipped:', error instanceof Error ? error.message : String(error));
    }
  );
}

function compactSearchText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function scoreProfileMatch(user: User, normalizedQuery: string): number {
  const q = normalizedQuery;
  const username = normalizeUsername(user.username);
  const displayName = (user.name || '').trim().toLowerCase();

  if (username === q) return 0;
  if (displayName === q) return 1;
  if (username.startsWith(q)) return 2;
  if (displayName.startsWith(q)) return 3;
  if (username.includes(q)) return 4;
  if (displayName.includes(q)) return 5;

  const qCompact = compactSearchText(q);
  if (qCompact.length >= 2) {
    const uCompact = compactSearchText(username);
    const dCompact = compactSearchText(displayName);
    if (uCompact.startsWith(qCompact) || dCompact.startsWith(qCompact)) return 5.5;
    if (uCompact.includes(qCompact) || dCompact.includes(qCompact)) return 6;
  }

  return -1;
}

/**
 * Deduplicates and ranks real user profiles case-insensitively against username
 * and display name (exact and prefix matches first, then partial substrings).
 */
export function filterAndRankProfiles(candidates: User[], rawQuery: string): User[] {
  const byUsername = new Map<string, User>();
  candidates.forEach((candidate) => {
    const clean = sanitizePublicProfileUser(candidate);
    if (!clean) return;
    const prev = byUsername.get(clean.username);
    if (!prev) {
      byUsername.set(clean.username, clean);
    } else {
      // Prefer richer displayName/bio/avatar when merging sources
      const betterName =
        prev.name === prev.username && clean.name !== clean.username ? clean.name : prev.name;
      byUsername.set(clean.username, {
        ...prev,
        ...clean,
        name: betterName || clean.name,
        bio: clean.bio || prev.bio,
        todayVibeStatus: clean.todayVibeStatus || prev.todayVibeStatus,
      });
    }
  });

  const normalizedQuery = normalizeUsername(rawQuery);
  const list = Array.from(byUsername.values());
  if (!normalizedQuery) {
    return list.sort((a, b) => a.username.localeCompare(b.username));
  }

  const scored: Array<{ user: User; score: number }> = [];
  list.forEach((u) => {
    const score = scoreProfileMatch(u, normalizedQuery);
    if (score >= 0) {
      scored.push({ user: u, score });
    }
  });

  scored.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return a.user.username.localeCompare(b.user.username);
  });

  return scored.map((entry) => entry.user);
}

/**
 * Queries Firestore publicProfiles (with short in-memory cache for lag-free typing),
 * checks exact-username fallback on legacy /accounts docs, merges with local known
 * accounts & caller state, and returns ranked real matching profiles.
 */
export async function searchPublicProfiles(
  rawQuery: string,
  localCandidates: User[] = []
): Promise<User[]> {
  const normalizedQuery = normalizeUsername(rawQuery);
  const merged: User[] = [...localCandidates, ...loadKnownLocalAccounts()];

  const now = Date.now();
  let remoteProfiles: User[] = [];
  if (publicProfilesCache && now - publicProfilesCache.fetchedAt < PUBLIC_PROFILE_CACHE_TTL_MS) {
    remoteProfiles = publicProfilesCache.users;
  } else {
    try {
      const q = query(collection(db, PUBLIC_PROFILES_COLLECTION), limit(100));
      const snap = await getDocs(q);
      remoteProfiles = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Record<string, unknown>;
        const mapped = toAppUser(docSnap.id, data);
        const clean = sanitizePublicProfileUser(mapped);
        if (clean) {
          remoteProfiles.push(clean);
          rememberKnownLocalAccount(clean);
        }
      });
      publicProfilesCache = { fetchedAt: now, users: remoteProfiles };
    } catch (error) {
      console.warn('Public profile directory fetch failed:', error instanceof Error ? error.message : String(error));
    }
  }
  merged.push(...remoteProfiles);

  // Fallback exact-username lookup so accounts created before publicProfiles existed remain searchable
  if (
    normalizedQuery &&
    USERNAME_REGEX.test(normalizedQuery) &&
    !remoteProfiles.some((u) => u.username === normalizedQuery)
  ) {
    try {
      const snap = await getDoc(doc(db, ACCOUNTS_COLLECTION, normalizedQuery));
      if (snap.exists()) {
        const mapped = toAppUser(snap.id, snap.data() as Record<string, unknown>);
        const clean = sanitizePublicProfileUser(mapped);
        if (clean) {
          merged.push(clean);
          rememberKnownLocalAccount(clean);
        }
      }
    } catch {
      // Ignore offline/transient lookup errors
    }
  }

  return filterAndRankProfiles(merged, rawQuery);
}


