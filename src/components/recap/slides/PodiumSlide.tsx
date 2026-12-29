'use client';

import React from 'react';
import { CURRENCY_FORMAT_OPTIONS, NUMBER_LOCALE } from '@/lib/constants';
import { formatPeriodLabel } from '@/lib/recap';
import type { RecapCategoryStat, RecapSlideProps } from '@/lib/recap';
import { getCategoryVisual } from '@/components/recap/categoryVisuals';
import { PaperGrain } from '@/components/recap/editorial';
import { ClipReveal, SpringBar } from '@/components/recap/motion';
import { EDITORIAL_THEMES } from '@/components/recap/themes';
import { AppIcon, IconSquircle } from '@/components/ui/AppIcon';

interface PodiumSlot {
    readonly rank: 1 | 2 | 3;
    readonly stat: RecapCategoryStat;
    readonly delayMs: number;
}

const formatCurrency = (amount: number, symbol: string): string =>
    `${amount.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}\u00A0${symbol}`;

const buildPodiumSlots = (
    topCategories: readonly RecapCategoryStat[]
): readonly PodiumSlot[] => {
    if (topCategories.length >= 3) {
        return [
            { rank: 2, stat: topCategories[1], delayMs: 90 },
            { rank: 1, stat: topCategories[0], delayMs: 180 },
            { rank: 3, stat: topCategories[2], delayMs: 0 },
        ];
    }

    if (topCategories.length === 2) {
        return [
            { rank: 2, stat: topCategories[1], delayMs: 0 },
            { rank: 1, stat: topCategories[0], delayMs: 90 },
        ];
    }

    return [{ rank: 1, stat: topCategories[0], delayMs: 0 }];
};

const getPlinthColors = (rank: 1 | 2 | 3): { bar: string; text: string } => {
    if (rank === 1) {
        return { bar: 'bg-[#FF5A36]', text: 'text-[#141413]' };
    }
    if (rank === 2) {
        return { bar: 'bg-[#141413]', text: 'text-[#FAF8F4]' };
    }
    return { bar: 'bg-[#FFE066]', text: 'text-[#141413]' };
};

export function PodiumSlide({
    recap,
    isActive,
    reducedMotion,
}: RecapSlideProps): React.ReactElement | null {
    const top = recap.categories.slice(0, 3);
    if (top.length === 0) {
        return null;
    }

    const theme = EDITORIAL_THEMES.paper;
    const periodLabel = formatPeriodLabel(recap.period);
    const slots = buildPodiumSlots(top);
    const maxAmount = top[0].amount > 0 ? top[0].amount : 1;

    const heading =
        top.length >= 3 ? 'Твоята голяма тройка' : 'Водещите категории';

    const gridColsClass =
        slots.length === 3
            ? 'grid-cols-3'
            : slots.length === 2
              ? 'mx-auto max-w-[280px] grid-cols-2'
              : 'mx-auto max-w-[160px] grid-cols-1';

    return (
        <section
            aria-label={heading}
            className={`relative flex h-full w-full flex-col justify-between overflow-x-hidden overflow-y-auto pt-2 pb-0 ${theme.bg} ${theme.ink}`}
        >
            <PaperGrain />

            <div className="relative z-10 px-5">
                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={30}
                >
                    <p className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF5A36]">
                        {periodLabel}
                    </p>
                    <h2 className="mt-1.5 font-[family-name:var(--font-recap-display)] text-[clamp(2.4rem,12vw,3.6rem)] font-black leading-[0.94] tracking-[-0.02em] text-balance text-[#141413]">
                        {heading}
                    </h2>
                    <p
                        className={`mt-2 max-w-[30ch] text-sm font-medium leading-snug text-pretty ${theme.muted}`}
                    >
                        Категориите, които взеха най-голямото парче.
                    </p>
                </ClipReveal>
            </div>

            <div className="relative z-10 mt-auto w-full px-3 pt-6">
                {/* Row 1: Uniform label band so every column aligns strictly above the plinths */}
                <div className={`grid w-full items-start gap-2.5 pb-3 ${gridColsClass}`}>
                    {slots.map((slot) => {
                        const visual = getCategoryVisual(slot.stat.category);

                        return (
                            <div
                                key={`label-${slot.stat.category}`}
                                data-podium-rank={slot.rank}
                                data-podium-delay-ms={slot.delayMs}
                                className="flex min-w-0 flex-col items-center text-center"
                            >
                                <IconSquircle
                                    size="sm"
                                    className={`mb-2 border-[#141413]/30 ${visual.squircleClass}`}
                                >
                                    <AppIcon
                                        icon={visual.icon}
                                        size={14}
                                        strokeWidth={1.75}
                                        aria-hidden="true"
                                    />
                                </IconSquircle>
                                <span className="line-clamp-2 min-h-[2.4em] w-full text-xs font-bold leading-[1.2] text-balance break-words text-[#141413]">
                                    {slot.stat.displayName}
                                </span>
                                <span className="mt-1 font-[family-name:var(--font-recap-mono)] text-[11px] font-bold tabular-nums text-[#141413]/85">
                                    {formatCurrency(
                                        slot.stat.amount,
                                        recap.currencySymbol
                                    )}
                                </span>
                            </div>
                        );
                    })}
                </div>

                {/* Row 2: Pure vertical plinths rising flush from bottom: 0 */}
                <div
                    className={`grid h-[210px] w-full items-end gap-2.5 ${gridColsClass}`}
                    data-testid="podium-plinths"
                >
                    {slots.map((slot) => {
                        const sharePct = Math.round(slot.stat.share * 100);
                        const ratio = Math.max(
                            0.36,
                            Math.min(1, slot.stat.amount / maxAmount)
                        );
                        const plinth = getPlinthColors(slot.rank);
                        const rankLabel = `0${slot.rank}`;

                        return (
                            <div
                                key={`plinth-${slot.stat.category}`}
                                className="h-full w-full min-w-0"
                            >
                                <SpringBar
                                    value={ratio}
                                    active={isActive}
                                    reducedMotion={reducedMotion}
                                    orientation="vertical"
                                    delayMs={slot.delayMs}
                                    trackClassName="h-full w-full"
                                    barClassName={`flex flex-col items-center justify-between rounded-t-2xl border-2 border-b-0 border-[#141413] px-1 py-3 ${plinth.bar} ${plinth.text}`}
                                >
                                    <span className="font-[family-name:var(--font-recap-wide)] text-lg font-black leading-none tracking-[-0.04em] tabular-nums">
                                        {rankLabel}
                                    </span>
                                    <span className="font-[family-name:var(--font-recap-mono)] text-xs font-bold tabular-nums">
                                        {`${sharePct}%`}
                                    </span>
                                </SpringBar>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
