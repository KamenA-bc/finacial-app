import React from 'react';
import {
    PaperGrain,
    RECAP_MEDIA,
    ReactionFrame,
} from '@/components/recap/editorial';
import {
    ClipReveal,
    EditorialStagger,
    InkStamp,
    KineticNumber,
} from '@/components/recap/motion';
import { EDITORIAL_THEMES } from '@/components/recap/themes';
import { CURRENCY_FORMAT_OPTIONS, NUMBER_LOCALE } from '@/lib/constants';
import type { RecapSlideProps } from '@/lib/recap';

const WEEKDAY_SHORT_BG = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'] as const;

const WEEKDAY_NAMES_BG = [
    'понеделник',
    'вторник',
    'сряда',
    'четвъртък',
    'петък',
    'събота',
    'неделя',
] as const;

const WEEKDAY_PREPOSITIONS_BG = [
    'в',
    'във',
    'в',
    'в',
    'в',
    'в',
    'в',
] as const;

const PUNCH_TOTAL = 10;

const formatMoney = (amount: number, symbol: string): string =>
    `${amount.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}\u00A0${symbol}`;

const formatInteger = (n: number): string =>
    Math.round(n).toLocaleString(NUMBER_LOCALE);

const clampWeekday = (weekday: number): number =>
    Math.max(0, Math.min(6, Math.trunc(weekday)));

const formatWeekdayPhrase = (weekday: number): string => {
    const safeIndex = clampWeekday(weekday);
    return `${WEEKDAY_PREPOSITIONS_BG[safeIndex]} ${WEEKDAY_NAMES_BG[safeIndex]}`;
};

