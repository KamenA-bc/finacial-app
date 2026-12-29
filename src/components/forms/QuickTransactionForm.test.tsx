import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QuickTransactionForm } from './QuickTransactionForm';

vi.mock('next/dynamic', () => ({
  default: () => {
    const MockScanner = ({
      isOpen,
      onClose,
      requireUserGesture,
    }: {
      isOpen: boolean;
      onClose: () => void;
      requireUserGesture?: boolean;
    }) =>
      isOpen ? (
        <div data-testid="mock-qr-modal" data-require-gesture={String(Boolean(requireUserGesture))}>
          <button type="button" onClick={onClose}>
            close-qr
          </button>
        </div>
      ) : null;
    return MockScanner;
  },
}));

vi.mock('@/store/transactionStore', () => ({
  useFinancialStore: (selector: (s: Record<string, unknown>) => unknown) =>
    selector({
      addExpense: vi.fn(),
      addIncome: vi.fn(),
      selectedDate: '2026-12-29',
      setSelectedDate: vi.fn(),
      error: null,
    }),
}));

vi.mock('@/store/toastStore', () => ({
  useToastStore: (selector: (s: Record<string, unknown>) => unknown) =>
    selector({ showToast: vi.fn() }),
}));

describe('QuickTransactionForm shortcuts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('defaults to the Income tab when no shortcut props are provided', () => {
    const onShortcutConsumed = vi.fn();
    render(<QuickTransactionForm onShortcutConsumed={onShortcutConsumed} />);

    expect(screen.getByText('Спечелена сума')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Добави приход' })).toBeInTheDocument();
    expect(onShortcutConsumed).not.toHaveBeenCalled();
  });

  it('opens on Expense tab when initialTab="expense" and calls onShortcutConsumed once', () => {
    const onShortcutConsumed = vi.fn();
    render(<QuickTransactionForm initialTab="expense" onShortcutConsumed={onShortcutConsumed} />);

    expect(screen.getByText('Категория')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Добави разход' })).toBeInTheDocument();
    expect(onShortcutConsumed).toHaveBeenCalledTimes(1);
  });

  it('opens QR scanner with requireUserGesture=true on initialScanIntent and resets it after close', () => {
    const onShortcutConsumed = vi.fn();
    render(
      <QuickTransactionForm
        initialTab="expense"
        initialScanIntent={true}
        onShortcutConsumed={onShortcutConsumed}
      />
    );

    const modal = screen.getByTestId('mock-qr-modal');
    expect(modal).toHaveAttribute('data-require-gesture', 'true');
    expect(onShortcutConsumed).toHaveBeenCalledTimes(1);

    // Close modal and re-open manually via QR button -> requireUserGesture should now be false
    fireEvent.click(screen.getByRole('button', { name: 'close-qr' }));
    expect(screen.queryByTestId('mock-qr-modal')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Сканирай касов бон с QR код' }));
    expect(screen.getByTestId('mock-qr-modal')).toHaveAttribute('data-require-gesture', 'false');
  });
});
