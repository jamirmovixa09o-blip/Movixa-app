export type AudioChannel =
  | 'none'
  | 'feed'
  | 'reels'
  | 'story'
  | 'music_preview';

export interface AudioFocusState {
  activeChannel: AudioChannel;
  activePlayerId: string | null;
}

type StopCallback = () => void;
type FocusListener = (state: AudioFocusState) => void;

interface RegisteredPlayer {
  channel: AudioChannel;
  playerId: string;
  stop: StopCallback;
}

class AudioFocusManager {
  private players = new Map<string, RegisteredPlayer>();
  private listeners = new Set<FocusListener>();
  private state: AudioFocusState = {
    activeChannel: 'none',
    activePlayerId: null,
  };
  private lifecycleBound = false;

  constructor() {
    this.bindLifecycleListeners();
  }

  private bindLifecycleListeners() {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        this.stopAll();
      }
    };

    const handlePageHide = () => {
      this.stopAll();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('blur', () => {
      // Do not interrupt on desktop focus glitches unless document is actually hidden
      if (document.visibilityState === 'hidden') {
        this.stopAll();
      }
    });
  }

  private emit() {
    const snapshot: AudioFocusState = { ...this.state };
    this.listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch {
        // ignore subscriber errors
      }
    });
  }

  public getState(): AudioFocusState {
    return { ...this.state };
  }

  public subscribe(listener: FocusListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Register a player so global stops (tab switch, modal open, backgrounding)
   * can cleanly pause/unload it even if it doesn't currently hold focus.
   */
  public register(
    channel: AudioChannel,
    playerId: string,
    stop: StopCallback
  ): () => void {
    this.players.set(playerId, { channel, playerId, stop });
    return () => {
      this.players.delete(playerId);
      if (this.state.activePlayerId === playerId) {
        this.state = { activeChannel: 'none', activePlayerId: null };
        this.emit();
      }
    };
  }

  /**
   * Request exclusive audio focus for (channel, playerId).
   * Immediately stops ALL other registered players and stray unmuted DOM media.
   */
  public requestFocus(
    channel: AudioChannel,
    playerId: string,
    stop: StopCallback
  ): void {
    this.players.set(playerId, { channel, playerId, stop });

    // Stop every other registered player synchronously
    this.players.forEach((entry, id) => {
      if (id !== playerId) {
        try {
          entry.stop();
        } catch {
          // ignore cleanup failures
        }
      }
    });

    // Safety net: pause any stray unmuted DOM <audio> elements
    this.pauseStrayDomMedia(playerId);

    if (
      this.state.activeChannel !== channel ||
      this.state.activePlayerId !== playerId
    ) {
      this.state = { activeChannel: channel, activePlayerId: playerId };
      this.emit();
    }
  }

  /**
   * Release focus if this player currently holds it.
   */
  public releaseFocus(playerId: string): void {
    if (this.state.activePlayerId === playerId) {
      this.state = { activeChannel: 'none', activePlayerId: null };
      this.emit();
    }
  }

  /**
   * Stop all players belonging to a specific channel.
   */
  public stopChannel(channel: AudioChannel): void {
    this.players.forEach((entry) => {
      if (entry.channel === channel) {
        try {
          entry.stop();
        } catch {
          // ignore
        }
      }
    });

    if (this.state.activeChannel === channel) {
      this.state = { activeChannel: 'none', activePlayerId: null };
      this.emit();
    }
  }

  /**
   * Stop ALL registered audio/video players and silence stray DOM media.
   */
  public stopAll(): void {
    this.players.forEach((entry) => {
      try {
        entry.stop();
      } catch {
        // ignore
      }
    });

    this.pauseStrayDomMedia(null);

    if (
      this.state.activeChannel !== 'none' ||
      this.state.activePlayerId !== null
    ) {
      this.state = { activeChannel: 'none', activePlayerId: null };
      this.emit();
    }
  }

  public isFocused(channel: AudioChannel, playerId?: string): boolean {
    if (this.state.activeChannel !== channel) return false;
    if (playerId !== undefined && this.state.activePlayerId !== playerId) {
      return false;
    }
    return true;
  }

  private pauseStrayDomMedia(keepPlayerId: string | null) {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('audio, video').forEach((el) => {
      const mediaEl = el as HTMLMediaElement;
      const ownerId = mediaEl.dataset?.audioPlayerId || null;
      if (keepPlayerId && ownerId === keepPlayerId) return;
      if (!mediaEl.paused && !mediaEl.muted) {
        try {
          mediaEl.pause();
        } catch {
          // ignore
        }
      }
    });
  }
}

export const audioFocusManager = new AudioFocusManager();
