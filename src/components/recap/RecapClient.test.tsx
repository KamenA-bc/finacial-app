import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ExpenseEntry, IncomeEntry } from '@/types';
import { parseRecapPeriod } from '@/lib/recap/period';

interface MockStoreState {
  incomeEntries: IncomeEntry[];
  expenseEntries: ExpenseEntry[];
  loadedYears: number[];
  isLoading: boolean;
  error: string | null;
  fetchTransactions: ReturnType<typeof vi.fn>;
  setUserId: ReturnType<typeof vi.fn>;
}

const {
  mockRouterBack,
  mockRouterPush,
  mockUseAuth,
  mockLogError,
  mockStoreState,
} = vi.hoisted(() => ({
  mockRouterBack: vi.fn(),
  mockRouterPush: vi.fn(),
  mockUseAuth: vi.fn(),
  mockLogError: vi.fn(),
  mockStoreState: {
    incomeEntries: [] as IncomeEntry[],
    expenseEntries: [] as ExpenseEntry[],
    loadedYears: [] as number[],
    isLoading: false as boolean,
    error: null as string | null,
    fetchTransactions: vi.fn(),
    setUserId: vi.fn(),
  } as MockStoreState,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    back: mockRouterBack,
    push: mockRouterPush,
  }),
}));

vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/store/transactionStore', () => ({
  useFinancialStore: <T,>(selector: (state: MockStoreState) => T): T =>
    selector(mockStoreState),
}));

vi.mock('@/lib/errorLogger', () => ({
  logError: mockLogError,
}));

import { RecapClient } from './RecapClient';

const YEAR_2026 = parseRecapPeriod('2026', new Date(2026, 11, 31))!;
const JAN_2026 = parseRecapPeriod('2026-01', new Date(2026, 11, 31))!;
const MAY_2026 = parseRecapPeriod('2026-05', new Date(2026, 11, 31))!;

