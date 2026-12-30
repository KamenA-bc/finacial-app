'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
    Cancel01Icon,
    File01Icon,
    GridTableIcon,
    Csv01Icon,
    InformationCircleIcon,
    CheckmarkCircle02Icon,
    Loading03Icon,
} from '@hugeicons/core-free-icons';
import { AppIcon, IconSquircle } from '@/components/ui/AppIcon';
import { useFinancialStore } from '@/store/transactionStore';
import { useStatisticsData } from '@/hooks/useStatisticsData';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { exportToCsv } from '@/lib/csvExport';
import { logError } from '@/lib/errorLogger';
import { useToastStore } from '@/store/toastStore';

type ExportFormat = 'pdf' | 'excel' | 'csv';

const SUCCESS_CLOSE_DELAY_MS = 650;

export interface ExportModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Optional year override (defaults to selectedDate year). */
    year?: number;
}

interface ExportModalContentProps {
    year: number;
    onClose: () => void;
}

/**
 * Inner content mounts only when the modal is open so `useStatisticsData(year)`
 * does not recompute annual statistics during normal dashboard browsing.
 */
const ExportModalContent = ({
    year,
    onClose,
}: ExportModalContentProps): React.ReactElement => {
    const incomeEntries = useFinancialStore((s) => s.incomeEntries);
    const expenseEntries = useFinancialStore((s) => s.expenseEntries);
    const stats = useStatisticsData(year);

    const [loadingFormat, setLoadingFormat] = useState<ExportFormat | null>(null);
    const [doneFormat, setDoneFormat] = useState<ExportFormat | null>(null);
    const closeBtnRef = useRef<HTMLButtonElement>(null);
    const isMountedRef = useRef(true);
    const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const isBusy = loadingFormat !== null || doneFormat !== null;

    useEffect(() => {
        isMountedRef.current = true;
        closeBtnRef.current?.focus({ preventScroll: true });

        return () => {
            isMountedRef.current = false;
            if (closeTimerRef.current !== null) {
                clearTimeout(closeTimerRef.current);
                closeTimerRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        const handleEsc = (e: KeyboardEvent): void => {
            if (e.key === 'Escape') {
                e.stopImmediatePropagation();
                onClose();
            }
        };
        document.addEventListener('keydown', handleEsc, true);
        return () => document.removeEventListener('keydown', handleEsc, true);
    }, [onClose]);

    const scheduleClose = (): void => {
        if (!isMountedRef.current) return;
        if (closeTimerRef.current !== null) {
            clearTimeout(closeTimerRef.current);
        }
        closeTimerRef.current = setTimeout(() => {
            closeTimerRef.current = null;
            if (isMountedRef.current) onClose();
        }, SUCCESS_CLOSE_DELAY_MS);
    };

    const handleExportPdf = async (): Promise<void> => {
        if (isBusy) return;
        setLoadingFormat('pdf');

        try {
            const { exportToPdf } = await import('@/lib/pdfExport');
            await exportToPdf(stats, year);
            if (!isMountedRef.current) return;
            setDoneFormat('pdf');
            scheduleClose();
        } catch (err) {
            logError('exportPdf', err, { year });
            useToastStore
                .getState()
                .showToast('Възникна грешка при генериране на PDF файл', 'error');
        } finally {
            if (isMountedRef.current) setLoadingFormat(null);
        }
    };

    const handleExportExcel = async (): Promise<void> => {
        if (isBusy) return;
        setLoadingFormat('excel');

        try {
            const { exportToExcel } = await import('@/lib/excelExport');
            await exportToExcel(incomeEntries, expenseEntries, year);
            if (!isMountedRef.current) return;
            setDoneFormat('excel');
            scheduleClose();
        } catch (err) {
            logError('exportExcel', err, { year });
            useToastStore
                .getState()
                .showToast('Възникна грешка при генериране на Excel файл', 'error');
        } finally {
            if (isMountedRef.current) setLoadingFormat(null);
        }
    };

    const handleExportCsv = (): void => {
        if (isBusy) return;
        setLoadingFormat('csv');

        try {
            exportToCsv(incomeEntries, expenseEntries);
            setDoneFormat('csv');
            scheduleClose();
        } catch (err) {
            logError('exportCsv', err);
            useToastStore
                .getState()
                .showToast('Възникна грешка при експортиране на CSV файл', 'error');
        } finally {
            if (isMountedRef.current) setLoadingFormat(null);
        }
    };

    const renderStatusIcon = (
        format: ExportFormat,
        fallback: React.ReactElement
    ): React.ReactElement => {
        if (loadingFormat === format) {
            return <AppIcon icon={Loading03Icon} size={15} className="animate-spin" />;
        }
        if (doneFormat === format) {
            return <AppIcon icon={CheckmarkCircle02Icon} size={15} className="text-emerald-600" />;
        }
        return fallback;
    };

    return (
        <div
            role="presentation"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
            className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-stone-900/45 backdrop-blur-[3px] overscroll-contain touch-none animate-[fadeSlideIn_160ms_cubic-bezier(0.23,1,0.32,1)]"
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="export-modal-title"
                className="w-full max-w-[340px] bg-white rounded-2xl border border-stone-200/80 shadow-xl overflow-hidden animate-[toastSlideInTop_220ms_cubic-bezier(0.23,1,0.32,1)]"
            >
                {/* Header */}
                <div className="flex items-center justify-between pl-4 pr-2 py-3 border-b border-stone-100">
                    <div className="min-w-0">
                        <h2
                            id="export-modal-title"
                            className="text-[15px] font-bold tracking-tight text-stone-900"
                        >
                            Експорт на данни
                        </h2>
                        <p className="text-[11px] text-stone-500">
                            Изберете формат за изтегляне
                        </p>
                    </div>
                    <button
                        ref={closeBtnRef}
                        type="button"
                        onClick={onClose}
                        aria-label="Затвори"
                        className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition-transform duration-150 active:scale-[0.95] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                    >
                        <AppIcon icon={Cancel01Icon} size={18} />
                    </button>
                </div>

                {/* Format options */}
                <div className="p-2 flex flex-col gap-1" role="menu" aria-orientation="vertical">
                    <button
                        type="button"
                        onClick={handleExportPdf}
                        disabled={isBusy}
                        role="menuitem"
                        className="w-full min-h-[52px] flex items-center gap-3 p-2.5 rounded-xl text-left border border-transparent hover:bg-stone-50 hover:border-stone-200/70 transition-transform duration-150 active:scale-[0.98] disabled:opacity-60 disabled:cursor-wait cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                    >
                        <IconSquircle
                            size="md"
                            className="bg-rose-50 text-rose-600 border-rose-200/70 flex-shrink-0"
                        >
                            {renderStatusIcon('pdf', <AppIcon icon={File01Icon} size={15} />)}
                        </IconSquircle>
                        <div className="min-w-0">
                            <div className="text-[13px] font-semibold text-stone-800 flex flex-wrap items-center gap-1.5">
                                <span>Годишен PDF отчет</span>
                                <span className="text-[10px] font-semibold text-rose-600 bg-rose-50 border border-rose-200/60 px-1.5 py-0.5 rounded-md tabular-nums">
                                    {year}&nbsp;г.
                                </span>
                            </div>
                            <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">
                                Векторни графики, KPI карти и анализи
                            </p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={handleExportExcel}
                        disabled={isBusy}
                        role="menuitem"
                        className="w-full min-h-[52px] flex items-center gap-3 p-2.5 rounded-xl text-left border border-transparent hover:bg-stone-50 hover:border-stone-200/70 transition-transform duration-150 active:scale-[0.98] disabled:opacity-60 disabled:cursor-wait cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                    >
                        <IconSquircle
                            size="md"
                            className="bg-emerald-50 text-emerald-600 border-emerald-200/70 flex-shrink-0"
                        >
                            {renderStatusIcon('excel', <AppIcon icon={GridTableIcon} size={15} />)}
                        </IconSquircle>
                        <div className="min-w-0">
                            <div className="text-[13px] font-semibold text-stone-800 flex flex-wrap items-center gap-1.5">
                                <span>Excel (.xlsx)</span>
                                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-1.5 py-0.5 rounded-md">
                                    Google Sheets
                                </span>
                            </div>
                            <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">
                                12 месечни раздела с форматирани таблици
                            </p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={isBusy}
                        role="menuitem"
                        className="w-full min-h-[52px] flex items-center gap-3 p-2.5 rounded-xl text-left border border-transparent hover:bg-stone-50 hover:border-stone-200/70 transition-transform duration-150 active:scale-[0.98] disabled:opacity-60 disabled:cursor-wait cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                    >
                        <IconSquircle
                            size="md"
                            className="bg-blue-50 text-blue-600 border-blue-200/70 flex-shrink-0"
                        >
                            {renderStatusIcon('csv', <AppIcon icon={Csv01Icon} size={15} />)}
                        </IconSquircle>
                        <div className="min-w-0">
                            <div className="text-[13px] font-semibold text-stone-800">
                                CSV Файл (.csv)
                            </div>
                            <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">
                                Сурови данни за последните 30 дни
                            </p>
                        </div>
                    </button>
                </div>

                {/* Compact Helper Guide */}
                <div className="mx-3 mb-3 p-3 rounded-xl bg-stone-50 border border-stone-200/70">
                    <p className="text-[11px] font-bold text-stone-700 flex items-center gap-1.5 mb-1.5">
                        <AppIcon icon={InformationCircleIcon} size={13} className="text-stone-500 flex-shrink-0" />
                        <span>Как да импортирате в Google Sheets</span>
                    </p>
                    <ol className="text-[10.5px] text-stone-500 leading-relaxed list-decimal list-inside space-y-0.5">
                        <li>
                            Отворете <span className="font-semibold text-stone-700">drive.google.com</span> или{' '}
                            <span className="font-semibold text-stone-700">Google Sheets</span>
                        </li>
                        <li>
                            Изберете <span className="font-semibold text-stone-700">File › Import</span> (Файл › Импортиране)
                        </li>
                        <li>
                            Качете изтегления <span className="font-semibold text-emerald-700">.xlsx</span> или{' '}
                            <span className="font-semibold text-blue-600">.csv</span> файл
                        </li>
                    </ol>
                </div>
            </div>
        </div>
    );
};

/**
 * Centered Export modal dialog that locks background scroll/interaction
 * until dismissed via × button, backdrop click, or Escape key.
 */
export const ExportModal = ({
    isOpen,
    onClose,
    year: propYear,
}: ExportModalProps): React.ReactElement | null => {
    const selectedDate = useFinancialStore((s) => s.selectedDate);
    useBodyScrollLock(isOpen);

    if (!isOpen) return null;

    const year =
        propYear ??
        (selectedDate && selectedDate.length >= 4
            ? parseInt(selectedDate.slice(0, 4), 10)
            : new Date().getFullYear());

    return <ExportModalContent year={year} onClose={onClose} />;
};
