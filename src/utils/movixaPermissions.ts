export type PermissionState = 'prompt' | 'granted' | 'denied' | 'skipped' | 'unavailable';

export interface UserPermissionsRecord {
  onboardingPermissionsCompleted: boolean;
  permissionsPromptedForUser: boolean;
  completedAt?: string;
  camera: PermissionState;
  microphone: PermissionState;
  media: PermissionState;
  notifications: PermissionState;
}

const DEFAULT_RECORD: UserPermissionsRecord = {
  onboardingPermissionsCompleted: false,
  permissionsPromptedForUser: false,
  camera: 'prompt',
  microphone: 'prompt',
  media: 'granted',
  notifications: 'prompt',
};

function getPermissionsKey(userId: string): string {
  return `movixa_permissions_v1_${userId}`;
}

export function loadUserPermissions(userId: string): UserPermissionsRecord {
  if (!userId) return { ...DEFAULT_RECORD };
  try {
    const raw = localStorage.getItem(getPermissionsKey(userId));
    if (!raw) return { ...DEFAULT_RECORD };
    const parsed = JSON.parse(raw) as Partial<UserPermissionsRecord>;
    return {
      onboardingPermissionsCompleted: Boolean(parsed.onboardingPermissionsCompleted),
      permissionsPromptedForUser: Boolean(parsed.permissionsPromptedForUser),
      completedAt: typeof parsed.completedAt === 'string' ? parsed.completedAt : undefined,
      camera: isValidState(parsed.camera) ? parsed.camera : 'prompt',
      microphone: isValidState(parsed.microphone) ? parsed.microphone : 'prompt',
      media: isValidState(parsed.media) ? parsed.media : 'granted',
      notifications: isValidState(parsed.notifications) ? parsed.notifications : 'prompt',
    };
  } catch {
    return { ...DEFAULT_RECORD };
  }
}

function isValidState(val: unknown): val is PermissionState {
  return (
    val === 'prompt' ||
    val === 'granted' ||
    val === 'denied' ||
    val === 'skipped' ||
    val === 'unavailable'
  );
}

export function saveUserPermissions(userId: string, record: UserPermissionsRecord): void {
  if (!userId) return;
  try {
    localStorage.setItem(getPermissionsKey(userId), JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

export function hasCompletedOnboardingPermissions(userId: string): boolean {
  if (!userId) return true;
  const record = loadUserPermissions(userId);
  return record.onboardingPermissionsCompleted || record.permissionsPromptedForUser;
}

export function markOnboardingPermissionsCompleted(
  userId: string,
  partial: Partial<Omit<UserPermissionsRecord, 'onboardingPermissionsCompleted' | 'permissionsPromptedForUser'>>
): UserPermissionsRecord {
  const current = loadUserPermissions(userId);
  const next: UserPermissionsRecord = {
    ...current,
    ...partial,
    onboardingPermissionsCompleted: true,
    permissionsPromptedForUser: true,
    completedAt: current.completedAt || new Date().toISOString(),
  };
  saveUserPermissions(userId, next);
  return next;
}

/**
 * Checks OS/browser permission state silently without triggering any system popup.
 */
export async function queryBrowserPermissionStatus(
  kind: 'camera' | 'microphone' | 'notifications'
): Promise<PermissionState> {
  if (kind === 'notifications') {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unavailable';
    }
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return 'prompt';
  }

  if (typeof navigator === 'undefined') return 'unavailable';
  if (!navigator.permissions || typeof navigator.permissions.query !== 'function') {
    return 'prompt';
  }
  try {
    const status = await navigator.permissions.query({
      name: kind as PermissionName,
    });
    if (status.state === 'granted') return 'granted';
    if (status.state === 'denied') return 'denied';
    return 'prompt';
  } catch {
    // Some WebViews/browsers don't support querying 'camera'/'microphone'
    return 'prompt';
  }
}

export function isPermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = (error as { name?: string }).name || '';
  const message = (error as { message?: string }).message || '';
  return (
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    name === 'SecurityError' ||
    /permission|denied|not allowed/i.test(message)
  );
}

export function isInEmbeddedFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isHardwareCameraMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = (error as { name?: string }).name || '';
  return (
    name === 'NotFoundError' ||
    name === 'DevicesNotFoundError' ||
    name === 'OverconstrainedError' ||
    name === 'NotReadableError' ||
    name === 'TrackStartError' ||
    name === 'AbortError'
  );
}

