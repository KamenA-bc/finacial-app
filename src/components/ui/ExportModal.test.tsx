import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ExportModal } from './ExportModal';

const mockUseStatisticsData = vi.fn(() => ({ totalIncome: 0, totalExpenses: 0 }));
const mockExportToCsv = vi.fn();
const mockLogError = vi.fn();

vi.mock('@/store/transactionStore', () => ({
    useFinancialStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            incomeEntries: [],
            expenseEntries: [],
            selectedDate: '2026-12-30',
        }),
}));

vi.mock('@/hooks/useStatisticsData', () => ({
    useStatisticsData: () => mockUseStatisticsData(),
}));

vi.mock('@/lib/csvExport', () => ({
    exportToCsv: (...args: unknown[]) => mockExportToCsv(...args),
}));

vi.mock('@/lib/errorLogger', () => ({
    logError: (...args: unknown[]) => mockLogError(...args),
}));

describe('ExportModal', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        document.body.style.overflow = '';
        document.body.style.touchAction = '';
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('renders nothing and does not compute statistics when closed', () => {
        render(<ExportModal isOpen={false} onClose={vi.fn()} />);

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(mockUseStatisticsData).not.toHaveBeenCalled();
    });

    it('renders formats, Google Sheets helper, focuses close button, locks scroll, and restores scroll on unmount', () => {
        const { unmount } = render(<ExportModal isOpen={true} onClose={vi.fn()} />);

        const dialog = screen.getByRole('dialog', { name: 'Експорт на данни' });
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(screen.getByRole('menuitem', { name: /pdf/i })).toBeInTheDocument();
        expect(screen.getByRole('menuitem', { name: /excel/i })).toBeInTheDocument();
        expect(screen.getByRole('menuitem', { name: /csv/i })).toBeInTheDocument();
        expect(screen.getByText(/Как да импортирате в Google Sheets/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Затвори' })).toHaveFocus();
        expect(document.body.style.overflow).toBe('hidden');
        expect(document.body.style.touchAction).toBe('none');

        unmount();
        expect(document.body.style.overflow).toBe('');
        expect(document.body.style.touchAction).toBe('');
    });

    it('closes on × button click, backdrop click, and preempts sibling listeners on Escape', () => {
        const onClose = vi.fn();
        const siblingEscListener = vi.fn();
        document.addEventListener('keydown', siblingEscListener);

        render(<ExportModal isOpen={true} onClose={onClose} />);

        fireEvent.click(screen.getByRole('button', { name: 'Затвори' }));
        expect(onClose).toHaveBeenCalledTimes(1);

        const backdrop = screen.getByRole('presentation');
        fireEvent.click(backdrop);
        expect(onClose).toHaveBeenCalledTimes(2);

        // Clicking inside dialog must NOT trigger backdrop close
        fireEvent.click(screen.getByRole('dialog'));
        expect(onClose).toHaveBeenCalledTimes(2);

        fireEvent.keyDown(document, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(3);
        expect(siblingEscListener).not.toHaveBeenCalled();

        document.removeEventListener('keydown', siblingEscListener);
    });

    it('runs CSV export, disables duplicate taps during success window, and clears auto-close timer on unmount', () => {
        vi.useFakeTimers();
        const onClose = vi.fn();
        const { unmount } = render(<ExportModal isOpen={true} onClose={onClose} />);

        const csvBtn = screen.getByRole('menuitem', { name: /csv/i });
        fireEvent.click(csvBtn);
        expect(mockExportToCsv).toHaveBeenCalledTimes(1);
        expect(csvBtn).toBeDisabled();

        // Double-tap during success window is ignored
        fireEvent.click(csvBtn);
        expect(mockExportToCsv).toHaveBeenCalledTimes(1);

        // Unmounting before 650ms clears timer so onClose does not fire late
        unmount();
        act(() => {
            vi.advanceTimersByTime(1000);
        });
        expect(onClose).not.toHaveBeenCalled();
    });

    it('logs errors without closing when CSV export throws', () => {
        const onClose = vi.fn();
        mockExportToCsv.mockImplementationOnce(() => {
            throw new Error('csv boom');
        });

        render(<ExportModal isOpen={true} onClose={onClose} />);
        fireEvent.click(screen.getByRole('menuitem', { name: /csv/i }));

        expect(mockLogError).toHaveBeenCalledWith('exportCsv', expect.any(Error));
        expect(onClose).not.toHaveBeenCalled();
    });
});
