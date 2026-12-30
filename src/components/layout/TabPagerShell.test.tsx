import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { TabPagerShell } from './TabPagerShell';

let mockPathname = '/';
let mockIsMobile = true;

vi.mock('next/navigation', () => ({
    usePathname: () => mockPathname,
}));

vi.mock('@/components/auth/AuthProvider', () => ({
    useAuth: () => ({
        user: { id: 'u1', email: 'test@example.com', user_metadata: { full_name: 'Kamen' } },
        signOut: vi.fn(),
    }),
}));

vi.mock('@/components/dashboard/DashboardClient', () => ({
    DashboardClient: () => <div data-testid="mock-dashboard-view">Dashboard Body</div>,
}));

vi.mock('@/components/history/HistoryClient', () => ({
    HistoryClient: () => <div data-testid="mock-history-view">History Body</div>,
}));

vi.mock('@/components/statistics/StatisticsClient', () => ({
    StatisticsClient: () => <div data-testid="mock-stats-view">Stats Body</div>,
}));

vi.mock('@/components/ui/ExportModal', () => ({
    ExportModal: () => null,
}));

vi.mock('@/components/ui/StatusNotification', () => ({
    StatusNotification: () => null,
}));

function makeTouchEvent(
    type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
    points: Array<{ identifier?: number; clientX: number; clientY: number }>
): TouchEvent {
    const evt = new Event(type, { bubbles: true, cancelable: true }) as TouchEvent;
    const list = points.map((p, i) => ({
        identifier: p.identifier ?? i,
        clientX: p.clientX,
        clientY: p.clientY,
    }));
    Object.defineProperty(evt, 'touches', { value: list });
    Object.defineProperty(evt, 'changedTouches', { value: list });
    return evt;
}

describe('TabPagerShell', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockPathname = '/';
        mockIsMobile = true;
        window.history.replaceState({}, '', '/');

        Object.defineProperty(window, 'matchMedia', {
            configurable: true,
            writable: true,
            value: (query: string) => ({
                matches: query.includes('max-width') ? mockIsMobile : false,
                media: query,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            }),
        });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('renders only active route child on desktop viewports', () => {
        mockIsMobile = false;
        render(
            <TabPagerShell>
                <div data-testid="desktop-child">Desktop Page</div>
            </TabPagerShell>
        );

        expect(screen.getByTestId('desktop-child')).toBeInTheDocument();
        expect(screen.queryByTestId('tab-pager-viewport')).not.toBeInTheDocument();
    });

    it('mounts all 3 tabs side-by-side on mobile, updates URL, title, and active pane on bottom tab tap', () => {
        render(
            <TabPagerShell>
                <div>Ignored on mobile</div>
            </TabPagerShell>
        );

        expect(screen.getByTestId('mock-dashboard-view')).toBeInTheDocument();
        expect(screen.getByTestId('mock-history-view')).toBeInTheDocument();
        expect(screen.getByTestId('mock-stats-view')).toBeInTheDocument();

        const pane0 = screen.getByTestId('tab-pane-0');
        const pane1 = screen.getByTestId('tab-pane-1');
        expect(pane0).toHaveAttribute('aria-hidden', 'false');
        expect(pane1).toHaveAttribute('aria-hidden', 'true');

        const bottomNav = screen.getByRole('navigation', { name: 'Основна навигация' });
        fireEvent.click(within(bottomNav).getByRole('link', { name: 'История' }));

        expect(pane0).toHaveAttribute('aria-hidden', 'true');
        expect(pane1).toHaveAttribute('aria-hidden', 'false');
        expect(window.location.pathname).toBe('/history');
        expect(document.title).toBe('История | Finance Tracker');
    });

    it('tracks horizontal drag live, commits past 25%, rubber-bands at boundary, and aborts cleanly on multi-touch', () => {
        vi.useFakeTimers();
        const rafSpy = vi
            .spyOn(window, 'requestAnimationFrame')
            .mockImplementation((cb) => {
                cb(16);
                return 1;
            });
        const cancelRafSpy = vi
            .spyOn(window, 'cancelAnimationFrame')
            .mockImplementation(() => {});

        let now = 1000;
        const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => now);

        render(
            <TabPagerShell>
                <div>Ignored</div>
            </TabPagerShell>
        );

        const viewport = screen.getByTestId('tab-pager-viewport');
        const track = screen.getByTestId('tab-pager-track');
        const bottomNav = screen.getByRole('navigation', { name: 'Основна навигация' });
        Object.defineProperty(viewport, 'clientWidth', { value: 400, configurable: true });

        // Align initial offset after setting clientWidth
        act(() => {
            window.dispatchEvent(new Event('resize'));
        });

        // Drag left by 130px (> 10px slop + > 25% of 400px) -> commits from Табло (0) to История (1)
        act(() => {
            viewport.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 1, clientX: 300, clientY: 300 }]));
            now = 1050;
            viewport.dispatchEvent(makeTouchEvent('touchmove', [{ identifier: 1, clientX: 280, clientY: 301 }])); // locks horizontal at x=280
            now = 1200;
            viewport.dispatchEvent(makeTouchEvent('touchmove', [{ identifier: 1, clientX: 150, clientY: 304 }])); // -130px from lock
        });

        expect(track.style.transform).toBe('translate3d(-130px, 0, 0)');

        act(() => {
            now = 1500; // stale velocity (300ms pause) -> decided strictly by 25% distance!
            viewport.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 1, clientX: 150, clientY: 304 }]));
        });

        expect(track.style.transform).toBe('translate3d(-400px, 0, 0)');
        expect(window.location.pathname).toBe('/history');
        expect(screen.getByTestId('tab-pane-1')).toHaveAttribute('aria-hidden', 'false');

        // Multi-touch during drag snaps back without changing tab
        act(() => {
            now = 2000;
            viewport.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 2, clientX: 300, clientY: 300 }]));
            now = 2040;
            viewport.dispatchEvent(makeTouchEvent('touchmove', [{ identifier: 2, clientX: 280, clientY: 301 }]));
            now = 2090;
            viewport.dispatchEvent(
                makeTouchEvent('touchmove', [
                    { identifier: 2, clientX: 160, clientY: 301 },
                    { identifier: 3, clientX: 200, clientY: 340 },
                ])
            );
        });
        expect(track.style.transform).toBe('translate3d(-400px, 0, 0)');
        expect(window.location.pathname).toBe('/history');

        // Return to Tab 0 and verify rubber-band resistance past left edge
        act(() => {
            fireEvent.click(within(bottomNav).getByRole('link', { name: 'Табло' }));
            now = 3000;
            viewport.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 4, clientX: 100, clientY: 300 }]));
            now = 3050;
            viewport.dispatchEvent(makeTouchEvent('touchmove', [{ identifier: 4, clientX: 120, clientY: 301 }]));
            now = 3150;
            viewport.dispatchEvent(makeTouchEvent('touchmove', [{ identifier: 4, clientX: 280, clientY: 302 }]));
        });

        const match = track.style.transform.match(/translate3d\(([-\d.]+)px/);
        expect(match).not.toBeNull();
        const rubberOffset = Number(match![1]);
        expect(rubberOffset).toBeGreaterThan(0);
        expect(rubberOffset).toBeLessThan(160);

        act(() => {
            now = 3350;
            viewport.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 4, clientX: 280, clientY: 302 }]));
        });
        expect(window.location.pathname).toBe('/');
        expect(track.style.transform).toBe('translate3d(0px, 0, 0)');

        rafSpy.mockRestore();
        cancelRafSpy.mockRestore();
        nowSpy.mockRestore();
    });
});