export function HabitsSlide({
    recap,
    isActive,
    reducedMotion,
}: RecapSlideProps): React.ReactElement {
    const theme = EDITORIAL_THEMES.lavender;
    const { topMerchants, busiestWeekday, noSpendDays, longestNoSpendStreak } =
        recap.habits;
    const topMerchant = topMerchants[0] ?? null;
    const hasNoSpendData = noSpendDays > 0 || longestNoSpendStreak > 0;
    const filledPunches = topMerchant
        ? Math.min(PUNCH_TOTAL, Math.max(0, topMerchant.count))
        : 0;
    const activeWeekdayIndex = busiestWeekday
        ? clampWeekday(busiestWeekday.weekday)
        : -1;

    const headline = topMerchant
        ? `${topMerchant.label}: ${topMerchant.count} пъти. Вече те познават по име.`
        : 'Твоите финансови ритуали';

    return (
        <section
            aria-label="Финансови навици"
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
                            {`Навици и ритъм · ${recap.label}`}
                        </p>
                        <h2 className="mt-1.5 font-[family-name:var(--font-recap-display)] text-[clamp(1.75rem,7.2vw,2.5rem)] font-black leading-[0.94] tracking-[-0.02em] text-balance">
                            {headline}
                        </h2>
                    </ClipReveal>

                    <ReactionFrame
                        src={RECAP_MEDIA.habits.src}
                        alt={RECAP_MEDIA.habits.alt}
                        active={isActive}
                        reducedMotion={reducedMotion}
                        aspect="compact"
                        rotate={-1.5}
                        className="w-32 shrink-0 sm:w-36"
                    />
                </div>

                <EditorialStagger
                    active={isActive}
                    reducedMotion={reducedMotion}
                    baseDelayMs={70}
                    stepMs={75}
                    className="flex flex-1 flex-col justify-center gap-3.5"
                >
                    {topMerchant ? (
                        <article
                            data-testid="habits-merchant-card"
                            className="rounded-xl border-2 border-[#141413] bg-[#FAF8F4] p-3 shadow-[3px_3px_0_#141413]"
                        >
                            <div className="flex items-center justify-between gap-2 border-b border-dashed border-[#141413]/30 pb-2">
                                <span className="truncate font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.12em] text-[#141413]">
                                    {`ВИП КАРТА · ${topMerchant.label}`}
                                </span>
                                <span className="shrink-0 rounded-full border border-[#141413] bg-[#D7F970] px-2 py-0.5 font-[family-name:var(--font-recap-mono)] text-[10px] font-bold text-[#141413] tabular-nums">
                                    {`${filledPunches}/${PUNCH_TOTAL}`}
                                </span>
                            </div>

                            <div
                                data-filled={filledPunches}
                                data-total={PUNCH_TOTAL}
                                className="mt-3 grid grid-cols-5 gap-2"
                                role="img"
                                aria-label={`${filledPunches} от ${PUNCH_TOTAL} перфорации`}
                            >
                                {Array.from({ length: PUNCH_TOTAL }).map(
                                    (_, idx) => {
                                        const isPunched = idx < filledPunches;
                                        return (
                                            <div
                                                key={idx}
                                                className={`flex h-7 items-center justify-center rounded-full border-2 font-[family-name:var(--font-recap-mono)] text-[10px] font-bold tabular-nums ${
                                                    isPunched
                                                        ? 'border-[#141413] bg-[#D7F970] text-[#141413]'
                                                        : 'border-dashed border-[#141413]/35 bg-transparent text-[#141413]/40'
                                                }`}
                                            >
                                                {idx + 1}
                                            </div>
                                        );
                                    }
                                )}
                            </div>

                            <p className="mt-2.5 flex items-baseline justify-between gap-2 font-[family-name:var(--font-recap-mono)] text-[11px] font-bold text-[#141413]/80 tabular-nums">
                                <span>{`${topMerchant.count} посещения`}</span>
                                <span>
                                    {formatMoney(
                                        topMerchant.amount,
                                        recap.currencySymbol
                                    )}
                                </span>
                            </p>
                        </article>
                    ) : null}

                    {busiestWeekday ? (
                        <article
                            data-testid="habits-weekday-card"
                            className="border-t-2 border-[#141413] pt-3"
                        >
                            <div className="mb-2 flex items-center justify-between gap-2">
                                <span className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.14em] text-[#141413]/75">
                                    Седмичен ритъм
                                </span>
                                <span className="font-[family-name:var(--font-recap-mono)] text-[11px] font-bold text-[#141413] tabular-nums">
                                    {formatMoney(
                                        busiestWeekday.total,
                                        recap.currencySymbol
                                    )}
                                </span>
                            </div>

                            <div className="grid grid-cols-7 gap-1.5">
                                {WEEKDAY_SHORT_BG.map((label, idx) => {
                                    const isPeak = idx === activeWeekdayIndex;
                                    return (
                                        <div
                                            key={label}
                                            className={`relative flex min-h-[46px] flex-col items-center justify-center rounded-lg border-2 font-[family-name:var(--font-recap-mono)] text-xs font-bold ${
                                                isPeak
                                                    ? 'border-[#141413] bg-[#141413] text-[#D7F970] shadow-[2px_2px_0_rgba(20,20,19,0.28)]'
                                                    : 'border-[#141413]/25 bg-[#FAF8F4]/55 text-[#141413]/70'
                                            }`}
                                        >
                                            <span>{label}</span>
                                            {isPeak ? (
                                                <InkStamp
                                                    active={isActive}
                                                    reducedMotion={reducedMotion}
                                                    delayMs={220}
                                                    rotateDeg={-10}
                                                    className="pointer-events-none absolute -top-2.5 -right-1 rounded-sm border border-[#141413] bg-[#D7F970] px-1 py-0.2 font-[family-name:var(--font-recap-mono)] text-[8px] font-black leading-tight text-[#141413]"
                                                >
                                                    ПИК
                                                </InkStamp>
                                            ) : null}
                                        </div>
                                    );
                                })}
                            </div>

                            <p className="mt-2 font-[family-name:var(--font-recap-display)] text-lg font-black leading-tight tracking-[-0.01em] text-[#141413]">
                                {`Харчиш най-много ${formatWeekdayPhrase(busiestWeekday.weekday)}`}
                            </p>
                        </article>
                    ) : null}

                    {hasNoSpendData ? (
                        <article
                            data-testid="habits-nospend-card"
                            className="flex items-center justify-between gap-3 rounded-xl border-2 border-dashed border-[#141413] bg-[#D7F970] px-3.5 py-3"
                        >
                            <div className="min-w-0">
                                <div className="flex items-baseline gap-2">
                                    <KineticNumber
                                        value={noSpendDays}
                                        active={isActive}
                                        reducedMotion={reducedMotion}
                                        format={formatInteger}
                                        className="font-[family-name:var(--font-recap-wide)] text-[clamp(1.65rem,7vw,2.25rem)] font-black leading-[0.92] tracking-[-0.04em] text-[#141413]"
                                    />
                                    <span className="font-[family-name:var(--font-recap-display)] text-lg font-black leading-none text-[#141413]">
                                        дни без разход
                                    </span>
                                </div>
                                {longestNoSpendStreak > 0 ? (
                                    <p className="mt-1 font-[family-name:var(--font-recap-mono)] text-[11px] font-bold text-[#141413]/80 tabular-nums">
                                        {`Най-дълга серия: ${longestNoSpendStreak} ${
                                            longestNoSpendStreak === 1
                                                ? 'ден'
                                                : 'дни'
                                        }`}
                                    </p>
                                ) : null}
                            </div>

                            <InkStamp
                                active={isActive}
                                reducedMotion={reducedMotion}
                                delayMs={260}
                                rotateDeg={6}
                                className="shrink-0 rounded-md border-2 border-[#141413] bg-[#FAF8F4] px-2 py-1 font-[family-name:var(--font-recap-mono)] text-[10px] font-black uppercase tracking-[0.1em] text-[#141413]"
                            >
                                ДЗЕН
                            </InkStamp>
                        </article>
                    ) : null}
                </EditorialStagger>
            </div>
        </section>
    );
}
