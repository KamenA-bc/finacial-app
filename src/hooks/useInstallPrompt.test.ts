import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { logError } from '@/lib/errorLogger';
import {
  useInstallPrompt,
  resetInstallPromptStoreForTests,
  type BeforeInstallPromptEvent,
} from './useInstallPrompt';

vi.mock('@/lib/errorLogger', () => ({
  logError: vi.fn(),
}));

const ORIGINAL_UA = navigator.userAgent;
const ORIGINAL_TOUCH = navigator.maxTouchPoints;
const ORIGINAL_MATCH_MEDIA = window.matchMedia;

function setUserAgent(ua: string, maxTouchPoints = 0): void {
  Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true });
  Object.defineProperty(navigator, 'maxTouchPoints', { value: maxTouchPoints, configurable: true });
}

function setStandaloneNavigator(value: boolean | undefined): void {
  Object.defineProperty(navigator, 'standalone', { value, configurable: true });
}

function createMockMatchMedia(initialMatches = false) {
  let matches = initialMatches;
  const listeners = new Set<() => void>();

  const mock = vi.fn().mockImplementation((query: string) => ({
    get matches() {
      return query === '(display-mode: standalone)' ? matches : false;
    },
    media: query,
    onchange: null,
    addEventListener: vi.fn((_event: string, cb: () => void) => listeners.add(cb)),
    removeEventListener: vi.fn((_event: string, cb: () => void) => listeners.delete(cb)),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));

  Object.defineProperty(window, 'matchMedia', { value: mock, configurable: true });

  return {
    setMatches(next: boolean) {
      matches = next;
      listeners.forEach((cb) => cb());
    },
  };
}

function createBeforeInstallPromptEvent(outcome: 'accepted' | 'dismissed'): BeforeInstallPromptEvent {
  const ev = new Event('beforeinstallprompt', { cancelable: true }) as BeforeInstallPromptEvent;
  Object.defineProperties(ev, {
    platforms: { value: ['web'] },
    userChoice: { value: Promise.resolve({ outcome, platform: 'web' }) },
    prompt: { value: vi.fn().mockResolvedValue(undefined) },
  });
  return ev;
}

describe('useInstallPrompt', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    setStandaloneNavigator(undefined);
    setUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0.0.0 Mobile Safari/537.36');
    createMockMatchMedia(false);
    resetInstallPromptStoreForTests();
  });

  afterEach(() => {
    resetInstallPromptStoreForTests();
    Object.defineProperty(navigator, 'userAgent', { value: ORIGINAL_UA, configurable: true });
    Object.defineProperty(navigator, 'maxTouchPoints', { value: ORIGINAL_TOUCH, configurable: true });
    Object.defineProperty(window, 'matchMedia', { value: ORIGINAL_MATCH_MEDIA, configurable: true });
    setStandaloneNavigator(undefined);
    vi.restoreAllMocks();
  });

  it('returns static safe SSR snapshot during server rendering', () => {
    let captured: ReturnType<typeof useInstallPrompt> | null = null;
    function Probe(): React.ReactElement | null {
      captured = useInstallPrompt();
      return null;
    }
    renderToString(React.createElement(Probe));
    expect(captured).toMatchObject({
      isStandalone: false,
      platform: 'unknown',
      isIosSafari: false,
      isInAppBrowser: false,
      canPromptInstall: false,
      isDismissed: true,
    });
  });

  it('captures pre-mount beforeinstallprompt event and handles accept outcome', async () => {
    // Initialize listeners before rendering the hook
    const { unmount } = renderHook(() => useInstallPrompt());
    unmount();

    const promptEvent = createBeforeInstallPromptEvent('accepted');
    act(() => {
      window.dispatchEvent(promptEvent);
    });
    expect(promptEvent.defaultPrevented).toBe(true);

    const mounted = renderHook(() => useInstallPrompt());
    expect(mounted.result.current.canPromptInstall).toBe(true);
    expect(mounted.result.current.platform).toBe('android');

    let outcome: string = '';
    await act(async () => {
      outcome = await mounted.result.current.promptInstall();
    });

    expect(outcome).toBe('accepted');
    expect(promptEvent.prompt).toHaveBeenCalledTimes(1);
    expect(mounted.result.current.canPromptInstall).toBe(false);
    expect(mounted.result.current.isStandalone).toBe(true);
  });

  it('clears deferred prompt when user dismisses native install dialog', async () => {
    const { result } = renderHook(() => useInstallPrompt());
    const promptEvent = createBeforeInstallPromptEvent('dismissed');

    act(() => {
      window.dispatchEvent(promptEvent);
    });
    expect(result.current.canPromptInstall).toBe(true);

    let outcome: string = '';
    await act(async () => {
      outcome = await result.current.promptInstall();
    });

    expect(outcome).toBe('dismissed');
    expect(result.current.canPromptInstall).toBe(false);
    expect(result.current.isStandalone).toBe(false);
  });

  it('marks app standalone permanently on appinstalled event', () => {
    const { result } = renderHook(() => useInstallPrompt());
    act(() => {
      window.dispatchEvent(createBeforeInstallPromptEvent('dismissed'));
    });
    expect(result.current.canPromptInstall).toBe(true);

    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });

    expect(result.current.isStandalone).toBe(true);
    expect(result.current.canPromptInstall).toBe(false);
  });

  it('detects standalone changes via matchMedia change event and tolerates missing matchMedia', () => {
    const mq = createMockMatchMedia(false);
    const { result, unmount } = renderHook(() => useInstallPrompt());
    expect(result.current.isStandalone).toBe(false);

    act(() => {
      mq.setMatches(true);
    });
    expect(result.current.isStandalone).toBe(true);
    unmount();

    resetInstallPromptStoreForTests();
    Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true });
    setStandaloneNavigator(true);
    const fallbackHook = renderHook(() => useInstallPrompt());
    expect(fallbackHook.result.current.isStandalone).toBe(true);
  });

  it('detects iOS Safari, iPadOS 13+, and non-Safari iOS browsers', () => {
    setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1');
    const ios = renderHook(() => useInstallPrompt());
    expect(ios.result.current.platform).toBe('ios');
    expect(ios.result.current.isIosSafari).toBe(true);
    expect(ios.result.current.isInAppBrowser).toBe(false);
    ios.unmount();

    resetInstallPromptStoreForTests();
    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', 5);
    const ipad = renderHook(() => useInstallPrompt());
    expect(ipad.result.current.platform).toBe('ios');
    expect(ipad.result.current.isIosSafari).toBe(true);
    ipad.unmount();

    resetInstallPromptStoreForTests();
    setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1');
    const crios = renderHook(() => useInstallPrompt());
    expect(crios.result.current.platform).toBe('ios');
    expect(crios.result.current.isIosSafari).toBe(false);
  });

  it('detects Bulgarian in-app WebViews (Viber, Instagram, Facebook, TikTok)', () => {
    for (const ua of [
      'Mozilla/5.0 (Linux; Android 14) Viber/23.0',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Instagram 350.0.0',
      'Mozilla/5.0 (Android 14) FBAN/FBIOS;FBAV/450.0',
      'Mozilla/5.0 (Linux; Android 14) TikTok/35.0 BytedanceWebview',
    ]) {
      resetInstallPromptStoreForTests();
      setUserAgent(ua);
      const { result, unmount } = renderHook(() => useInstallPrompt());
      expect(result.current.isInAppBrowser).toBe(true);
      expect(result.current.isIosSafari).toBe(false);
      unmount();
    }
  });

  it('updates same-tab listeners immediately on dismiss() and stores literal "1"', () => {
    const first = renderHook(() => useInstallPrompt());
    const second = renderHook(() => useInstallPrompt());
    expect(first.result.current.isDismissed).toBe(false);
    expect(second.result.current.isDismissed).toBe(false);

    act(() => {
      first.result.current.dismiss();
    });

    expect(first.result.current.isDismissed).toBe(true);
    expect(second.result.current.isDismissed).toBe(true);
    expect(window.localStorage.getItem('pwa-install-dismissed')).toBe('1');
  });

  it('catches localStorage errors cleanly and logs via logError without crashing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage read denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage write denied');
    });

    const { result } = renderHook(() => useInstallPrompt());
    expect(result.current.isDismissed).toBe(false);
    expect(logError).toHaveBeenCalledWith(
      'pwa_install_storage',
      expect.any(Error),
      { operation: 'read' },
      'warning'
    );

    act(() => {
      result.current.dismiss();
    });
    expect(result.current.isDismissed).toBe(true);
    expect(logError).toHaveBeenCalledWith(
      'pwa_install_storage',
      expect.any(Error),
      { operation: 'write' },
      'warning'
    );
  });

  it('returns unavailable without prompt, logs prompt rejection, guards concurrent calls, and syncs storage events', async () => {
    const { result } = renderHook(() => useInstallPrompt());

    let missingOutcome = '';
    await act(async () => {
      missingOutcome = await result.current.promptInstall();
    });
    expect(missingOutcome).toBe('unavailable');

    const rejectingEvent = new Event('beforeinstallprompt', { cancelable: true }) as BeforeInstallPromptEvent;
    const promptSpy = vi.fn().mockRejectedValue(new Error('prompt blocked'));
    Object.defineProperties(rejectingEvent, {
      platforms: { value: ['web'] },
      userChoice: { value: Promise.resolve({ outcome: 'dismissed', platform: 'web' }) },
      prompt: { value: promptSpy },
    });

    act(() => {
      window.dispatchEvent(rejectingEvent);
    });

    await act(async () => {
      const [first, second] = await Promise.all([
        result.current.promptInstall(),
        result.current.promptInstall(),
      ]);
      expect(first).toBe('unavailable');
      expect(second).toBe('unavailable');
    });
    expect(promptSpy).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith(
      'pwa_install_prompt',
      expect.any(Error),
      { stage: 'prompt' },
      'warning'
    );

    // Cross-tab storage sync
    window.localStorage.setItem('pwa-install-dismissed', '1');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'pwa-install-dismissed', newValue: '1' }));
    });
    expect(result.current.isDismissed).toBe(true);
  });
});
