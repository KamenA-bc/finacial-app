import { getCurrencySymbol } from '@/lib/constants';
import { formatPeriodLabel } from '@/lib/recap';
import type { RecapData, RecapMonthStat, RecapPeriod } from '@/lib/recap';

const YEAR_2026_PERIOD: RecapPeriod = {
    kind: 'year',
    year: 2026,
    from: '2026-01-01',
    to: '2026-12-31',
    key: '2026',
};

const YEAR_2025_PERIOD: RecapPeriod = {
    kind: 'year',
    year: 2025,
    from: '2025-01-01',
    to: '2025-12-31',
    key: '2025',
};

const MONTH_2026_11_PERIOD: RecapPeriod = {
    kind: 'month',
    year: 2026,
    month: 11,
    from: '2026-11-01',
    to: '2026-11-30',
    key: '2026-11',
};

const YEAR_2026_MONTHS: readonly RecapMonthStat[] = [
    { monthIndex: 0, income: 2400, expenses: 1550, net: 850 },
    { monthIndex: 1, income: 2400, expenses: 1420, net: 980 },
    { monthIndex: 2, income: 2500, expenses: 1680, net: 820 },
    { monthIndex: 3, income: 2450, expenses: 1610, net: 840 },
    { monthIndex: 4, income: 3100, expenses: 1290, net: 1810 },
    { monthIndex: 5, income: 2550, expenses: 1740, net: 810 },
    { monthIndex: 6, income: 2600, expenses: 1890, net: 710 },
    { monthIndex: 7, income: 2500, expenses: 2150, net: 350 },
    { monthIndex: 8, income: 2600, expenses: 1520, net: 1080 },
    { monthIndex: 9, income: 2550, expenses: 1630, net: 920 },
    { monthIndex: 10, income: 2500, expenses: 1710, net: 790 },
    { monthIndex: 11, income: 2450, expenses: 2680, net: -230 },
];

export const LONG_CYRILLIC_DESCRIPTION =
    'Голямо седмично пазаруване за домакинството и празнична вечеря с приятели';

/** Full-year 2026 fixture (EUR, positive net, 12 months, 4 categories, 4 entries on biggest day). */
export const YEAR_2026_RECAP: RecapData = {
    period: YEAR_2026_PERIOD,
    label: formatPeriodLabel(YEAR_2026_PERIOD),
    currencySymbol: getCurrencySymbol(YEAR_2026_PERIOD.from),
    hasData: true,
    totals: {
        income: 30600,
        expenses: 20870,
        net: 9730,
        savingsRate: 9730 / 30600,
    },
    counts: {
        entries: 412,
        incomeCount: 24,
        expenseCount: 388,
        activeDays: 218,
        daysElapsed: 365,
    },
    categories: [
        {
            category: 'Магазини (Храна/Вода)',
            displayName: 'Магазини (Храна/Вода)',
            amount: 8765.4,
            share: 0.42,
            count: 164,
        },
        {
            category: 'Eating out',
            displayName: 'Eating out',
            amount: 5008.8,
            share: 0.24,
            count: 91,
        },
        {
            category: 'Пътуване',
            displayName: 'Пътуване',
            amount: 3756.6,
            share: 0.18,
            count: 27,
        },
        {
            category: 'Гориво',
            displayName: 'Гориво',
            amount: 3339.2,
            share: 0.16,
            count: 34,
        },
    ],
    topCategory: {
        category: 'Магазини (Храна/Вода)',
        displayName: 'Магазини (Храна/Вода)',
        amount: 8765.4,
        share: 0.42,
        count: 164,
        perDay: 24.01,
    },
    months: YEAR_2026_MONTHS,
    bestMonth: YEAR_2026_MONTHS[4],
    worstMonth: YEAR_2026_MONTHS[11],
    biggestDay: {
        date: '2026-08-14',
        total: 642.5,
        entries: [
            {
                description: LONG_CYRILLIC_DESCRIPTION,
                amount: 310.0,
                category: 'Магазини (Храна/Вода)',
            },
            {
                description: 'Билети и хотел за уикенда',
                amount: 215.5,
                category: 'Пътуване',
            },
            {
                description: 'Вечеря в центъра',
                amount: 82.0,
                category: 'Eating out',
            },
            {
                description: 'Четвърти запис, който не трябва да се показва',
                amount: 35.0,
                category: 'Гориво',
            },
        ],
    },
    biggestExpense: {
        date: '2026-08-14',
        amount: 310.0,
        description: LONG_CYRILLIC_DESCRIPTION,
        category: 'Магазини (Храна/Вода)',
    },
    habits: {
        topMerchants: [{ label: 'Лидл', count: 48, amount: 2150 }],
        busiestWeekday: { weekday: 5, total: 4210 },
        noSpendDays: 147,
        longestNoSpendStreak: 6,
        longestLoggingStreak: 19,
    },
    together: {
        kamiSpending: 4120,
        kamiCount: 64,
        sharedWithOthersSpending: 890,
        workIncome: 29400,
        workExpenses: 420,
        personalExpenses: 20450,
    },
    comparison: null,
    euro: {
        applicable: true,
        totalExpenses: 20870,
        totalExpensesInBgn: 20870 * 1.95583,
        entriesInEuro: 412,
    },
    persona: {
        id: 'grocer',
        title: 'Домашният стратег',
        subtitle: 'Уютната кухня е твоят център.',
        isSaver: true,
        category: 'Магазини (Храна/Вода)',
    },
};

