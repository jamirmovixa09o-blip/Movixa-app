import { Conversation, DirectMessage, Post, Reel, TodayVibeStory } from '../types';
import {
  isStoryExpired,
  resolvePostCreatedAt,
  resolveStoryCreatedAt,
} from './postTimestamp';

const FAKE_USER_IDS = new Set([
  'current_user',
  'u1',
  'u2',
  'u3',
  'u4',
  'u5',
  'u6',
]);

const FAKE_USERNAMES = new Set([
  'movixa_creator',
  'ariana_sky',
  'tahmid_beats',
  'maya_wander',
  'zayn_street',
  'samira_visuals',
  'elena_lens',
]);

const FAKE_THREAD_IDS = new Set([
  'conv_1',
  'conv_2',
  'conv_3',
  'conv_4',
]);

export function isFakeAccountId(id?: string | null): boolean {
  if (!id || typeof id !== 'string') return true;
  const clean = id.trim().toLowerCase();
  if (!clean) return true;
  if (FAKE_USER_IDS.has(clean)) return true;
  if (FAKE_USERNAMES.has(clean)) return true;
  return false;
}

export function isFakeUsername(username?: string | null): boolean {
  if (!username || typeof username !== 'string') return true;
  const clean = username.trim().replace(/^@+/, '').toLowerCase();
  if (!clean) return true;
  if (FAKE_USERNAMES.has(clean)) return true;
  return false;
}

export function isFakeThreadId(threadId?: string | null): boolean {
  if (!threadId || typeof threadId !== 'string') return true;
  return FAKE_THREAD_IDS.has(threadId.trim().toLowerCase());
}

/**
 * Generates a deterministic canonical thread ID for any two real accounts
 * so a pair of users can never create duplicate conversations.
 */
export function getCanonicalThreadId(userAId: string, userBId: string): string {
  const cleanA = userAId.trim();
  const cleanB = userBId.trim();
  const [first, second] = [cleanA, cleanB].sort((a, b) => a.localeCompare(b));
  return `dm__${first}__${second}`;
}

function getConversationCanonicalKey(conv: Conversation): string {
  const participantId = conv.participant?.id?.trim().toLowerCase() || '';
  const participantUsername = conv.participant?.username?.trim().replace(/^@+/, '').toLowerCase() || '';
  const participantName = conv.participant?.name?.trim().toLowerCase() || '';

  // Specifically collapse duplicate "Movixa" entries into a single canonical key
  if (participantName === 'movixa' || participantUsername === 'movixa') {
    return 'brand:movixa';
  }
  if (participantId) {
    return `id:${participantId}`;
  }
  if (participantUsername) {
    return `user:${participantUsername}`;
  }
  return `conv:${conv.id.trim().toLowerCase()}`;
}

function getConversationPersistenceScore(conv: Conversation): number {
  let score = 0;
  // Prefer canonical persisted dm__ thread IDs over ad-hoc/system IDs
  if (conv.id.startsWith('dm__')) score += 4;
  // Prefer threads containing real persisted messages
  if (conv.messages.length > 0) score += 2;
  // Penalize system/placeholder/mock-looking IDs
  if (/^(mock|seed|fake|sys|system|temp|demo)_/i.test(conv.id)) score -= 5;
  return score;
}

function sanitizeMessages(messages: DirectMessage[]): DirectMessage[] {
  if (!Array.isArray(messages)) return [];
  const seenMsgIds = new Set<string>();
  const out: DirectMessage[] = [];
  for (const msg of messages) {
    if (!msg || typeof msg.id !== 'string' || !msg.id.trim()) continue;
    if (isFakeAccountId(msg.senderId)) continue;
    if (seenMsgIds.has(msg.id)) continue;
    seenMsgIds.add(msg.id);
    out.push(msg);
  }
  return out;
}

/**
 * Removes all fake/demo conversations and strictly deduplicates threads by
 * canonical participantId / threadId. When duplicate entries exist (including
 * two "Movixa" entries), drops the top/duplicate/fake entry and keeps ONLY
 * the bottom real/canonical entry.
 */
