import { useEffect, useRef } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

interface BackHandlerEntry {
  id: number;
  priority: number;
  handler: () => boolean | void;
}

const backStack: BackHandlerEntry[] = [];
let nextHandlerId = 1;

/**
 * Registers a back-button handler while `isActive` is true.
 * Higher `priority` entries run first; within the same priority, the most
 * recently registered (LIFO) entry runs first.
 */
export function useBackHandler(
  isActive: boolean,
  onBack: () => boolean | void,
  priority = 20
): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!isActive) return;

    const entry: BackHandlerEntry = {
      id: nextHandlerId++,
      priority,
      handler: () => onBackRef.current(),
    };
    backStack.push(entry);

    return () => {
      const idx = backStack.findIndex((e) => e.id === entry.id);
      if (idx !== -1) {
        backStack.splice(idx, 1);
      }
    };
  }, [isActive, priority]);
}

/**
 * Executes the highest-priority / most-recent active back handler.
 * Returns true if a modal, drawer, picker, or sub-screen handled the press.
 */
export function dispatchBackAction(): boolean {
  if (backStack.length === 0) return false;

  const sorted = [...backStack].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.id - a.id;
  });

  for (const entry of sorted) {
    const result = entry.handler();
    if (result !== false) {
      return true;
    }
  }
  return false;
}

const GUARD_STATE_KEY = '__movixa_back_guard__';

function ensureHistoryGuard(): void {
  if (typeof window === 'undefined' || !window.history?.pushState) return;
  try {
    if (!window.history.state || !window.history.state[GUARD_STATE_KEY]) {
      window.history.pushState({ [GUARD_STATE_KEY]: true }, '');
    }
  } catch {
    // Ignore history restrictions in sandboxed iframes
  }
}

/**
 * Exits the native Android app only when already on the Home tab with an empty
 * back stack and after explicit user double-back confirmation.
 */
export function exitAndroidApp(): void {
  try {
    if (Capacitor.isNativePlatform()) {
      CapApp.exitApp();
    }
  } catch {
    // Safe no-op on web
  }
}

/**
 * Wires both Capacitor Android `backButton` events and browser `popstate`
 * events to our LIFO back stack so edge-swipe / hardware back steps back
 * cleanly: modal/picker -> sub-screen/chat -> parent tab -> Home -> exit.
 */
export function registerBackNavigation(onFallbackBack: () => void): () => void {
  let active = true;
  let removeCapListener: (() => void) | null = null;
  const isNative = Capacitor.isNativePlatform();

  const handleBack = () => {
    if (!active) return;
    const consumed = dispatchBackAction();
    if (!consumed) {
      onFallbackBack();
    }
  };

  if (isNative) {
    CapApp.addListener('backButton', () => {
      handleBack();
    })
      .then((listener) => {
        if (active) {
          removeCapListener = () => {
            listener.remove().catch(() => {});
          };
        } else {
          listener.remove().catch(() => {});
        }
      })
      .catch(() => {
        // Ignore if running in environment without native bridge
      });
  }

  // Also support browser/WebView back button via a single sentinel history state
  const handlePopState = () => {
    if (!active) return;
    handleBack();
    // Keep the guard state alive so subsequent edge-swipes stay intercepted
    if (isNative || backStack.length > 0) {
      ensureHistoryGuard();
    }
  };

  ensureHistoryGuard();
  window.addEventListener('popstate', handlePopState);

  return () => {
    active = false;
    window.removeEventListener('popstate', handlePopState);
    if (removeCapListener) {
      removeCapListener();
      removeCapListener = null;
    }
  };
}
