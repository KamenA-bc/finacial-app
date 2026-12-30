import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
    evaluateTabSwipe,
    getAdjacentTabRoute,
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
    type: 'touchstart' | 'touchend' | 'touchcancel',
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

    describe('getAdjacentTabRoute', () => {
        it('allows only forward (left) swipe on /', () => {
            expect(getAdjacentTabRoute('/', 'left')).toBe('/history');
            expect(getAdjacentTabRoute('/', 'right')).toBeNull();
        });

        it('allows both directions on /history', () => {
            expect(getAdjacentTabRoute('/history', 'left')).toBe('/statistics');
            expect(getAdjacentTabRoute('/history', 'right')).toBe('/');
        });

        it('allows only backward (right) swipe on /statistics', () => {
            expect(getAdjacentTabRoute('/statistics', 'right')).toBe('/history');
            expect(getAdjacentTabRoute('/statistics', 'left')).toBeNull();
        });

        it('returns null for non-tab routes', () => {
            expect(getAdjacentTabRoute('/recap/2026', 'left')).toBeNull();
            expect(getAdjacentTabRoute('/login', 'right')).toBeNull();
        });
    });

    describe('evaluateTabSwipe', () => {
        const base = {
            startX: 280,
            startY: 360,
            endX: 120,
            endY: 370,
            durationMs: 260,
            viewportWidth: 375,
        };

        it('detects deliberate left and right swipes', () => {
            expect(evaluateTabSwipe(base)).toBe('left');
            expect(
                evaluateTabSwipe({ ...base, startX: 80, endX: 240 })
            ).toBe('right');
        });

        it('rejects short drags, vertical/diagonal scrolls, slow drifts, and 40px OS edge swipes', () => {
            // Too short (< 110px)
            expect(evaluateTabSwipe({ ...base, endX: 200 })).toBeNull();
            // Too much vertical drift (> 60px)
            expect(evaluateTabSwipe({ ...base, endY: 430 })).toBeNull();
            // Diagonal gesture (ratio < 2.2)
            expect(evaluateTabSwipe({ ...base, endX: 165, endY: 418 })).toBeNull();
            // Too slow (> 550ms)
            expect(evaluateTabSwipe({ ...base, durationMs: 650 })).toBeNull();
            // Too low velocity (< 0.3 px/ms)
            expect(evaluateTabSwipe({ ...base, endX: 165, durationMs: 500 })).toBeNull();
            // OS edge-swipe zone (< 40px or > width - 40px)
            expect(evaluateTabSwipe({ ...base, startX: 35, endX: 200 })).toBeNull();
            expect(evaluateTabSwipe({ ...base, startX: 345, endX: 180 })).toBeNull();
        });
    });

    describe('hook integration', () => {
        it('prefetches adjacent routes and navigates on valid swipe only when enabled on mobile', () => {
            let now = 1000;
            const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => now);

            const { unmount } = renderHook(() =>
                useTabSwipeNavigation({ pathname: '/', disabled: false })
            );
            expect(mockPrefetch).toHaveBeenCalledWith('/history');

            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 1, clientX: 290, clientY: 320 }]));
            now = 1220;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 1, clientX: 110, clientY: 325 }]));
            expect(mockPush).toHaveBeenCalledWith('/history');
            unmount();

            // Disabled state ignores gestures
            mockPush.mockClear();
            const { unmount: unmount2 } = renderHook(() =>
                useTabSwipeNavigation({ pathname: '/', disabled: true })
            );
            now = 2000;
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 1, clientX: 290, clientY: 320 }]));
            now = 2220;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 1, clientX: 110, clientY: 325 }]));
            expect(mockPush).not.toHaveBeenCalled();
            unmount2();

            // Desktop viewport (>= 640px) ignores swipes
            Object.defineProperty(window, 'innerWidth', { value: 1024 });
            renderHook(() => useTabSwipeNavigation({ pathname: '/', disabled: false }));
            now = 3000;
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 1, clientX: 500, clientY: 320 }]));
            now = 3220;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 1, clientX: 200, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();

            nowSpy.mockRestore();
        });

        it('ignores swipes inside interactive controls, charts, dialogs, multi-touch, touchcancel, mismatched id, and scrollY drift', () => {
            let now = 4000;
            const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => now);
            renderHook(() =>
                useTabSwipeNavigation({ pathname: '/history', disabled: false })
            );

            // Interactive input
            const input = document.createElement('input');
            document.body.appendChild(input);
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 1, clientX: 290, clientY: 320 }], input));
            now = 4200;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 1, clientX: 110, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();
            input.remove();

            // Chart container (.recharts-wrapper)
            const chart = document.createElement('div');
            chart.className = 'recharts-wrapper';
            document.body.appendChild(chart);
            now = 4500;
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 2, clientX: 290, clientY: 320 }], chart));
            now = 4700;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 2, clientX: 110, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();
            chart.remove();

            // Multi-touch
            now = 5000;
            window.dispatchEvent(
                makeTouchEvent('touchstart', [
                    { identifier: 3, clientX: 290, clientY: 320 },
                    { identifier: 4, clientX: 250, clientY: 340 },
                ])
            );
            now = 5200;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 3, clientX: 110, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();

            // Touch cancel
            now = 5500;
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 5, clientX: 290, clientY: 320 }]));
            window.dispatchEvent(makeTouchEvent('touchcancel', []));
            now = 5700;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 5, clientX: 110, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();

            // Mismatched touch identifier
            now = 6000;
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 6, clientX: 290, clientY: 320 }]));
            now = 6200;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 99, clientX: 110, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();

            // Vertical page scroll occurred during gesture
            Object.defineProperty(window, 'scrollY', { value: 0 });
            now = 6500;
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 7, clientX: 290, clientY: 320 }]));
            Object.defineProperty(window, 'scrollY', { value: 25 });
            now = 6700;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 7, clientX: 110, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();
            Object.defineProperty(window, 'scrollY', { value: 0 });

            // Open dialog
            const dialog = document.createElement('div');
            dialog.setAttribute('role', 'dialog');
            document.body.appendChild(dialog);
            now = 7000;
            window.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 8, clientX: 290, clientY: 320 }]));
            now = 7200;
            window.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 8, clientX: 110, clientY: 320 }]));
            expect(mockPush).not.toHaveBeenCalled();
            dialog.remove();

            nowSpy.mockRestore();
        });
    });
});
