import React from 'react';
import {
    ArrowDownRight01Icon,
    ArrowUpRight01Icon,
} from '@hugeicons/core-free-icons';
import { AppIcon } from '@/components/ui/AppIcon';
import {
    PaperGrain,
    RECAP_MEDIA,
    ReactionFrame,
} from '@/components/recap/editorial';
import { ClipReveal, EditorialStagger } from '@/components/recap/motion';
import { EDITORIAL_THEMES } from '@/components/recap/themes';
import {
    BGN_PER_EUR,
    CURRENCY_FORMAT_OPTIONS,
    getCurrencySymbol,
    NUMBER_LOCALE,
} from '@/lib/constants';
import { getPreviousPeriod } from '@/lib/recap';
import type { RecapSlideProps } from '@/lib/recap';

const formatMoney = (amount: number, symbol: string): string =>
    `${amount.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}\u00A0${symbol}`;

const formatSignedPct = (ratio: number | null): string => {
    if (ratio === null || !Number.isFinite(ratio)) {
        return '—';
    }
    const pct = Math.round(ratio * 100);
    if (pct === 0) {
        return '0%';
    }
    return `${pct > 0 ? '+' : '-'}${Math.abs(pct)}%`;
};

const formatSignedMoney = (amount: number, symbol: string): string => {
    if (amount === 0) {
        return formatMoney(0, symbol);
    }
    const sign = amount > 0 ? '+' : '-';
    return `${sign}${formatMoney(Math.abs(amount), symbol)}`;
};

