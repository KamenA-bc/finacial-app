import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { RECAP_MEDIA } from '@/components/recap/editorial';
import {
    BGN_PER_EUR,
    CURRENCY_FORMAT_OPTIONS,
    getCurrencySymbol,
    NUMBER_LOCALE,
} from '@/lib/constants';
import { HabitsSlide } from './HabitsSlide';
import { TogetherSlide } from './TogetherSlide';
import { ComparisonSlide } from './ComparisonSlide';
import { EuroYearSlide } from './EuroYearSlide';
import { SummarySlide } from './SummarySlide';
import { EmptySlide } from './EmptySlide';
import {
    createExtraRecapFixture,
    RECAP_EXTRA_EMPTY,
    RECAP_EXTRA_FULL_2026,
    RECAP_EXTRA_JAN_2026,
    RECAP_EXTRA_SAME_CURRENCY_MONTH,
} from './fixtures.extra';

describe('HabitsSlide', () => {
    it('renders witty headline, capped 10-hole loyalty punch-card, weekday strip with ПИК stamp, and no-spend badge', () => {
        const { container } = render(
            <HabitsSlide
                recap={RECAP_EXTRA_FULL_2026}
                isActive={true}
                reducedMotion={true}
            />
        );

        expect(
            screen.getByText('Dabov Coffee: 14 пъти. Вече те познават по име.')
        ).toBeTruthy();
        expect(
            screen.getByText('ВИП КАРТА · Dabov Coffee')
        ).toBeTruthy();

        const punchGroup = container.querySelector('[data-filled]');
        expect(punchGroup?.getAttribute('data-filled')).toBe('10');
        expect(punchGroup?.getAttribute('data-total')).toBe('10');

        const img = container.querySelector('img');
        expect(img?.getAttribute('src')).toContain(RECAP_MEDIA.habits.src);

        expect(screen.getByText('ПИК')).toBeTruthy();
        expect(screen.getByText('Харчиш най-много в събота')).toBeTruthy();
        expect(screen.getByText('141')).toBeTruthy();
        expect(screen.getByText('дни без разход')).toBeTruthy();
        expect(screen.getByText('Най-дълга серия: 6 дни')).toBeTruthy();
    });

    it('uses exact merchant count when < 10 and handles Tuesday preposition and singular streak', () => {
        const recap = createExtraRecapFixture({
            habits: {
                topMerchants: [{ label: 'Billa', count: 4, amount: 185 }],
                busiestWeekday: { weekday: 1, total: 320 },
                noSpendDays: 12,
                longestNoSpendStreak: 1,
                longestLoggingStreak: 5,
            },
        });

        const { container } = render(
            <HabitsSlide recap={recap} isActive={true} reducedMotion={true} />
        );

        expect(
            screen.getByText('Billa: 4 пъти. Вече те познават по име.')
        ).toBeTruthy();
        expect(
            container.querySelector('[data-filled]')?.getAttribute('data-filled')
        ).toBe('4');
        expect(screen.getByText('Харчиш най-много във вторник')).toBeTruthy();
        expect(screen.getByText('12')).toBeTruthy();
        expect(screen.getByText('Най-дълга серия: 1 ден')).toBeTruthy();
    });

    it('formats all 7 Monday-first Bulgarian weekdays with proper prepositions', () => {
        const expectedPhrases = [
            'Харчиш най-много в понеделник',
            'Харчиш най-много във вторник',
            'Харчиш най-много в сряда',
            'Харчиш най-много в четвъртък',
            'Харчиш най-много в петък',
            'Харчиш най-много в събота',
            'Харчиш най-много в неделя',
        ];

        expectedPhrases.forEach((phrase, weekday) => {
            const recap = createExtraRecapFixture({
                habits: {
                    topMerchants: [],
                    busiestWeekday: { weekday, total: 100 },
                    noSpendDays: 0,
                    longestNoSpendStreak: 0,
                    longestLoggingStreak: 0,
                },
            });

            const { unmount } = render(
                <HabitsSlide
                    recap={recap}
                    isActive={true}
                    reducedMotion={true}
                />
            );
            expect(screen.getByText(phrase)).toBeTruthy();
            unmount();
        });
    });

    it('omits sub-blocks and uses fallback headline when data is absent', () => {
        const recap = createExtraRecapFixture({
            habits: {
                topMerchants: [],
                busiestWeekday: null,
                noSpendDays: 0,
                longestNoSpendStreak: 0,
                longestLoggingStreak: 0,
            },
        });

        render(
            <HabitsSlide recap={recap} isActive={true} reducedMotion={true} />
        );

        expect(screen.getByText('Твоите финансови ритуали')).toBeTruthy();
        expect(screen.queryByTestId('habits-merchant-card')).toBeNull();
        expect(screen.queryByTestId('habits-weekday-card')).toBeNull();
        expect(screen.queryByTestId('habits-nospend-card')).toBeNull();
    });
});

