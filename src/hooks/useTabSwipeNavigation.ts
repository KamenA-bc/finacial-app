'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { useRouter } from 'next/navigation';

/** Ordered mobile bottom-tab routes eligible for horizontal swipe navigation. */
export const TAB_ROUTES = ['/', '/history', '/statistics'] as const;

export type TabRoute = (typeof TAB_ROUTES)[number];
export type SwipeDirection = 'left' | 'right';

export interface SwipeEvaluationParams {
    readonly startX: number;
    readonly startY: number;
    readonly endX: number;
    readonly endY: number;
    readonly durationMs: number;
    readonly viewportWidth: number;
}

/**
 * Natural native-app swipe thresholds:
 * - Responsive enough for comfortable one-handed thumb flicks and drags.
 * - Still rejects vertical scrolling, taps, pinched pans, and OS edge gestures.
 */
export const SWIPE_THRESHOLDS = {
    edgeGuardPx: 20,
    dragStartDeadzonePx: 12,
    minDistancePx: 55,
    maxVerticalDriftPx: 80,
    maxScrollYDeltaPx: 24,
    horizontalDominanceRatio: 1.5,
    maxDurationMs: 800,
    minVelocityPxPerMs: 0.12,
    maxPinchZoomScale: 1.05,
    boundaryResistance: 0.18,
    maxBoundaryPullPx: 32,
    exitDurationMs: 140,
} as const;

const INTERACTIVE_SELECTOR = [
    'input',
    'textarea',
    'select',
    '[role="slider"]',
    '[role="listbox"]',
    '[role="toolbar"]',
    '[role="dialog"]',
    '[contenteditable="true"]',
    '.recharts-wrapper',
    '[data-no-tab-swipe="true"]',
].join(',');

/** Module-level transient direction handoff (in-memory only, zero storage writes). */
let pendingSlideDirection: SwipeDirection | null = null;

export function setPendingSlideDirection(direction: SwipeDirection | null): void {
    pendingSlideDirection = direction;
}

export function consumePendingSlideDirection(): SwipeDirection | null {
    const dir = pendingSlideDirection;
    pendingSlideDirection = null;
    return dir;
}

/**
 * Returns the slide direction between two tab routes (`'left'` when moving
 * forward to the right tab, `'right'` when moving backward to the left tab).
 */
export function getSlideDirectionBetweenRoutes(
    fromPath: string,
    toPath: string
): SwipeDirection | null {
    const fromIdx = TAB_ROUTES.indexOf(fromPath as TabRoute);
    const toIdx = TAB_ROUTES.indexOf(toPath as TabRoute);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return null;
    return toIdx > fromIdx ? 'left' : 'right';
}

/**
 * Pure helper: returns the adjacent tab route for a swipe direction,
 * or `null` at sequence boundaries or non-tab routes.
 * - Swiping left moves forward (`/` -> `/history` -> `/statistics`).
 * - Swiping right moves backward (`/statistics` -> `/history` -> `/`).
 */
export function getAdjacentTabRoute(
    pathname: string,
    direction: SwipeDirection
): TabRoute | null {
    const idx = TAB_ROUTES.indexOf(pathname as TabRoute);
    if (idx === -1) return null;

    if (direction === 'left') {
        return idx < TAB_ROUTES.length - 1 ? TAB_ROUTES[idx + 1] : null;
    }
    return idx > 0 ? TAB_ROUTES[idx - 1] : null;
}

/**
 * Pure helper: evaluates whether a completed touch gesture counts as an
 * intentional horizontal tab swipe.
 */
export function evaluateTabSwipe({
    startX,
    startY,
    endX,
    endY,
    durationMs,
    viewportWidth,
}: SwipeEvaluationParams): SwipeDirection | null {
    if (durationMs <= 0 || durationMs > SWIPE_THRESHOLDS.maxDurationMs) {
        return null;
    }

    if (
        startX < SWIPE_THRESHOLDS.edgeGuardPx ||
        startX > viewportWidth - SWIPE_THRESHOLDS.edgeGuardPx
    ) {
        return null;
    }

    const dx = endX - startX;
    const dy = endY - startY;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (absDx < SWIPE_THRESHOLDS.minDistancePx) {
        return null;
    }

    if (absDy > SWIPE_THRESHOLDS.maxVerticalDriftPx) {
        return null;
    }

    if (absDx < absDy * SWIPE_THRESHOLDS.horizontalDominanceRatio) {
        return null;
    }

    if (absDx / durationMs < SWIPE_THRESHOLDS.minVelocityPxPerMs) {
        return null;
    }

    return dx < 0 ? 'left' : 'right';
}

function isBlockedSwipeTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    if (target.closest(INTERACTIVE_SELECTOR)) return true;

    let current: Element | null = target;
    while (current && current !== document.body) {
        if (current.scrollWidth > current.clientWidth + 4) {
            const overflowX = window.getComputedStyle(current).overflowX;
            if (overflowX === 'auto' || overflowX === 'scroll') {
                return true;
            }
        }
        current = current.parentElement;
    }

    return false;
}

function findTouchById(touches: TouchList, id: number): Touch | null {
    for (let i = 0; i < touches.length; i += 1) {
        if (touches[i].identifier === id) return touches[i];
    }
    return null;
}

function prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function clearElementMotion(el: HTMLElement | null): void {
    if (!el) return;
    el.style.transform = '';
    el.style.opacity = '';
    el.style.transition = '';
    el.style.willChange = '';
}

interface UseTabSwipeNavigationOptions {
    pathname: string;
    disabled?: boolean;
    contentRef?: RefObject<HTMLElement | null>;
}

/**
 * Enables responsive horizontal touch-swipe navigation between main tabs
 * (`/`, `/history`, `/statistics`) on mobile viewports (< 640px) with live
 * finger-tracking drag feedback, boundary rubber-banding, and directional exit
 * animation before route transition.
 */
export function useTabSwipeNavigation({
    pathname,
    disabled = false,
    contentRef,
}: UseTabSwipeNavigationOptions): void {
    const router = useRouter();
    const touchStateRef = useRef<{
        id: number;
        x: number;
        y: number;
        scrollY: number;
        time: number;
        axis: 'pending' | 'horizontal' | 'vertical';
    } | null>(null);
    const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const snapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isNavigatingRef = useRef(false);

    // Prefetch adjacent tab routes so swipes transition instantly
    useEffect(() => {
        const nextRoute = getAdjacentTabRoute(pathname, 'left');
        const prevRoute = getAdjacentTabRoute(pathname, 'right');
        if (nextRoute) router.prefetch(nextRoute);
        if (prevRoute) router.prefetch(prevRoute);
    }, [pathname, router]);

    useEffect(() => {
        if (disabled || typeof window === 'undefined') return;
        const isTabRoute = TAB_ROUTES.includes(pathname as TabRoute);
        if (!isTabRoute) return;

        const contentEl = contentRef?.current ?? null;
        isNavigatingRef.current = false;

        const springBack = (): void => {
            const el = contentRef?.current ?? null;
            if (!el) return;
            if (snapTimerRef.current !== null) clearTimeout(snapTimerRef.current);

            el.style.transition = 'transform 200ms cubic-bezier(0.23, 1, 0.32, 1), opacity 180ms ease';
            el.style.transform = 'translate3d(0, 0, 0)';
            el.style.opacity = '1';

            snapTimerRef.current = setTimeout(() => {
                snapTimerRef.current = null;
                clearElementMotion(el);
            }, 220);
        };

        const handleTouchStart = (e: TouchEvent): void => {
            if (isNavigatingRef.current) return;
            if (window.innerWidth >= 640) return;
            if ((window.visualViewport?.scale ?? 1) > SWIPE_THRESHOLDS.maxPinchZoomScale) {
                touchStateRef.current = null;
                return;
            }
            if (e.touches.length !== 1) {
                touchStateRef.current = null;
                return;
            }
            if (document.querySelector('[role="dialog"], [aria-modal="true"]')) {
                touchStateRef.current = null;
                return;
            }
            if (isBlockedSwipeTarget(e.target)) {
                touchStateRef.current = null;
                return;
            }

            const touch = e.touches[0];
            if (
                touch.clientX < SWIPE_THRESHOLDS.edgeGuardPx ||
                touch.clientX > window.innerWidth - SWIPE_THRESHOLDS.edgeGuardPx
            ) {
                touchStateRef.current = null;
                return;
            }

            if (snapTimerRef.current !== null) {
                clearTimeout(snapTimerRef.current);
                snapTimerRef.current = null;
            }

            touchStateRef.current = {
                id: touch.identifier ?? 0,
                x: touch.clientX,
                y: touch.clientY,
                scrollY: window.scrollY,
                time: performance.now(),
                axis: 'pending',
            };
        };

        const handleTouchMove = (e: TouchEvent): void => {
            const state = touchStateRef.current;
            if (!state || isNavigatingRef.current) return;
            if (e.touches.length !== 1) {
                touchStateRef.current = null;
                springBack();
                return;
            }

            const touch = findTouchById(e.touches, state.id);
            if (!touch) return;

            const dx = touch.clientX - state.x;
            const dy = touch.clientY - state.y;
            const absDx = Math.abs(dx);
            const absDy = Math.abs(dy);

            if (state.axis === 'pending') {
                if (absDx < SWIPE_THRESHOLDS.dragStartDeadzonePx && absDy < SWIPE_THRESHOLDS.dragStartDeadzonePx) {
                    return;
                }
                if (absDx > absDy * 1.25) {
                    state.axis = 'horizontal';
                } else {
                    state.axis = 'vertical';
                    return;
                }
            }

            if (state.axis !== 'horizontal') return;
            if (prefersReducedMotion()) return;

            const el = contentRef?.current ?? null;
            if (!el) return;

            const dir: SwipeDirection = dx < 0 ? 'left' : 'right';
            const canNavigate = getAdjacentTabRoute(pathname, dir) !== null;

            let offsetX = dx;
            if (!canNavigate) {
                // Rubber-band resistance at first/last tab boundary
                offsetX = Math.sign(dx) * Math.min(
                    SWIPE_THRESHOLDS.maxBoundaryPullPx,
                    absDx * SWIPE_THRESHOLDS.boundaryResistance
                );
            } else {
                offsetX = Math.sign(dx) * Math.min(window.innerWidth * 0.42, absDx * 0.82);
            }

            const opacity = canNavigate ? Math.max(0.7, 1 - Math.abs(offsetX) / 420) : 1;

            el.style.transition = 'none';
            el.style.willChange = 'transform, opacity';
            el.style.transform = `translate3d(${offsetX}px, 0, 0)`;
            el.style.opacity = String(opacity);
        };

        const handleTouchCancel = (): void => {
            const wasHorizontal = touchStateRef.current?.axis === 'horizontal';
            touchStateRef.current = null;
            if (wasHorizontal) springBack();
        };

        const handleTouchEnd = (e: TouchEvent): void => {
            const start = touchStateRef.current;
            touchStateRef.current = null;
            if (!start || isNavigatingRef.current || e.changedTouches.length < 1) return;

            const wasHorizontal = start.axis === 'horizontal';
            if (
                (window.visualViewport?.scale ?? 1) > SWIPE_THRESHOLDS.maxPinchZoomScale ||
                document.querySelector('[role="dialog"], [aria-modal="true"]') ||
                Math.abs(window.scrollY - start.scrollY) > SWIPE_THRESHOLDS.maxScrollYDeltaPx ||
                Boolean(window.getSelection?.()?.toString().trim())
            ) {
                if (wasHorizontal) springBack();
                return;
            }

            const touch = findTouchById(e.changedTouches, start.id);
            if (!touch) {
                if (wasHorizontal) springBack();
                return;
            }

            const direction = evaluateTabSwipe({
                startX: start.x,
                startY: start.y,
                endX: touch.clientX,
                endY: touch.clientY,
                durationMs: performance.now() - start.time,
                viewportWidth: window.innerWidth,
            });
            if (!direction) {
                if (wasHorizontal) springBack();
                return;
            }

            const targetRoute = getAdjacentTabRoute(pathname, direction);
            if (!targetRoute) {
                if (wasHorizontal) springBack();
                return;
            }

            const el = contentRef?.current ?? null;
            setPendingSlideDirection(direction);
            isNavigatingRef.current = true;

            if (!el || prefersReducedMotion()) {
                router.push(targetRoute);
                return;
            }

            // Slide outgoing page off smoothly in the swipe direction before route swap
            const exitX = direction === 'left' ? '-28%' : '28%';
            el.style.transition = `transform ${SWIPE_THRESHOLDS.exitDurationMs}ms cubic-bezier(0.23, 1, 0.32, 1), opacity ${SWIPE_THRESHOLDS.exitDurationMs}ms ease`;
            el.style.transform = `translate3d(${exitX}, 0, 0)`;
            el.style.opacity = '0';

            exitTimerRef.current = setTimeout(() => {
                exitTimerRef.current = null;
                router.push(targetRoute);
            }, SWIPE_THRESHOLDS.exitDurationMs - 10);
        };

        window.addEventListener('touchstart', handleTouchStart, { passive: true });
        window.addEventListener('touchmove', handleTouchMove, { passive: true });
        window.addEventListener('touchend', handleTouchEnd, { passive: true });
        window.addEventListener('touchcancel', handleTouchCancel, { passive: true });

        return () => {
            touchStateRef.current = null;
            if (exitTimerRef.current !== null) {
                clearTimeout(exitTimerRef.current);
                exitTimerRef.current = null;
            }
            if (snapTimerRef.current !== null) {
                clearTimeout(snapTimerRef.current);
                snapTimerRef.current = null;
            }
            clearElementMotion(contentEl);
            window.removeEventListener('touchstart', handleTouchStart);
            window.removeEventListener('touchmove', handleTouchMove);
            window.removeEventListener('touchend', handleTouchEnd);
            window.removeEventListener('touchcancel', handleTouchCancel);
        };
    }, [pathname, disabled, router, contentRef]);
}
