import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import {
    CURRENCY_FORMAT_OPTIONS,
    MONTH_NAMES_BG,
    NUMBER_LOCALE,
} from '@/lib/constants';
import { RECAP_MEDIA } from '@/components/recap/editorial';
import { IntroSlide } from './IntroSlide';
import { BigPictureSlide } from './BigPictureSlide';
import { TopCategorySlide } from './TopCategorySlide';
import { PodiumSlide } from './PodiumSlide';
import { YearInBarsSlide } from './YearInBarsSlide';
import { BiggestDaySlide } from './BiggestDaySlide';
import {
    LONG_CYRILLIC_DESCRIPTION,
    MONTH_2026_TWO_CATEGORIES_RECAP,
    YEAR_2025_NEGATIVE_NET_RECAP,
    YEAR_2026_RECAP,
} from './fixtures.core';

afterEach(() => {
    cleanup();
});

const fmtCurrency = (amount: number, symbol: string): string =>
    `${amount.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}\u00A0${symbol}`;

const exactTextOptions = {
    normalizer: (text: string): string => text,
};

describe('IntroSlide', () => {
    it('renders year headline, marquee ribbon, intro ReactionFrame, and KineticNumber ledger', () => {
        render(
            <IntroSlide
                recap={YEAR_2026_RECAP}
                isActive={true}
                reducedMotion={false}
            />
        );

        expect(
            screen.getByRole('heading', { name: 'Твоята 2026' })
        ).toBeTruthy();
        expect(screen.getByText('Готов ли си да видим щетите?')).toBeTruthy();
        expect(screen.getByText('БАРАБАНЕН ТЪТЕН…')).toBeTruthy();
        expect(screen.getByText('записа')).toBeTruthy();
        expect(screen.getByText('активни дни')).toBeTruthy();
        expect(screen.getByLabelText('412')).toBeTruthy();
        expect(screen.getByLabelText('218')).toBeTruthy();

        const img = screen.getByAltText(RECAP_MEDIA.intro.alt);
        expect(img.getAttribute('src')).toContain(RECAP_MEDIA.intro.src);
        expect(screen.getByTestId('marquee-track')).toBeTruthy();
    });

    it('adapts headline and ribbon for month periods', () => {
        render(
            <IntroSlide
                recap={MONTH_2026_TWO_CATEGORIES_RECAP}
                isActive={true}
                reducedMotion={false}
            />
        );

        expect(
            screen.getByRole('heading', { name: 'Твоят ноември 2026' })
        ).toBeTruthy();
        expect(
            screen.getByLabelText('МЕСЕЧЕН ОБЗОР · НОЕМВРИ 2026 ·')
        ).toBeTruthy();
    });

    it('renders static counters and placeholder media when inactive with reducedMotion', () => {
        render(
            <IntroSlide
                recap={YEAR_2026_RECAP}
                isActive={false}
                reducedMotion={true}
            />
        );

        expect(screen.getByTestId('reaction-frame-placeholder')).toBeTruthy();
        expect(
            screen.getByTestId('marquee-track').getAttribute(
                'data-reduced-motion'
            )
        ).toBe('true');
        expect(screen.getByLabelText('412').textContent).toBe('412');
        expect(screen.getByLabelText('218').textContent).toBe('218');
    });
});

