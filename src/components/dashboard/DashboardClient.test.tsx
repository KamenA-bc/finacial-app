import React, { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { DashboardClient } from './DashboardClient';

let mockSearch = '';
let mockUser: { id: string } | null = null;
let mockStoreState = {
  fetchTransactions: vi.fn(),
  setUserId: vi.fn(),
  isLoading: false,
  error: null as string | null,
  loadedYears: [2026] as number[],
  selectedDate: '2026-12-29',
  transactionFilters: { scope: 'day' },
};

vi.mock('@/lib/errorLogger', () => ({
  logError: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

vi.mock('next/dynamic', () => ({
  default: () => () => <div data-testid="mock-chart" />,
}));

vi.mock('@/components/ui/DateNavigator', () => ({ DateNavigator: () => <div /> }));
vi.mock('@/components/ui/StatDisplay', () => ({ StatDisplay: () => <div /> }));
vi.mock('@/components/transactions/TransactionList', () => ({ TransactionList: () => <div /> }));
vi.mock('@/components/ui/ExportDropdown', () => ({ ExportDropdown: () => <div /> }));
vi.mock('@/components/recap/RecapEntryCard', () => ({ RecapEntryCard: () => <div /> }));
vi.mock('@/components/dashboard/DashboardSkeleton', () => ({
  DashboardSkeleton: () => <div data-testid="dashboard-skeleton" />,
}));
vi.mock('@/components/pwa/InstallAppCard', () => ({
  InstallAppCard: () => <div data-testid="install-app-card" />,
}));

vi.mock('@/components/forms/QuickTransactionForm', () => ({
  QuickTransactionForm: ({
    initialTab,
    initialScanIntent,
    onShortcutConsumed,
  }: {
    initialTab?: string;
    initialScanIntent?: boolean;
    onShortcutConsumed?: () => void;
  }) => {
    useEffect(() => {
      if ((initialTab === 'expense' || initialScanIntent) && onShortcutConsumed) {
        onShortcutConsumed();
      }
    }, [initialTab, initialScanIntent, onShortcutConsumed]);

    return (
      <div
        data-testid="mock-quick-form"
        data-initial-tab={initialTab}
        data-initial-scan={String(Boolean(initialScanIntent))}
      />
    );
  },
}));

vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ user: mockUser, loading: false }),
}));

vi.mock('@/hooks/useFinancialData', () => ({
  useFinancialData: () => ({
    dailyProfit: 0,
    monthlyProfit: 0,
    dailyIncome: 0,
    dailyExpenses: 0,
    monthlyIncome: 0,
    monthlyExpenses: 0,
  }),
}));

vi.mock('@/store/transactionStore', () => ({
  useFinancialStore: (selector: (s: Record<string, unknown>) => unknown) =>
    selector(mockStoreState as unknown as Record<string, unknown>),
}));

describe('DashboardClient shortcut allowlist & history preservation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearch = '';
    mockUser = null;
    mockStoreState = {
      fetchTransactions: vi.fn(),
      setUserId: vi.fn(),
      isLoading: false,
      error: null,
      loadedYears: [2026],
      selectedDate: '2026-12-29',
      transactionFilters: { scope: 'day' },
    };
    window.history.replaceState({ __NA: true, custom: 42 }, '', '/');
  });

  it('strips only tab and scan while preserving unrelated query params, hash, and history.state', () => {
    mockSearch = 'tab=expense&scan=1&keep=1';
    window.history.replaceState({ __NA: true, custom: 42 }, '', '/?tab=expense&scan=1&keep=1#section');
    const spy = vi.spyOn(window.history, 'replaceState');

    render(<DashboardClient />);

    const form = screen.getByTestId('mock-quick-form');
    expect(form).toHaveAttribute('data-initial-tab', 'expense');
    expect(form).toHaveAttribute('data-initial-scan', 'true');
    expect(screen.getByTestId('install-app-card')).toBeInTheDocument();

    expect(spy).toHaveBeenCalledWith({ __NA: true, custom: 42 }, '', '/?keep=1#section');
    expect(window.location.search).toBe('?keep=1');
    expect(window.location.hash).toBe('#section');
    expect(window.history.state).toEqual({ __NA: true, custom: 42 });
  });

  it('ignores non-allowlisted tab and scan values', () => {
    mockSearch = 'tab=evil&scan=2&keep=1';
    window.history.replaceState({ keepState: true }, '', '/?tab=evil&scan=2&keep=1');

    render(<DashboardClient />);

    const form = screen.getByTestId('mock-quick-form');
    expect(form).toHaveAttribute('data-initial-tab', 'income');
    expect(form).toHaveAttribute('data-initial-scan', 'false');
    expect(window.location.search).toBe('?tab=evil&scan=2&keep=1');
  });

  it('keeps DashboardSkeleton until initial authenticated year loads so shortcuts are not dropped', () => {
    mockUser = { id: 'real-user' };
    mockSearch = 'tab=expense&scan=1';
    mockStoreState.isLoading = false;
    mockStoreState.loadedYears = [];
    window.history.replaceState({ cold: true }, '', '/?tab=expense&scan=1');

    const { rerender } = render(<DashboardClient />);
    // Before fetchTransactions sets isLoading=true, skeleton must remain mounted and URL intact
    expect(screen.getByTestId('dashboard-skeleton')).toBeInTheDocument();
    expect(window.location.search).toBe('?tab=expense&scan=1');

    // Once loading starts, still skeleton and URL intact
    mockStoreState.isLoading = true;
    rerender(<DashboardClient />);
    expect(screen.getByTestId('dashboard-skeleton')).toBeInTheDocument();
    expect(window.location.search).toBe('?tab=expense&scan=1');

    // Once initial year resolves, form mounts with shortcut intents intact and cleans URL
    mockStoreState.isLoading = false;
    mockStoreState.loadedYears = [2026];
    rerender(<DashboardClient />);
    const form = screen.getByTestId('mock-quick-form');
    expect(form).toHaveAttribute('data-initial-tab', 'expense');
    expect(form).toHaveAttribute('data-initial-scan', 'true');
    expect(window.location.search).toBe('');
  });

  it('uses compact 2-column mobile KPI layout, desktop-only top export slot, and reordered recap card', () => {
    const { container } = render(<DashboardClient />);

    const kpiGrid = container.querySelector('.grid.grid-cols-2');
    expect(kpiGrid).toBeInTheDocument();

    const desktopExportWrapper = container.querySelector('.hidden.sm\\:flex.justify-end');
    expect(desktopExportWrapper).toBeInTheDocument();

    const mobileExportWrapper = container.querySelector('.mt-4.flex.justify-end.sm\\:hidden');
    expect(mobileExportWrapper).not.toBeInTheDocument();

    const quickEntryCard = screen.getByText('Бързо въвеждане').closest('div');
    expect(quickEntryCard).toHaveClass('order-1', 'lg:order-2');

    const recapWrapper = container.querySelector('.order-2.lg\\:order-1');
    expect(recapWrapper).toBeInTheDocument();
  });
});
