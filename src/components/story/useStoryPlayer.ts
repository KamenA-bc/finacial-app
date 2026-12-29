'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

const DEFAULT_SLIDE_DURATION_MS = 6000;

export interface UseStoryPlayerOptions {
  count: number;
  durationsMs: readonly number[];
  autoAdvance: readonly boolean[];
  initialIndex?: number;
  onIndexChange?: (index: number) => void;
  onFinish?: () => void;
}

export interface StoryPlayerState {
  index: number;
  progress: number;
  isPaused: boolean;
  next: () => void;
  prev: () => void;
  goTo: (targetIndex: number) => void;
  pause: () => void;
  resume: () => void;
}

function clampIndex(value: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(Math.max(0, Math.trunc(value)), count - 1);
}

function subscribeVisibility(callback: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  document.addEventListener('visibilitychange', callback);
  return () => {
    document.removeEventListener('visibilitychange', callback);
  };
}

function getDocumentHiddenSnapshot(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

function getDocumentHiddenServerSnapshot(): boolean {
  return false;
}

export function useStoryPlayer({
  count,
  durationsMs,
  autoAdvance,
  initialIndex = 0,
  onIndexChange,
  onFinish,
}: UseStoryPlayerOptions): StoryPlayerState {
  const [rawIndex, setRawIndex] = useState<number>(() => clampIndex(initialIndex, count));
  const [progress, setProgress] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [restartNonce, setRestartNonce] = useState<number>(0);

  const index = clampIndex(rawIndex, count);

  const isDocumentHidden = useSyncExternalStore(
    subscribeVisibility,
    getDocumentHiddenSnapshot,
    getDocumentHiddenServerSnapshot
  );

  const indexRef = useRef<number>(index);
  const countRef = useRef<number>(count);
  const elapsedMsRef = useRef<number>(0);
  const slideVersionRef = useRef<number>(0);
  const onIndexChangeRef = useRef<((nextIndex: number) => void) | undefined>(onIndexChange);
  const onFinishRef = useRef<(() => void) | undefined>(onFinish);

  useEffect(() => {
    indexRef.current = index;
    countRef.current = count;
    onIndexChangeRef.current = onIndexChange;
    onFinishRef.current = onFinish;
  }, [index, count, onIndexChange, onFinish]);

  const currentDurationMs = durationsMs[index] ?? DEFAULT_SLIDE_DURATION_MS;
  const currentAutoAdvance = autoAdvance[index] ?? true;

  const transitionToIndex = useCallback((target: number) => {
    const total = countRef.current;
    if (total <= 0) return;

    const clamped = clampIndex(target, total);
    const previous = indexRef.current;

    elapsedMsRef.current = 0;
    slideVersionRef.current += 1;
    indexRef.current = clamped;

    setProgress(0);
    setRawIndex(clamped);
    setRestartNonce((n) => n + 1);

    if (clamped !== previous) {
      onIndexChangeRef.current?.(clamped);
    }
  }, []);

  const next = useCallback(() => {
    const total = countRef.current;
    if (total <= 0) return;

    const current = indexRef.current;
    if (current >= total - 1) {
      onFinishRef.current?.();
      return;
    }

    transitionToIndex(current + 1);
  }, [transitionToIndex]);

  const prev = useCallback(() => {
    const total = countRef.current;
    if (total <= 0) return;

    const current = indexRef.current;
    if (current <= 0) {
      transitionToIndex(0);
      return;
    }

    transitionToIndex(current - 1);
  }, [transitionToIndex]);

  const goTo = useCallback(
    (targetIndex: number) => {
      transitionToIndex(targetIndex);
    },
    [transitionToIndex]
  );

  const pause = useCallback(() => {
    setIsPaused(true);
  }, []);

  const resume = useCallback(() => {
    setIsPaused(false);
  }, []);

  useEffect(() => {
    if (
      count <= 0 ||
      isPaused ||
      isDocumentHidden ||
      !currentAutoAdvance ||
      currentDurationMs <= 0
    ) {
      return;
    }

    if (elapsedMsRef.current >= currentDurationMs) {
      return;
    }

    let rafId = 0;
    let cancelled = false;
    let lastTime = performance.now();
    const runVersion = slideVersionRef.current;

    const tick = () => {
      if (cancelled) return;

      const now = performance.now();
      const delta = Math.max(0, now - lastTime);
      lastTime = now;

      elapsedMsRef.current += delta;

      if (elapsedMsRef.current >= currentDurationMs) {
        elapsedMsRef.current = currentDurationMs;
        const current = indexRef.current;
        const total = countRef.current;

        if (current >= total - 1) {
          setProgress(1);
          onFinishRef.current?.();
        } else {
          transitionToIndex(current + 1);
        }
        return;
      }

      setProgress(Math.min(1, elapsedMsRef.current / currentDurationMs));
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);

      if (
        slideVersionRef.current === runVersion &&
        elapsedMsRef.current < currentDurationMs
      ) {
        const now = performance.now();
        const delta = Math.max(0, now - lastTime);
        elapsedMsRef.current = Math.min(currentDurationMs, elapsedMsRef.current + delta);
      }
    };
  }, [
    count,
    index,
    restartNonce,
    isPaused,
    isDocumentHidden,
    currentAutoAdvance,
    currentDurationMs,
    transitionToIndex,
  ]);

  return {
    index,
    progress,
    isPaused,
    next,
    prev,
    goTo,
    pause,
    resume,
  };
}
