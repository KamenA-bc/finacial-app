import React from 'react';
import { PaperGrain, TypographicSeal } from '@/components/recap/editorial';
import { ClipReveal, KineticNumber } from '@/components/recap/motion';
import { EDITORIAL_THEMES } from '@/components/recap/themes';
import {
    BGN_PER_EUR,
    CURRENCY_FORMAT_OPTIONS,
    getCurrencySymbol,
    NUMBER_LOCALE,
} from '@/lib/constants';
import type { RecapSlideProps } from '@/lib/recap';

export function EuroYearSlide({
    recap,
    isActive,
    reducedMotion,
}: RecapSlideProps): React.ReactElement {
    const theme = EDITORIAL_THEMES.parchment;
    const bgnSymbol = getCurrencySymbol('2025-12-31');
    const eurSymbol = getCurrencySymbol('2026-01-01');

    const formatAmount = (amount: number): string =>
        amount.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS);

    const formattedBgn = `${recap.euro.totalExpensesInBgn.toLocaleString(
        NUMBER_LOCALE,
        CURRENCY_FORMAT_OPTIONS
    )}\u00A0${bgnSymbol}`;

    const formattedRate = BGN_PER_EUR.toLocaleString(NUMBER_LOCALE, {
        maximumFractionDigits: 5,
    });

    const entriesLabel =
        recap.euro.entriesInEuro === 1 ? 'запис в евро' : 'записа в евро';

    return (
        <section
            aria-label="Първата година в евро"
            className={`relative flex h-full w-full flex-col justify-between overflow-x-hidden overflow-y-auto px-5 pt-2 pb-5 ${theme.bg} ${theme.ink}`}
        >
            <PaperGrain />

            <div className="relative z-10 flex w-full flex-1 flex-col justify-between gap-4 border-2 border-[#162C22]/85 p-4">
                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={0}
                >
                    <p className="inline-block border-y border-[#9A6B16]/70 py-0.5 font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A6B16]">
                        BG · 01.01.2026 · ЕВРОЗОНА
                    </p>
                    <h2 className="mt-2 font-[family-name:var(--font-recap-display)] text-[clamp(1.85rem,7.8vw,2.6rem)] font-black leading-[0.94] tracking-[-0.02em] text-balance text-[#162C22]">
                        Първата ти година в евро. Чао, левчета!
                    </h2>
                </ClipReveal>

                <div className="relative my-auto flex items-center justify-center py-2">
                    <div className="relative flex h-[212px] w-[212px] items-center justify-center rounded-full border border-[#162C22]/30">
                        <div className="flex h-[196px] w-[196px] items-center justify-center rounded-full border border-dashed border-[#9A6B16]/70">
                            <div className="flex h-[180px] w-[180px] items-center justify-center rounded-full border border-[#162C22]/45">
                                <TypographicSeal
                                    topText="БЪЛГАРИЯ · ЕВРОЗОНА"
                                    bottomText="01.01.2026 · НОВА ЕРА"
                                    centerText={eurSymbol}
                                    size={164}
                                    strokeColor="#162C22"
                                    accentColor="#9A6B16"
                                    spin
                                    reducedMotion={reducedMotion}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={120}
                >
                    <div className="border-t-2 border-[#162C22] pt-3">
                        <p className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.14em] text-[#162C22]/70">
                            Общо разходи за периода
                        </p>
                        <div className="mt-1">
                            <KineticNumber
                                value={recap.euro.totalExpenses}
                                active={isActive}
                                reducedMotion={reducedMotion}
                                format={formatAmount}
                                suffix={eurSymbol}
                                className="font-[family-name:var(--font-recap-wide)] text-[clamp(1.75rem,7.8vw,2.6rem)] font-black leading-[0.94] tracking-[-0.04em] text-[#162C22]"
                            />
                        </div>

                        <p
                            data-testid="euro-old-money"
                            className="mt-2 font-[family-name:var(--font-recap-mono)] text-xs font-bold text-[#9A6B16] tabular-nums"
                        >
                            {`в стари пари: ${formattedBgn}`}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center rounded-full border border-[#162C22] bg-[#FAF8F4] px-2.5 py-1 font-[family-name:var(--font-recap-mono)] text-[10px] font-bold text-[#162C22] tabular-nums">
                                {`1\u00A0${eurSymbol} = ${formattedRate}\u00A0${bgnSymbol}`}
                            </span>

                            <span
                                data-testid="euro-entries-count"
                                className="inline-flex items-baseline gap-1 font-[family-name:var(--font-recap-mono)] text-[11px] font-bold text-[#162C22] tabular-nums"
                            >
                                <strong>
                                    {recap.euro.entriesInEuro.toLocaleString(
                                        NUMBER_LOCALE
                                    )}
                                </strong>
                                <span>{entriesLabel}</span>
                            </span>
                        </div>
                    </div>
                </ClipReveal>
            </div>
        </section>
    );
}
