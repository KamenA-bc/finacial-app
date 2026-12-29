'use client';

import { useSyncExternalStore } from 'react';
import { logError } from '@/lib/errorLogger';

export type InstallPlatform = 'ios' | 'android' | 'desktop' | 'unknown';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export interface InstallPromptSnapshot {
  readonly isStandalone: boolean;
  readonly platform: InstallPlatform;
  readonly isIosSafari: boolean;
  readonly isInAppBrowser: boolean;
  readonly canPromptInstall: boolean;
  readonly isDismissed: boolean;
}

export interface UseInstallPromptResult extends InstallPromptSnapshot {
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  dismiss: () => void;
}

const DISMISS_KEY = 'pwa-install-dismissed';
const IN_APP_BROWSER_RE = /Viber|Instagram|FBAN|FBAV|TikTok|BytedanceWebview|Line\//i;
const IOS_ALT_BROWSER_RE = /CriOS|FxiOS|EdgiOS|OPiOS/i;
const IOS_DEVICE_RE = /iPhone|iPad|iPod/i;
const ANDROID_DEVICE_RE = /Android/i;
const MAC_DEVICE_RE = /Macintosh/i;

const SERVER_SNAPSHOT: InstallPromptSnapshot = {
  isStandalone: false,
  platform: 'unknown',
  isIosSafari: false,
  isInAppBrowser: false,
  canPromptInstall: false,
  isDismissed: true,
};

interface StoreState {
  initialized: boolean;
  deferredPrompt: BeforeInstallPromptEvent | null;
  appInstalled: boolean;
  isDismissed: boolean;
  mediaQuery: MediaQueryList | null;
  snapshot: InstallPromptSnapshot;
  listeners: Set<() => void>;
}

const store: StoreState = {
  initialized: false,
  deferredPrompt: null,
  appInstalled: false,
  isDismissed: false,
  mediaQuery: null,
  snapshot: SERVER_SNAPSHOT,
  listeners: new Set(),
};

function readDismissedFlag(): boolean {
  try {
    return window.localStorage.getItem(DISMISS_KEY) === '1';
  } catch (err) {
    logError('pwa_install_storage', err, { operation: 'read' }, 'warning');
    return false;
  }
}

function writeDismissedFlag(): void {
  try {
    window.localStorage.setItem(DISMISS_KEY, '1');
  } catch (err) {
    logError('pwa_install_storage', err, { operation: 'write' }, 'warning');
  }
}

function detectEnvironment(): {
  isStandalone: boolean;
  platform: InstallPlatform;
  isIosSafari: boolean;
  isInAppBrowser: boolean;
} {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  const legacyStandalone =
    typeof navigator !== 'undefined' &&
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;

  const isInAppBrowser = IN_APP_BROWSER_RE.test(ua);

  let platform: InstallPlatform = 'unknown';
  if (IOS_DEVICE_RE.test(ua) || (MAC_DEVICE_RE.test(ua) && maxTouchPoints > 1)) {
    platform = 'ios';
  } else if (ANDROID_DEVICE_RE.test(ua)) {
    platform = 'android';
  } else if (ua.length > 0) {
    platform = 'desktop';
  }

  const isIosSafari =
    platform === 'ios' && !isInAppBrowser && !IOS_ALT_BROWSER_RE.test(ua);

  return {
    isStandalone: store.appInstalled || mediaStandalone || legacyStandalone,
    platform,
    isIosSafari,
    isInAppBrowser,
  };
}

function rebuildSnapshot(): boolean {
  const env = detectEnvironment();
  const next: InstallPromptSnapshot = {
    isStandalone: env.isStandalone,
    platform: env.platform,
    isIosSafari: env.isIosSafari,
    isInAppBrowser: env.isInAppBrowser,
    canPromptInstall: store.deferredPrompt !== null && !env.isStandalone,
    isDismissed: store.isDismissed,
  };

  const prev = store.snapshot;
  if (
    prev.isStandalone === next.isStandalone &&
    prev.platform === next.platform &&
    prev.isIosSafari === next.isIosSafari &&
    prev.isInAppBrowser === next.isInAppBrowser &&
    prev.canPromptInstall === next.canPromptInstall &&
    prev.isDismissed === next.isDismissed
  ) {
    return false;
  }

  store.snapshot = next;
  return true;
}

