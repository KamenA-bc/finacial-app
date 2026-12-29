'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircleIcon,
  ArrowLeft01Icon,
  Cancel01Icon,
  Refresh01Icon,
} from '@hugeicons/core-free-icons';
import { useAuth } from '@/components/auth/AuthProvider';
import { RecapSkeleton } from '@/components/recap/RecapSkeleton';
import { ShareRecapButton } from '@/components/recap/ShareRecapButton';
import { SLIDE_REGISTRY } from '@/components/recap/slideRegistry';
import { SummarySlide } from '@/components/recap/slides/SummarySlide';
import { EDITORIAL_THEMES } from '@/components/recap/themes';
import type { StorySlide } from '@/components/story/StoryViewer';
import { AppIcon, IconSquircle } from '@/components/ui/AppIcon';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { toISODateString } from '@/lib/dateUtils';
import { logError } from '@/lib/errorLogger';
import {
  buildSlides,
  computeRecap,
  formatPeriodLabel,
  getPreviousPeriod,
  type RecapPeriod,
} from '@/lib/recap';
import { useFinancialStore } from '@/store/transactionStore';

const StoryViewer = dynamic(
  () => import('@/components/story/StoryViewer').then((m) => m.StoryViewer),
  {
    ssr: false,
    loading: () => <RecapSkeleton />,
  },
);

export interface RecapClientProps {
  readonly period: RecapPeriod;
}

interface RecapErrorViewProps {
  readonly periodLabel: string;
  readonly onClose: () => void;
  readonly onRetry: () => void;
}