describe('TogetherSlide', () => {
    it('renders Kami Venn split, others circle, work SpringBars, and reaction media when non-zero', () => {
        const { container } = render(
            <TogetherSlide
                recap={RECAP_EXTRA_FULL_2026}
                isActive={true}
                reducedMotion={true}
            />
        );

        expect(
            screen.getByText('С Ками — най-добрата инвестиция')
        ).toBeTruthy();
        expect(container.querySelector('img')?.getAttribute('src')).toContain(
            RECAP_MEDIA.together.src
        );
        expect(screen.getByTestId('together-kami-block')).toBeTruthy();
        expect(screen.getByText('Заедно с Ками')).toBeTruthy();
        expect(screen.getByText('31 общи записа')).toBeTruthy();
        expect(screen.getByTestId('together-others-block')).toBeTruthy();
        expect(screen.getByText('С други')).toBeTruthy();
        expect(screen.getByTestId('together-work-block')).toBeTruthy();
        expect(screen.getByText('Служебни приходи')).toBeTruthy();
        expect(screen.getByText('Служебни разходи')).toBeTruthy();
    });

    it('omits zero blocks and falls back to neutral headline when Kami spending is zero', () => {
        const recap = createExtraRecapFixture({
            together: {
                kamiSpending: 0,
                kamiCount: 0,
                sharedWithOthersSpending: 0,
                workIncome: 0,
                workExpenses: 0,
                personalExpenses: 500,
            },
        });

        render(
            <TogetherSlide recap={recap} isActive={true} reducedMotion={true} />
        );

        expect(screen.getByText('Споделено и служебно')).toBeTruthy();
        expect(screen.queryByTestId('together-kami-block')).toBeNull();
        expect(screen.queryByTestId('together-others-block')).toBeNull();
        expect(screen.queryByTestId('together-work-block')).toBeNull();
    });
});

describe('ComparisonSlide', () => {
    it('returns null when recap.comparison is null', () => {
        const recap = createExtraRecapFixture({ comparison: null });
        const { container } = render(
            <ComparisonSlide recap={recap} isActive={true} reducedMotion={true} />
        );
        expect(container.firstChild).toBeNull();
    });

    it('shows micDrop media, giant -12% delta, pills, and BGN->EUR footnote for 2026 vs 2025', () => {
        const { container } = render(
            <ComparisonSlide
                recap={RECAP_EXTRA_FULL_2026}
                isActive={true}
                reducedMotion={true}
            />
        );

        expect(
            screen.getByText('По-малко разходи. Пускай микрофона.')
        ).toBeTruthy();
        expect(container.querySelector('img')?.getAttribute('src')).toContain(
            RECAP_MEDIA.micDrop.src
        );
        expect(screen.getByText('Спрямо 2025')).toBeTruthy();
        expect(screen.getByTestId('comparison-expenses-delta').textContent).toBe(
            '-12%'
        );
        expect(screen.getByTestId('comparison-income-delta').textContent).toBe(
            '+14%'
        );
        expect(screen.getByTestId('comparison-biggest-drop')).toBeTruthy();
        expect(screen.getByText('Shopping')).toBeTruthy();
        expect(screen.getByTestId('comparison-biggest-rise')).toBeTruthy();
        expect(screen.getByText('Пътуване')).toBeTruthy();

        const expectedRate = BGN_PER_EUR.toLocaleString(NUMBER_LOCALE, {
            maximumFractionDigits: 5,
        });
        expect(
            screen.getByTestId('comparison-currency-footnote').textContent
        ).toBe(
            `Сумите от 2025 са преизчислени по фиксирания курс ${expectedRate}`
        );
    });

    it('shows thisIsFine media when expenses rose and includes footnote for Jan 2026 vs Dec 2025', () => {
        const { container } = render(
            <ComparisonSlide
                recap={RECAP_EXTRA_JAN_2026}
                isActive={true}
                reducedMotion={true}
            />
        );

        expect(
            screen.getByText('Всичко е под контрол (почти).')
        ).toBeTruthy();
        expect(container.querySelector('img')?.getAttribute('src')).toContain(
            RECAP_MEDIA.thisIsFine.src
        );
        expect(screen.getByText('Спрямо декември 2025')).toBeTruthy();
        expect(screen.getByTestId('comparison-expenses-delta').textContent).toBe(
            '+15%'
        );
        expect(screen.getByTestId('comparison-income-delta').textContent).toBe(
            '-8%'
        );

        const expectedRate = BGN_PER_EUR.toLocaleString(NUMBER_LOCALE, {
            maximumFractionDigits: 5,
        });
        expect(
            screen.getByTestId('comparison-currency-footnote').textContent
        ).toBe(
            `Сумите от декември 2025 са преизчислени по фиксирания курс ${expectedRate}`
        );
    });

    it('omits currency conversion footnote when both periods share the same currency', () => {
        render(
            <ComparisonSlide
                recap={RECAP_EXTRA_SAME_CURRENCY_MONTH}
                isActive={true}
                reducedMotion={true}
            />
        );

        expect(screen.getByText('Спрямо февруари 2026')).toBeTruthy();
        expect(screen.queryByTestId('comparison-currency-footnote')).toBeNull();
    });

    it('displays em-dash when deltas are null', () => {
        const recap = createExtraRecapFixture({
            comparison: {
                previousLabel: '2025',
                previousExpenses: 0,
                previousIncome: 0,
                expensesDeltaPct: null,
                incomeDeltaPct: null,
                biggestDrop: null,
                biggestRise: null,
            },
        });

        render(
            <ComparisonSlide recap={recap} isActive={true} reducedMotion={true} />
        );

        expect(screen.getByTestId('comparison-expenses-delta').textContent).toBe(
            '—'
        );
        expect(screen.getByTestId('comparison-income-delta').textContent).toBe(
            '—'
        );
    });
});

