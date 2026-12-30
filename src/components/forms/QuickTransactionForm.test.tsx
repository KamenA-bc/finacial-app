import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { ExpenseEntry, IncomeEntry } from '@/types';
import { QuickTransactionForm } from './QuickTransactionForm';

const mockAddExpense = vi.fn().mockResolvedValue(undefined);
const mockAddIncome = vi.fn().mockResolvedValue(undefined);
const mockSetSelectedDate = vi.fn();
const mockShowToast = vi.fn();

let mockExpenseEntries: ExpenseEntry[] | undefined = [];
let mockIncomeEntries: IncomeEntry[] | undefined = [];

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

vi.mock('@/store/transactionStore', () => {
  const getState = () => ({
    addExpense: mockAddExpense,
    addIncome: mockAddIncome,
    expenseEntries: mockExpenseEntries,
    incomeEntries: mockIncomeEntries,
    selectedDate: '2026-12-29',
    setSelectedDate: mockSetSelectedDate,
    error: null,
  });
  const useFinancialStore = (selector: (s: Record<string, unknown>) => unknown) =>
    selector(getState() as unknown as Record<string, unknown>);
  useFinancialStore.getState = getState;
  return { useFinancialStore };
});

vi.mock('@/store/toastStore', () => ({
  useToastStore: (selector: (s: Record<string, unknown>) => unknown) =>
    selector({ showToast: mockShowToast }),
}));

const SAMPLE_EXPENSES: ExpenseEntry[] = [
  {
    id: 'e1',
    date: '2026-12-20',
    amount: 42.5,
    description: 'Lidl',
    category: 'Магазини (Храна/Вода)',
    isWorkExpense: false,
    isWithKami: true,
    isWithOthers: false,
  },
  {
    id: 'e2',
    date: '2026-12-22',
    amount: 120,
    description: 'Хотел София',
    category: 'Фирмени разходи',
    isWorkExpense: true,
    isWithKami: false,
    isWithOthers: true,
  },
];

const SAMPLE_INCOMES: IncomeEntry[] = [
  {
    id: 'i1',
    date: '2026-12-20',
    amount: 1500,
    description: 'Фрийланс проект',
    isWorkIncome: true,
    isWithKami: false,
  },
];

describe('QuickTransactionForm shortcuts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExpenseEntries = [];
    mockIncomeEntries = [];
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

describe('QuickTransactionForm decimal input & progressive inline math strip', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExpenseEntries = [];
    mockIncomeEntries = [];
  });

  it('uses text/decimal inputs and reveals math toolbar progressively on focus', () => {
    render(<QuickTransactionForm />);

    const incomeInput = screen.getByLabelText('Спечелена сума');
    expect(incomeInput).toHaveAttribute('type', 'text');
    expect(incomeInput).toHaveAttribute('inputmode', 'decimal');
    expect(screen.queryByRole('toolbar', { name: 'Бързи изчисления' })).not.toBeInTheDocument();

    fireEvent.focus(incomeInput);
    expect(screen.getByRole('toolbar', { name: 'Бързи изчисления' })).toBeInTheDocument();

    fireEvent.blur(incomeInput);
    expect(screen.queryByRole('toolbar', { name: 'Бързи изчисления' })).not.toBeInTheDocument();
  });

  it('supports Bulgarian comma decimals, inline addition preview, = evaluation, and ÷2 split', async () => {
    render(<QuickTransactionForm initialTab="expense" />);

    const amountInput = screen.getByLabelText('Сума') as HTMLInputElement;
    expect(amountInput).toHaveAttribute('type', 'text');
    expect(amountInput).toHaveAttribute('inputmode', 'decimal');

    fireEvent.focus(amountInput);
    fireEvent.change(amountInput, { target: { value: '12,50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Събиране (+)' }));
    fireEvent.change(amountInput, { target: { value: `${amountInput.value}4,20` } });

    expect(screen.getByText(/16,70\s*€/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Изчисли сумата' }));
    await waitFor(() => {
      expect(amountInput.value).toBe('16.70');
    });

    fireEvent.change(amountInput, { target: { value: '38,40' } });
    fireEvent.click(screen.getByRole('button', { name: 'Раздели на 2' }));
    await waitFor(() => {
      expect(amountInput.value).toBe('19.20');
    });
  });

  it('submits evaluated numeric amount and validates invalid/zero expressions with Bulgarian messages', async () => {
    render(<QuickTransactionForm />);

    const amountInput = screen.getByLabelText('Спечелена сума');
    const submitBtn = screen.getByRole('button', { name: 'Добави приход' });

    fireEvent.change(amountInput, { target: { value: '12++' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByText('Моля, въведете валидно число')).toBeInTheDocument();
    expect(mockAddIncome).not.toHaveBeenCalled();

    fireEvent.change(amountInput, { target: { value: '0' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByText('Сумата трябва да е по-голяма от 0')).toBeInTheDocument();
    expect(mockAddIncome).not.toHaveBeenCalled();

    fireEvent.change(amountInput, { target: { value: '12,50 + 7,50' } });
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(mockAddIncome).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 20 })
      );
    });
  });

  it('keeps math toolbar open when focus moves inside toolbar, auto-evaluates on blur, and guards operator states', async () => {
    render(<QuickTransactionForm />);

    const amountInput = screen.getByLabelText('Спечелена сума') as HTMLInputElement;
    fireEvent.focus(amountInput);

    // Operator buttons are disabled on empty, sole "-", and trailing dot
    const plusBtn = screen.getByRole('button', { name: 'Събиране (+)' });
    expect(plusBtn).toBeDisabled();

    fireEvent.change(amountInput, { target: { value: '-' } });
    expect(plusBtn).toBeDisabled();

    fireEvent.change(amountInput, { target: { value: '12.' } });
    expect(plusBtn).toBeDisabled();

    fireEvent.change(amountInput, { target: { value: '12,50+4,20' } });
    expect(plusBtn).not.toBeDisabled();

    // Moving focus to a toolbar button must NOT collapse the toolbar
    fireEvent.blur(amountInput, { relatedTarget: plusBtn });
    expect(screen.getByRole('toolbar', { name: 'Бързи изчисления' })).toBeInTheDocument();

    // Blurring outside the toolbar evaluates the compound expression and closes the strip
    fireEvent.blur(amountInput, { relatedTarget: document.body });
    await waitFor(() => {
      expect(amountInput.value).toBe('16.70');
    });
    expect(screen.queryByRole('toolbar', { name: 'Бързи изчисления' })).not.toBeInTheDocument();
  });
});

