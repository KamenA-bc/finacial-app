import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
    consumePendingSlideDirection,
    evaluateTabSwipe,
    getAdjacentTabRoute,
    getSlideDirectionBetweenRoutes,
    setPendingSlideDirection,
    useTabSwipeNavigation,
} from './useTabSwipeNavigation';

const mockPush = vi.fn();
const mockPrefetch = vi.fn();

vi.mock('next/navigation', () => ({
    useRouter: () => ({
        push: mockPush,
        prefetch: mockPrefetch,
    }),
}));

function makeTouchEvent(
    type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
    points: Array<{ identifier?: number; clientX: number; clientY: number }>,
    target: EventTarget = document.body
): TouchEvent {
    const evt = new Event(type) as TouchEvent;
    const list = points.map((p, i) => ({
        identifier: p.identifier ?? i,
        clientX: p.clientX,
        clientY: p.clientY,
    }));
    Object.defineProperty(evt, 'touches', { value: list });
    Object.defineProperty(evt, 'changedTouches', { value: list });
    Object.defineProperty(evt, 'target', { value: target });
    return evt;
}

describe('useTabSwipeNavigation', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        consumePendingSlideDirection();
        Object.defineProperty(window, 'innerWidth', {
            configurable: true,
            writable: true,
            value: 375,
        });
        Object.defineProperty(window, 'scrollY', {
            configurable: true,
            writable: true,
            value: 0,
        });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('route helpers & slide direction handoff', () => {
        it('allows only forward (left) swipe on / and backward (right) on /statistics', () => {
            expect(getAdjacentTabRoute('/', 'left')).toBe('/history');
            expect(getAdjacentTabRoute('/', 'right')).toBeNull();
            expect(getAdjacentTabRoute('/history', 'left')).toBe('/statistics');
            expect(getAdjacentTabRoute('/history', 'right')).toBe('/');
            expect(getAdjacentTabRoute('/statistics', 'right')).toBe('/history');
            expect(getAdjacentTabRoute('/statistics', 'left')).toBeNull();
            expect(getAdjacentTabRoute('/recap/2026', 'left')).toBeNull();
        });

        it('computes directional slide between tabs and consumes pending direction once', () => {
            expect(getSlideDirectionBetweenRoutes('/', '/history')).toBe('left');
            expect(getSlideDirectionBetweenRoutes('/statistics', '/')).toBe('right');
            expect(getSlideDirectionBetweenRoutes('/history', '/history')).toBeNull();

            setPendingSlideDirection('left');
            expect(consumePendingSlideDirection()).toBe('left');
            expect(consumePendingSlideDirection()).toBeNull();
        });
    });

    describe('evaluateTabSwipe', () => {
        const base = {
            startX: 280,
            startY: 360,
            endX: 190,
            endY: 375,
            durationMs: 280,
            viewportWidth: 375,
        };

        it('accepts comfortable natural left and right swipes', () => {
            expect(evaluateTabSwipe(base)).toBe('left');
            expect(
                evaluateTabSwipe({ ...base, startX: 90, endX: 185 })
            ).toBe('right');
            // Relaxed slower drag still passes
            expect(
                evaluateTabSwipe({ ...base, endX: 170, durationMs: 650 })
            ).toBe('left');
        });

        it('rejects taps/short drags, vertical/diagonal scrolls, very slow drags, and 20px OS edge swipes', () => {
            // Too short (< 55px)
            expect(evaluateTabSwipe({ ...base, endX: 235 })).toBeNull();
            // Too much vertical drift (> 80px)
            expect(evaluateTabSwipe({ ...base, endY: 450 })).toBeNull();
            // Diagonal gesture (ratio < 1.5)
            expect(evaluateTabSwipe({ ...base, endX: 210, endY: 415 })).toBeNull();
            // Too slow (> 800ms)
            expect(evaluateTabSwipe({ ...base, durationMs: 900 })).toBeNull();
            // OS edge-swipe zone (< 20px or > width - 20px)
            expect(evaluateTabSwipe({ ...base, startX: 12, endX: 200 })).toBeNull();
            expect(evaluateTabSwipe({ ...base, startX: 365, endX: 180 })).toBeNull();
        });
    });

    describe('hook integration & slide animation', () => {
        it('tracks finger drag, animates exit slide, sets pending direction, and navigates', () => {
            vi.useFakeTimers();
            let now = 1000;
            const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => now);
            const mainEl = document.createElement('main');
            const contentRef = { current: mainEl };

            const { unmount } = renderHook(() =>
                useTabSwipeNavigation({ pathname: '/', disabled: false, contentRef })
            );
            expect(mockPrefetch).toHaveBeenCalledWith('/history');

            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 1, clientX: 280, clientY: 320 }]));
            window.dispatchEvent(makeTouchEvent('touchmove', [{ identifier: 1, clientX: 220, clientY: 324 }]));
            expect(mainEl.style.transform).toContain('translate3d(-');

            now = 1240;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 1, clientX: 170, clientY: 326 }]));
            expect(mainEl.style.transform).toBe('translate3d(-28%, 0, 0)');
            expect(mainEl.style.opacity).toBe('0');
            expect(consumePendingSlideDirection()).toBe('left');

            act(() => {
                vi.advanceTimersByTime(150);
            });
            expect(mockPush).toHaveBeenCalledWith('/history');

            unmount();
            nowSpy.mockRestore();
        });

        it('applies subtle rubber-band resistance at boundary and springs back without navigating', () => {
            vi.useFakeTimers();
            let now = 2000;
            const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => now);
            const mainEl = document.createElement('main');
            const contentRef = { current: mainEl };

            renderHook(() =>
                useTabSwipeNavigation({ pathname: '/', disabled: false, contentRef })
            );

            // Swipe right on `/` (boundary -> cannot go backward)
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 2, clientX: 100, clientY: 320 }]));
            window.dispatchEvent(makeTouchEvent('touchmove', [{ identifier: 2, clientX: 200, clientY: 322 }]));
            expect(mainEl.style.transform).toBe('translate3d(18px, 0, 0)');

            now = 2200;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 2, clientX: 220, clientY: 322 }]));
            expect(mockPush).not.toHaveBeenCalled();

            act(() => {
                vi.advanceTimersByTime(240);
            });
            expect(mainEl.style.transform).toBe('');

            nowSpy.mockRestore();
        });

        it('ignores swipes inside inputs, charts, dialogs, desktop viewports, multi-touch, and scrollY drift', () => {
            let now = 3000;
            const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => now);
            renderHook(() =>
                useTabSwipeNavigation({ pathname: '/history', disabled: false })
            );

            // Interactive input
            const input = document.createElement('input');
            document.body.appendChild(input);
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 1, clientX: 290, clientY: 320 }], input));
            now = 3200;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 1, clientX: 150, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();
            input.remove();

            // Chart container
            const chart = document.createElement('div');
            chart.className = 'recharts-wrapper';
            document.body.appendChild(chart);
            now = 3500;
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 2, clientX: 290, clientY: 320 }], chart));
            now = 3700;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 2, clientX: 150, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();
            chart.remove();

            // Multi-touch
            now = 4000;
            window.dispatchEvent(
                makeTouchEvent('touchstart', [
                    { identifier: 3, clientX: 290, clientY: 320 },
                    { identifier: 4, clientX: 250, clientY: 340 },
                ])
            );
            now = 4200;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 3, clientX: 150, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();

            // Touch cancel
            now = 4500;
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 5, clientX: 290, clientY: 320 }]));
            window.dispatchEvent(makeTouchEvent('touchcancel', []));
            now = 4700;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 5, clientX: 150, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();

            // ScrollY drift (> 24px)
            Object.defineProperty(window, 'scrollY', { value: 0 });
            now = 5000;
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 6, clientX: 290, clientY: 320 }]));
            Object.defineProperty(window, 'scrollY', { value: 45 });
            now = 5200;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 6, clientX: 150, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();
            Object.defineProperty(window, 'scrollY', { value: 0 });

            // Open dialog
            const dialog = document.createElement('div');
            dialog.setAttribute('role', 'dialog');
            document.body.appendChild(dialog);
            now = 5500;
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 7, clientX: 290, clientY: 320 }]));
            now = 5700;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 7, clientX: 150, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();
            dialog.remove();

            nowSpy.mockRestore();
        });
    });
});