describe('BigPictureSlide', () => {
    it('renders positive-net win headline, win media, savings hero, EUR flow bars, and signed net badge', () => {
        const { container } = render(
            <BigPictureSlide
                recap={YEAR_2026_RECAP}
                isActive={true}
                reducedMotion={false}
            />
        );

        expect(
            screen.getByRole('heading', { name: 'Ти си в плюс. Уважение.' })
        ).toBeTruthy();
        expect(screen.getByAltText(RECAP_MEDIA.win.alt)).toBeTruthy();
        expect(screen.getByText('Спестени от приходите')).toBeTruthy();
        expect(screen.getByLabelText('32\u00A0%', exactTextOptions)).toBeTruthy();

        expect(screen.getByText('Приходи')).toBeTruthy();
        expect(screen.getByText('Разходи')).toBeTruthy();
        expect(screen.getByText('Нетно')).toBeTruthy();

        expect(
            screen.getByText(fmtCurrency(30600, '€'), exactTextOptions)
        ).toBeTruthy();
        expect(
            screen.getByText(fmtCurrency(20870, '€'), exactTextOptions)
        ).toBeTruthy();
        expect(
            screen.getByText(`+${fmtCurrency(9730, '€')}`, exactTextOptions)
        ).toBeTruthy();

        const netRow = container.querySelector('[data-net-state="positive"]');
        expect(netRow).not.toBeNull();

        const bars = container.querySelectorAll('[data-orientation="horizontal"]');
        expect(bars.length).toBe(2);
    });

    it('renders negative-net broke headline, broke media, and BGN symbol for 2025 fixture', () => {
        const { container } = render(
            <BigPictureSlide
                recap={YEAR_2025_NEGATIVE_NET_RECAP}
                isActive={true}
                reducedMotion={false}
            />
        );

        expect(
            screen.getByRole('heading', {
                name: 'Портфейлът ти пита за отпуск.',
            })
        ).toBeTruthy();
        expect(screen.getByAltText(RECAP_MEDIA.broke.alt)).toBeTruthy();

        expect(
            screen.getByText(fmtCurrency(18400, 'лв.'), exactTextOptions)
        ).toBeTruthy();
        expect(
            screen.getByText(
                `-${fmtCurrency(2950.75, 'лв.')}`,
                exactTextOptions
            )
        ).toBeTruthy();

        const netRow = container.querySelector('[data-net-state="negative"]');
        expect(netRow).not.toBeNull();
    });

    it('renders expenses hero when income is zero and static values under reducedMotion', () => {
        const zeroIncomeRecap = {
            ...YEAR_2026_RECAP,
            totals: {
                income: 0,
                expenses: 1200,
                net: -1200,
                savingsRate: 0,
            },
        };

        render(
            <BigPictureSlide
                recap={zeroIncomeRecap}
                isActive={false}
                reducedMotion={true}
            />
        );

        expect(screen.getByText('Общо разходи')).toBeTruthy();
        const hero = screen.getByLabelText(
            fmtCurrency(1200, '€'),
            exactTextOptions
        );
        expect(hero.textContent).toBe(
            `${(1200).toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}€`
        );
        expect(screen.getByTestId('reaction-frame-placeholder')).toBeTruthy();
    });
});

describe('TopCategorySlide', () => {
    it('renders category displayName, food reaction media, ConicEmblem, InkStamp share, and EUR total/per-day', () => {
        render(
            <TopCategorySlide
                recap={YEAR_2026_RECAP}
                isActive={true}
                reducedMotion={false}
            />
        );

        expect(
            screen.getByRole('heading', { name: 'Магазини (Храна/Вода)' })
        ).toBeTruthy();
        expect(screen.getByAltText(RECAP_MEDIA.food.alt)).toBeTruthy();
        expect(screen.getByTestId('conic-emblem')).toBeTruthy();
        expect(screen.getAllByText('42%').length).toBeGreaterThanOrEqual(2);

        expect(
            screen.getByLabelText(fmtCurrency(8765.4, '€'), exactTextOptions)
        ).toBeTruthy();

        const perDayExpected = `Средно ${(24.01).toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}\u00A0€ на ден`;
        expect(screen.getByText(perDayExpected, exactTextOptions)).toBeTruthy();
    });

    it('uses shopping reaction media for Shopping category and BGN for 2025 fixture', () => {
        const shoppingRecap = {
            ...YEAR_2025_NEGATIVE_NET_RECAP,
            topCategory: {
                category: 'Shopping' as const,
                displayName: 'Shopping',
                amount: 1500,
                share: 0.25,
                count: 14,
                perDay: 4.11,
            },
        };

        render(
            <TopCategorySlide
                recap={shoppingRecap}
                isActive={true}
                reducedMotion={true}
            />
        );

        expect(screen.getByAltText(RECAP_MEDIA.shopping.alt)).toBeTruthy();
        const perDayExpected = `Средно ${(4.11).toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}\u00A0лв. на ден`;
        expect(screen.getByText(perDayExpected, exactTextOptions)).toBeTruthy();
    });

    it('uses vip reaction media for fallback categories and returns null when topCategory is null', () => {
        const { unmount } = render(
            <TopCategorySlide
                recap={{
                    ...YEAR_2026_RECAP,
                    topCategory: {
                        category: 'Пътуване',
                        displayName: 'Пътуване',
                        amount: 3756.6,
                        share: 0.18,
                        count: 27,
                        perDay: 10.29,
                    },
                }}
                isActive={true}
                reducedMotion={true}
            />
        );
        expect(screen.getByAltText(RECAP_MEDIA.vip.alt)).toBeTruthy();
        unmount();

        const { container } = render(
            <TopCategorySlide
                recap={{ ...YEAR_2026_RECAP, topCategory: null }}
                isActive={true}
                reducedMotion={false}
            />
        );
        expect(container.firstChild).toBeNull();
    });
});

