import React from 'react';
import Link from 'next/link';
import { Home01Icon } from '@hugeicons/core-free-icons';
import { AppIcon } from '@/components/ui/AppIcon';
import {
    PaperGrain,
    RECAP_MEDIA,
    ReactionFrame,
} from '@/components/recap/editorial';
import { ClipReveal } from '@/components/recap/motion';
import { EDITORIAL_THEMES } from '@/components/recap/themes';
import type { RecapSlideProps } from '@/lib/recap';

export function EmptySlide({
    recap,
    isActive,
    reducedMotion,
}: RecapSlideProps): React.ReactElement {
    const theme = EDITORIAL_THEMES.paper;

    return (
        <section
            aria-label={`Няма достатъчно записи за ${recap.label}`}
            className={`relative flex h-full w-full flex-col justify-between overflow-x-hidden overflow-y-auto px-5 pt-2 pb-5 ${theme.bg} ${theme.ink}`}
        >
            <PaperGrain halftone />

            <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-6 -right-4 z-0 select-none font-[family-name:var(--font-recap-wide)] text-[7.5rem] font-black leading-[0.85] tracking-[-0.06em] text-[#141413] opacity-[0.06] tabular-nums"
            >
                {recap.period.year}
            </span>

            <div className="relative z-10 flex w-full flex-1 flex-col items-center justify-center gap-5 text-center">
                <ReactionFrame
                    src={RECAP_MEDIA.broke.src}
                    alt={RECAP_MEDIA.broke.alt}
                    active={isActive}
                    reducedMotion={reducedMotion}
                    aspect="wide"
                    rotate={-1.5}
                    className="w-full max-w-[300px]"
                />

                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={80}
                >
                    <h2 className="font-[family-name:var(--font-recap-display)] text-[clamp(1.85rem,7.8vw,2.6rem)] font-black leading-[0.94] tracking-[-0.02em] text-balance text-[#141413]">
                        {`Още няма достатъчно записи за ${recap.label}`}
                    </h2>
                    <p className="mt-2.5 text-sm leading-relaxed text-pretty text-[#141413]/70">
                        Добави приходи или разходи в таблото и се върни отново,
                        за да видиш своя финансов обзор.
                    </p>
                </ClipReveal>

                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={140}
                    className="w-full"
                >
                    <Link
                        href="/"
                        data-story-interactive="true"
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#141413] px-6 py-2.5 font-[family-name:var(--font-recap-mono)] text-xs font-bold uppercase tracking-[0.12em] text-[#FAF8F4] transition-transform duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                    >
                        <AppIcon
                            icon={Home01Icon}
                            size={18}
                            strokeWidth={1.75}
                            aria-hidden="true"
                        />
                        <span>Към таблото</span>
                    </Link>
                </ClipReveal>
            </div>
        </section>
    );
}
