'use client';

import React, { useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { DateNavigator } from '@/components/ui/DateNavigator';
import { StatDisplay } from '@/components/ui/StatDisplay';
import { QuickTransactionForm } from '@/components/forms/QuickTransactionForm';
import { TransactionList } from '@/components/transactions/TransactionList';
import { ExportDropdown } from '@/components/ui/ExportDropdown';
import { useFinancialData } from '@/hooks/useFinancialData';
import { useAuth } from '@/components/auth/AuthProvider';
import { useFinancialStore } from '@/store/transactionStore';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton';
import { RecapEntryCard } from '@/components/recap/RecapEntryCard';
import { InstallAppCard } from '@/components/pwa/InstallAppCard';
import { logError } from '@/lib/errorLogger';
import { getMonthName, getCalendarMonthRange } from '@/lib/dateUtils';
import { NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS, getCurrencySymbol } from '@/lib/constants';

const CategoryChart = dynamic(
  () => import('@/components/charts/CategoryChart').then((mod) => mod.CategoryChart),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[260px] flex flex-col items-center justify-center select-none" aria-busy="true">
        <div className="w-36 h-36 rounded-full border-[10px] border-stone-100 animate-pulse flex items-center justify-center">
          <div className="w-16 h-3 rounded bg-stone-100" />
        </div>
        <div className="w-28 h-3 rounded bg-stone-100 animate-pulse mt-4" />
      </div>
    ),
  }
);

/** Elevated section card wrapper with soft border and subtle depth. */
const SectionCard = ({
  title,
  children,
  className = '',
  paddingClassName = 'p-4 sm:p-5',
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
  paddingClassName?: string;
}): React.ReactElement => (
  <div className={`bg-white rounded-2xl border border-stone-200/70 shadow-[0_1px_3px_rgba(0,0,0,0.03),0_1px_2px_rgba(0,0,0,0.02)] ${paddingClassName} ${className}`}>
    {title && (
      <h2 className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-3.5">
        {title}
      </h2>
    )}
    {children}
  </div>
);

const emptySubscribe = () => () => {};

