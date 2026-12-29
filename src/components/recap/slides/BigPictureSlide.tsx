'use client';

import React from 'react';
import { CURRENCY_FORMAT_OPTIONS, NUMBER_LOCALE } from '@/lib/constants';
import { formatPeriodLabel } from '@/lib/recap';
import type { RecapSlideProps } from '@/lib/recap';
import {
    PaperGrain,
    RECAP_MEDIA,
    ReactionFrame,
} from '@/components/recap/editorial';
import {
    ClipReveal,
    KineticNumber,
    SpringBar,
} from '@/components/recap/motion';
import { EDITORIAL_THEMES } from '@/components/recap/themes';

const formatAmount = (amount: number): string =>
    amount.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS);

const formatPercentInt = (value: number): string =>
    Math.round(value).toLocaleString(NUMBER_LOCALE);

const formatCurrency = (amount: number, symbol: string): string =>
    `${formatAmount(amount)}\u00A0${symbol}`;

const formatSignedCurrency = (amount: number, symbol: string): string => {
    const sign = amount > 0 ? '+' : amount < 0 ? '-' : '';
    return `${sign}${formatAmount(Math.abs(amount))}\u00A0${symbol}`;
};

export function BigPictureSlide({
    recap,
    isActive,
    reducedMotion,
}: RecapSlideProps): React.ReactElement {
    const theme = EDITORIAL_THEMES.lime;
    const periodLabel = formatPeriodLabel(recap.period);
    const hasIncome = recap.totals.income > 0;
    const isPositiveNet = recap.totals.net >= 0;
    const savingsPct = Math.round(recap.totals.savingsRate * 100);

    const headline = isPositiveNet
        ? 'Ти си в плюс. Уважение.'
        : 'Портфейлът ти пита за отпуск.';

    const media = isPositiveNet ? RECAP_MEDIA.win : RECAP_MEDIA.broke;

    const maxFlow = Math.max(recap.totals.income, recap.totals.expenses, 1);
    const incomeRatio = Math.max(0, Math.min(1, recap.totals.income / maxFlow));
    const expensesRatio = Math.max(
        0,
        Math.min(1, recap.totals.expenses / maxFlow)
    );

    const signedNet = formatSignedCurrency(
        recap.totals.net,
        recap.currencySymbol
    );

    return (
        <section
            aria-label={headline}
            className={`relative flex h-full w-full flex-col justify-between overflow-x-hidden overflow-y-auto px-5 pt-2 pb-5 ${theme.bg} ${theme.ink}`}
        >
            <PaperGrain halftone />

            <div className="relative z-10 flex flex-col gap-3">
                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={30}
                >
                    <p className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.2em] text-[#153B2B]/80">
                        {`ГОЛЯМАТА КАРТИНА · ${periodLabel}`}
                    </p>
                    <h2 className="mt-1 font-[family-name:var(--font-recap-display)] text-[clamp(2.25rem,11vw,3.35rem)] font-black leading-[0.94] tracking-[-0.02em] text-balance text-[#141413]">
                        {headline}
                    </h2>
                </ClipReveal>

                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={90}
                    className="px-1 pt-0.5"
                >
                    <ReactionFrame
                        src={media.src}
                        alt={media.alt}
                        active={isActive}
                        reducedMotion={reducedMotion}
                        aspect="wide"
                        rotate={1.5}
                        className="mx-auto max-w-[290px]"
                    />
                </ClipReveal>
            </div>

            <div className="relative z-10 my-3 flex flex-col items-start">
                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={150}
                >
                    {hasIncome ? (
                        <>
                            <KineticNumber
                                value={savingsPct}
                                active={isActive}
                                reducedMotion={reducedMotion}
                                format={formatPercentInt}
                                suffix="%"
                                suffixClassName="text-[0.45em] font-black ml-[0.06em]"
                                className="block font-[family-name:var(--font-recap-wide)] text-[clamp(3.2rem,17vw,5rem)] font-black leading-[0.9] tracking-[-0.04em] text-[#153B2B]"
                            />
                            <p className="mt-1.5 font-[family-name:var(--font-recap-mono)] text-[11px] font-bold uppercase tracking-[0.14em] text-[#141413]/75">
                                Спестени от приходите
                            </p>
                        </>
                    ) : (
                        <>
                            <KineticNumber
                                value={recap.totals.expenses}
                                active={isActive}
                                reducedMotion={reducedMotion}
                                format={formatAmount}
                                suffix={recap.currencySymbol}
                                suffixClassName="text-[0.45em] font-black ml-[0.14em]"
                                className="block font-[family-name:var(--font-recap-wide)] text-[clamp(2.4rem,12vw,3.75rem)] font-black leading-[0.92] tracking-[-0.04em] text-[#141413]"
                            />
                            <p className="mt-1.5 font-[family-name:var(--font-recap-mono)] text-[11px] font-bold uppercase tracking-[0.14em] text-[#141413]/75">
                                Общо разходи
                            </p>
                        </>
                    )}
                </ClipReveal>
            </div>

            <ClipReveal
                active={isActive}
                reducedMotion={reducedMotion}
                delayMs={200}
                className="relative z-10 w-full"
            >
                <div className="w-full rounded-xl border-2 border-[#141413] bg-[#FAF8F4] p-3 shadow-[3px_3px_0_#141413]">
                    <div className="space-y-2.5">
                        <div>
                            <div className="mb-1 flex items-baseline justify-between gap-2">
                                <span className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.14em] text-[#141413]/75">
                                    Приходи
                                </span>
                                <span className="font-[family-name:var(--font-recap-mono)] text-xs font-bold tabular-nums text-[#153B2B]">
                                    {formatCurrency(
                                        recap.totals.income,
                                        recap.currencySymbol
                                    )}
                                </span>
                            </div>
                            <SpringBar
                                value={incomeRatio}
                                active={isActive}
                                reducedMotion={reducedMotion}
                                orientation="horizontal"
                                delayMs={220}
                                trackClassName="h-3.5 w-full rounded-full bg-[#141413]/10"
                                barClassName="rounded-full bg-[#153B2B]"
                            />
                        </div>

                        <div>
                            <div className="mb-1 flex items-baseline justify-between gap-2">
                                <span className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.14em] text-[#141413]/75">
                                    Разходи
                                </span>
                                <span className="font-[family-name:var(--font-recap-mono)] text-xs font-bold tabular-nums text-[#141413]">
                                    {formatCurrency(
                                        recap.totals.expenses,
                                        recap.currencySymbol
                                    )}
                                </span>
                            </div>
                            <SpringBar
                                value={expensesRatio}
                                active={isActive}
                                reducedMotion={reducedMotion}
                                orientation="horizontal"
                                delayMs={290}
                                trackClassName="h-3.5 w-full rounded-full bg-[#141413]/10"
                                barClassName="rounded-full bg-[#FF5A36]"
                            />
                        </div>
                    </div>

                    <div
                        data-net-state={isPositiveNet ? 'positive' : 'negative'}
                        className="mt-3 flex items-center justify-between gap-2 border-t-2 border-[#141413] pt-2.5"
                    >
                        <span className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.16em] text-[#141413]">
                            Нетно
                        </span>
                        <span
                            className={`rounded-md border border-[#141413] px-2 py-0.5 font-[family-name:var(--font-recap-mono)] text-xs font-bold tabular-nums ${
                                isPositiveNet
                                    ? 'bg-[#D7F970] text-[#153B2B]'
                                    : 'bg-[#FF5A36] text-[#141413]'
                            }`}
                        >
                            {signedNet}
                        </span>
                    </div>
                </div>
            </ClipReveal>
        </section>
    );
}