/** Full-year 2025 fixture (BGN, negative net) for currency & rose negative-net checks. */
export const YEAR_2025_NEGATIVE_NET_RECAP: RecapData = {
    ...YEAR_2026_RECAP,
    period: YEAR_2025_PERIOD,
    label: formatPeriodLabel(YEAR_2025_PERIOD),
    currencySymbol: getCurrencySymbol(YEAR_2025_PERIOD.from),
    totals: {
        income: 18400,
        expenses: 21350.75,
        net: -2950.75,
        savingsRate: -2950.75 / 18400,
    },
    topCategory: {
        category: 'Eating out',
        displayName: 'Eating out',
        amount: 6405.23,
        share: 0.3,
        count: 112,
        perDay: 17.55,
    },
    biggestDay: {
        date: '2025-11-22',
        total: 980.4,
        entries: [
            {
                description: 'Зимни гуми и монтаж',
                amount: 720.0,
                category: 'Гориво',
            },
            {
                description: 'Вечеря с приятели',
                amount: 260.4,
                category: 'Eating out',
            },
        ],
    },
    euro: {
        applicable: false,
        totalExpenses: 21350.75,
        totalExpensesInBgn: 21350.75 * 1.95583,
        entriesInEuro: 0,
    },
};

/** Single-month 2026-11 fixture (EUR, months empty, 2 categories only). */
export const MONTH_2026_TWO_CATEGORIES_RECAP: RecapData = {
    ...YEAR_2026_RECAP,
    period: MONTH_2026_11_PERIOD,
    label: formatPeriodLabel(MONTH_2026_11_PERIOD),
    currencySymbol: getCurrencySymbol(MONTH_2026_11_PERIOD.from),
    totals: {
        income: 2600,
        expenses: 1350,
        net: 1250,
        savingsRate: 1250 / 2600,
    },
    counts: {
        entries: 34,
        incomeCount: 2,
        expenseCount: 32,
        activeDays: 19,
        daysElapsed: 30,
    },
    categories: [
        {
            category: 'Магазини (Храна/Вода)',
            displayName: 'Магазини (Храна/Вода)',
            amount: 810,
            share: 0.6,
            count: 20,
        },
        {
            category: 'Сметки/Разходи',
            displayName: 'Сметки/Разходи',
            amount: 540,
            share: 0.4,
            count: 12,
        },
    ],
    topCategory: {
        category: 'Магазини (Храна/Вода)',
        displayName: 'Магазини (Храна/Вода)',
        amount: 810,
        share: 0.6,
        count: 20,
        perDay: 27.0,
    },
    months: [],
    bestMonth: null,
    worstMonth: null,
};
