'use client';

import React, { useState } from 'react';
import { ViewIcon, ViewOffSlashIcon } from '@hugeicons/core-free-icons';
import { AppIcon } from '@/components/ui/AppIcon';
import { getCategoryVisual } from '@/components/recap/categoryVisuals';
import { ConicEmblem, PaperGrain } from '@/components/recap/editorial';
import { ClipReveal, InkStamp } from '@/components/recap/motion';
import { EDITORIAL_THEMES } from '@/components/recap/themes';
import { CURRENCY_FORMAT_OPTIONS, NUMBER_LOCALE } from '@/lib/constants';
import type { RecapSlideProps } from '@/lib/recap';

export type SummarySlideProps = RecapSlideProps & {
    actions?: React.ReactNode;
    hideAmounts?: boolean;
    onHideAmountsChange?: (hidden: boolean) => void;
};

const formatMoney = (amount: number, symbol: string): string =>
    `${amount.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}\u00A0${symbol}`;

const formatSignedMoney = (amount: number, symbol: string): string => {
    if (amount === 0) {
        return formatMoney(0, symbol);
    }
    const sign = amount > 0 ? '+' : '-';
    return `${sign}${formatMoney(Math.abs(amount), symbol)}`;
};

export function SummarySlide({
    recap,
    isActive,
    reducedMotion,
    actions,
    hideAmounts: hideAmountsProp,
    onHideAmountsChange,
}: SummarySlideProps): React.ReactElement {
    const theme = EDITORIAL_THEMES.paper;
    const [internalHidden, setInternalHidden] = useState(false);

    const isControlled = hideAmountsProp !== undefined;
    const isHidden = isControlled ? hideAmountsProp : internalHidden;

    const handleToggleHideAmounts = () => {
        const nextHidden = !isHidden;
        if (!isControlled) {
            setInternalHidden(nextHidden);
        }
        onHideAmountsChange?.(nextHidden);
    };

    const savingsPct = Math.round(recap.totals.savingsRate * 100);
    const expenseShareOfIncomePct =
        recap.totals.income > 0
            ? Math.round((recap.totals.expenses / recap.totals.income) * 100)
            : null;

    const expensesDisplay = isHidden
        ? expenseShareOfIncomePct !== null
            ? `${expenseShareOfIncomePct}% от дохода`
            : `${recap.counts.expenseCount} ${
                  recap.counts.expenseCount === 1 ? 'разход' : 'разхода'
              }`
        : formatMoney(recap.totals.expenses, recap.currencySymbol);

    const netDisplay = isHidden
        ? recap.totals.income > 0
            ? `${savingsPct}% спестени`
            : recap.persona.title
        : formatSignedMoney(recap.totals.net, recap.currencySymbol);

    const topCategoryName = recap.topCategory
        ? recap.topCategory.displayName
        : '—';
    const topCategoryShare = recap.topCategory
        ? `${Math.round(recap.topCategory.share * 100)}% дял`
        : null;

    const activeDaysValue =
        recap.counts.daysElapsed > 0
            ? `${recap.counts.activeDays} / ${recap.counts.daysElapsed}`
            : String(recap.counts.activeDays);

    const emblemSlices = recap.categories.map((cat) => ({
        hex: getCategoryVisual(cat.category).hex,
        share: cat.share,
    }));

    return (
        <section
            aria-label={`Обобщение за ${recap.label}`}
            className={`relative flex h-full w-full flex-col justify-between overflow-x-hidden overflow-y-auto px-5 pt-2 pb-5 ${theme.bg} ${theme.ink}`}
        >
            <PaperGrain halftone />

            <div className="relative z-10 flex w-full flex-1 flex-col justify-center gap-4">
                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={0}
                >
                    <article
                        data-testid="summary-card"
                        className="rounded-2xl border-2 border-[#141413] bg-[#FAF8F4] p-4 shadow-[5px_5px_0_#141413]"
                    >
                        <div className="flex items-center justify-between gap-3 border-b-2 border-[#141413] pb-3">
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.14em] text-[#141413]/70">
                                        {recap.label}
                                    </span>
                                    {recap.persona.isSaver ? (
                                        <InkStamp
                                            active={isActive}
                                            reducedMotion={reducedMotion}
                                            delayMs={180}
                                            rotateDeg={-6}
                                            className="inline-flex"
                                        >
                                            <span
                                                data-testid="summary-saver-chip"
                                                className="inline-flex items-center rounded-sm border border-[#141413] bg-[#D7F970] px-1.5 py-0.5 font-[family-name:var(--font-recap-mono)] text-[9px] font-black uppercase tracking-[0.1em] text-[#141413]"
                                            >
                                                СТРАТЕГ
                                            </span>
                                        </InkStamp>
                                    ) : null}
                                </div>
                                <h2 className="mt-1 break-words font-[family-name:var(--font-recap-display)] text-[clamp(1.75rem,7.2vw,2.25rem)] font-black leading-[0.94] tracking-[-0.02em] text-balance text-[#141413]">
                                    {recap.persona.title}
                                </h2>
                                <p className="mt-1 text-xs leading-snug text-pretty text-[#141413]/70">
                                    {recap.persona.subtitle}
                                </p>
                            </div>

                            <ConicEmblem
                                categories={emblemSlices}
                                size={64}
                                label={
                                    recap.topCategory
                                        ? `${Math.round(recap.topCategory.share * 100)}%`
                                        : undefined
                                }
                            />
                        </div>

                        <div className="grid grid-cols-2 border-[#141413]/15">
                            <div
                                data-testid="summary-tile-expenses"
                                className="border-r border-b border-[#141413]/15 py-3 pr-3"
                            >
                                <p className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]/60">
                                    Разходи
                                </p>
                                <p className="mt-1 break-words font-[family-name:var(--font-recap-wide)] text-sm font-black leading-tight text-[#141413] tabular-nums">
                                    {expensesDisplay}
                                </p>
                            </div>

                            <div
                                data-testid="summary-tile-net"
                                className="border-b border-[#141413]/15 py-3 pl-3"
                            >
                                <p className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]/60">
                                    Нетно
                                </p>
                                <p
                                    className={`mt-1 break-words font-[family-name:var(--font-recap-wide)] text-sm font-black leading-tight tabular-nums ${
                                        recap.totals.net >= 0
                                            ? 'text-[#153B2B]'
                                            : 'text-[#C8371E]'
                                    }`}
                                >
                                    {netDisplay}
                                </p>
                            </div>

                            <div
                                data-testid="summary-tile-top-category"
                                className="border-r border-[#141413]/15 pt-3 pr-3 pb-1"
                            >
                                <p className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]/60">
                                    Топ категория
                                </p>
                                <p className="mt-1 truncate font-[family-name:var(--font-recap-display)] text-lg font-black leading-none text-[#141413]">
                                    {topCategoryName}
                                </p>
                                {topCategoryShare ? (
                                    <p className="mt-1 font-[family-name:var(--font-recap-mono)] text-[10px] font-bold text-[#141413]/65 tabular-nums">
                                        {topCategoryShare}
                                    </p>
                                ) : null}
                            </div>

                            <div
                                data-testid="summary-tile-active-days"
                                className="pt-3 pl-3 pb-1"
                            >
                                <p className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]/60">
                                    Активни дни
                                </p>
                                <p className="mt-1 font-[family-name:var(--font-recap-wide)] text-sm font-black leading-tight text-[#141413] tabular-nums">
                                    {activeDaysValue}
                                </p>
                                <p className="mt-1 font-[family-name:var(--font-recap-mono)] text-[10px] font-bold text-[#141413]/65 tabular-nums">
                                    {`${recap.counts.entries} ${
                                        recap.counts.entries === 1
                                            ? 'запис'
                                            : 'записа'
                                    }`}
                                </p>
                            </div>
                        </div>
                    </article>
                </ClipReveal>

                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={140}
                >
                    <div className="flex flex-col gap-2.5">
                        <button
                            type="button"
                            data-story-interactive="true"
                            aria-pressed={isHidden}
                            onClick={handleToggleHideAmounts}
                            className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border-2 border-[#141413] px-4 py-2 font-[family-name:var(--font-recap-mono)] text-xs font-bold transition-transform duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                                isHidden
                                    ? 'bg-[#D7F970] text-[#141413]'
                                    : 'bg-[#FAF8F4] text-[#141413]'
                            }`}
                        >
                            <AppIcon
                                icon={isHidden ? ViewOffSlashIcon : ViewIcon}
                                size={18}
                                strokeWidth={1.75}
                                aria-hidden="true"
                            />
                            <span>
                                {isHidden ? 'Покажи сумите' : 'Скрий сумите'}
                            </span>
                        </button>

                        {actions ? (
                            <div
                                data-testid="summary-actions-bar"
                                data-story-interactive="true"
                                className="grid w-full grid-cols-2 gap-2.5"
                            >
                                {actions}
                            </div>
                        ) : null}
                    </div>
                </ClipReveal>
            </div>
        </section>
    );
}