describe('EuroYearSlide', () => {
    it('renders commemorative banknote poster, TypographicSeal, EUR total, BGN equivalent, and entries count', () => {
        const { container } = render(
            <EuroYearSlide
                recap={RECAP_EXTRA_FULL_2026}
                isActive={true}
                reducedMotion={false}
            />
        );

        const eurSymbol = getCurrencySymbol('2026-01-01');
        const bgnSymbol = getCurrencySymbol('2025-12-31');

        expect(screen.getByText('BG · 01.01.2026 · ЕВРОЗОНА')).toBeTruthy();
        expect(
            screen.getByText('Първата ти година в евро. Чао, левчета!')
        ).toBeTruthy();

        const svgTexts = Array.from(container.querySelectorAll('svg text')).map(
            (el) => el.textContent
        );
        expect(svgTexts).toContain(eurSymbol);

        const expectedEur = `${RECAP_EXTRA_FULL_2026.euro.totalExpenses.toLocaleString(
            NUMBER_LOCALE,
            CURRENCY_FORMAT_OPTIONS
        )}\u00A0${eurSymbol}`;
        expect(
            container.querySelector(`[aria-label="${expectedEur}"]`)
        ).toBeTruthy();

        const expectedBgn = `${RECAP_EXTRA_FULL_2026.euro.totalExpensesInBgn.toLocaleString(
            NUMBER_LOCALE,
            CURRENCY_FORMAT_OPTIONS
        )}\u00A0${bgnSymbol}`;
        expect(screen.getByTestId('euro-old-money').textContent).toBe(
            `в стари пари: ${expectedBgn}`
        );

        const entriesEl = screen.getByTestId('euro-entries-count');
        expect(entriesEl.textContent).toContain('248');
        expect(entriesEl.textContent).toContain('записа в евро');
    });
});

