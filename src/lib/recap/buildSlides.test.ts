import { describe, expect, it } from 'vitest';
import type { ExpenseEntry, IncomeEntry } from '@/types';
import { buildSlides } from './buildSlides';
import { computeRecap } from './computeRecap';
import { parseRecapPeriod } from './period';

const makeFullYear2026Recap = () => {
  const today = new Date(2026, 11, 31);
  const period = parseRecapPeriod('2026', today)!;

  const income: IncomeEntry[] = [
    { id: 'i1', date: '2026-01-15', amount: 2000, description: 'Заплата', isWorkIncome: true, isWithKami: false },
    { id: 'i2', date: '2026-02-15', amount: 2000, description: 'Заплата', isWorkIncome: true, isWithKami: false },
  ];

  const expenses: ExpenseEntry[] = Array.from({ length: 10 }, (_, idx) => ({
    id: `e-${idx}`,
    date: `2026-${idx < 5 ? '01' : '02'}-${String(idx + 1).padStart(2, '0')}`,
    amount: 30 + idx,
    description: idx % 2 === 0 ? 'Лидл' : 'Кафе',
    category: idx % 2 === 0 ? 'Магазини (Храна/Вода)' : 'Eating out',
    isWorkExpense: idx === 0,
    isWithKami: idx === 1,
    isWithOthers: idx === 2,
  }));

  const previousExpenses: ExpenseEntry[] = [
    {
      id: 'pe1',
      date: '2025-05-01',
      amount: 195.583,
      description: 'Лидл',
      category: 'Магазини (Храна/Вода)',
      isWorkExpense: false,
      isWithKami: false,
      isWithOthers: false,
    },
  ];

  return computeRecap({
    income,
    expenses,
    period,
    previousExpenses,
    today,
  });
};

describe('buildSlides', () => {
  it('returns only [empty] when hasData is false', () => {
    const today = new Date(2026, 11, 31);
    const period = parseRecapPeriod('2026', today)!;
    const emptyRecap = computeRecap({ income: [], expenses: [], period, today });

    expect(buildSlides(emptyRecap)).toEqual([
      { id: '2026-empty', kind: 'empty', autoAdvance: true },
    ]);
  });

  it('returns all 11 slides in exact order for a rich 2026 full-year fixture', () => {
    const recap = makeFullYear2026Recap();
    const slides = buildSlides(recap);

    expect(slides.map((s) => s.kind)).toEqual([
      'intro',
      'bigPicture',
      'topCategory',
      'podium',
      'yearInBars',
      'biggestDay',
      'habits',
      'together',
      'comparison',
      'euroYear',
      'summary',
    ]);

    expect(slides.map((s) => s.id)).toEqual([
      '2026-intro',
      '2026-bigPicture',
      '2026-topCategory',
      '2026-podium',
      '2026-yearInBars',
      '2026-biggestDay',
      '2026-habits',
      '2026-together',
      '2026-comparison',
      '2026-euroYear',
      '2026-summary',
    ]);

    for (const slide of slides) {
      expect(slide.autoAdvance).toBe(slide.kind !== 'summary');
    }
  });

  it('omits together when no Kami, shared-with-others, or work amounts exist', () => {
    const today = new Date(2026, 11, 31);
    const period = parseRecapPeriod('2026', today)!;
    const recap = computeRecap({
      income: [
        { id: 'i1', date: '2026-01-10', amount: 500, description: 'Подарък', isWorkIncome: false, isWithKami: false },
      ],
      expenses: [
        { id: 'e1', date: '2026-01-12', amount: 50, description: 'Храна', category: 'Магазини (Храна/Вода)', isWorkExpense: false, isWithKami: false, isWithOthers: false },
      ],
      period,
      today,
    });

    const kinds = buildSlides(recap).map((s) => s.kind);
    expect(kinds).not.toContain('together');
    expect(kinds).not.toContain('comparison');
    expect(kinds).not.toContain('podium');
    expect(kinds).not.toContain('yearInBars');
    expect(kinds).not.toContain('habits');
    expect(kinds).toContain('euroYear');
    expect(kinds[kinds.length - 1]).toBe('summary');
  });

  it('includes euroYear only for year 2026 and never for 2025 or month periods', () => {
    const today = new Date(2026, 11, 31);
    const year2025 = parseRecapPeriod('2025', today)!;
    const recap2025 = computeRecap({
      income: [],
      expenses: [
        { id: 'e1', date: '2025-05-01', amount: 100, description: 'Магазин', category: 'Shopping', isWorkExpense: false, isWithKami: false, isWithOthers: false },
      ],
      period: year2025,
      today,
    });
    expect(buildSlides(recap2025).map((s) => s.kind)).not.toContain('euroYear');

    const month2026 = parseRecapPeriod('2026-05', today)!;
    const monthExpenses: ExpenseEntry[] = Array.from({ length: 5 }, (_, idx) => ({
      id: `m-${idx}`,
      date: `2026-05-0${idx + 1}`,
      amount: 20,
      description: 'Кафе',
      category: idx === 0 ? 'Eating out' : 'Магазини (Храна/Вода)',
      isWorkExpense: false,
      isWithKami: false,
      isWithOthers: false,
    }));

    const recapMonth2026 = computeRecap({
      income: [],
      expenses: monthExpenses,
      period: month2026,
      today,
    });

    const monthKinds = buildSlides(recapMonth2026).map((s) => s.kind);
    expect(monthKinds).not.toContain('yearInBars');
    expect(monthKinds).not.toContain('euroYear');
    expect(monthKinds).toContain('habits');
  });

  it('enforces month habits threshold of 5 and year habits threshold of 10', () => {
    const today = new Date(2026, 11, 31);
    const monthPeriod = parseRecapPeriod('2026-04', today)!;

    const fourExpenses: ExpenseEntry[] = Array.from({ length: 4 }, (_, idx) => ({
      id: `m-${idx}`,
      date: `2026-04-0${idx + 1}`,
      amount: 10,
      description: 'Храна',
      category: 'Магазини (Храна/Вода)',
      isWorkExpense: false,
      isWithKami: false,
      isWithOthers: false,
    }));

    const month4 = computeRecap({
      income: [],
      expenses: fourExpenses,
      period: monthPeriod,
      today,
    });
    expect(buildSlides(month4).map((s) => s.kind)).not.toContain('habits');

    const yearPeriod = parseRecapPeriod('2026', today)!;
    const nineExpenses: ExpenseEntry[] = Array.from({ length: 9 }, (_, idx) => ({
      id: `y-${idx}`,
      date: `2026-01-0${idx + 1}`,
      amount: 10,
      description: 'Храна',
      category: 'Магазини (Храна/Вода)',
      isWorkExpense: false,
      isWithKami: false,
      isWithOthers: false,
    }));
    const year9 = computeRecap({
      income: [],
      expenses: nineExpenses,
      period: yearPeriod,
      today,
    });
    expect(buildSlides(year9).map((s) => s.kind)).not.toContain('habits');
  });

  it('omits expense-only slides for income-only periods', () => {
    const today = new Date(2026, 5, 15);
    const period = parseRecapPeriod('2026-06', today)!;
    const recap = computeRecap({
      income: [
        { id: 'i1', date: '2026-06-01', amount: 1000, description: 'Бонус', isWorkIncome: false, isWithKami: false },
      ],
      expenses: [],
      period,
      today,
    });

    expect(buildSlides(recap).map((s) => s.kind)).toEqual([
      'intro',
      'bigPicture',
      'summary',
    ]);
  });
});
