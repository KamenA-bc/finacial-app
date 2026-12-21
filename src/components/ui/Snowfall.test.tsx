import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { Snowfall, isChristmasSeason, getFlakeCount } from './Snowfall';

describe('isChristmasSeason', () => {
  it('returns false outside Dec 1 – Jan 7', () => {
    expect(isChristmasSeason(new Date(2026, 10, 30))).toBe(false); // Nov 30
    expect(isChristmasSeason(new Date(2026, 0, 8))).toBe(false);   // Jan 8
    expect(isChristmasSeason(new Date(2026, 6, 15))).toBe(false);  // Jul 15
  });

  it('returns true throughout Dec 1 – Jan 7', () => {
    expect(isChristmasSeason(new Date(2026, 11, 1))).toBe(true);  // Dec 1
    expect(isChristmasSeason(new Date(2026, 11, 21))).toBe(true); // Dec 21
    expect(isChristmasSeason(new Date(2026, 11, 25))).toBe(true); // Dec 25
    expect(isChristmasSeason(new Date(2026, 11, 31))).toBe(true); // Dec 31
    expect(isChristmasSeason(new Date(2027, 0, 1))).toBe(true);   // Jan 1
    expect(isChristmasSeason(new Date(2027, 0, 7))).toBe(true);   // Jan 7
  });
});

describe('getFlakeCount', () => {
  it('scales flake count conservatively for mobile and desktop viewports', () => {
    expect(getFlakeCount(0)).toBe(0);
    expect(getFlakeCount(390)).toBe(32);
    expect(getFlakeCount(600)).toBe(44);
    expect(getFlakeCount(1024)).toBe(56);
    expect(getFlakeCount(1440)).toBe(68);
  });
});

describe('Snowfall', () => {
  const originalMatchMedia = window.matchMedia;
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  const originalRaf = window.requestAnimationFrame;
  const originalCaf = window.cancelAnimationFrame;

  let mockCtx: {
    setTransform: ReturnType<typeof vi.fn>;
    clearRect: ReturnType<typeof vi.fn>;
    beginPath: ReturnType<typeof vi.fn>;
    arc: ReturnType<typeof vi.fn>;
    fill: ReturnType<typeof vi.fn>;
    fillStyle: string;
  };
  let rafMock: ReturnType<typeof vi.fn>;
  let cafMock: ReturnType<typeof vi.fn>;
  let mediaChangeHandler: ((e: { matches: boolean }) => void) | null;
  let hiddenValue: boolean;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 21, 12, 0, 0));

    mediaChangeHandler = null;
    hiddenValue = false;
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => hiddenValue,
    });

    mockCtx = {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      fillStyle: '',
    };

    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(mockCtx);
    rafMock = vi.fn().mockReturnValue(42);
    cafMock = vi.fn();
    window.requestAnimationFrame = rafMock as unknown as typeof window.requestAnimationFrame;
    window.cancelAnimationFrame = cafMock as unknown as typeof window.cancelAnimationFrame;

    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: false,
      media: '(prefers-reduced-motion: reduce)',
      addEventListener: vi.fn((_event: string, cb: (e: { matches: boolean }) => void) => {
        mediaChangeHandler = cb;
      }),
      removeEventListener: vi.fn(),
    }));
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    window.matchMedia = originalMatchMedia;
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    window.requestAnimationFrame = originalRaf;
    window.cancelAnimationFrame = originalCaf;
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    });
  });

  it('renders a non-interactive canvas after idle defer and cleans up on unmount', () => {
    const { container, unmount } = render(<Snowfall />);
    expect(container.querySelector('canvas')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(250);
    });

    const canvas = container.querySelector('canvas');
    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute('aria-hidden')).toBe('true');
    expect(canvas?.className).toContain('pointer-events-none');
    expect(canvas?.className).toContain('fixed');
    expect(canvas?.className).toContain('z-[5]');
    expect(rafMock).toHaveBeenCalledTimes(1);

    unmount();
    expect(cafMock).toHaveBeenCalledWith(42);
  });

  it('pauses on visibilitychange hidden and resumes when visible again', () => {
    render(<Snowfall />);
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(rafMock).toHaveBeenCalledTimes(1);

    hiddenValue = true;
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(cafMock).toHaveBeenCalledWith(42);

    hiddenValue = false;
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(rafMock).toHaveBeenCalledTimes(2);
  });

  it('renders nothing when prefers-reduced-motion is enabled', () => {
    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    const { container } = render(<Snowfall />);
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(container.querySelector('canvas')).toBeNull();
    expect(rafMock).not.toHaveBeenCalled();
  });

  it('disables canvas when prefers-reduced-motion toggles on dynamically', () => {
    const motionState = { matches: false };
    window.matchMedia = vi.fn().mockImplementation(() => ({
      get matches() {
        return motionState.matches;
      },
      media: '(prefers-reduced-motion: reduce)',
      addEventListener: vi.fn((_event: string, cb: (e: { matches: boolean }) => void) => {
        mediaChangeHandler = cb;
      }),
      removeEventListener: vi.fn(),
    }));

    const { container } = render(<Snowfall />);
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(container.querySelector('canvas')).not.toBeNull();

    motionState.matches = true;
    act(() => {
      mediaChangeHandler?.({ matches: true });
    });
    expect(container.querySelector('canvas')).toBeNull();
  });

  it('handles null 2d canvas context gracefully', () => {
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(null);
    const { container } = render(<Snowfall />);
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(container.querySelector('canvas')).not.toBeNull();
    expect(rafMock).not.toHaveBeenCalled();
  });

  it('renders nothing outside Christmas season', () => {
    vi.setSystemTime(new Date(2026, 6, 15, 12, 0, 0));

    const { container } = render(<Snowfall />);
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(container.querySelector('canvas')).toBeNull();
    expect(rafMock).not.toHaveBeenCalled();
  });
});
