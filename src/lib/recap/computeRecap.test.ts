import { describe, expect, it } from 'vitest';
import { BGN_PER_EUR } from '@/lib/constants';
import type { ExpenseEntry, IncomeEntry } from '@/types';
import { computeRecap } from './computeRecap';
import { parseRecapPeriod } from './period';

const makeIncome = (overrides: Partial<IncomeEntry> = {}): IncomeEntry => ({
  id: overrides.id ?? 'inc-1',
  date: overrides.date ?? '2026-01-10',
  amount: overrides.amount ?? 1000,
  description: overrides.description ?? 'Заплата',
  isWorkIncome: overrides.isWorkIncome ?? true,
  isWithKami: overrides.isWithKami ?? false,
});

const makeExpense = (overrides: Partial<ExpenseEntry> = {}): ExpenseEntry => ({
  id: overrides.id ?? 'exp-1',
  date: overrides.date ?? '2026-01-10',
  amount: overrides.amount ?? 50,
  description: overrides.description ?? 'Лидл',
  category: overrides.category ?? 'Магазини (Храна/Вода)',
  isWorkExpense: overrides.isWorkExpense ?? false,
  isWithKami: overrides.isWithKami ?? false,
  isWithOthers: overrides.isWithOthers ?? false,
});

describe('computeRecap', () => {
  it('handles empty input with hasData false, zeros and nulls', () => {
    const today = new Date(2026, 11, 31);
    const period = parseRecapPeriod('2026', today)!;

    const recap = computeRecap({
      income: [],
      expenses: [],
      period,
      today,
    });

    expect(recap.hasData).toBe(false);
    expect(recap.label).toBe('2026');
    expect(recap.currencySymbol).toBe('€');
    expect(recap.totals).toEqual({
      income: 0,
      expenses: 0,
      net: 0,
      savingsRate: 0,
    });
    expect(recap.counts).toEqual({
      entries: 0,
      incomeCount: 0,
      expenseCount: 0,
      activeDays: 0,
      daysElapsed: 365,
    });
    expect(recap.categories).toEqual([]);
    expect(recap.topCategory).toBeNull();
    expect(recap.months).toHaveLength(12);
    expect(recap.bestMonth).toBeNull();
    expect(recap.worstMonth).toBeNull();
    expect(recap.biggestDay).toBeNull();
    expect(recap.biggestExpense).toBeNull();
    expect(recap.habits).toEqual({
      topMerchants: [],
      busiestWeekday: null,
      noSpendDays: 0,
      longestNoSpendStreak: 0,
      longestLoggingStreak: 0,
    });
    expect(recap.together).toEqual({
      kamiSpending: 0,
      kamiCount: 0,
      sharedWithOthersSpending: 0,
      workIncome: 0,
      workExpenses: 0,
      personalExpenses: 0,
    });
    expect(recap.comparison).toBeNull();
    expect(recap.euro).toEqual({
      applicable: true,
      totalExpenses: 0,
      totalExpensesInBgn: 0,
      entriesInEuro: 0,
    });
    expect(recap.persona.id).toBe('balanced');
    expect(recap.persona.isSaver).toBe(false);
  });

  it('handles a single expense entry cleanly', () => {
    const today = new Date(2026, 0, 10); // 2026-01-10 -> 10 days elapsed
    const period = parseRecapPeriod('2026', today)!;

    const recap = computeRecap({
      income: [],
      expenses: [
        makeExpense({
          id: 'e1',
          date: '2026-01-05', // Monday
          amount: 100,
          description: 'Вечеря',
          category: 'Eating out',
        }),
      ],
      period,
      today,
    });

    expect(recap.hasData).toBe(true);
    expect(recap.totals).toEqual({
      income: 0,
      expenses: 100,
      net: -100,
      savingsRate: 0,
    });
    expect(recap.counts).toEqual({
      entries: 1,
      incomeCount: 0,
      expenseCount: 1,
      activeDays: 1,
      daysElapsed: 10,
    });
    expect(recap.topCategory).toEqual({
      category: 'Eating out',
      displayName: 'Eating out',
      amount: 100,
      share: 1,
      count: 1,
      perDay: 10,
    });
    expect(recap.bestMonth).toBeNull();
    expect(recap.worstMonth).toBeNull();
    expect(recap.biggestDay).toEqual({
      date: '2026-01-05',
      total: 100,
      entries: [{ description: 'Вечеря', amount: 100, category: 'Eating out' }],
    });
    expect(recap.biggestExpense).toEqual({
      date: '2026-01-05',
      amount: 100,
      description: 'Вечеря',
      category: 'Eating out',
    });
    expect(recap.habits.busiestWeekday).toEqual({ weekday: 0, total: 100 });
    expect(recap.habits.noSpendDays).toBe(9);
    expect(recap.habits.longestNoSpendStreak).toBe(5); // Jan 6..10
    expect(recap.habits.longestLoggingStreak).toBe(1);
    expect(recap.persona.id).toBe('gourmet');
  });

  it('handles leap-year 29 February accurately for both year and month periods', () => {
    const today = new Date(2025, 4, 1); // 2025-05-01
    const year2024 = parseRecapPeriod('2024', today)!;
    const feb2024 = parseRecapPeriod('2024-02', today)!;

    const leapExpense = makeExpense({
      id: 'leap',
      date: '2024-02-29', // Thursday -> weekday 3
      amount: 29,
      description: 'Аптека',
      category: 'Health/Аптека',
    });

    const yearRecap = computeRecap({
      income: [],
      expenses: [leapExpense],
      period: year2024,
      today,
    });
    expect(yearRecap.currencySymbol).toBe('лв.');
    expect(yearRecap.counts.daysElapsed).toBe(366);
    expect(yearRecap.months[1].expenses).toBe(29);
    expect(yearRecap.habits.busiestWeekday).toEqual({ weekday: 3, total: 29 });
    expect(yearRecap.euro.applicable).toBe(false);
    expect(yearRecap.euro.entriesInEuro).toBe(0);

    const monthRecap = computeRecap({
      income: [],
      expenses: [leapExpense],
      period: feb2024,
      today,
    });
    expect(monthRecap.counts.daysElapsed).toBe(29);
    expect(monthRecap.months).toEqual([]);
    expect(monthRecap.bestMonth).toBeNull();
    expect(monthRecap.worstMonth).toBeNull();
    expect(monthRecap.topCategory?.perDay).toBe(1);
    expect(monthRecap.habits.noSpendDays).toBe(28);
    expect(monthRecap.habits.longestNoSpendStreak).toBe(28);
  });

  it('filters entries strictly by inclusive period boundaries using string dates', () => {
    const today = new Date(2026, 11, 31);
    const period = parseRecapPeriod('2026-03', today)!;

    const recap = computeRecap({
      income: [
        makeIncome({ id: 'before', date: '2026-02-28', amount: 500 }),
        makeIncome({ id: 'start', date: '2026-03-01', amount: 200 }),
        makeIncome({ id: 'end', date: '2026-03-31', amount: 300 }),
        makeIncome({ id: 'after', date: '2026-04-01', amount: 900 }),
      ],
      expenses: [
        makeExpense({ id: 'e-before', date: '2026-02-28', amount: 99 }),
        makeExpense({ id: 'e-start', date: '2026-03-01', amount: 40 }),
        makeExpense({ id: 'e-end', date: '2026-03-31', amount: 60 }),
        makeExpense({ id: 'e-after', date: '2026-04-01', amount: 88 }),
      ],
      period,
      today,
    });

    expect(recap.totals.income).toBe(500);
    expect(recap.totals.expenses).toBe(100);
    expect(recap.counts.entries).toBe(4);
    expect(recap.counts.activeDays).toBe(2);
    expect(recap.months).toEqual([]);
  });

  it('avoids floating-point drift using integer-cent accumulation', () => {
    const today = new Date(2026, 5, 1);
    const period = parseRecapPeriod('2026', today)!;

    const recap = computeRecap({
      income: [
        makeIncome({ id: 'i1', date: '2026-01-01', amount: 0.1 }),
        makeIncome({ id: 'i2', date: '2026-01-02', amount: 0.2 }),
      ],
      expenses: [
        makeExpense({ id: 'e1', date: '2026-01-01', amount: 0.1 }),
        makeExpense({ id: 'e2', date: '2026-01-02', amount: 0.2 }),
        makeExpense({ id: 'e3', date: '2026-01-03', amount: 19.99 }),
        makeExpense({ id: 'e4', date: '2026-01-03', amount: 0.01 }),
      ],
      period,
      today,
    });

    expect(recap.totals.income).toBe(0.3);
    expect(recap.totals.expenses).toBe(20.3);
    expect(recap.totals.net).toBe(-20);
  });

  it('normalizes Cyrillic merchant names, selects most frequent spelling, and ignores singles/blanks', () => {
    const today = new Date(2026, 2, 31);
    const period = parseRecapPeriod('2026', today)!;

    const recap = computeRecap({
      income: [],
      expenses: [
        makeExpense({ id: 'e1', date: '2026-01-01', amount: 20, description: 'Лидл ' }),
        makeExpense({ id: 'e2', date: '2026-01-02', amount: 30, description: 'лидл' }),
        makeExpense({ id: 'e3', date: '2026-01-03', amount: 25, description: '  Лидл  ' }),
        makeExpense({ id: 'e4', date: '2026-01-04', amount: 10, description: 'Кауфланд  София' }),
        makeExpense({ id: 'e5', date: '2026-01-05', amount: 15, description: 'кауфланд софия' }),
        makeExpense({ id: 'e6', date: '2026-01-06', amount: 12, description: 'кауфланд софия' }),
        makeExpense({ id: 'e7', date: '2026-01-07', amount: 99, description: 'Еднократен' }),
        makeExpense({ id: 'e8', date: '2026-01-08', amount: 50, description: '   ' }),
        makeExpense({ id: 'e9', date: '2026-01-09', amount: 50, description: '' }),
        makeExpense({ id: 'e10', date: '2026-01-10', amount: 5, description: 'Кафе' }),
        makeExpense({ id: 'e11', date: '2026-01-11', amount: 5, description: 'Кафе' }),
        makeExpense({ id: 'e12', date: '2026-01-12', amount: 1, description: 'Аптека' }),
        makeExpense({ id: 'e13', date: '2026-01-13', amount: 1, description: 'Аптека' }),
      ],
      period,
      today,
    });

    expect(recap.habits.topMerchants).toEqual([
      { label: 'Лидл', count: 3, amount: 75 },
      { label: 'кауфланд софия', count: 3, amount: 37 },
      { label: 'Кафе', count: 2, amount: 10 },
    ]);
  });

  it('computes Monday-first weekdays, streaks, biggestDay (top 3 entries), months and together splits', () => {
    const today = new Date(2026, 0, 10); // 2026-01-10 -> 10 elapsed days
    const period = parseRecapPeriod('2026', today)!;

    const recap = computeRecap({
      income: [
        // Jan 1 (Thu): income only -> counts for logging streak AND no-spend day!
        makeIncome({ id: 'i1', date: '2026-01-01', amount: 2000, isWorkIncome: true, isWithKami: true }),
        makeIncome({ id: 'i2', date: '2026-02-05', amount: 500, isWorkIncome: false }), // still inside 2026 period
      ],
      expenses: [
        // Jan 2 (Fri)
        makeExpense({ id: 'e1', date: '2026-01-02', amount: 10, description: 'Кафе', isWithKami: true }),
        // Jan 3 (Sat -> weekday 5): 4 expenses on the same day -> biggestDay keeps top 3
        makeExpense({ id: 'e2', date: '2026-01-03', amount: 40, description: 'Кино', category: 'Entertainment', isWithKami: true }),
        makeExpense({ id: 'e3', date: '2026-01-03', amount: 120, description: 'Ресторант', category: 'Eating out', isWithOthers: true }),
        makeExpense({ id: 'e4', date: '2026-01-03', amount: 80, description: 'Книги', category: 'Shopping', isWorkExpense: true }),
        makeExpense({ id: 'e5', date: '2026-01-03', amount: 15, description: 'Вода', category: 'Магазини (Храна/Вода)' }),
        // Jan 4 (Sun -> weekday 6)
        makeExpense({ id: 'e6', date: '2026-01-04', amount: 20, description: 'Транспорт', category: 'Градски транспорт' }),
      ],
      period,
      today,
    });

    // Logging days: Jan 1, 2, 3, 4 (streak 4) + Feb 5 (streak 1)
    expect(recap.habits.longestLoggingStreak).toBe(4);
    // Elapsed days: Jan 1..10. Expense days: Jan 2, 3, 4 -> no-spend days: Jan 1, 5, 6, 7, 8, 9, 10 (7 days; longest streak 6)
    expect(recap.habits.noSpendDays).toBe(7);
    expect(recap.habits.longestNoSpendStreak).toBe(6);

    // Busiest weekday: Saturday (index 5) with 40+120+80+15 = 255
    expect(recap.habits.busiestWeekday).toEqual({ weekday: 5, total: 255 });

    // Biggest day: 2026-01-03, top 3 sorted descending
    expect(recap.biggestDay).toEqual({
      date: '2026-01-03',
      total: 255,
      entries: [
        { description: 'Ресторант', amount: 120, category: 'Eating out' },
        { description: 'Книги', amount: 80, category: 'Shopping' },
        { description: 'Кино', amount: 40, category: 'Entertainment' },
      ],
    });
    expect(recap.biggestExpense).toEqual({
      date: '2026-01-03',
      amount: 120,
      description: 'Ресторант',
      category: 'Eating out',
    });

    // Months: Jan net = 2000 - 285 = 1715; Feb net = 500 - 0 = 500
    expect(recap.bestMonth).toEqual({ monthIndex: 0, income: 2000, expenses: 285, net: 1715 });
    expect(recap.worstMonth).toEqual({ monthIndex: 1, income: 500, expenses: 0, net: 500 });

    // Together: ignores income with isWithKami for kamiSpending/kamiCount
    expect(recap.together).toEqual({
      kamiSpending: 50,
      kamiCount: 2,
      sharedWithOthersSpending: 120,
      workIncome: 2000,
      workExpenses: 80,
      personalExpenses: 205,
    });
  });

  it('normalizes 2025 BGN previous entries to EUR when comparing 2026 vs 2025', () => {
    const today = new Date(2026, 11, 31);
    const period = parseRecapPeriod('2026', today)!;

    const recap = computeRecap({
      income: [makeIncome({ id: 'i-26', date: '2026-03-01', amount: 1500 })],
      expenses: [
        makeExpense({ id: 'e-26-1', date: '2026-03-05', amount: 150, category: 'Eating out' }),
        makeExpense({ id: 'e-26-2', date: '2026-03-06', amount: 50, category: 'Гориво' }),
      ],
      previousIncome: [
        // 1955.83 BGN = 1000 EUR
        makeIncome({ id: 'i-25', date: '2025-05-01', amount: 1955.83 }),
        // Outside 2025 -> must be ignored
        makeIncome({ id: 'i-24', date: '2024-05-01', amount: 9999 }),
      ],
      previousExpenses: [
        // 195.583 BGN = 100 EUR (Eating out rose +50 EUR / +50%)
        makeExpense({ id: 'e-25-1', date: '2025-05-02', amount: 195.583, category: 'Eating out' }),
        // 391.166 BGN = 200 EUR (Гориво dropped -150 EUR / -75%)
        makeExpense({ id: 'e-25-2', date: '2025-05-03', amount: 391.166, category: 'Гориво' }),
      ],
      period,
      today,
    });

    expect(recap.comparison).toEqual({
      previousLabel: '2025',
      previousIncome: 1000,
      previousExpenses: 300,
      incomeDeltaPct: 0.5,
      expensesDeltaPct: -100 / 300,
      biggestRise: {
        category: 'Eating out',
        displayName: 'Eating out',
        deltaAmount: 50,
        deltaPct: 0.5,
      },
      biggestDrop: {
        category: 'Гориво',
        displayName: 'Гориво',
        deltaAmount: -150,
        deltaPct: -0.75,
      },
    });

    expect(recap.euro).toEqual({
      applicable: true,
      totalExpenses: 200,
      totalExpensesInBgn: 200 * BGN_PER_EUR,
      entriesInEuro: 3,
    });
  });

  it('returns null comparison when previous period has no entries, and null deltaPct when previous total is 0', () => {
    const today = new Date(2026, 5, 15);
    const period = parseRecapPeriod('2026-01', today)!;

    const noPrev = computeRecap({
      income: [makeIncome({ date: '2026-01-10', amount: 100 })],
      expenses: [makeExpense({ date: '2026-01-10', amount: 50 })],
      previousIncome: [makeIncome({ date: '2025-11-10', amount: 500 })], // wrong month (not 2025-12)
      previousExpenses: [],
      period,
      today,
    });
    expect(noPrev.comparison).toBeNull();

    const prevIncomeOnly = computeRecap({
      income: [makeIncome({ date: '2026-01-10', amount: 200 })],
      expenses: [makeExpense({ date: '2026-01-10', amount: 50, category: 'Shopping' })],
      previousIncome: [makeIncome({ date: '2025-12-15', amount: 195.583 })], // 100 EUR
      previousExpenses: [],
      period,
      today,
    });

    expect(prevIncomeOnly.comparison).toEqual({
      previousLabel: 'декември 2025',
      previousIncome: 100,
      previousExpenses: 0,
      incomeDeltaPct: 1,
      expensesDeltaPct: null,
      biggestDrop: null,
      biggestRise: {
        category: 'Shopping',
        displayName: 'Shopping',
        deltaAmount: 50,
        deltaPct: null,
      },
    });
  });
});
