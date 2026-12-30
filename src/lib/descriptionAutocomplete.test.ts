import { describe, it, expect } from 'vitest';
import type { ExpenseEntry, IncomeEntry } from '@/types';
import {
  normalizeDescriptionKey,
  buildExpenseSuggestions,
  filterExpenseSuggestions,
  buildIncomeSuggestions,
  filterIncomeSuggestions,
} from './descriptionAutocomplete';

const makeExpense = (overrides: Partial<ExpenseEntry>): ExpenseEntry => ({
  id: 'e1',
  date: '2026-12-20',
  amount: 10,
  description: 'Lidl',
  category: 'Магазини (Храна/Вода)',
  isWorkExpense: false,
  isWithKami: false,
  isWithOthers: false,
  ...overrides,
});

const makeIncome = (overrides: Partial<IncomeEntry>): IncomeEntry => ({
  id: 'i1',
  date: '2026-12-20',
  amount: 100,
  description: 'Заплата',
  isWorkIncome: true,
  isWithKami: false,
  ...overrides,
});

describe('descriptionAutocomplete', () => {
  describe('normalizeDescriptionKey', () => {
    it('trims, collapses whitespace, and lowercases Cyrillic and Latin text', () => {
      expect(normalizeDescriptionKey('  Lidl   София  ')).toBe('lidl софия');
      expect(normalizeDescriptionKey('ХОТЕЛ\t\tПловдив')).toBe('хотел пловдив');
    });
  });

  describe('buildExpenseSuggestions', () => {
    it('returns empty array for empty entries or blank descriptions', () => {
      expect(buildExpenseSuggestions([])).toEqual([]);
      expect(
        buildExpenseSuggestions([
          makeExpense({ id: '1', description: '   ' }),
          makeExpense({ id: '2', description: '' }),
        ])
      ).toEqual([]);
    });

    it('deduplicates by normalized key and preserves latest display casing', () => {
      const suggestions = buildExpenseSuggestions([
        makeExpense({ id: '1', date: '2026-12-01', description: '  lidl  ' }),
        makeExpense({ id: '2', date: '2026-12-10', description: 'LIDL' }),
        makeExpense({ id: '3', date: '2026-12-25', description: 'Lidl' }),
      ]);

      expect(suggestions).toHaveLength(1);
      expect(suggestions[0]).toMatchObject({
        key: 'lidl',
        description: 'Lidl',
        count: 3,
        lastDate: '2026-12-25',
      });
    });

    it('predicts modal category and tie-breaks by most recent occurrence', () => {
      const modalWin = buildExpenseSuggestions([
        makeExpense({ id: '1', date: '2026-12-01', description: 'ОМВ', category: 'Гориво' }),
        makeExpense({ id: '2', date: '2026-12-02', description: 'ОМВ', category: 'Гориво' }),
        makeExpense({ id: '3', date: '2026-12-20', description: 'ОМВ', category: 'Eating out' }),
      ]);
      expect(modalWin[0].category).toBe('Гориво');

      const tieBreak = buildExpenseSuggestions([
        makeExpense({ id: '1', date: '2026-12-01', description: 'ОМВ', category: 'Гориво' }),
        makeExpense({ id: '2', date: '2026-12-20', description: 'ОМВ', category: 'Eating out' }),
      ]);
      expect(tieBreak[0].category).toBe('Eating out');
    });

    it('predicts modal boolean flags (>= 50%, tie-broken by most recent)', () => {
      const suggestions = buildExpenseSuggestions([
        makeExpense({
          id: '1',
          date: '2026-12-01',
          description: 'Вечеря',
          category: 'Eating out',
          isWorkExpense: false,
          isWithKami: true,
          isWithOthers: true,
        }),
        makeExpense({
          id: '2',
          date: '2026-12-10',
          description: 'Вечеря',
          category: 'Eating out',
          isWorkExpense: true,
          isWithKami: true,
          isWithOthers: false,
        }),
      ]);

      expect(suggestions[0].isWorkExpense).toBe(true); // 1/2 tie -> latest true
      expect(suggestions[0].isWithKami).toBe(true); // 2/2 true
      expect(suggestions[0].isWithOthers).toBe(false); // 1/2 tie -> latest false
    });

    it('ranks recent frequent habits ahead of stale one-offs', () => {
      const suggestions = buildExpenseSuggestions(
        [
          makeExpense({ id: '1', date: '2026-01-05', description: 'Старо кафе' }),
          makeExpense({ id: '2', date: '2026-12-20', description: 'Ново кафе' }),
          makeExpense({ id: '3', date: '2026-12-21', description: 'Lidl' }),
          makeExpense({ id: '4', date: '2026-12-22', description: 'Lidl' }),
          makeExpense({ id: '5', date: '2026-12-23', description: 'Lidl' }),
        ],
        '2026-12-25'
      );

      expect(suggestions.map((s) => s.description)).toEqual(['Lidl', 'Ново кафе', 'Старо кафе']);
    });
  });

  describe('filterExpenseSuggestions', () => {
    const index = buildExpenseSuggestions(
      [
        makeExpense({ id: '1', date: '2026-12-25', description: 'Пазар Lidl' }),
        makeExpense({ id: '2', date: '2026-12-24', description: 'Пазар Lidl' }),
        makeExpense({ id: '3', date: '2026-12-23', description: 'Пазар Lidl' }),
        makeExpense({ id: '4', date: '2026-12-20', description: 'Lidl' }),
        makeExpense({ id: '5', date: '2026-12-19', description: 'Кауфланд' }),
        makeExpense({ id: '6', date: '2026-12-18', description: 'Билла' }),
        makeExpense({ id: '7', date: '2026-12-17', description: 'Фантастико' }),
        makeExpense({ id: '8', date: '2026-12-16', description: 'Аптека Софарма' }),
      ],
      '2026-12-25'
    );

    it('returns top 4 frequent/recent quick-picks when query is blank', () => {
      const results = filterExpenseSuggestions(index, '   ');
      expect(results).toHaveLength(4);
      expect(results[0].description).toBe('Пазар Lidl');
    });

    it('places prefix matches strictly before substring matches (Latin and Cyrillic)', () => {
      const latin = filterExpenseSuggestions(index, 'li');
      expect(latin.map((s) => s.description)).toEqual(['Lidl', 'Пазар Lidl']);

      const cyrillic = filterExpenseSuggestions(index, 'кау');
      expect(cyrillic.map((s) => s.description)).toEqual(['Кауфланд']);
    });
  });

  describe('buildIncomeSuggestions & filterIncomeSuggestions', () => {
    it('aggregates income descriptions, predicts modal isWorkIncome, and filters prefix-first', () => {
      const entries: IncomeEntry[] = [
        makeIncome({ id: '1', date: '2026-12-01', description: 'Проект Алфа', isWorkIncome: true }),
        makeIncome({ id: '2', date: '2026-12-10', description: '  проект алфа ', isWorkIncome: true }),
        makeIncome({ id: '3', date: '2026-12-15', description: 'Бонус проект', isWorkIncome: false }),
        makeIncome({ id: '4', date: '2026-12-20', description: 'Продажба', isWorkIncome: false }),
      ];

      const index = buildIncomeSuggestions(entries, '2026-12-25');
      expect(index).toHaveLength(3);
      expect(index[0]).toMatchObject({
        description: 'проект алфа',
        isWorkIncome: true,
        count: 2,
      });

      const filtered = filterIncomeSuggestions(index, 'проект');
      expect(filtered.map((s) => s.description)).toEqual(['проект алфа', 'Бонус проект']);
      expect(filterIncomeSuggestions(index, '')).toHaveLength(3);
    });
  });
});
