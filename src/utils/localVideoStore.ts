/**
 * Durable local video storage backed by IndexedDB so videos picked from the user's
 * device continue playing after reloads/restarts instead of turning into dead blob:
 * URLs (which appear as black faded screens).
 *
 * Also captures a lightweight JPEG poster frame via an offscreen canvas so video
 * cards and Reels always show a real crisp thumbnail while buffering.
 */

const DB_NAME = 'movixa_media_store_v1';
const STORE_NAME = 'videos';
const IDB_PREFIX = 'idb://video/';

const liveUrlCache = new Map<string, string>();
const inFlightCache = new Map<string, Promise<string | null>>();

export function isIdbVideoUrl(url?: string | null): url is string {
  return typeof url === 'string' && url.startsWith(IDB_PREFIX);
}

export function isBlobUrl(url?: string | null): url is string {
  return typeof url === 'string' && /^blob:/i.test(url.trim());
}

export function isVideoMediaUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const clean = url.trim();
  if (!clean) return false;
  return (
    isIdbVideoUrl(clean) ||
    /^blob:/i.test(clean) ||
    /^data:video\//i.test(clean) ||
    /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(clean)
  );
}

export function isLikelyImageUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  const clean = url.trim();
  if (!clean) return false;
  if (isIdbVideoUrl(clean) || isVideoMediaUrl(clean)) return false;
  return (
    /^https?:\/\//i.test(clean) ||
    /^data:image\//i.test(clean)
  );
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function persistLocalVideoFile(file: Blob): Promise<string> {
  const id = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const key = `${IDB_PREFIX}${id}`;
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(file, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
    });
    const objectUrl = URL.createObjectURL(file);
    liveUrlCache.set(key, objectUrl);
    return key;
  } catch {
    // Fallback to temporary object URL if IndexedDB is unavailable
    return URL.createObjectURL(file);
  }
}

export function evictCachedVideoUrl(rawUrl?: string | null): void {
  if (!rawUrl || !isIdbVideoUrl(rawUrl)) return;
  const cached = liveUrlCache.get(rawUrl);
  if (cached) {
    try {
      URL.revokeObjectURL(cached);
    } catch {
      // ignore
    }
    liveUrlCache.delete(rawUrl);
  }
  inFlightCache.delete(rawUrl);
}

export async function resolveVideoPlaybackUrl(
  rawUrl?: string | null,
  opts?: { forceFresh?: boolean }
): Promise<string | null> {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  if (!isIdbVideoUrl(rawUrl)) return rawUrl;

  if (opts?.forceFresh) {
    evictCachedVideoUrl(rawUrl);
  } else {
    const cached = liveUrlCache.get(rawUrl);
    if (cached) return cached;
  }

  const existingPromise = inFlightCache.get(rawUrl);
  if (existingPromise) return existingPromise;

  const id = rawUrl.slice(IDB_PREFIX.length);
  const readOnce = async (): Promise<Blob | null> => {
    const db = await openMediaDb();
    const blob = await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => reject(req.error || new Error('IndexedDB read failed'));
    });
    return blob ?? null;
  };

  const promise = (async () => {
    const delays = [0, 250, 700];
    try {
      for (const delay of delays) {
        if (delay > 0) {
          await new Promise((r) => window.setTimeout(r, delay));
        }
        try {
          const blob = await readOnce();
          if (blob) {
            const objectUrl = URL.createObjectURL(blob);
            liveUrlCache.set(rawUrl, objectUrl);
            return objectUrl;
          }
        } catch {
          // Retry briefly on transient IndexedDB transaction error
        }
      }
      return null;
    } finally {
      inFlightCache.delete(rawUrl);
    }
  })();

  inFlightCache.set(rawUrl, promise);
  return promise;
}

/**
 * Generates a compact JPEG poster frame from a local video Blob/File so
 * video posts and Reels display an instant real thumbnail instead of black.
 */
export async function captureVideoPosterDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve) => {
    const tempUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    let settled = false;

    const finish = (result: string) => {
      if (settled) return;
      settled = true;
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(tempUrl);
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(''), 4000);

    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    video.onloadedmetadata = () => {
      try {
        video.currentTime = Math.min(0.25, Math.max(0, (video.duration || 1) * 0.1));
      } catch {
        finish('');
      }
    };

    video.onseeked = () => {
      try {
        const vw = video.videoWidth || 360;
        const vh = video.videoHeight || 640;
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(vw, vh));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vw * scale));
        canvas.height = Math.max(1, Math.round(vh * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          window.clearTimeout(timer);
          finish('');
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        window.clearTimeout(timer);
        finish(dataUrl);
      } catch {
        window.clearTimeout(timer);
        finish('');
      }
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      finish('');
    };

    video.src = tempUrl;
  });
}

export function getCachedResolvedVideoUrl(rawUrl?: string | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  if (!isIdbVideoUrl(rawUrl)) return rawUrl;
  return liveUrlCache.get(rawUrl) || '';
}
