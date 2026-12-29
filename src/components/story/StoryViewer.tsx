'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Cancel01Icon, PauseIcon, PlayIcon } from '@hugeicons/core-free-icons';
import { AppIcon } from '@/components/ui/AppIcon';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { StoryProgress } from './StoryProgress';
import { useStoryPlayer } from './useStoryPlayer';
import styles from './story.module.css';

const DEFAULT_DURATION_MS = 6000;
const HOLD_THRESHOLD_MS = 200;
const SWIPE_CLOSE_THRESHOLD_PX = 80;
const TAP_MOVE_TOLERANCE_PX = 16;
const LEFT_TAP_ZONE_RATIO = 0.3;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const INTERACTIVE_SELECTOR =
  'button, a, input, select, textarea, [role="button"], [data-story-interactive]';

export interface StorySlideRenderContext {
  isActive: boolean;
  reducedMotion: boolean;
}

export interface StorySlide {
  id: string;
  durationMs?: number;
  autoAdvance?: boolean;
  className?: string;
  inkTone?: 'dark' | 'light';
  render: (ctx: StorySlideRenderContext) => React.ReactNode;
}

export interface StoryViewerProps {
  slides: readonly StorySlide[];
  onClose: () => void;
  initialIndex?: number;
  onIndexChange?: (index: number) => void;
  ariaLabel: string;
}

interface ActiveGesture {
  pointerId: number;
  startX: number;
  startY: number;
  startTime: number;
  didHoldPause: boolean;
  wasAlreadyPaused: boolean;
  didMovePastTap: boolean;
  holdTimerId: number | null;
}

type TransitionDirection = 'forward' | 'backward';

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', callback);
    return () => mediaQuery.removeEventListener('change', callback);
  }
  mediaQuery.addListener(callback);
  return () => mediaQuery.removeListener(callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return target.closest(INTERACTIVE_SELECTOR) !== null;
}

function formatSlideCounter(current: number, total: number): string {
  const paddedCurrent = String(current + 1).padStart(2, '0');
  const paddedTotal = String(total).padStart(2, '0');
  return `${paddedCurrent} / ${paddedTotal}`;
}