export function DashboardClient(): React.ReactElement {
  const mounted = React.useSyncExternalStore(emptySubscribe, () => true, () => false);
  const searchParams = useSearchParams();
  const wantExpense = searchParams.get('tab') === 'expense';
  const wantScan = searchParams.get('scan') === '1';

  const handleShortcutConsumed = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      const hadTab = url.searchParams.has('tab');
      const hadScan = url.searchParams.has('scan');
      if (hadTab || hadScan) {
        url.searchParams.delete('tab');
        url.searchParams.delete('scan');
        window.history.replaceState(
          window.history.state,
          '',
          `${url.pathname}${url.search}${url.hash}`
        );
      }
    } catch (err) {
      logError('dashboard_shortcut_replace_state', err, {}, 'warning');
    }
  }, []);

  const { user, loading: authLoading } = useAuth();
  const fetchTransactions = useFinancialStore((s) => s.fetchTransactions);
  const setUserId = useFinancialStore((s) => s.setUserId);
  const isLoading = useFinancialStore((s) => s.isLoading);
  const storeError = useFinancialStore((s) => s.error);
  const loadedYears = useFinancialStore((s) => s.loadedYears);
  const selectedDate = useFinancialStore((s) => s.selectedDate);
  const filterScope = useFinancialStore((s) => s.transactionFilters.scope);

  const transactionsSectionTitle =
    filterScope === 'year'
      ? 'Годишни транзакции'
      : filterScope === 'month'
        ? 'Месечни транзакции'
        : 'Днешни транзакции';

  const currentYear = selectedDate && selectedDate.length >= 4
    ? parseInt(selectedDate.slice(0, 4), 10)
    : new Date().getFullYear();
  const isYearReady = loadedYears.includes(currentYear);

  useEffect(() => {
    if (user) {
      setUserId(user.id);
      fetchTransactions(user.id, currentYear);
    }
  }, [user, currentYear, setUserId, fetchTransactions]);

  const {
    dailyProfit,
    monthlyProfit,
    dailyIncome,
    dailyExpenses,
    monthlyIncome,
    monthlyExpenses,
  } = useFinancialData();

  // Compute month label from selected date
  const selectedMonth = new Date(`${selectedDate}T00:00:00`);
  const { start: monthStart, end: monthEnd } = getCalendarMonthRange(selectedDate);
  const monthLabel = `${getMonthName(selectedMonth.getMonth())} ${monthStart.slice(8)}–${monthEnd.slice(8)}`;

  const isInitialYearPending = Boolean(user) && !isYearReady && !storeError;
  const isShortcutDataReady = !user || isYearReady || Boolean(storeError);

  if (!mounted || authLoading || (!isYearReady && isLoading) || isInitialYearPending) {
    return <DashboardSkeleton />;
  }

  return (
    <>
      {/* ── Top Bar: Date Navigator + SaaS Export Action ────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2.5 sm:mb-4">
        <div className="flex-1">
          <DateNavigator />
        </div>
        <div className="hidden sm:flex justify-end">
          <ExportDropdown />
        </div>
      </div>

      {/* ── Profit Counters ──────────────────────────────────────────── */}
      <SectionCard paddingClassName="px-3 py-2.5 sm:p-5">
        <div className="grid grid-cols-2 divide-x divide-stone-100 sm:flex sm:flex-row sm:items-center sm:divide-x sm:divide-stone-100">
          {/* Daily */}
          <div className="min-w-0 pr-3 sm:pr-8 sm:flex-1">
            <StatDisplay
              label="Дневна печалба"
              value={dailyProfit}
              period="За избрания ден"
              date={selectedDate}
            />
            <div className="mt-1.5 sm:mt-3.5 flex flex-wrap items-center gap-1.5 sm:gap-2.5 text-[11px] sm:text-xs text-stone-500 leading-tight">
              <span className="inline-flex items-center gap-1 bg-emerald-50 px-1.5 sm:px-2 py-0.5 rounded-md border border-emerald-200/60 max-w-full">
                Приход:{' '}
                <span className="text-emerald-700 font-semibold tabular-nums truncate">
                  {getCurrencySymbol(selectedDate)}{dailyIncome.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 bg-rose-50 px-1.5 sm:px-2 py-0.5 rounded-md border border-rose-200/60 max-w-full">
                Разход:{' '}
                <span className="text-rose-700 font-semibold tabular-nums truncate">
                  {getCurrencySymbol(selectedDate)}{dailyExpenses.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}
                </span>
              </span>
            </div>
          </div>

          {/* Monthly */}
          <div className="min-w-0 pl-3 sm:pl-8 sm:flex-1">
            <StatDisplay
              label="Месечна печалба"
              value={monthlyProfit}
              period={monthLabel}
              date={selectedDate}
            />
            <div className="mt-1.5 sm:mt-3.5 flex flex-wrap items-center gap-1.5 sm:gap-2.5 text-[11px] sm:text-xs text-stone-500 leading-tight">
              <span className="inline-flex items-center gap-1 bg-emerald-50 px-1.5 sm:px-2 py-0.5 rounded-md border border-emerald-200/60 max-w-full">
                Приход:{' '}
                <span className="text-emerald-700 font-semibold tabular-nums truncate">
                  {getCurrencySymbol(selectedDate)}{monthlyIncome.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 bg-rose-50 px-1.5 sm:px-2 py-0.5 rounded-md border border-rose-200/60 max-w-full">
                Разход:{' '}
                <span className="text-rose-700 font-semibold tabular-nums truncate">
                  {getCurrencySymbol(selectedDate)}{monthlyExpenses.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}
                </span>
              </span>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* ── Main Grid: Unified Form + Chart/List ─────────────────────── */}
      <div className="mt-2.5 sm:mt-4 grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* LEFT: Quick Transaction Logger (2/5 width on desktop) */}
        <div className="lg:col-span-2 flex flex-col gap-4">
          <div className="order-2 lg:order-1 empty:hidden">
            <ErrorBoundary fallback={null} actionName="DashboardRecapEntryCard">
              <RecapEntryCard />
            </ErrorBoundary>
          </div>
          <SectionCard title="Бързо въвеждане" className="order-1 lg:order-2">
            <ErrorBoundary fallbackTitle="Неуспешно зареждане на формата" actionName="DashboardQuickTransactionForm">
              <QuickTransactionForm
                initialTab={wantExpense ? 'expense' : 'income'}
                initialScanIntent={wantScan}
                onShortcutConsumed={
                  isShortcutDataReady && (wantExpense || wantScan)
                    ? handleShortcutConsumed
                    : undefined
                }
              />
            </ErrorBoundary>
          </SectionCard>
        </div>

        {/* RIGHT: Chart + Transaction list (3/5 width on desktop) */}
        <div className="lg:col-span-3 flex flex-col gap-4">
          <SectionCard title="Анализ на разходите">
            <ErrorBoundary fallbackTitle="Неуспешно зареждане на графиката" actionName="DashboardCategoryChart">
              <CategoryChart />
            </ErrorBoundary>
          </SectionCard>
          <SectionCard title={transactionsSectionTitle}>
            <ErrorBoundary fallbackTitle="Неуспешно зареждане на списъка" actionName="DashboardTransactionList">
              <TransactionList />
            </ErrorBoundary>
          </SectionCard>
        </div>
      </div>

      {/* ── Mobile-only Export Action Strip ──────────────────────────── */}
      <div className="mt-4 flex justify-end sm:hidden">
        <ExportDropdown />
      </div>

      {/* ── Below-the-fold PWA Install Card (0.00 above-the-fold CLS) ── */}
      <div className="mt-4">
        <ErrorBoundary fallback={null} actionName="DashboardInstallAppCard">
          <InstallAppCard />
        </ErrorBoundary>
      </div>
    </>
  );
}