describe('PodiumSlide', () => {
    it('renders uniform label row and flush bottom plinths in 2nd-1st-3rd order with 90ms stagger', () => {
        const { container } = render(
            <PodiumSlide
                recap={YEAR_2026_RECAP}
                isActive={true}
                reducedMotion={false}
            />
        );

        expect(
            screen.getByRole('heading', { name: 'Твоята голяма тройка' })
        ).toBeTruthy();

        const columns = Array.from(
            container.querySelectorAll<HTMLElement>('[data-podium-rank]')
        );
        expect(columns.map((el) => el.getAttribute('data-podium-rank'))).toEqual(
            ['2', '1', '3']
        );
        expect(
            columns.map((el) => el.getAttribute('data-podium-delay-ms'))
        ).toEqual(['90', '180', '0']);

        const plinths = screen.getByTestId('podium-plinths');
        const bars = Array.from(
            plinths.querySelectorAll<HTMLElement>('[data-orientation="vertical"]')
        );
        expect(bars.length).toBe(3);

        expect(screen.getByText('01')).toBeTruthy();
        expect(screen.getByText('02')).toBeTruthy();
        expect(screen.getByText('03')).toBeTruthy();
        expect(screen.getByText('42%')).toBeTruthy();
        expect(screen.getByText('24%')).toBeTruthy();
        expect(screen.getByText('18%')).toBeTruthy();
        expect(
            screen.getByText(fmtCurrency(8765.4, '€'), exactTextOptions)
        ).toBeTruthy();
    });

    it('falls back cleanly when only 2 categories are present', () => {
        const { container } = render(
            <PodiumSlide
                recap={MONTH_2026_TWO_CATEGORIES_RECAP}
                isActive={true}
                reducedMotion={true}
            />
        );

        expect(
            screen.getByRole('heading', { name: 'Водещите категории' })
        ).toBeTruthy();

        const columns = Array.from(
            container.querySelectorAll<HTMLElement>('[data-podium-rank]')
        );
        expect(columns.map((el) => el.getAttribute('data-podium-rank'))).toEqual(
            ['2', '1']
        );
        expect(screen.getByText('60%')).toBeTruthy();
        expect(screen.getByText('40%')).toBeTruthy();
    });

    it('renders nothing when categories are empty', () => {
        const { container } = render(
            <PodiumSlide
                recap={{ ...YEAR_2026_RECAP, categories: [] }}
                isActive={true}
                reducedMotion={false}
            />
        );
        expect(container.firstChild).toBeNull();
    });
});

