'use client';

import React from 'react';
import {
    CURRENCY_FORMAT_OPTIONS,
    MONTH_NAMES_BG,
    NUMBER_LOCALE,
} from '@/lib/constants';
import { formatPeriodLabel } from '@/lib/recap';
import type { RecapSlideProps } from '@/lib/recap';
import { PaperGrain } from '@/components/recap/editorial';
import { ClipReveal, SpringBar } from '@/components/recap/motion';
import { EDITORIAL_THEMES } from '@/components/recap/themes';

const MONTH_SHORT_BG = [
    'Яну',
    'Фев',
    'Мар',
    'Апр',
    'Май',
    'Юни',
    'Юли',
    'Авг',
    'Сеп',
    'Окт',
    'Ное',
    'Дек',
] as const;

const formatSignedCurrency = (amount: number, symbol: string): string => {
    const sign = amount > 0 ? '+' : amount < 0 ? '-' : '';
    const formatted = Math.abs(amount).toLocaleString(
        NUMBER_LOCALE,
        CURRENCY_FORMAT_OPTIONS
    );
    return `${sign}${formatted}\u00A0${symbol}`;
};

export function YearInBarsSlide({
    recap,
    isActive,
    reducedMotion,
}: RecapSlideProps): React.ReactElement | null {
    if (recap.period.kind !== 'year' || recap.months.length === 0) {
        return null;
    }

    const theme = EDITORIAL_THEMES.butter;
    const periodLabel = formatPeriodLabel(recap.period);

    const maxExpense = Math.max(
        ...recap.months.map((month) => month.expenses),
        0
    );

    const peakMonth =
        maxExpense > 0
            ? (recap.months.find((m) => m.expenses === maxExpense) ?? null)
            : null;

    const activeMonths = recap.months.filter((m) => m.expenses > 0);
    const minActiveExpense =
        activeMonths.length > 0
            ? Math.min(...activeMonths.map((m) => m.expenses))
            : null;
    const lowestMonth =
        minActiveExpense !== null && activeMonths.length > 1
            ? (activeMonths.find(
                  (m) =>
                      m.expenses === minActiveExpense &&
                      m.monthIndex !== peakMonth?.monthIndex
              ) ?? null)
            : null;

    const headline = peakMonth
        ? `${MONTH_NAMES_BG[peakMonth.monthIndex]} беше… смел избор`
        : `Ритъмът на ${periodLabel}`;

    return (
        <section
            aria-label={headline}
            className={`relative flex h-full w-full flex-col justify-between overflow-x-hidden overflow-y-auto px-5 pt-2 pb-5 ${theme.bg} ${theme.ink}`}
        >
            <PaperGrain halftone />

            <div className="relative z-10">
                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={30}
                >
                    <p className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.2em] text-[#2B4EFF]">
                        {`РИТЪМ НА РАЗХОДИТЕ · ${periodLabel}`}
                    </p>
                    <h2 className="mt-1.5 font-[family-name:var(--font-recap-display)] text-[clamp(2.25rem,11vw,3.35rem)] font-black leading-[0.94] tracking-[-0.02em] text-balance text-[#141413]">
                        {headline}
                    </h2>
                </ClipReveal>
            </div>

            <div className="relative z-10 my-auto py-4">
                <div
                    className="grid h-[210px] w-full grid-cols-12 items-end gap-1 border-b-2 border-[#141413]"
                    data-testid="year-in-bars-chart"
                >
                    {recap.months.map((month, idx) => {
                        const isPeak = peakMonth?.monthIndex === month.monthIndex;
                        const isLowest =
                            lowestMonth?.monthIndex === month.monthIndex;
                        const ratio =
                            maxExpense > 0 && month.expenses > 0
                                ? Math.max(0.08, month.expenses / maxExpense)
                                : 0;

                        const barTone = isPeak
                            ? 'bg-[#2B4EFF] rounded-t-sm'
                            : isLowest
                              ? 'border-2 border-dashed border-[#141413]/75 border-b-0 bg-transparent rounded-t-sm'
                              : 'bg-[#141413]/25 rounded-t-sm';

                        const highlight = isPeak
                            ? 'peak'
                            : isLowest
                              ? 'lowest'
                              : 'none';

                        return (
                            <div
                                key={month.monthIndex}
                                data-month-index={month.monthIndex}
                                data-highlight={highlight}
                                className="relative flex h-full min-w-0 flex-col items-center justify-end"
                            >
                                {isPeak ? (
                                    <span className="mb-1 whitespace-nowrap rounded bg-[#2B4EFF] px-1 py-0.5 font-[family-name:var(--font-recap-mono)] text-[9px] font-bold leading-none text-[#FAF8F4]">
                                        ПИК
                                    </span>
                                ) : null}
                                <SpringBar
                                    value={ratio}
                                    active={isActive}
                                    reducedMotion={reducedMotion}
                                    orientation="vertical"
                                    delayMs={idx * 28}
                                    trackClassName="h-[180px] w-full"
                                    barClassName={barTone}
                                />
                            </div>
                        );
                    })}
                </div>

                <div className="mt-2 grid w-full grid-cols-12 gap-1">
                    {recap.months.map((month) => {
                        const isPeak = peakMonth?.monthIndex === month.monthIndex;
                        const shortLabel =
                            MONTH_SHORT_BG[month.monthIndex] ?? '';

                        return (
                            <span
                                key={`label-${month.monthIndex}`}
                                data-month-label={month.monthIndex}
                                className={`text-center font-[family-name:var(--font-recap-mono)] text-[8.5px] font-bold tracking-tight sm:text-[9.5px] ${
                                    isPeak
                                        ? 'text-[#2B4EFF]'
                                        : 'text-[#141413]/80'
                                }`}
                            >
                                {shortLabel}
                            </span>
                        );
                    })}
                </div>
            </div>

            {recap.bestMonth || recap.worstMonth ? (
                <div className="relative z-10 grid w-full grid-cols-2 border-t-2 border-[#141413] pt-3">
                    <div className="min-w-0 pr-3">
                        <span className="block font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.14em] text-[#141413]/70">
                            Най-добър
                        </span>
                        {recap.bestMonth ? (
                            <>
                                <span className="mt-0.5 block truncate font-[family-name:var(--font-recap-display)] text-xl font-black leading-tight text-[#141413]">
                                    {MONTH_NAMES_BG[recap.bestMonth.monthIndex]}
                                </span>
                                <span className="mt-0.5 block font-[family-name:var(--font-recap-mono)] text-xs font-bold tabular-nums text-[#153B2B]">
                                    {formatSignedCurrency(
                                        recap.bestMonth.net,
                                        recap.currencySymbol
                                    )}
                                </span>
                            </>
                        ) : null}
                    </div>

                    <div className="min-w-0 border-l-2 border-[#141413] pl-3">
                        <span className="block font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.14em] text-[#141413]/70">
                            Най-натоварен
                        </span>
                        {recap.worstMonth ? (
                            <>
                                <span className="mt-0.5 block truncate font-[family-name:var(--font-recap-display)] text-xl font-black leading-tight text-[#141413]">
                                    {
                                        MONTH_NAMES_BG[
                                            recap.worstMonth.monthIndex
                                        ]
                                    }
                                </span>
                                <span className="mt-0.5 block font-[family-name:var(--font-recap-mono)] text-xs font-bold tabular-nums text-[#2B4EFF]">
                                    {formatSignedCurrency(
                                        recap.worstMonth.net,
                                        recap.currencySymbol
                                    )}
                                </span>
                            </>
                        ) : null}
                    </div>
                </div>
            ) : null}
        </section>
    );
}