export function ComparisonSlide({
    recap,
    isActive,
    reducedMotion,
}: RecapSlideProps): React.ReactElement | null {
    const { comparison } = recap;
    if (!comparison) {
        return null;
    }

    const theme = EDITORIAL_THEMES.terracotta;
    const prevPeriod = getPreviousPeriod(recap.period);
    const isCrossCurrency =
        getCurrencySymbol(prevPeriod.from) !== recap.currencySymbol;
    const formattedRate = BGN_PER_EUR.toLocaleString(NUMBER_LOCALE, {
        maximumFractionDigits: 5,
    });

    const expensesRose =
        comparison.expensesDeltaPct !== null && comparison.expensesDeltaPct > 0;
    const expensesFell =
        comparison.expensesDeltaPct !== null && comparison.expensesDeltaPct < 0;
    const incomeRose =
        comparison.incomeDeltaPct !== null && comparison.incomeDeltaPct > 0;
    const incomeFell =
        comparison.incomeDeltaPct !== null && comparison.incomeDeltaPct < 0;

    const media = expensesRose ? RECAP_MEDIA.thisIsFine : RECAP_MEDIA.micDrop;
    const headline = expensesRose
        ? 'Всичко е под контрол (почти).'
        : 'По-малко разходи. Пускай микрофона.';

    return (
        <section
            aria-label={`Сравнение спрямо ${comparison.previousLabel}`}
            className={`relative flex h-full w-full flex-col justify-between overflow-x-hidden overflow-y-auto px-5 pt-2 pb-5 ${theme.bg} ${theme.ink}`}
        >
            <PaperGrain halftone />

            <div className="relative z-10 flex w-full flex-1 flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                    <ClipReveal
                        active={isActive}
                        reducedMotion={reducedMotion}
                        delayMs={0}
                        className="min-w-0 flex-1"
                    >
                        <p
                            className={`font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.16em] ${theme.muted}`}
                        >
                            {`Промяна · ${recap.label}`}
                        </p>
                        <h2 className="mt-1.5 font-[family-name:var(--font-recap-display)] text-[clamp(1.75rem,7.2vw,2.5rem)] font-black leading-[0.94] tracking-[-0.02em] text-balance">
                            {headline}
                        </h2>
                    </ClipReveal>

                    <ReactionFrame
                        src={media.src}
                        alt={media.alt}
                        active={isActive}
                        reducedMotion={reducedMotion}
                        aspect="compact"
                        objectPosition={expensesRose ? 'bottom' : 'center'}
                        rotate={-1.5}
                        className="w-32 shrink-0 sm:w-36"
                    />
                </div>

                <EditorialStagger
                    active={isActive}
                    reducedMotion={reducedMotion}
                    baseDelayMs={70}
                    stepMs={70}
                    className="flex flex-1 flex-col justify-center gap-3.5"
                >
                    <div className="flex flex-col items-start border-y-2 border-[#141413] py-3">
                        <span className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.16em] text-[#141413]/75">
                            {`Спрямо ${comparison.previousLabel}`}
                        </span>

                        <div className="mt-1 flex items-center gap-2">
                            <span
                                data-testid="comparison-expenses-delta"
                                className="font-[family-name:var(--font-recap-wide)] text-[clamp(3rem,14vw,4.5rem)] font-black leading-[0.92] tracking-[-0.04em] text-[#141413] tabular-nums"
                            >
                                {formatSignedPct(comparison.expensesDeltaPct)}
                            </span>
                            {expensesRose || expensesFell ? (
                                <span
                                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#141413] ${
                                        expensesFell
                                            ? 'bg-[#D7F970] text-[#141413]'
                                            : 'bg-[#141413] text-[#FAF8F4]'
                                    }`}
                                >
                                    <AppIcon
                                        icon={
                                            expensesFell
                                                ? ArrowDownRight01Icon
                                                : ArrowUpRight01Icon
                                        }
                                        size={20}
                                        strokeWidth={2.5}
                                        aria-hidden="true"
                                    />
                                </span>
                            ) : null}
                        </div>
                        <span className="mt-1 font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]/75">
                            Промяна в разходите
                        </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 font-[family-name:var(--font-recap-mono)] text-[11px] tabular-nums">
                        <div
                            data-testid="comparison-expenses-card"
                            className="border-r border-[#141413]/25 pr-2"
                        >
                            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]/70">
                                Разходи
                            </p>
                            <div className="mt-1 space-y-0.5">
                                <p className="flex flex-wrap items-baseline justify-between gap-x-1">
                                    <span className="text-[#141413]/65">
                                        {comparison.previousLabel}
                                    </span>
                                    <span className="font-bold text-[#141413]">
                                        {formatMoney(
                                            comparison.previousExpenses,
                                            recap.currencySymbol
                                        )}
                                    </span>
                                </p>
                                <p className="flex flex-wrap items-baseline justify-between gap-x-1">
                                    <span className="text-[#141413]/65">
                                        {recap.label}
                                    </span>
                                    <span className="font-black text-[#141413]">
                                        {formatMoney(
                                            recap.totals.expenses,
                                            recap.currencySymbol
                                        )}
                                    </span>
                                </p>
                            </div>
                        </div>

                        <div data-testid="comparison-income-card">
                            <div className="flex items-center justify-between gap-1">
                                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]/70">
                                    Приходи
                                </p>
                                <span
                                    data-testid="comparison-income-delta"
                                    className={`inline-flex items-center gap-0.5 rounded-full border border-[#141413] px-1.5 py-0.5 text-[10px] font-black leading-none ${
                                        incomeRose
                                            ? 'bg-[#D7F970] text-[#141413]'
                                            : incomeFell
                                              ? 'bg-[#141413] text-[#FAF8F4]'
                                              : 'bg-[#FAF8F4] text-[#141413]'
                                    }`}
                                >
                                    {incomeRose || incomeFell ? (
                                        <AppIcon
                                            icon={
                                                incomeRose
                                                    ? ArrowUpRight01Icon
                                                    : ArrowDownRight01Icon
                                            }
                                            size={10}
                                            strokeWidth={2.5}
                                            aria-hidden="true"
                                        />
                                    ) : null}
                                    {formatSignedPct(comparison.incomeDeltaPct)}
                                </span>
                            </div>
                            <div className="mt-1 space-y-0.5">
                                <p className="flex flex-wrap items-baseline justify-between gap-x-1">
                                    <span className="text-[#141413]/65">
                                        {comparison.previousLabel}
                                    </span>
                                    <span className="font-bold text-[#141413]">
                                        {formatMoney(
                                            comparison.previousIncome,
                                            recap.currencySymbol
                                        )}
                                    </span>
                                </p>
                                <p className="flex flex-wrap items-baseline justify-between gap-x-1">
                                    <span className="text-[#141413]/65">
                                        {recap.label}
                                    </span>
                                    <span className="font-black text-[#141413]">
                                        {formatMoney(
                                            recap.totals.income,
                                            recap.currencySymbol
                                        )}
                                    </span>
                                </p>
                            </div>
                        </div>
                    </div>

                    {comparison.biggestDrop || comparison.biggestRise ? (
                        <div className="flex flex-wrap gap-2">
                            {comparison.biggestDrop ? (
                                <div
                                    data-testid="comparison-biggest-drop"
                                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#141413] bg-[#D7F970] px-2.5 py-1 font-[family-name:var(--font-recap-mono)] text-[10px] font-bold text-[#141413] tabular-nums"
                                >
                                    <span>Спад:</span>
                                    <span className="font-black">
                                        {comparison.biggestDrop.displayName}
                                    </span>
                                    <span>
                                        {formatSignedMoney(
                                            comparison.biggestDrop.deltaAmount,
                                            recap.currencySymbol
                                        )}
                                    </span>
                                </div>
                            ) : null}

                            {comparison.biggestRise ? (
                                <div
                                    data-testid="comparison-biggest-rise"
                                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#141413] bg-[#141413] px-2.5 py-1 font-[family-name:var(--font-recap-mono)] text-[10px] font-bold text-[#FAF8F4] tabular-nums"
                                >
                                    <span>Ръст:</span>
                                    <span className="font-black">
                                        {comparison.biggestRise.displayName}
                                    </span>
                                    <span>
                                        {formatSignedMoney(
                                            comparison.biggestRise.deltaAmount,
                                            recap.currencySymbol
                                        )}
                                    </span>
                                </div>
                            ) : null}
                        </div>
                    ) : null}
                </EditorialStagger>

                {isCrossCurrency ? (
                    <ClipReveal
                        active={isActive}
                        reducedMotion={reducedMotion}
                        delayMs={240}
                    >
                        <p
                            data-testid="comparison-currency-footnote"
                            className="border-t border-dashed border-[#141413]/40 pt-2 font-[family-name:var(--font-recap-mono)] text-[10px] font-medium leading-relaxed text-[#141413]/80 tabular-nums"
                        >
                            {`Сумите от ${comparison.previousLabel} са преизчислени по фиксирания курс ${formattedRate}`}
                        </p>
                    </ClipReveal>
                ) : null}
            </div>
        </section>
    );
}