export function deduplicateConversations(
  conversations: Conversation[],
  currentUserId?: string
): Conversation[] {
  if (!Array.isArray(conversations) || conversations.length === 0) return [];

  const cleanCurrentId = currentUserId?.trim().toLowerCase() || '';

  // Filter out fake seed threads and non-existent/fake participants
  const valid: Array<{ conv: Conversation; originalId: string }> = [];
  for (const conv of conversations) {
    if (!conv || !conv.participant) continue;
    if (isFakeThreadId(conv.id)) continue;
    if (isFakeAccountId(conv.participant.id)) continue;
    if (isFakeUsername(conv.participant.username)) continue;
    if (cleanCurrentId && conv.participant.id.trim().toLowerCase() === cleanCurrentId) continue;

    const cleanMessages = sanitizeMessages(conv.messages);
    const canonicalId =
      currentUserId && conv.participant.id
        ? getCanonicalThreadId(currentUserId, conv.participant.id)
        : conv.id;

    valid.push({
      originalId: conv.id,
      conv: {
        ...conv,
        id: conv.id.startsWith('dm__') ? conv.id : canonicalId,
        messages: cleanMessages.map((m) => ({
          ...m,
          conversationId: conv.id.startsWith('dm__') ? conv.id : canonicalId,
        })),
      },
    });
  }

  // Deduplicate keeping the best-scoring entry; on ties, keep the BOTTOM (later) entry
  const winnerIndexByKey = new Map<string, number>();
  const winnerScoreByKey = new Map<string, number>();

  for (let i = 0; i < valid.length; i += 1) {
    const { conv, originalId } = valid[i];
    const key = getConversationCanonicalKey(conv);
    const score = getConversationPersistenceScore({ ...conv, id: originalId });
    const prevScore = winnerScoreByKey.get(key);

    if (prevScore === undefined || score >= prevScore) {
      winnerIndexByKey.set(key, i);
      winnerScoreByKey.set(key, score);
    }
  }

  // Preserve bottom-position order for winning entries only
  const winningIndices = new Set<number>(winnerIndexByKey.values());
  const byThreadId = new Set<string>();
  const result: Conversation[] = [];

  for (let i = valid.length - 1; i >= 0; i -= 1) {
    if (!winningIndices.has(i)) continue;
    const { conv } = valid[i];
    const threadKey = conv.id.trim().toLowerCase();
    if (byThreadId.has(threadKey)) continue;
    byThreadId.add(threadKey);
    result.push(conv);
  }

  return result.reverse();
}

function getConversationsKey(userId: string): string {
  return `movixa_conversations_v1_${userId}`;
}

export function loadPersistedConversations(userId: string): Conversation[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(getConversationsKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return deduplicateConversations(parsed as Conversation[], userId);
  } catch {
    return [];
  }
}

export function savePersistedConversations(userId: string, conversations: Conversation[]): void {
  if (!userId) return;
  try {
    const cleaned = deduplicateConversations(conversations, userId);
    localStorage.setItem(getConversationsKey(userId), JSON.stringify(cleaned));
  } catch {
    // Ignore storage quota errors
  }
}

export interface PersistedUserContent {
  stories: TodayVibeStory[];
  posts: Post[];
  reels: Reel[];
}

function getContentKey(userId: string): string {
  return `movixa_user_content_v1_${userId}`;
}

export function loadPersistedUserContent(userId: string): PersistedUserContent {
  if (!userId) return { stories: [], posts: [], reels: [] };
  try {
    const raw = localStorage.getItem(getContentKey(userId));
    if (!raw) return { stories: [], posts: [], reels: [] };
    const parsed = JSON.parse(raw) as Partial<PersistedUserContent>;
    let migrated = false;
    const nowMs = Date.now();
    const rawStories = Array.isArray(parsed?.stories) ? parsed.stories : [];
    const stories: TodayVibeStory[] = [];
    for (const s of rawStories) {
      if (!s || isFakeAccountId(s.userId) || isFakeUsername(s.username)) {
        migrated = true;
        continue;
      }
      const resolvedStoryCreatedAt = resolveStoryCreatedAt(s);
      const normalized =
        s.createdAt !== resolvedStoryCreatedAt
          ? { ...s, createdAt: resolvedStoryCreatedAt }
          : s;
      if (s.createdAt !== resolvedStoryCreatedAt) migrated = true;
      if (isStoryExpired(normalized, nowMs)) {
        migrated = true;
        continue;
      }
      stories.push(normalized);
    }
    const posts = Array.isArray(parsed?.posts)
      ? parsed.posts
          .filter((p) => p && !isFakeAccountId(p.userId) && !isFakeUsername(p.username))
          .map((p) => {
            const resolvedCreatedAt = resolvePostCreatedAt(p);
            if (p.createdAt !== resolvedCreatedAt) {
              migrated = true;
              return { ...p, createdAt: resolvedCreatedAt };
            }
            return p;
          })
      : [];
    const reels = Array.isArray(parsed?.reels)
      ? parsed.reels.filter((r) => r && !isFakeAccountId(r.userId) && !isFakeUsername(r.username))
      : [];
    const content = { stories, posts, reels };
    if (migrated) {
      savePersistedUserContent(userId, content);
    }
    return content;
  } catch {
    return { stories: [], posts: [], reels: [] };
  }
}

export function savePersistedUserContent(userId: string, content: PersistedUserContent): void {
  if (!userId) return;
  try {
    localStorage.setItem(getContentKey(userId), JSON.stringify(content));
  } catch {
    // Ignore storage quota errors
  }
}