function notify(): void {
  store.listeners.forEach((listener) => listener());
}

const handleBeforeInstallPrompt = (event: Event): void => {
  event.preventDefault();
  store.deferredPrompt = event as BeforeInstallPromptEvent;
  if (rebuildSnapshot()) {
    notify();
  }
};

const handleAppInstalled = (): void => {
  store.appInstalled = true;
  store.deferredPrompt = null;
  if (rebuildSnapshot()) {
    notify();
  }
};

const handleMediaChange = (): void => {
  if (rebuildSnapshot()) {
    notify();
  }
};

const handleStorageChange = (event: StorageEvent): void => {
  if (event.key !== null && event.key !== DISMISS_KEY) {
    return;
  }
  store.isDismissed = readDismissedFlag();
  if (rebuildSnapshot()) {
    notify();
  }
};

function ensureInitialized(): void {
  if (store.initialized || typeof window === 'undefined') {
    return;
  }
  store.initialized = true;
  store.isDismissed = readDismissedFlag();

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);
  window.addEventListener('storage', handleStorageChange);

  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(display-mode: standalone)');
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleMediaChange);
    }
    store.mediaQuery = mq;
  }

  rebuildSnapshot();
}

function subscribe(listener: () => void): () => void {
  ensureInitialized();
  store.listeners.add(listener);
  return () => {
    store.listeners.delete(listener);
  };
}

function getSnapshot(): InstallPromptSnapshot {
  ensureInitialized();
  return store.snapshot;
}

function getServerSnapshot(): InstallPromptSnapshot {
  return SERVER_SNAPSHOT;
}

export async function promptInstallAction(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  ensureInitialized();
  const deferred = store.deferredPrompt;
  if (!deferred) {
    return 'unavailable';
  }

  // Clear before awaiting to prevent duplicate concurrent prompt() invocations.
  store.deferredPrompt = null;

  try {
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    if (outcome === 'accepted') {
      store.appInstalled = true;
    }
    if (rebuildSnapshot()) {
      notify();
    }
    return outcome;
  } catch (err) {
    logError('pwa_install_prompt', err, { stage: 'prompt' }, 'warning');
    if (rebuildSnapshot()) {
      notify();
    }
    return 'unavailable';
  }
}

export function dismissInstallPrompt(): void {
  ensureInitialized();
  store.isDismissed = true;
  writeDismissedFlag();
  if (rebuildSnapshot()) {
    notify();
  }
}

/**
 * Module-level singleton hook exposing PWA install eligibility and actions.
 * Uses useSyncExternalStore with cached snapshots to stay clean under React 19.
 */
export function useInstallPrompt(): UseInstallPromptResult {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return {
    ...snapshot,
    promptInstall: promptInstallAction,
    dismiss: dismissInstallPrompt,
  };
}

/**
 * @internal Resets module singleton listeners and cached state for deterministic unit tests.
 */
export function resetInstallPromptStoreForTests(): void {
  if (typeof window !== 'undefined' && store.initialized) {
    window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.removeEventListener('appinstalled', handleAppInstalled);
    window.removeEventListener('storage', handleStorageChange);
  }
  if (store.mediaQuery && typeof store.mediaQuery.removeEventListener === 'function') {
    store.mediaQuery.removeEventListener('change', handleMediaChange);
  }
  store.initialized = false;
  store.deferredPrompt = null;
  store.appInstalled = false;
  store.isDismissed = false;
  store.mediaQuery = null;
  store.snapshot = SERVER_SNAPSHOT;
  store.listeners.clear();
}

// Initialize immediately on client import so beforeinstallprompt is captured during skeleton phase.
if (typeof window !== 'undefined') {
  ensureInitialized();
}
