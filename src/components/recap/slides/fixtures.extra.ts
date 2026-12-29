import { BGN_PER_EUR, getCurrencySymbol } from '@/lib/constants';
import type { RecapData } from '@/lib/recap';

export const RECAP_EXTRA_FULL_2026: RecapData = {
    period: {
        kind: 'year',
        year: 2026,
        from: '2026-01-01',
        to: '2026-12-31',
        key: '2026',
    },
    label: '2026',
    currencySymbol: getCurrencySymbol('2026-01-01'),
    hasData: true,
    totals: {
        income: 18500,
        expenses: 11240.5,
        net: 7259.5,
        savingsRate: 7259.5 / 18500,
    },
    counts: {
        entries: 248,
        incomeCount: 24,
        expenseCount: 224,
        activeDays: 162,
        daysElapsed: 365,
    },
    categories: [
        {
            category: 'Eating out',
            displayName: 'Eating out',
            amount: 3420,
            share: 3420 / 11240.5,
            count: 68,
        },
        {
            category: 'Магазини (Храна/Вода)',
            displayName: 'Магазини (Храна/Вода)',
            amount: 2980.5,
            share: 2980.5 / 11240.5,
            count: 82,
        },
        {
            category: 'Пътуване',
            displayName: 'Пътуване',
            amount: 1900,
            share: 1900 / 11240.5,
            count: 14,
        },
    ],
    topCategory: {
        category: 'Eating out',
        displayName: 'Eating out',
        amount: 3420,
        share: 3420 / 11240.5,
        count: 68,
        perDay: 3420 / 365,
    },
    months: [],
    bestMonth: null,
    worstMonth: null,
    biggestDay: null,
    biggestExpense: null,
    habits: {
        topMerchants: [
            { label: 'Dabov Coffee', count: 14, amount: 112.5 },
            { label: 'Lidl', count: 9, amount: 420.0 },
        ],
        busiestWeekday: {
            weekday: 5,
            total: 2480.25,
        },
        noSpendDays: 141,
        longestNoSpendStreak: 6,
        longestLoggingStreak: 19,
    },
    together: {
        kamiSpending: 1840.75,
        kamiCount: 31,
        sharedWithOthersSpending: 415.2,
        workIncome: 6200,
        workExpenses: 1480.5,
        personalExpenses: 9760,
    },
    comparison: {
        previousLabel: '2025',
        previousExpenses: 12800,
        previousIncome: 16200,
        expensesDeltaPct: -0.1218,
        incomeDeltaPct: 0.142,
        biggestDrop: {
            category: 'Shopping',
            displayName: 'Shopping',
            deltaAmount: -640.5,
            deltaPct: -0.35,
        },
        biggestRise: {
            category: 'Пътуване',
            displayName: 'Пътуване',
            deltaAmount: 520,
            deltaPct: 0.38,
        },
    },
    euro: {
        applicable: true,
        totalExpenses: 11240.5,
        totalExpensesInBgn: 11240.5 * BGN_PER_EUR,
        entriesInEuro: 248,
    },
    persona: {
        id: 'gourmet',
        title: 'Гурме',
        subtitle: 'Знаеш къде правят най-доброто кафе и вечеря.',
        isSaver: true,
        category: 'Eating out',
    },
};

export const RECAP_EXTRA_JAN_2026: RecapData = {
    ...RECAP_EXTRA_FULL_2026,
    period: {
        kind: 'month',
        year: 2026,
        month: 1,
        from: '2026-01-01',
        to: '2026-01-31',
        key: '2026-01',
    },
    label: 'януари 2026',
    currencySymbol: getCurrencySymbol('2026-01-01'),
    comparison: {
        previousLabel: 'декември 2025',
        previousExpenses: 980,
        previousIncome: 2100,
        expensesDeltaPct: 0.15,
        incomeDeltaPct: -0.08,
        biggestDrop: null,
        biggestRise: {
            category: 'Сметки/Разходи',
            displayName: 'Сметки/Разходи',
            deltaAmount: 145,
            deltaPct: 0.42,
        },
    },
    euro: {
        applicable: false,
        totalExpenses: 1127,
        totalExpensesInBgn: 1127 * BGN_PER_EUR,
        entriesInEuro: 32,
    },
};

export const RECAP_EXTRA_SAME_CURRENCY_MONTH: RecapData = {
    ...RECAP_EXTRA_FULL_2026,
    period: {
        kind: 'month',
        year: 2026,
        month: 3,
        from: '2026-03-01',
        to: '2026-03-31',
        key: '2026-03',
    },
    label: 'март 2026',
    currencySymbol: getCurrencySymbol('2026-03-01'),
    comparison: {
        previousLabel: 'февруари 2026',
        previousExpenses: 900,
        previousIncome: 2000,
        expensesDeltaPct: 0.18,
        incomeDeltaPct: -0.05,
        biggestDrop: null,
        biggestRise: null,
    },
    euro: {
        applicable: false,
        totalExpenses: 1062,
        totalExpensesInBgn: 1062 * BGN_PER_EUR,
        entriesInEuro: 28,
    },
};

export const RECAP_EXTRA_EMPTY: RecapData = {
    period: {
        kind: 'month',
        year: 2026,
        month: 4,
        from: '2026-04-01',
        to: '2026-04-30',
        key: '2026-04',
    },
    label: 'април 2026',
    currencySymbol: getCurrencySymbol('2026-04-01'),
    hasData: false,
    totals: {
        income: 0,
        expenses: 0,
        net: 0,
        savingsRate: 0,
    },
    counts: {
        entries: 0,
        incomeCount: 0,
        expenseCount: 0,
        activeDays: 0,
        daysElapsed: 10,
    },
    categories: [],
    topCategory: null,
    months: [],
    bestMonth: null,
    worstMonth: null,
    biggestDay: null,
    biggestExpense: null,
    habits: {
        topMerchants: [],
        busiestWeekday: null,
        noSpendDays: 0,
        longestNoSpendStreak: 0,
        longestLoggingStreak: 0,
    },
    together: {
        kamiSpending: 0,
        kamiCount: 0,
        sharedWithOthersSpending: 0,
        workIncome: 0,
        workExpenses: 0,
        personalExpenses: 0,
    },
    comparison: null,
    euro: {
        applicable: false,
        totalExpenses: 0,
        totalExpensesInBgn: 0,
        entriesInEuro: 0,
    },
    persona: {
        id: 'balanced',
        title: 'Балансиран',
        subtitle: 'Разпределяш разходите си равномерно.',
        isSaver: false,
    },
};

export function createExtraRecapFixture(
    overrides: Partial<RecapData> = {}
): RecapData {
    return {
        ...RECAP_EXTRA_FULL_2026,
        ...overrides,
    };
}