export interface CameraErrorDiagnosis {
  kind: 'denied' | 'embedded' | 'missing';
  title: string;
  message: string;
}

export function diagnoseCameraError(error: unknown): CameraErrorDiagnosis {
  if (isHardwareCameraMissingError(error)) {
    return {
      kind: 'missing',
      title: 'Camera unavailable on this device',
      message:
        'No live camera was found or another app is using it. Use your native camera or upload media below.',
    };
  }
  if (isPermissionDeniedError(error)) {
    if (isInEmbeddedFrame()) {
      return {
        kind: 'embedded',
        title: 'Live camera blocked in embedded preview',
        message:
          'Embedded preview windows may block live camera access. Open your native camera or upload media below.',
      };
    }
    return {
      kind: 'denied',
      title: 'Camera access is blocked for Movixa.',
      message: 'Allow camera access in Settings to capture photos, Stories, and Reels directly.',
    };
  }
  return {
    kind: 'missing',
    title: 'Camera could not start',
    message: 'Try again or use your native camera / upload media below.',
  };
}

/**
 * Opens a live camera MediaStream video-first so a denied/busy microphone never
 * blocks the camera viewfinder. Falls back to `{ video: true }` if the requested
 * facingMode is unsupported on the device.
 */
export async function openSafeCameraStream(
  facingMode: 'environment' | 'user',
  wantAudio = false
): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    const err = new Error('Camera unavailable on this device');
    err.name = 'NotFoundError';
    throw err;
  }

  let videoStream: MediaStream;
  try {
    videoStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode },
      audio: false,
    });
  } catch (err) {
    if (
      err &&
      typeof err === 'object' &&
      ((err as { name?: string }).name === 'OverconstrainedError' ||
        (err as { name?: string }).name === 'NotFoundError')
    ) {
      videoStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
    } else {
      throw err;
    }
  }

  if (wantAudio) {
    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: true,
      });
      audioStream.getAudioTracks().forEach((track) => {
        videoStream.addTrack(track);
      });
    } catch {
      // Keep working video preview even if microphone is denied/unavailable
    }
  }

  return videoStream;
}

/**
 * Requests camera & microphone permissions once and immediately releases hardware tracks.
 */
export async function requestCameraAndMicPermission(): Promise<{
  camera: PermissionState;
  microphone: PermissionState;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { camera: 'unavailable', microphone: 'unavailable' };
  }

  let camera: PermissionState = 'prompt';
  let microphone: PermissionState = 'prompt';

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return { camera: 'granted', microphone: 'granted' };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      // Retry individually so a denied mic doesn't mask a granted camera (or vice versa)
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        camStream.getTracks().forEach((t) => t.stop());
        camera = 'granted';
      } catch (camErr) {
        camera = isPermissionDeniedError(camErr) ? 'denied' : 'unavailable';
      }
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
        micStream.getTracks().forEach((t) => t.stop());
        microphone = 'granted';
      } catch (micErr) {
        microphone = isPermissionDeniedError(micErr) ? 'denied' : 'unavailable';
      }
      return { camera, microphone };
    }
    return { camera: 'unavailable', microphone: 'unavailable' };
  }
}

export async function requestNotificationPermission(): Promise<PermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unavailable';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') return 'granted';
    if (result === 'denied') return 'denied';
    return 'skipped';
  } catch {
    return 'unavailable';
  }
}

/**
 * Helper to detect if the app is running inside the native Android wrapper.
 */
export function isNativeAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.() && cap?.getPlatform?.() === 'android');
}

export function getSettingsGuidanceText(feature: 'camera' | 'microphone' | 'notifications'): string {
  const label =
    feature === 'camera'
      ? 'Camera'
      : feature === 'microphone'
      ? 'Microphone'
      : 'Notifications';
  if (isNativeAndroid()) {
    return `Open your device Settings → Apps → Movixa → Permissions → ${label}, then set it to Allow.`;
  }
  return `Open your browser's Site settings for Movixa and allow ${label}, then try again.`;
}