describe('SummarySlide', () => {
    it('renders Swiss poster card with ConicEmblem, СТРАТЕГ stamp, 2x2 grid, and external actions slot', () => {
        render(
            <SummarySlide
                recap={RECAP_EXTRA_FULL_2026}
                isActive={true}
                reducedMotion={true}
                actions={
                    <button type="button" data-story-interactive="true">
                        Сподели
                    </button>
                }
            />
        );

        const card = screen.getByTestId('summary-card');
        expect(screen.getByTestId('conic-emblem')).toBeTruthy();
        expect(screen.getByText('Гурме')).toBeTruthy();
        expect(
            screen.getByText('Знаеш къде правят най-доброто кафе и вечеря.')
        ).toBeTruthy();
        expect(screen.getByTestId('summary-saver-chip').textContent).toBe(
            'СТРАТЕГ'
        );

        expect(screen.getByText('Разходи')).toBeTruthy();
        expect(screen.getByText('Нетно')).toBeTruthy();
        expect(screen.getByText('Топ категория')).toBeTruthy();
        expect(screen.getByText('Активни дни')).toBeTruthy();

        const actionsBar = screen.getByTestId('summary-actions-bar');
        expect(actionsBar).toBeTruthy();
        expect(card.contains(actionsBar)).toBe(false);
        expect(screen.getByRole('button', { name: 'Сподели' })).toBeTruthy();
    });

    it('omits saver stamp when persona.isSaver is false', () => {
        const recap = createExtraRecapFixture({
            persona: {
                ...RECAP_EXTRA_FULL_2026.persona,
                isSaver: false,
            },
        });

        render(
            <SummarySlide recap={recap} isActive={true} reducedMotion={true} />
        );

        expect(screen.queryByTestId('summary-saver-chip')).toBeNull();
    });

    it('toggles hide-amounts in uncontrolled mode and flips button label cleanly', () => {
        const onHideAmountsChange = vi.fn();
        const eurSymbol = getCurrencySymbol('2026-01-01');

        render(
            <SummarySlide
                recap={RECAP_EXTRA_FULL_2026}
                isActive={true}
                reducedMotion={true}
                onHideAmountsChange={onHideAmountsChange}
            />
        );

        const card = screen.getByTestId('summary-card');
        expect(card.textContent).toContain(eurSymbol);

        const hideBtn = screen.getByRole('button', { name: 'Скрий сумите' });
        expect(hideBtn.getAttribute('aria-pressed')).toBe('false');
        expect(hideBtn.getAttribute('data-story-interactive')).toBe('true');
        expect(hideBtn.className).toContain('min-h-[44px]');
        expect(card.contains(hideBtn)).toBe(false);

        fireEvent.click(hideBtn);

        const showBtn = screen.getByRole('button', { name: 'Покажи сумите' });
        expect(showBtn.getAttribute('aria-pressed')).toBe('true');
        expect(onHideAmountsChange).toHaveBeenCalledWith(true);
        expect(card.textContent).not.toContain(eurSymbol);
        expect(screen.getByTestId('summary-tile-net').textContent).toContain(
            '%'
        );

        fireEvent.click(showBtn);
        expect(
            screen.getByRole('button', { name: 'Скрий сумите' }).getAttribute('aria-pressed')
        ).toBe('false');
        expect(onHideAmountsChange).toHaveBeenCalledWith(false);
        expect(card.textContent).toContain(eurSymbol);
    });

    it('supports controlled hideAmounts prop cleanly with flipped label', () => {
        const onHideAmountsChange = vi.fn();
        const eurSymbol = getCurrencySymbol('2026-01-01');

        const { rerender } = render(
            <SummarySlide
                recap={RECAP_EXTRA_FULL_2026}
                isActive={true}
                reducedMotion={true}
                hideAmounts={true}
                onHideAmountsChange={onHideAmountsChange}
            />
        );

        const card = screen.getByTestId('summary-card');
        const showBtn = screen.getByRole('button', { name: 'Покажи сумите' });
        expect(showBtn.getAttribute('aria-pressed')).toBe('true');
        expect(card.textContent).not.toContain(eurSymbol);

        fireEvent.click(showBtn);
        expect(onHideAmountsChange).toHaveBeenCalledWith(false);
        expect(showBtn.getAttribute('aria-pressed')).toBe('true');

        rerender(
            <SummarySlide
                recap={RECAP_EXTRA_FULL_2026}
                isActive={true}
                reducedMotion={true}
                hideAmounts={false}
                onHideAmountsChange={onHideAmountsChange}
            />
        );
        expect(
            screen.getByRole('button', { name: 'Скрий сумите' }).getAttribute('aria-pressed')
        ).toBe('false');
        expect(card.textContent).toContain(eurSymbol);
    });
});

describe('EmptySlide', () => {
    it('renders year watermark, broke reaction frame, copy, and interactive link to dashboard', () => {
        const { container } = render(
            <EmptySlide
                recap={RECAP_EXTRA_EMPTY}
                isActive={true}
                reducedMotion={true}
            />
        );

        expect(screen.getByText('2026')).toBeTruthy();
        expect(container.querySelector('img')?.getAttribute('src')).toContain(
            RECAP_MEDIA.broke.src
        );
        expect(
            screen.getByText('Още няма достатъчно записи за април 2026')
        ).toBeTruthy();

        const link = screen.getByRole('link', { name: /Към таблото/i });
        expect(link.getAttribute('href')).toBe('/');
        expect(link.getAttribute('data-story-interactive')).toBe('true');
        expect(link.className).toContain('min-h-[44px]');
    });
});