function RecapErrorView({
  periodLabel,
  onClose,
  onRetry,
}: RecapErrorViewProps): React.ReactElement {
  return (
    <div
      role="alert"
      data-testid="recap-error-state"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#F6F2EA] sm:bg-[#E7E2D8] sm:p-4"
    >
      <div className="relative flex h-dvh w-full flex-col justify-between overflow-hidden bg-[#F6F2EA] p-6 text-[#141413] sm:aspect-[9/16] sm:h-[min(860px,calc(100dvh-2rem))] sm:w-auto sm:max-w-[calc(100vw-2rem)] sm:rounded-[28px] sm:shadow-[0_24px_64px_rgba(20,20,19,0.18)] sm:ring-1 sm:ring-stone-900/12">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            aria-label="Затвори"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#141413]/15 bg-[#FAF8F4] text-[#141413] transition-transform duration-150 hover:bg-white active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:outline-none"
          >
            <AppIcon
              icon={Cancel01Icon}
              size={18}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="mx-auto flex w-full max-w-[360px] flex-1 flex-col items-center justify-center gap-4 text-center">
          <IconSquircle
            size="lg"
            className="border-rose-200/80 bg-rose-50 text-rose-600"
          >
            <AppIcon
              icon={AlertCircleIcon}
              size={22}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </IconSquircle>

          <h1 className="text-xl font-bold tracking-tight text-balance text-stone-900">
            Не успяхме да заредим обзора
          </h1>

          <p className="text-sm leading-relaxed text-pretty text-stone-600">
            {`Възникна проблем при зареждането на данните за ${periodLabel}. Провери връзката си и опитай отново.`}
          </p>

          <div className="mt-2 flex w-full flex-col gap-2.5">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border-2 border-[#141413] bg-[#141413] px-4 py-2.5 text-sm font-semibold text-[#FAF8F4] transition-transform duration-150 hover:bg-[#141413]/90 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:outline-none"
            >
              <AppIcon
                icon={Refresh01Icon}
                size={16}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Опитай отново</span>
            </button>

            <Link
              href="/statistics"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border-2 border-[#141413]/20 bg-[#FAF8F4] px-4 py-2.5 text-sm font-semibold text-[#141413] transition-transform duration-150 hover:bg-white active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:outline-none"
            >
              <AppIcon
                icon={ArrowLeft01Icon}
                size={16}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Към статистиката</span>
            </Link>
          </div>
        </div>

        <div className="h-4" aria-hidden="true" />
      </div>
    </div>
  );
}

export function RecapClient({ period }: RecapClientProps): React.ReactElement {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const incomeEntries = useFinancialStore((s) => s.incomeEntries);
  const expenseEntries = useFinancialStore((s) => s.expenseEntries);
  const loadedYears = useFinancialStore((s) => s.loadedYears);
  const isStoreLoading = useFinancialStore((s) => s.isLoading);
  const storeError = useFinancialStore((s) => s.error);
  const fetchTransactions = useFinancialStore((s) => s.fetchTransactions);
  const setUserId = useFinancialStore((s) => s.setUserId);

  const [hideAmounts, setHideAmounts] = useState(false);
  const [replayKey, setReplayKey] = useState(0);
  const [retryNonce, setRetryNonce] = useState(0);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const lastLoggedErrorRef = useRef<string | null>(null);

  const previousPeriod = useMemo(() => getPreviousPeriod(period), [period]);

  const requiredYears = useMemo(
    () =>
      previousPeriod.year !== period.year
        ? [period.year, previousPeriod.year]
        : [period.year],
    [period.year, previousPeriod.year],
  );

  useEffect(() => {
    if (!user) return;

    let cancelled = false;
    setUserId(user.id);

    Promise.all(
      requiredYears.map((year) => fetchTransactions(user.id, year)),
    ).catch((err: unknown) => {
      if (cancelled) return;
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Неуспешно зареждане на данните.';
      const signature = `reject:${period.key}:${retryNonce}:${message}`;
      if (lastLoggedErrorRef.current !== signature) {
        lastLoggedErrorRef.current = signature;
        logError('recap_load', err, { periodKey: period.key });
      }
      setFetchError(message);
    });

    return () => {
      cancelled = true;
    };
  }, [
    user,
    requiredYears,
    period.key,
    retryNonce,
    setUserId,
    fetchTransactions,
  ]);

  useEffect(() => {
    if (!storeError) return;
    const signature = `store:${period.key}:${retryNonce}:${storeError}`;
    if (lastLoggedErrorRef.current !== signature) {
      lastLoggedErrorRef.current = signature;
      logError('recap_load', new Error(storeError), { periodKey: period.key });
    }
  }, [storeError, period.key, retryNonce]);

  const handleClose = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/statistics');
    }
  }, [router]);

  const handleRetry = useCallback(() => {
    lastLoggedErrorRef.current = null;
    setFetchError(null);
    setRetryNonce((n) => n + 1);
  }, []);

  const handleReplay = useCallback(() => {
    setReplayKey((k) => k + 1);
  }, []);

  const todayKey = toISODateString(new Date());

  const recap = useMemo(() => {
    const [year, month, day] = todayKey.split('-').map(Number);
    const today = new Date(year, month - 1, day);
    return computeRecap({
      income: incomeEntries,
      expenses: expenseEntries,
      period,
      previousIncome: incomeEntries,
      previousExpenses: expenseEntries,
      today,
    });
  }, [incomeEntries, expenseEntries, period, todayKey]);

  const slideDescriptors = useMemo(() => buildSlides(recap), [recap]);

  const storySlides = useMemo<readonly StorySlide[]>(() => {
    return slideDescriptors.map((descriptor) => {
      const entry = SLIDE_REGISTRY[descriptor.kind];
      const theme = EDITORIAL_THEMES[entry.theme];
      const SlideComponent = entry.component;

      return {
        id: descriptor.id,
        autoAdvance: descriptor.autoAdvance,
        className: theme.bg,
        inkTone: theme.inkTone,
        render: ({ isActive, reducedMotion }) => {
          if (descriptor.kind === 'summary') {
            return (
              <SummarySlide
                recap={recap}
                isActive={isActive}
                reducedMotion={reducedMotion}
                hideAmounts={hideAmounts}
                onHideAmountsChange={setHideAmounts}
                actions={
                  <>
                    <ShareRecapButton
                      recap={recap}
                      hideAmounts={hideAmounts}
                    />
                    <button
                      type="button"
                      onClick={handleReplay}
                      data-story-interactive="true"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#141413]/20 bg-[#FAF8F4] px-4 py-2.5 text-sm font-semibold text-[#141413] transition-transform duration-150 hover:bg-white active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-[#141413]/40 focus-visible:outline-none"
                    >
                      <AppIcon
                        icon={Refresh01Icon}
                        size={16}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>Отначало</span>
                    </button>
                  </>
                }
              />
            );
          }

          return (
            <SlideComponent
              recap={recap}
              isActive={isActive}
              reducedMotion={reducedMotion}
            />
          );
        },
      };
    });
  }, [slideDescriptors, recap, hideAmounts, handleReplay]);

  const areRequiredYearsLoaded = requiredYears.every((year) =>
    loadedYears.includes(year),
  );
  const activeError = fetchError ?? storeError;

  if (authLoading) {
    return <RecapSkeleton />;
  }

  const periodLabel = formatPeriodLabel(period);

  if (activeError && !isStoreLoading) {
    return (
      <RecapErrorView
        periodLabel={periodLabel}
        onClose={handleClose}
        onRetry={handleRetry}
      />
    );
  }

  if (isStoreLoading || (Boolean(user) && !areRequiredYearsLoaded)) {
    return <RecapSkeleton />;
  }

  return (
    <ErrorBoundary
      actionName="RecapStoryViewer"
      fallback={({ reset }) => (
        <RecapErrorView
          periodLabel={periodLabel}
          onClose={handleClose}
          onRetry={() => {
            reset();
            handleRetry();
          }}
        />
      )}
    >
      <StoryViewer
        key={`${period.key}-${replayKey}`}
        slides={storySlides}
        onClose={handleClose}
        ariaLabel={`Финансов обзор за ${recap.label}`}
      />
    </ErrorBoundary>
  );
}
