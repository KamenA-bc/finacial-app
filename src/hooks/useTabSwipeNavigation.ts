'use client';

import { useEffect, useRef } from 'react';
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
 * Deliberate anti-accidental thresholds:
 * - Requires a brisk, clearly horizontal swipe across >= 110px (never a wobble or scroll).
 * - Ignores gestures starting within 40px of screen edges (preserves iOS Safari & Android back gestures).
 */
export const SWIPE_THRESHOLDS = {
    edgeGuardPx: 40,
    minDistancePx: 110,
    maxVerticalDriftPx: 60,
    maxScrollYDeltaPx: 10,
    horizontalDominanceRatio: 2.2,
    maxDurationMs: 550,
    minVelocityPxPerMs: 0.3,
    maxPinchZoomScale: 1.05,
} as const;

const INTERACTIVE_SELECTOR = [
    'input',
    'textarea',
    'select',
    'button',
    'a',
    '[role="slider"]',
    '[role="listbox"]',
    '[role="toolbar"]',
    '[role="dialog"]',
    '[contenteditable="true"]',
    '.recharts-wrapper',
    '[data-no-tab-swipe="true"]',
].join(',');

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

interface UseTabSwipeNavigationOptions {
    pathname: string;
    disabled?: boolean;
}

/**
 * Enables deliberate horizontal touch-swipe navigation between main tabs
 * (`/`, `/history`, `/statistics`) on mobile viewports (< 640px).
 */
export function useTabSwipeNavigation({
    pathname,
    disabled = false,
}: UseTabSwipeNavigationOptions): void {
    const router = useRouter();
    const touchStartRef = useRef<{
        id: number;
        x: number;
        y: number;
        scrollY: number;
        time: number;
    } | null>(null);

    // Prefetch adjacent tab routes so intentional swipes feel instantaneous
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

        const handleTouchStart = (e: TouchEvent): void => {
            if (window.innerWidth >= 640) return;
            if ((window.visualViewport?.scale ?? 1) > SWIPE_THRESHOLDS.maxPinchZoomScale) {
                touchStartRef.current = null;
                return;
            }
            if (e.touches.length !== 1) {
                touchStartRef.current = null;
                return;
            }
            if (document.querySelector('[role="dialog"], [aria-modal="true"]')) {
                touchStartRef.current = null;
                return;
            }
            if (isBlockedSwipeTarget(e.target)) {
                touchStartRef.current = null;
                return;
            }

            const touch = e.touches[0];
            touchStartRef.current = {
                id: touch.identifier ?? 0,
                x: touch.clientX,
                y: touch.clientY,
                scrollY: window.scrollY,
                time: performance.now(),
            };
        };

        const handleTouchCancel = (): void => {
            touchStartRef.current = null;
        };

        const handleTouchEnd = (e: TouchEvent): void => {
            const start = touchStartRef.current;
            touchStartRef.current = null;
            if (!start || e.changedTouches.length < 1) return;
            if ((window.visualViewport?.scale ?? 1) > SWIPE_THRESHOLDS.maxPinchZoomScale) return;
            if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return;
            if (Math.abs(window.scrollY - start.scrollY) > SWIPE_THRESHOLDS.maxScrollYDeltaPx) return;
            if (window.getSelection?.()?.toString().trim()) return;

            const touch = findTouchById(e.changedTouches, start.id);
            if (!touch) return;

            const direction = evaluateTabSwipe({
                startX: start.x,
                startY: start.y,
                endX: touch.clientX,
                endY: touch.clientY,
                durationMs: performance.now() - start.time,
                viewportWidth: window.innerWidth,
            });
            if (!direction) return;

            const targetRoute = getAdjacentTabRoute(pathname, direction);
            if (targetRoute) {
                router.push(targetRoute);
            }
        };

        window.addEventListener('touchstart', handleTouchStart, { passive: true });
        window.addEventListener('touchend', handleTouchEnd, { passive: true });
        window.addEventListener('touchcancel', handleTouchCancel, { passive: true });

        return () => {
            touchStartRef.current = null;
            window.removeEventListener('touchstart', handleTouchStart);
            window.removeEventListener('touchend', handleTouchEnd);
            window.removeEventListener('touchcancel', handleTouchCancel);
        };
    }, [pathname, disabled, router]);
}
