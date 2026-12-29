'use client';

import React from 'react';
import {
    CATEGORY_BG_MAP,
    CURRENCY_FORMAT_OPTIONS,
    NUMBER_LOCALE,
} from '@/lib/constants';
import type { RecapDayEntry, RecapSlideProps } from '@/lib/recap';
import {
    PaperGrain,
    RECAP_MEDIA,
    ReactionFrame,
    ThermalReceipt,
} from '@/components/recap/editorial';
import { ClipReveal } from '@/components/recap/motion';
import { EDITORIAL_THEMES } from '@/components/recap/themes';

const MAX_RECEIPT_ENTRIES = 3;
const MAX_DESCRIPTION_CHARS = 28;

const formatCurrency = (amount: number, symbol: string): string =>
    `${amount.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}\u00A0${symbol}`;

const formatLongDateBg = (isoDate: string): string => {
    const parsed = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) {
        return isoDate;
    }
    return parsed.toLocaleDateString(NUMBER_LOCALE, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
};

const formatEntryDescription = (entry: RecapDayEntry): string => {
    const raw = entry.description.trim() || CATEGORY_BG_MAP[entry.category];
    if (raw.length <= MAX_DESCRIPTION_CHARS) {
        return raw;
    }
    return `${raw.slice(0, MAX_DESCRIPTION_CHARS - 1).trimEnd()}…`;
};

export function BiggestDaySlide({
    recap,
    isActive,
    reducedMotion,
}: RecapSlideProps): React.ReactElement | null {
    const biggestDay = recap.biggestDay;
    if (!biggestDay) {
        return null;
    }

    const theme = EDITORIAL_THEMES.coral;
    const formattedDate = formatLongDateBg(biggestDay.date);
    const receiptEntries = biggestDay.entries
        .slice(0, MAX_RECEIPT_ENTRIES)
        .map((entry) => ({
            description: formatEntryDescription(entry),
            formattedAmount: formatCurrency(entry.amount, recap.currencySymbol),
        }));

    return (
        <section
            aria-label={`Най-големият ден: ${formattedDate}`}
            className={`relative flex h-full w-full flex-col justify-between overflow-x-hidden overflow-y-auto px-5 pt-2 pb-5 ${theme.bg} ${theme.ink}`}
        >
            <PaperGrain halftone />

            <div className="relative z-10 flex items-start justify-between gap-3 pt-1">
                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={30}
                    className="min-w-0 flex-1"
                >
                    <p className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.2em] text-[#FAF7F0]">
                        НАЙ-ГОЛЕМИЯТ ДЕН
                    </p>
                    <h2 className="mt-1.5 font-[family-name:var(--font-recap-display)] text-[clamp(2rem,9.5vw,2.85rem)] font-black leading-[0.94] tracking-[-0.02em] text-balance text-[#141413]">
                        Денят, в който картата ти поиска почивка
                    </h2>
                </ClipReveal>

                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={90}
                    className="shrink-0 p-1"
                >
                    <ReactionFrame
                        src={RECAP_MEDIA.shocked.src}
                        alt={RECAP_MEDIA.shocked.alt}
                        active={isActive}
                        reducedMotion={reducedMotion}
                        aspect="compact"
                        rotate={2}
                        className="w-36 sm:w-40 shrink-0"
                    />
                </ClipReveal>
            </div>

            <div className="relative z-10 my-auto flex w-full justify-center py-4">
                <ClipReveal
                    active={isActive}
                    reducedMotion={reducedMotion}
                    delayMs={150}
                    className="flex w-full justify-center px-2 py-2"
                >
                    <ThermalReceipt
                        headerLabel="ФИСКАЛЕН БОЙ"
                        dateLabel={formattedDate}
                        serial={`#${biggestDay.date}`}
                        entries={receiptEntries}
                        totalFormatted={formatCurrency(
                            biggestDay.total,
                            recap.currencySymbol
                        )}
                        footerNote="Благодарим за участието в икономиката."
                        rotate={-1.5}
                    />
                </ClipReveal>
            </div>
        </section>
    );
}
