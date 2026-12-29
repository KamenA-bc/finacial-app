import React from 'react';
import {
    PaperGrain,
    RECAP_MEDIA,
    ReactionFrame,
} from '@/components/recap/editorial';
import {
    ClipReveal,
    EditorialStagger,
    SpringBar,
} from '@/components/recap/motion';
import { EDITORIAL_THEMES } from '@/components/recap/themes';
import { CURRENCY_FORMAT_OPTIONS, NUMBER_LOCALE } from '@/lib/constants';
import type { RecapSlideProps } from '@/lib/recap';

const formatMoney = (amount: number, symbol: string): string =>
    `${amount.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}\u00A0${symbol}`;

export function TogetherSlide({
    recap,
    isActive,
    reducedMotion,
}: RecapSlideProps): React.ReactElement {
    const theme = EDITORIAL_THEMES.sage;
    const {
        kamiSpending,
        kamiCount,
        sharedWithOthersSpending,
        workIncome,
        workExpenses,
        personalExpenses,
    } = recap.together;

    const showKami = kamiSpending > 0;
    const showOthers = sharedWithOthersSpending > 0;
    const showShared = showKami || showOthers;
    const showWork = workIncome > 0 || workExpenses > 0;
    const maxWork = Math.max(workIncome, workExpenses, 1);

    const kamiSharePct =
        recap.totals.expenses > 0
            ? Math.round((kamiSpending / recap.totals.expenses) * 100)
            : 0;
    const workExpensePct =
        workExpenses + personalExpenses > 0
            ? Math.round((workExpenses / (workExpenses + personalExpenses)) * 100)
            : 0;

    const headline = showKami
        ? 'С Ками — най-добрата инвестиция'
        : 'Споделено и служебно';

    return (
        <section
            aria-label="Споделени и служебни разходи"
            className={`relative flex h-full w-full flex-col justify-between overflow-x-hidden overflow-y-auto px-5 pt-2 pb-5 ${theme.bg} ${theme.ink}`}
        >
            <PaperGrain />

            <div className="relative z-10 flex w-full flex-1 flex-col justify-between gap-4">
                <div className="flex flex-col gap-3">
                    <ClipReveal
                        active={isActive}
                        reducedMotion={reducedMotion}
                        delayMs={0}
                    >
                        <p
                            className={`font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.16em] ${theme.muted}`}
                        >
                            {`Споделено време · ${recap.label}`}
                        </p>
                        <h2 className="mt-1 font-[family-name:var(--font-recap-display)] text-[clamp(1.85rem,7.8vw,2.75rem)] font-black leading-[0.94] tracking-[-0.02em] text-balance">
                            {headline}
                        </h2>
                    </ClipReveal>

                    <ReactionFrame
                        src={RECAP_MEDIA.together.src}
                        alt={RECAP_MEDIA.together.alt}
                        active={isActive}
                        reducedMotion={reducedMotion}
                        aspect="wide"
                        rotate={1.5}
                        className="mx-auto w-full max-w-[300px]"
                    />
                </div>

                {showShared ? (
                    <EditorialStagger
                        active={isActive}
                        reducedMotion={reducedMotion}
                        baseDelayMs={90}
                        stepMs={80}
                        className="my-auto flex items-center justify-center py-1"
                    >
                        <div className="flex w-full items-center justify-center gap-2.5">
                            {showKami ? (
                                <article
                                    data-testid="together-kami-block"
                                    className={`relative z-10 flex aspect-square flex-col items-center justify-center rounded-full border-2 border-[#141413] bg-[#FAF8F4]/95 p-3 text-center shadow-[3px_3px_0_#141413] ${
                                        showOthers
                                            ? 'w-[52%] max-w-[184px]'
                                            : 'w-[62%] max-w-[210px]'
                                    }`}
                                >
                                    <span className="font-[family-name:var(--font-recap-mono)] text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#153B2B]">
                                        Заедно с Ками
                                    </span>
                                    <p className="mt-1 font-[family-name:var(--font-recap-wide)] text-[clamp(0.95rem,4.2vw,1.25rem)] font-black leading-[0.96] tracking-[-0.04em] text-[#141413] tabular-nums">
                                        {formatMoney(
                                            kamiSpending,
                                            recap.currencySymbol
                                        )}
                                    </p>
                                    <p className="mt-1 font-[family-name:var(--font-recap-mono)] text-[9.5px] font-bold text-[#141413]/75 tabular-nums">
                                        {`${kamiCount} ${
                                            kamiCount === 1
                                                ? 'общ запис'
                                                : 'общи записа'
                                        }`}
                                    </p>
                                    <span className="mt-1.5 rounded-full border border-[#141413] bg-[#D7F970] px-2 py-0.5 font-[family-name:var(--font-recap-mono)] text-[9px] font-bold text-[#141413] tabular-nums">
                                        {`${kamiSharePct}% от разходите`}
                                    </span>
                                </article>
                            ) : null}

                            {showOthers ? (
                                <article
                                    data-testid="together-others-block"
                                    className={`relative flex aspect-square flex-col items-center justify-center rounded-full border-2 border-[#141413] bg-[#153B2B] p-3 text-center text-[#FAF8F4] shadow-[3px_3px_0_#141413] ${
                                        showKami
                                            ? 'w-[44%] max-w-[158px]'
                                            : 'w-[58%] max-w-[196px]'
                                    }`}
                                >
                                    <span className="font-[family-name:var(--font-recap-mono)] text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#D7F970]">
                                        С други
                                    </span>
                                    <p className="mt-1 font-[family-name:var(--font-recap-wide)] text-[clamp(0.85rem,3.6vw,1.1rem)] font-black leading-[0.96] tracking-[-0.04em] text-[#FAF8F4] tabular-nums">
                                        {formatMoney(
                                            sharedWithOthersSpending,
                                            recap.currencySymbol
                                        )}
                                    </p>
                                    <span className="mt-1 font-[family-name:var(--font-recap-mono)] text-[9px] font-bold uppercase tracking-[0.1em] text-[#FAF8F4]/75">
                                        Споделено
                                    </span>
                                </article>
                            ) : null}
                        </div>
                    </EditorialStagger>
                ) : null}

                {showWork ? (
                    <article
                        data-testid="together-work-block"
                        className="border-t-2 border-[#141413] pt-3"
                    >
                        <div className="mb-2.5 flex items-baseline justify-between gap-2">
                            <span className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold uppercase tracking-[0.14em] text-[#153B2B]">
                                Служебно vs Лично
                            </span>
                            <span className="font-[family-name:var(--font-recap-mono)] text-[10px] font-bold text-[#141413]/70 tabular-nums">
                                {`${workExpensePct}% служебни разходи`}
                            </span>
                        </div>

                        <div className="space-y-2.5">
                            <div>
                                <div className="flex items-baseline justify-between gap-2 text-xs">
                                    <span className="font-[family-name:var(--font-recap-display)] text-base font-black leading-none text-[#141413]">
                                        Служебни приходи
                                    </span>
                                    <span className="font-[family-name:var(--font-recap-mono)] text-xs font-bold text-[#153B2B] tabular-nums">
                                        {formatMoney(
                                            workIncome,
                                            recap.currencySymbol
                                        )}
                                    </span>
                                </div>
                                <SpringBar
                                    value={workIncome / maxWork}
                                    active={isActive}
                                    reducedMotion={reducedMotion}
                                    orientation="horizontal"
                                    delayMs={150}
                                    trackClassName="mt-1 h-2.5 w-full rounded-full border border-[#141413] bg-[#FAF8F4]/70"
                                    barClassName="rounded-full bg-[#153B2B]"
                                />
                            </div>

                            <div>
                                <div className="flex items-baseline justify-between gap-2 text-xs">
                                    <span className="font-[family-name:var(--font-recap-display)] text-base font-black leading-none text-[#141413]">
                                        Служебни разходи
                                    </span>
                                    <span className="font-[family-name:var(--font-recap-mono)] text-xs font-bold text-[#141413] tabular-nums">
                                        {formatMoney(
                                            workExpenses,
                                            recap.currencySymbol
                                        )}
                                    </span>
                                </div>
                                <SpringBar
                                    value={workExpenses / maxWork}
                                    active={isActive}
                                    reducedMotion={reducedMotion}
                                    orientation="horizontal"
                                    delayMs={210}
                                    trackClassName="mt-1 h-2.5 w-full rounded-full border border-[#141413] bg-[#FAF8F4]/70"
                                    barClassName="rounded-full bg-[#FF5A36]"
                                />
                            </div>
                        </div>
                    </article>
                ) : null}
            </div>
        </section>
    );
}
