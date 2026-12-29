'use client';

import React from 'react';
import { CURRENCY_FORMAT_OPTIONS, NUMBER_LOCALE } from '@/lib/constants';
import { formatPeriodLabel } from '@/lib/recap';
import type { RecapSlideProps } from '@/lib/recap';
import { getCategoryVisual } from '@/components/recap/categoryVisuals';
import {
    ConicEmblem,
    PaperGrain,
    ReactionFrame,
    getCategoryReactionMedia,
} from '@/components/recap/editorial';
import {
    ClipReveal,
    InkStamp,
    KineticNumber,
} from '@/components/recap/motion';
import { EDITORIAL_THEMES } from '@/components/recap/themes';

const formatAmount = (amount: number): string =>
    amount.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS);

export function TopCategorySlide({
    recap,
    isActive,
    reducedMotion,
}: RecapSlideProps): React.ReactElement | null {
    const topCategory = recap.topCategory;
    if (!topCategory) {
        return null;
    }

    const theme = EDITORIAL_THEMES.cobalt;
    const periodLabel = formatPeriodLabel(recap.period);
    const sharePct = Math.round(topCategory.share * 100);
    const perDayFormatted = formatAmount(topCategory.perDay);
    const media = getCategoryReactionMedia(topCategory.category);

    const slices = recap.categories.map((cat) => ({
        hex: getCategoryVisual(cat.category).hex,
        share: cat.share,
    }));

    return (
        <section
            aria-label={`Топ категория: ${topCategory.displayName}`}
            className={`relative flex h-full w-full flex-col justify-between overflow-x-hidden overflow-y-auto px-5 pt-2 pb-5 ${theme.bg} ${theme.ink}`}
        >
            <PaperGrain halftone />

            <div
                aria-hidden="true"
                className="pointer-events-none absolute right-2 bottom-20 z-0 select-none font-[family-name:var(--font-recap-wide)] text-[clamp(5.5rem,30vw,9rem)] font-black leading-[0.86] tracking-[-0.06em] text-[#FAF8F4] opacity-[0.08] tabular-nums"
            >
                {`${sharePct}%`}
            </div>

            <div className="relative z-10 flex flex-col gap-2">
                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={30}
                >
                    <p className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.2em] text-[#FFE066]">
                        {`ТОП КАТЕГОРИЯ · ${periodLabel}`}
                    </p>
                    <h2 className="mt-1.5 font-[family-name:var(--font-recap-display)] text-[clamp(2.25rem,11vw,3.25rem)] font-black leading-[0.94] tracking-[-0.02em] text-balance break-words text-[#FAF8F4]">
                        {topCategory.displayName}
                    </h2>
                    <p
                        className={`mt-2 max-w-[30ch] text-sm font-medium leading-snug text-pretty ${theme.muted}`}
                    >
                        Там отидоха парите ти — и май не съжаляваш.
                    </p>
                </ClipReveal>
            </div>

            <div className="relative z-10 my-auto flex items-center justify-between gap-3 py-4">
                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={100}
                    className="min-w-0 flex-1 pl-0.5 pr-1 py-1"
                >
                    <ReactionFrame
                        src={media.src}
                        alt={media.alt}
                        active={isActive}
                        reducedMotion={reducedMotion}
                        aspect="wide"
                        rotate={-1.5}
                    />
                </ClipReveal>

                <div className="relative flex shrink-0 flex-col items-center">
                    <ConicEmblem
                        categories={slices}
                        size={108}
                        label="#1"
                        className="shadow-[3px_3px_0_#141413]"
                    />
                    <InkStamp
                        active={isActive}
                        reducedMotion={reducedMotion}
                        delayMs={210}
                        rotateDeg={6}
                        className="-mt-3.5 z-10"
                    >
                        <span className="inline-block rounded-full border-2 border-[#141413] bg-[#FFE066] px-2.5 py-0.5 font-[family-name:var(--font-recap-mono)] text-xs font-black tabular-nums text-[#141413] shadow-[2px_2px_0_#141413]">
                            {`${sharePct}%`}
                        </span>
                    </InkStamp>
                </div>
            </div>

            <ClipReveal
                active={isActive}
                reducedMotion={reducedMotion}
                delayMs={180}
                className="relative z-10 w-full"
            >
                <div className="border-t border-[#FAF8F4]/25 pt-3">
                    <div className="flex items-baseline justify-between gap-3">
                        <span className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.16em] text-[#FAF8F4]/75">
                            Общо похарчени
                        </span>
                        <span className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.14em] text-[#FFE066] tabular-nums">
                            {`${topCategory.count.toLocaleString(NUMBER_LOCALE)} записа`}
                        </span>
                    </div>

                    <KineticNumber
                        value={topCategory.amount}
                        active={isActive}
                        reducedMotion={reducedMotion}
                        format={formatAmount}
                        suffix={recap.currencySymbol}
                        suffixClassName="text-[0.48em] font-black ml-[0.16em]"
                        className="mt-1 block font-[family-name:var(--font-recap-wide)] text-[clamp(2rem,10vw,3rem)] font-black leading-[0.94] tracking-[-0.04em] text-[#FAF8F4]"
                    />

                    <p className="mt-1.5 font-[family-name:var(--font-recap-mono)] text-xs font-semibold tabular-nums text-[#FAF8F4]/85">
                        {`Средно ${perDayFormatted}\u00A0${recap.currencySymbol} на ден`}
                    </p>
                </div>
            </ClipReveal>
        </section>
    );
}