export function StoryViewer({
  slides,
  onClose,
  initialIndex = 0,
  onIndexChange,
  ariaLabel,
}: StoryViewerProps) {
  useBodyScrollLock(true);

  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  const durationsMs = useMemo(
    () => slides.map((slide) => slide.durationMs ?? DEFAULT_DURATION_MS),
    [slides]
  );

  const autoAdvanceFlags = useMemo(
    () => slides.map((slide) => slide.autoAdvance ?? true),
    [slides]
  );

  const { index, progress, isPaused, next, prev, pause, resume } = useStoryPlayer({
    count: slides.length,
    durationsMs,
    autoAdvance: autoAdvanceFlags,
    initialIndex,
    onIndexChange,
    onFinish: onClose,
  });

  const [transitionState, setTransitionState] = useState<{
    currentIdx: number;
    exitingIdx: number | null;
    direction: TransitionDirection;
  }>({
    currentIdx: index,
    exitingIdx: null,
    direction: 'forward',
  });

  if (transitionState.currentIdx !== index) {
    setTransitionState({
      currentIdx: index,
      exitingIdx: transitionState.currentIdx,
      direction: index >= transitionState.currentIdx ? 'forward' : 'backward',
    });
  }

  useEffect(() => {
    if (transitionState.exitingIdx === null) return;

    const exitDurationMs = reducedMotion ? 120 : 260;
    const timeoutId = window.setTimeout(() => {
      setTransitionState((current) =>
        current.exitingIdx !== null ? { ...current, exitingIdx: null } : current
      );
    }, exitDurationMs);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [transitionState.exitingIdx, reducedMotion]);

  const gestureRef = useRef<ActiveGesture | null>(null);

  const clearHoldTimer = useCallback((gesture: ActiveGesture) => {
    if (gesture.holdTimerId !== null) {
      window.clearTimeout(gesture.holdTimerId);
      gesture.holdTimerId = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (gestureRef.current) {
        clearHoldTimer(gestureRef.current);
        gestureRef.current = null;
      }
    };
  }, [clearHoldTimer]);

  const togglePause = useCallback(() => {
    if (isPaused) {
      resume();
    } else {
      pause();
    }
  }, [isPaused, pause, resume]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        next();
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        prev();
        return;
      }

      if (event.key === ' ' || event.code === 'Space') {
        if (isInteractiveTarget(event.target)) return;
        event.preventDefault();
        next();
        return;
      }

      if (event.key === 'k' || event.key === 'K') {
        if (isInteractiveTarget(event.target)) return;
        event.preventDefault();
        togglePause();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [next, prev, onClose, togglePause]);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (isInteractiveTarget(event.target)) return;

      if (gestureRef.current) {
        clearHoldTimer(gestureRef.current);
      }

      const gesture: ActiveGesture = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startTime: performance.now(),
        didHoldPause: false,
        wasAlreadyPaused: isPaused,
        didMovePastTap: false,
        holdTimerId: null,
      };

      gesture.holdTimerId = window.setTimeout(() => {
        if (gestureRef.current !== gesture || gesture.didMovePastTap) return;
        gesture.didHoldPause = true;
        gesture.holdTimerId = null;
        if (!gesture.wasAlreadyPaused) {
          pause();
        }
      }, HOLD_THRESHOLD_MS);

      gestureRef.current = gesture;
    },
    [clearHoldTimer, isPaused, pause]
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;

      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;

      if (Math.hypot(dx, dy) > TAP_MOVE_TOLERANCE_PX) {
        gesture.didMovePastTap = true;
        clearHoldTimer(gesture);
      }
    },
    [clearHoldTimer]
  );

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;

      clearHoldTimer(gesture);
      gestureRef.current = null;

      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      const elapsed = performance.now() - gesture.startTime;

      if (dy > SWIPE_CLOSE_THRESHOLD_PX && dy > Math.abs(dx)) {
        onClose();
        return;
      }

      if (gesture.didHoldPause || elapsed > HOLD_THRESHOLD_MS) {
        if (gesture.didHoldPause && !gesture.wasAlreadyPaused) {
          resume();
        }
        return;
      }

      if (gesture.didMovePastTap || Math.hypot(dx, dy) > TAP_MOVE_TOLERANCE_PX) {
        return;
      }

      const rect = event.currentTarget.getBoundingClientRect();
      const width = rect.width > 0 ? rect.width : window.innerWidth || 390;
      const relativeX = rect.width > 0 ? (event.clientX - rect.left) / width : event.clientX / width;

      if (relativeX < LEFT_TAP_ZONE_RATIO) {
        prev();
      } else {
        next();
      }
    },
    [clearHoldTimer, next, onClose, prev, resume]
  );

  const handlePointerCancel = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;

      clearHoldTimer(gesture);
      gestureRef.current = null;

      if (gesture.didHoldPause && !gesture.wasAlreadyPaused) {
        resume();
      }
    },
    [clearHoldTimer, resume]
  );

  if (slides.length === 0) {
    return null;
  }

  const activeSlide = slides[index];
  const inkTone = activeSlide.inkTone ?? 'dark';
  const isLightInk = inkTone === 'light';
  const exitingSlide =
    transitionState.exitingIdx !== null && transitionState.exitingIdx !== index
      ? slides[transitionState.exitingIdx]
      : undefined;

  const isForward = transitionState.direction === 'forward';
  const enterClassName = reducedMotion
    ? styles.slideEnterReduced
    : isForward
      ? styles.slideEnterForward
      : styles.slideEnterBackward;
  const exitClassName = reducedMotion
    ? styles.slideExitReduced
    : isForward
      ? styles.slideExitForward
      : styles.slideExitBackward;

  const counterColorClass = isLightInk ? 'text-[#FAF8F4]/85' : 'text-[#141413]/75';
  const controlButtonClass = isLightInk
    ? 'text-[#FAF8F4] hover:bg-[#FAF8F4]/[0.16]'
    : 'text-[#141413] hover:bg-[#141413]/[0.07]';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center sm:bg-[#E7E2D8] sm:p-4">
      <div
        role="region"
        aria-roledescription="story"
        aria-label={ariaLabel}
        className="relative h-dvh w-full overflow-hidden sm:h-[min(860px,calc(100dvh-2rem))] sm:w-auto sm:aspect-[9/16] sm:max-w-[calc(100vw-2rem)] sm:rounded-[28px] sm:shadow-[0_24px_64px_rgba(20,20,19,0.18)] sm:ring-1 sm:ring-stone-900/12"
      >
        <div
          className="sr-only"
          aria-live="polite"
          aria-atomic="true"
          data-testid="story-live-region"
        >
          {`Слайд ${index + 1} от ${slides.length}`}
        </div>

        <header
          className={`pointer-events-none absolute inset-x-0 top-0 z-20 px-4 ${styles.safeHeader}`}
        >
          <StoryProgress
            count={slides.length}
            currentIndex={index}
            progress={progress}
            inkTone={inkTone}
          />
          <div className="mt-2 flex items-center justify-between">
            <span
              data-testid="story-slide-counter"
              className={`font-mono text-[11px] font-bold tracking-[0.14em] tabular-nums transition-colors duration-200 ${counterColorClass}`}
            >
              {formatSlideCounter(index, slides.length)}
            </span>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={togglePause}
                aria-label={isPaused ? 'Продължи' : 'Пауза'}
                aria-pressed={isPaused}
                className={`pointer-events-auto flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full transition-transform duration-150 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:outline-none ${controlButtonClass}`}
              >
                <AppIcon
                  icon={isPaused ? PlayIcon : PauseIcon}
                  size={18}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Затвори"
                className={`pointer-events-auto flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full transition-transform duration-150 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:outline-none ${controlButtonClass}`}
              >
                <AppIcon
                  icon={Cancel01Icon}
                  size={18}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </header>

        <div
          data-testid="story-stage"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          className="relative h-full w-full select-none touch-none"
        >
          {exitingSlide ? (
            <div
              key={`exiting-${exitingSlide.id}`}
              aria-hidden="true"
              data-testid="story-slide-exiting"
              data-direction={transitionState.direction}
              className={`pointer-events-none flex flex-col overflow-hidden ${styles.slideSurface} ${exitClassName} ${
                exitingSlide.className ?? ''
              }`}
            >
              {exitingSlide.render({ isActive: false, reducedMotion })}
            </div>
          ) : null}

          <div
            key={activeSlide.id}
            data-testid="story-slide-active"
            data-direction={transitionState.direction}
            className={`flex flex-col overflow-hidden ${styles.slideSurface} ${enterClassName} ${
              activeSlide.className ?? ''
            }`}
          >
            {activeSlide.render({ isActive: true, reducedMotion })}
          </div>
        </div>
      </div>
    </div>
  );
}