describe('YearInBarsSlide', () => {
    it('renders insight headline, 12 vertical SpringBars, peak pill, 3-letter BG labels, and best/worst footer', () => {
        const { container } = render(
            <YearInBarsSlide
                recap={YEAR_2026_RECAP}
                isActive={true}
                reducedMotion={false}
            />
        );

        expect(
            screen.getByRole('heading', { name: 'Декември беше… смел избор' })
        ).toBeTruthy();
        expect(screen.getByText('ПИК')).toBeTruthy();

        const chart = screen.getByTestId('year-in-bars-chart');
        const bars = chart.querySelectorAll('[data-orientation="vertical"]');
        expect(bars.length).toBe(12);

        const monthCols = Array.from(
            chart.querySelectorAll<HTMLElement>('[data-month-index]')
        );
        expect(monthCols[11].getAttribute('data-highlight')).toBe('peak');
        expect(monthCols[4].getAttribute('data-highlight')).toBe('lowest');

        const expectedLabels = [
            'Яну',
            'Фев',
            'Мар',
            'Апр',
            'Май',
            'Юни',
            'Юли',
            'Авг',
            'Сеп',
            'Окт',
            'Ное',
            'Дек',
        ];
        expectedLabels.forEach((label, index) => {
            const el = container.querySelector(`[data-month-label="${index}"]`);
            expect(el?.textContent).toBe(label);
        });

        expect(screen.getByText('Най-добър')).toBeTruthy();
        expect(screen.getByText('Най-натоварен')).toBeTruthy();
        // 'Май' appears both as the 3-letter bar label and in the 'Най-добър' footer
        expect(screen.getAllByText(MONTH_NAMES_BG[4]).length).toBe(2);
        expect(screen.getByText(MONTH_NAMES_BG[11])).toBeTruthy();
    });

    it('renders nothing for month periods', () => {
        const { container } = render(
            <YearInBarsSlide
                recap={MONTH_2026_TWO_CATEGORIES_RECAP}
                isActive={true}
                reducedMotion={false}
            />
        );

        expect(container.firstChild).toBeNull();
    });

    it('renders static bars cleanly when reducedMotion is true', () => {
        const { container } = render(
            <YearInBarsSlide
                recap={YEAR_2026_RECAP}
                isActive={false}
                reducedMotion={true}
            />
        );

        const bars = container.querySelectorAll('[data-orientation="vertical"]');
        expect(bars.length).toBe(12);
    });
});

describe('BiggestDaySlide', () => {
    it('renders headline, shocked ReactionFrame, ThermalReceipt with max 3 entries, Cyrillic ellipsis, and EUR total', () => {
        const { container } = render(
            <BiggestDaySlide
                recap={YEAR_2026_RECAP}
                isActive={true}
                reducedMotion={false}
            />
        );

        expect(
            screen.getByRole('heading', {
                name: 'Денят, в който картата ти поиска почивка',
            })
        ).toBeTruthy();
        expect(screen.getByAltText(RECAP_MEDIA.shocked.alt)).toBeTruthy();
        expect(screen.getByText('ФИСКАЛЕН БОЙ')).toBeTruthy();
        expect(screen.getByText('#2026-08-14')).toBeTruthy();
        expect(screen.getByText(/14\s+август\s+2026/i)).toBeTruthy();

        const items = container.querySelectorAll('ul li');
        expect(items.length).toBe(3);

        const firstText = items[0].textContent ?? '';
        expect(firstText).toContain('…');
        expect(firstText).not.toContain('...');
        expect(firstText).not.toContain(LONG_CYRILLIC_DESCRIPTION);

        expect(screen.queryByText(/Четвърти запис/i)).toBeNull();
        expect(
            screen.getByText(fmtCurrency(642.5, '€'), exactTextOptions)
        ).toBeTruthy();
    });

    it('uses BGN currency and placeholder media when inactive with reducedMotion', () => {
        render(
            <BiggestDaySlide
                recap={YEAR_2025_NEGATIVE_NET_RECAP}
                isActive={false}
                reducedMotion={true}
            />
        );

        expect(screen.getByTestId('reaction-frame-placeholder')).toBeTruthy();
        expect(
            screen.getByText(fmtCurrency(980.4, 'лв.'), exactTextOptions)
        ).toBeTruthy();
    });

    it('renders nothing cleanly when biggestDay is null', () => {
        const { container } = render(
            <BiggestDaySlide
                recap={{ ...YEAR_2026_RECAP, biggestDay: null }}
                isActive={true}
                reducedMotion={false}
            />
        );

        expect(container.firstChild).toBeNull();
    });
});
