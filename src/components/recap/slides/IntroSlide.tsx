'use client';

import React from 'react';
import { NUMBER_LOCALE } from '@/lib/constants';
import { formatPeriodLabel } from '@/lib/recap';
import type { RecapSlideProps } from '@/lib/recap';
import {
    MarqueeRibbon,
    PaperGrain,
    RECAP_MEDIA,
    ReactionFrame,
} from '@/components/recap/editorial';
import { ClipReveal, KineticNumber } from '@/components/recap/motion';
import { EDITORIAL_THEMES } from '@/components/recap/themes';

const formatCount = (value: number): string =>
    Math.round(value).toLocaleString(NUMBER_LOCALE);

export function IntroSlide({
    recap,
    isActive,
    reducedMotion,
}: RecapSlideProps): React.ReactElement {
    const theme = EDITORIAL_THEMES.paper;
    const periodLabel = formatPeriodLabel(recap.period);
    const isYear = recap.period.kind === 'year';

    const headline = isYear
        ? `Твоята ${periodLabel}`
        : `Твоят ${periodLabel}`;

    const ribbonText = isYear
        ? `ГОДИШЕН ОБЗОР · ${periodLabel} · ТВОИТЕ ПАРИ ·`
        : `МЕСЕЧЕН ОБЗОР · ${periodLabel.toUpperCase()} ·`;

    return (
        <section
            aria-label={headline}
            className={`relative flex h-full w-full flex-col justify-between overflow-x-hidden overflow-y-auto px-5 pt-2 pb-5 ${theme.bg} ${theme.ink}`}
        >
            <PaperGrain halftone />

            <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-3 -right-4 z-0 select-none font-[family-name:var(--font-recap-wide)] text-[clamp(6.5rem,36vw,10.5rem)] font-black leading-[0.85] tracking-[-0.06em] text-[#141413] opacity-[0.07] tabular-nums"
            >
                {recap.period.year}
            </div>

            <div className="relative z-10 -mx-5">
                <MarqueeRibbon
                    text={ribbonText}
                    reducedMotion={reducedMotion}
                    tone="dark"
                    className="bg-[#FAF8F4]/70"
                />
            </div>

            <div className="relative z-10 my-auto flex flex-col gap-5 py-4">
                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={40}
                >
                    <p className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF5A36]">
                        {isYear ? 'ГОДИШНО ИЗДАНИЕ' : 'МЕСЕЧНО ИЗДАНИЕ'}
                    </p>
                    <h1 className="mt-1.5 font-[family-name:var(--font-recap-display)] text-[clamp(3rem,15vw,4.75rem)] font-black leading-[0.94] tracking-[-0.02em] text-balance break-words text-[#141413]">
                        {headline}
                    </h1>
                    <p
                        className={`mt-2 max-w-[28ch] text-base font-medium leading-snug text-pretty ${theme.muted}`}
                    >
                        Готов ли си да видим щетите?
                    </p>
                </ClipReveal>

                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={120}
                    className="px-1 pt-1"
                >
                    <ReactionFrame
                        src={RECAP_MEDIA.intro.src}
                        alt={RECAP_MEDIA.intro.alt}
                        active={isActive}
                        reducedMotion={reducedMotion}
                        aspect="wide"
                        rotate={-1.5}
                        caption="БАРАБАНЕН ТЪТЕН…"
                    />
                </ClipReveal>
            </div>

            <div className="relative z-10 grid w-full grid-cols-2 border-t-2 border-[#141413] pt-3">
                <div className="min-w-0 pr-3">
                    <KineticNumber
                        value={recap.counts.entries}
                        active={isActive}
                        reducedMotion={reducedMotion}
                        format={formatCount}
                        className="block font-[family-name:var(--font-recap-wide)] text-[clamp(1.6rem,7.5vw,2.25rem)] font-black leading-[0.95] tracking-[-0.04em] text-[#141413]"
                    />
                    <span className="mt-1 block font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.14em] text-[#141413]/70">
                        записа
                    </span>
                </div>

                <div className="min-w-0 border-l-2 border-[#141413] pl-3">
                    <KineticNumber
                        value={recap.counts.activeDays}
                        active={isActive}
                        reducedMotion={reducedMotion}
                        format={formatCount}
                        className="block font-[family-name:var(--font-recap-wide)] text-[clamp(1.6rem,7.5vw,2.25rem)] font-black leading-[0.95] tracking-[-0.04em] text-[#141413]"
                    />
                    <span className="mt-1 block font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.14em] text-[#141413]/70">
                        активни дни
                    </span>
                </div>
            </div>
        </section>
    );
}
