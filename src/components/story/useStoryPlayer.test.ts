import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useStoryPlayer } from './useStoryPlayer';

function setDocumentVisibilityState(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('useStoryPlayer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setDocumentVisibilityState('visible');
  });

  afterEach(() => {
    vi.useRealTimers();
    setDocumentVisibilityState('visible');
    vi.restoreAllMocks();
  });

  it('auto-advances slides using requestAnimationFrame elapsed time and reports progress', () => {
    const onIndexChange = vi.fn();
    const onFinish = vi.fn();

    const { result } = renderHook(() =>
      useStoryPlayer({
        count: 3,
        durationsMs: [1000, 2000, 1000],
        autoAdvance: [true, true, true],
        onIndexChange,
        onFinish,
      })
    );

    expect(result.current.index).toBe(0);
    expect(result.current.progress).toBe(0);
    expect(result.current.isPaused).toBe(false);

    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(result.current.index).toBe(0);
    expect(result.current.progress).toBeGreaterThan(0.4);
    expect(result.current.progress).toBeLessThan(0.6);

    act(() => {
      vi.advanceTimersByTime(600);
    });

    expect(result.current.index).toBe(1);
    expect(onIndexChange).toHaveBeenCalledWith(1);
    expect(onFinish).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(2100);
    });

    expect(result.current.index).toBe(2);
    expect(onIndexChange).toHaveBeenCalledWith(2);

    act(() => {
      vi.advanceTimersByTime(1100);
    });

    expect(result.current.index).toBe(2);
    expect(result.current.progress).toBe(1);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('preserves elapsed time across pause and resume without resetting progress', () => {
    const onIndexChange = vi.fn();

    const { result } = renderHook(() =>
      useStoryPlayer({
        count: 2,
        durationsMs: [1000, 1000],
        autoAdvance: [true, true],
        onIndexChange,
      })
    );

    act(() => {
      vi.advanceTimersByTime(400);
    });

    const progressBeforePause = result.current.progress;
    expect(progressBeforePause).toBeGreaterThan(0.35);
    expect(progressBeforePause).toBeLessThan(0.5);

    act(() => {
      result.current.pause();
    });

    expect(result.current.isPaused).toBe(true);

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(result.current.index).toBe(0);
    expect(result.current.progress).toBe(progressBeforePause);

    act(() => {
      result.current.resume();
    });

    expect(result.current.isPaused).toBe(false);

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(result.current.index).toBe(0);
    expect(result.current.progress).toBeGreaterThan(0.65);

    act(() => {
      vi.advanceTimersByTime(400);
    });

    expect(result.current.index).toBe(1);
    expect(onIndexChange).toHaveBeenCalledWith(1);
  });

  it('never auto-advances slides when autoAdvance is false', () => {
    const onIndexChange = vi.fn();
    const onFinish = vi.fn();

    const { result } = renderHook(() =>
      useStoryPlayer({
        count: 2,
        durationsMs: [1000, 1000],
        autoAdvance: [false, true],
        onIndexChange,
        onFinish,
      })
    );

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(result.current.index).toBe(0);
    expect(result.current.progress).toBe(0);
    expect(onIndexChange).not.toHaveBeenCalled();
    expect(onFinish).not.toHaveBeenCalled();

    act(() => {
      result.current.next();
    });

    expect(result.current.index).toBe(1);
    expect(onIndexChange).toHaveBeenCalledWith(1);

    act(() => {
      vi.advanceTimersByTime(1100);
    });

    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('handles next on last slide, prev on first slide, and goTo resets progress', () => {
    const onIndexChange = vi.fn();
    const onFinish = vi.fn();

    const { result } = renderHook(() =>
      useStoryPlayer({
        count: 3,
        durationsMs: [1000, 1000, 1000],
        autoAdvance: [true, true, true],
        initialIndex: 0,
        onIndexChange,
        onFinish,
      })
    );

    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.progress).toBeGreaterThan(0.5);

    // prev() on first slide restarts it without calling onIndexChange
    act(() => {
      result.current.prev();
    });
    expect(result.current.index).toBe(0);
    expect(result.current.progress).toBe(0);
    expect(onIndexChange).not.toHaveBeenCalled();

    // After restart, takes full duration again to advance
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.index).toBe(0);

    // goTo jumps and resets progress
    act(() => {
      result.current.goTo(2);
    });
    expect(result.current.index).toBe(2);
    expect(result.current.progress).toBe(0);
    expect(onIndexChange).toHaveBeenCalledWith(2);

    // next() on last slide calls onFinish
    act(() => {
      result.current.next();
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(result.current.index).toBe(2);

    // prev() from slide 2 goes to slide 1
    act(() => {
      result.current.prev();
    });
    expect(result.current.index).toBe(1);
    expect(onIndexChange).toHaveBeenCalledWith(1);
  });

  it('pauses auto-advance while document.visibilityState is hidden and resumes when visible', () => {
    const onIndexChange = vi.fn();

    const { result } = renderHook(() =>
      useStoryPlayer({
        count: 2,
        durationsMs: [1000, 1000],
        autoAdvance: [true, true],
        onIndexChange,
      })
    );

    act(() => {
      vi.advanceTimersByTime(400);
    });
    const progressBeforeHide = result.current.progress;
    expect(progressBeforeHide).toBeGreaterThan(0.35);

    act(() => {
      setDocumentVisibilityState('hidden');
    });

    act(() => {
      vi.advanceTimersByTime(4000);
    });

    expect(result.current.index).toBe(0);
    expect(result.current.progress).toBe(progressBeforeHide);
    expect(result.current.isPaused).toBe(false);

    act(() => {
      setDocumentVisibilityState('visible');
    });

    act(() => {
      vi.advanceTimersByTime(700);
    });

    expect(result.current.index).toBe(1);
    expect(onIndexChange).toHaveBeenCalledWith(1);
  });

  it('cleans up requestAnimationFrame loops on unmount and under React.StrictMode', () => {
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');

    const { unmount } = renderHook(
      () =>
        useStoryPlayer({
          count: 2,
          durationsMs: [2000, 2000],
          autoAdvance: [true, true],
        }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) =>
          React.createElement(React.StrictMode, null, children),
      }
    );

    act(() => {
      vi.advanceTimersByTime(100);
    });

    const rafCallsBeforeUnmount = rafSpy.mock.calls.length;
    expect(rafCallsBeforeUnmount).toBeGreaterThan(0);

    unmount();
    expect(cancelSpy).toHaveBeenCalled();

    const rafCallsAtUnmount = rafSpy.mock.calls.length;

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(rafSpy.mock.calls.length).toBe(rafCallsAtUnmount);
  });
});
