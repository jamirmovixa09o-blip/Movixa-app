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
const GUARD_STATE_KEY = '__movixa_back_guard__';
const NAV_KEY_FIELD = '__movixa_nav_key__';
const NAV_DEPTH_FIELD = '__movixa_nav_depth__';
let currentHistoryDepth = 0;

function hasHistoryApi(): boolean {
  return typeof window !== 'undefined' && typeof window.history?.pushState === 'function';
}

/**
 * Ensures the WebView / browser history has at least one Movixa guard entry
 * so edge-swipe back stays inside the app until the Home exit condition is met.
 */
export function ensureHistoryGuard(): void {
  if (!hasHistoryApi()) return;
  try {
    const state = window.history.state as Record<string, unknown> | null;
    if (!state || !state[GUARD_STATE_KEY]) {
      currentHistoryDepth = Math.max(currentHistoryDepth, 1);
      window.history.pushState(
        {
          [GUARD_STATE_KEY]: true,
          [NAV_KEY_FIELD]: 'guard',
          [NAV_DEPTH_FIELD]: currentHistoryDepth,
        },
        ''
      );
    }
  } catch {
    // Ignore history restrictions in sandboxed iframes
  }
}

/**
 * Pushes a real browser / WebView history entry whenever the user navigates
 * to a new tab, opens a modal/drawer, views a Story/Post/Reel, or enters a sub-page.
 */
export function pushNavHistory(key: string): void {
  if (!hasHistoryApi()) return;
  try {
    const state = window.history.state as Record<string, unknown> | null;
    if (state && state[NAV_KEY_FIELD] === key) {
      return;
    }
    currentHistoryDepth += 1;
    window.history.pushState(
      {
        [GUARD_STATE_KEY]: true,
        [NAV_KEY_FIELD]: key,
        [NAV_DEPTH_FIELD]: currentHistoryDepth,
      },
      ''
    );
  } catch {
    // Ignore history restrictions in sandboxed iframes
  }
}

export function getBackStackDepth(): number {
  return backStack.length;
}

/**
 * Registers a back-button handler while `isActive` is true and pushes a
 * matching entry onto browser/WebView history so edge-swipes close it cleanly.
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
    pushNavHistory(`overlay:${priority}:${entry.id}`);

    return () => {
      const idx = backStack.findIndex((e) => e.id === entry.id);
      if (idx !== -1) {
        backStack.splice(idx, 1);
      }
    };
  }, [isActive, priority]);
}

/**
 * Executes the highest-priority / most-recent active back handler (Step A).
 * Returns true if a modal, drawer, viewer, picker, or sub-screen handled it.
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

/**
 * Exits the native Android app ONLY when already on the Home tab with no open
 * overlays/modals and an empty navigation stack.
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
 * Wires both Capacitor Android `backButton` events and browser/WebView
 * `popstate` events to the unified navigation stack:
 * - Step A: Close topmost open overlay/modal/drawer/viewer/sub-page first.
 * - Step B: Pop previous tab from `navStack` (or go to Home tab if empty).
 * - Step C: Only allow exit when already on Home with no open overlays.
 *
 * `onFallbackBack` should return `true` if it handled navigation (stay in app),
 * or `false` if the app is ready to exit.
 */
export function registerBackNavigation(onFallbackBack: () => boolean | void): () => void {
  let active = true;
  let removeCapListener: (() => void) | null = null;
  const isNative = Capacitor.isNativePlatform();

  const handleBack = (): boolean => {
    if (!active) return true;
    const consumedByOverlay = dispatchBackAction();
    if (consumedByOverlay) {
      return true;
    }
    const handledByFallback = onFallbackBack();
    return handledByFallback !== false;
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

  const handlePopState = () => {
    if (!active) return;
    const stayedInApp = handleBack();
    if (stayedInApp) {
      // Keep the history guard alive so the next edge-swipe back stays intercepted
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
