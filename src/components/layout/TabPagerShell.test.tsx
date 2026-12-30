import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { TabPagerShell } from './TabPagerShell';

let mockPathname = '/';
let mockIsMobile = true;

const listeners = new Map<string, Set<() => void>>();
let mockSelectedSnap = 0;
let mockProgress = 0;
const mockScrollTo = vi.fn((idx: number) => {
    mockSelectedSnap = idx;
    mockProgress = idx / 2;
    listeners.get('select')?.forEach((fn) => fn());
    listeners.get('scroll')?.forEach((fn) => fn());
});

const mockEmblaApi = {
    scrollProgress: () => mockProgress,
    selectedScrollSnap: () => mockSelectedSnap,
    scrollTo: mockScrollTo,
    on: (evt: string, fn: () => void) => {
        if (!listeners.has(evt)) listeners.set(evt, new Set());
        listeners.get(evt)!.add(fn);
    },
    off: (evt: string, fn: () => void) => {
        listeners.get(evt)?.delete(fn);
    },
};

vi.mock('embla-carousel-react', () => ({
    default: () => [vi.fn(), mockEmblaApi],
}));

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

describe('TabPagerShell (Embla)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        listeners.clear();
        mockPathname = '/';
        mockIsMobile = true;
        mockSelectedSnap = 0;
        mockProgress = 0;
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

    it('mounts all 3 tabs side-by-side on mobile, syncs Embla scrollTo, URL, title, and active pane', () => {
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

        expect(mockScrollTo).toHaveBeenCalledWith(1, false);
        expect(pane0).toHaveAttribute('aria-hidden', 'true');
        expect(pane1).toHaveAttribute('aria-hidden', 'false');
        expect(window.location.pathname).toBe('/history');
        expect(document.title).toBe('История | Finance Tracker');
    });

    it('updates sliding bottom-tab indicator pill continuously on Embla scroll events', () => {
        render(
            <TabPagerShell>
                <div>Ignored</div>
            </TabPagerShell>
        );

        const bottomNav = screen.getByRole('navigation', { name: 'Основна навигация' });
        const indicator = bottomNav.querySelector('[aria-hidden="true"]') as HTMLDivElement;
        expect(indicator).toBeInTheDocument();

        act(() => {
            mockProgress = 0.25; // halfway between tab 0 and tab 1 (0.25 * 2 = 0.5)
            listeners.get('scroll')?.forEach((fn) => fn());
        });

        expect(indicator.style.transform).toBe('translate3d(calc(50% + 0.125rem), 0, 0)');
    });
});