describe('RecapClient', () => {
  const originalHistoryLengthDescriptor = Object.getOwnPropertyDescriptor(
    window.history,
    'length',
  );

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: 'user-123' },
      loading: false,
    });
    mockStoreState.incomeEntries = [];
    mockStoreState.expenseEntries = [];
    mockStoreState.loadedYears = [2026, 2025];
    mockStoreState.isLoading = false;
    mockStoreState.error = null;
    mockStoreState.fetchTransactions.mockResolvedValue(undefined);
    mockStoreState.setUserId.mockReset();
  });

  afterEach(() => {
    cleanup();
    if (originalHistoryLengthDescriptor) {
      Object.defineProperty(
        window.history,
        'length',
        originalHistoryLengthDescriptor,
      );
    }
  });

  it('renders RecapSkeleton while auth is loading', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: true });

    render(<RecapClient period={YEAR_2026} />);

    const skeleton = screen.getByTestId('recap-skeleton');
    expect(skeleton.getAttribute('aria-busy')).toBe('true');
    expect(mockStoreState.fetchTransactions).not.toHaveBeenCalled();
  });

  it('renders RecapSkeleton while required years are still loading', () => {
    mockStoreState.loadedYears = [2026];
    mockStoreState.isLoading = true;

    render(<RecapClient period={YEAR_2026} />);

    expect(screen.getByTestId('recap-skeleton')).toBeTruthy();
    expect(
      screen.getByTestId('recap-skeleton').getAttribute('aria-busy'),
    ).toBe('true');
  });

  it('fetches current and previous year in parallel for a full-year period', () => {
    render(<RecapClient period={YEAR_2026} />);

    expect(mockStoreState.setUserId).toHaveBeenCalledWith('user-123');
    expect(mockStoreState.fetchTransactions).toHaveBeenCalledTimes(2);
    expect(mockStoreState.fetchTransactions).toHaveBeenCalledWith(
      'user-123',
      2026,
    );
    expect(mockStoreState.fetchTransactions).toHaveBeenCalledWith(
      'user-123',
      2025,
    );
  });

  it('fetches previous year for January period and only current year for mid-year month', () => {
    const { rerender } = render(<RecapClient period={JAN_2026} />);

    expect(mockStoreState.fetchTransactions).toHaveBeenCalledTimes(2);
    expect(mockStoreState.fetchTransactions).toHaveBeenCalledWith(
      'user-123',
      2026,
    );
    expect(mockStoreState.fetchTransactions).toHaveBeenCalledWith(
      'user-123',
      2025,
    );

    mockStoreState.fetchTransactions.mockClear();
    rerender(<RecapClient period={MAY_2026} />);

    expect(mockStoreState.fetchTransactions).toHaveBeenCalledTimes(1);
    expect(mockStoreState.fetchTransactions).toHaveBeenCalledWith(
      'user-123',
      2026,
    );
  });

  it('renders the empty slide when there are no transactions for the period', async () => {
    render(<RecapClient period={YEAR_2026} />);

    await waitFor(() => {
      expect(
        screen.getByText('Още няма достатъчно записи за 2026'),
      ).toBeTruthy();
    });
  });

  it('navigates back on close when history has entries and falls back to /statistics otherwise', async () => {
    Object.defineProperty(window.history, 'length', {
      configurable: true,
      value: 3,
    });

    const { unmount } = render(<RecapClient period={YEAR_2026} />);

    const closeBtn = await screen.findByRole('button', { name: 'Затвори' });
    fireEvent.click(closeBtn);

    expect(mockRouterBack).toHaveBeenCalledTimes(1);
    expect(mockRouterPush).not.toHaveBeenCalled();

    unmount();
    vi.clearAllMocks();

    Object.defineProperty(window.history, 'length', {
      configurable: true,
      value: 1,
    });

    render(<RecapClient period={YEAR_2026} />);

    const closeBtnFallback = await screen.findByRole('button', {
      name: 'Затвори',
    });
    fireEvent.click(closeBtnFallback);

    expect(mockRouterPush).toHaveBeenCalledWith('/statistics');
    expect(mockRouterBack).not.toHaveBeenCalled();
  });

  it('wires SummarySlide hide-amounts toggle, ShareRecapButton, and Отначало replay', async () => {
    mockStoreState.incomeEntries = [
      {
        id: 'inc-1',
        date: '2026-05-02',
        amount: 2000,
        description: 'Заплата',
        isWorkIncome: false,
        isWithKami: false,
      },
    ];
    mockStoreState.expenseEntries = [];

    render(<RecapClient period={MAY_2026} />);

    // For income-only month without expenses, slides are: intro, bigPicture, summary (3 slides)
    await waitFor(() => {
      expect(screen.getByTestId('story-live-region').textContent).toBe(
        'Слайд 1 от 3',
      );
    });

    // Advance twice with ArrowRight to reach SummarySlide
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });

    await waitFor(() => {
      expect(screen.getByTestId('story-live-region').textContent).toBe(
        'Слайд 3 от 3',
      );
    });

    expect(screen.getByRole('button', { name: 'Сподели' })).toBeTruthy();

    const hideToggle = screen.getByRole('button', { name: 'Скрий сумите' });
    expect(hideToggle.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(hideToggle);
    expect(hideToggle.getAttribute('aria-pressed')).toBe('true');

    const replayButton = screen.getByRole('button', { name: 'Отначало' });
    fireEvent.click(replayButton);

    await waitFor(() => {
      expect(screen.getByTestId('story-live-region').textContent).toBe(
        'Слайд 1 от 3',
      );
    });
  });

  it('passes cobalt inkTone: light to StoryViewer when topCategory slide is active', async () => {
    mockStoreState.incomeEntries = [
      {
        id: 'inc-1',
        date: '2026-05-02',
        amount: 2000,
        description: 'Заплата',
        isWorkIncome: false,
        isWithKami: false,
      },
    ];
    mockStoreState.expenseEntries = [
      {
        id: 'exp-1',
        date: '2026-05-05',
        amount: 180,
        description: 'Вечеря',
        category: 'Eating out',
        isWorkExpense: false,
        isWithKami: false,
        isWithOthers: false,
      },
    ];

    render(<RecapClient period={MAY_2026} />);

    // Advance from intro (0) -> bigPicture (1) -> topCategory (2, cobalt)
    await waitFor(() => {
      expect(screen.getByTestId('story-live-region')).toBeTruthy();
    });

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });

    await waitFor(() => {
      const counter = screen.getByTestId('story-slide-counter');
      expect(counter.className).toContain('text-[#FAF8F4]/85');
      const closeButton = screen.getByRole('button', { name: 'Затвори' });
      expect(closeButton.className).toContain('text-[#FAF8F4]');
    });
  });

  it('surfaces store errors with friendly retry UI and PII-free logError metadata', async () => {
    mockStoreState.error = 'Supabase timeout';
    mockStoreState.loadedYears = [];

    render(<RecapClient period={YEAR_2026} />);

    expect(screen.getByTestId('recap-error-state')).toBeTruthy();
    expect(screen.getByText('Не успяхме да заредим обзора')).toBeTruthy();

    await waitFor(() => {
      expect(mockLogError).toHaveBeenCalledWith(
        'recap_load',
        expect.any(Error),
        { periodKey: '2026' },
      );
    });

    const retryButton = screen.getByRole('button', { name: 'Опитай отново' });
    expect(retryButton.className).toContain('min-h-[44px]');

    mockStoreState.fetchTransactions.mockClear();
    fireEvent.click(retryButton);

    expect(mockStoreState.fetchTransactions).toHaveBeenCalledTimes(2);
  });
});