describe('QuickTransactionForm 0ms description autocomplete', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExpenseEntries = SAMPLE_EXPENSES;
    mockIncomeEntries = SAMPLE_INCOMES;
  });

  it('shows matching expense suggestions and auto-fills category and flags on click', async () => {
    render(<QuickTransactionForm initialTab="expense" />);

    const descInput = screen.getByLabelText('Описание') as HTMLInputElement;
    fireEvent.focus(descInput);
    fireEvent.change(descInput, { target: { value: 'li' } });

    const listbox = screen.getByRole('listbox', { name: 'Предложения за описание' });
    expect(listbox).toBeInTheDocument();
    const option = screen.getByRole('option', { name: /Lidl/i });
    expect(option).toHaveTextContent('Магазини (Храна/Вода)');
    expect(option).toHaveTextContent('Kami');

    fireEvent.pointerDown(option);
    fireEvent.click(option);

    await waitFor(() => {
      expect(descInput.value).toBe('Lidl');
    });
    expect(screen.getByLabelText('Категория')).toHaveValue('Магазини (Храна/Вода)');
    expect(screen.getByRole('button', { name: 'Kami' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Работни' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports ArrowDown + Enter selection without submitting and Escape dismissal', async () => {
    render(<QuickTransactionForm initialTab="expense" />);

    const descInput = screen.getByLabelText('Описание') as HTMLInputElement;
    fireEvent.focus(descInput);
    fireEvent.change(descInput, { target: { value: 'хот' } });

    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(descInput, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.keyDown(descInput, { key: 'ArrowDown' });
    expect(screen.getByRole('option', { name: /Хотел София/i })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    fireEvent.keyDown(descInput, { key: 'Enter' });

    await waitFor(() => {
      expect(descInput.value).toBe('Хотел София');
    });
    expect(screen.getByLabelText('Категория')).toHaveValue('Фирмени разходи');
    expect(screen.getByRole('button', { name: 'Работни' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'С Други' })).toHaveAttribute('aria-pressed', 'true');
    expect(mockAddExpense).not.toHaveBeenCalled();
  });

  it('supports income autocomplete predicting isWorkIncome and handles undefined store arrays safely', async () => {
    const { unmount } = render(<QuickTransactionForm />);

    const incomeDesc = screen.getByLabelText(/Описание/) as HTMLInputElement;
    fireEvent.focus(incomeDesc);
    const option = screen.getByRole('option', { name: /Фрийланс проект/i });
    expect(option).toHaveTextContent('Работен приход');
    fireEvent.click(option);

    await waitFor(() => {
      expect(incomeDesc.value).toBe('Фрийланс проект');
    });
    expect(screen.getByRole('button', { name: 'Работен приход' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    unmount();

    mockExpenseEntries = undefined;
    mockIncomeEntries = undefined;
    render(<QuickTransactionForm initialTab="expense" />);
    const emptyDesc = screen.getByLabelText('Описание');
    fireEvent.focus(emptyDesc);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
