import { describe, expect, it } from 'vitest';
import { EXPENSE_CATEGORIES } from '@/lib/constants';
import type { ExpenseCategory } from '@/types';
import { computeRecap } from './computeRecap';
import { parseRecapPeriod } from './period';
import { CATEGORY_TO_PERSONA_ID, PERSONAS, pickPersona } from './persona';
import type { PersonaId, RecapData } from './types';

const EXPECTED_CATEGORY_MAP: Record<
  ExpenseCategory,
  { id: PersonaId; title: string }
> = {
  'Eating out': { id: 'gourmet', title: 'Гурме' },
  'Пътуване': { id: 'traveler', title: 'Пътешественик' },
  'Гориво': { id: 'driver', title: 'Пилот на пътя' },
  'Градски транспорт': { id: 'commuter', title: 'Градски номад' },
  'Home': { id: 'homebuilder', title: 'Архитект на уюта' },
  'Магазини (Храна/Вода)': { id: 'grocer', title: 'Майстор на кошницата' },
  'Shopping': { id: 'hunter', title: 'Ловец на находки' },
  'Beauty': { id: 'aesthete', title: 'Естет' },
  'Entertainment': { id: 'entertainer', title: 'Душата на купона' },
  'Health/Аптека': { id: 'caretaker', title: 'Грижовен' },
  'Сметки/Разходи': { id: 'pillar', title: 'Стълбът на дома' },
  'Фирмени разходи': { id: 'entrepreneur', title: 'Предприемач' },
  'Подаръци': { id: 'generous', title: 'Щедрата душа' },
  'Други': { id: 'balanced', title: 'Балансиран' },
};

const makeBaseRecap = (
  overrides: Partial<Omit<RecapData, 'persona'>> = {}
): Omit<RecapData, 'persona'> => {
  const today = new Date(2026, 11, 31);
  const period = parseRecapPeriod('2026', today)!;
  const full = computeRecap({ income: [], expenses: [], period, today });
  const { persona: _unused, ...rest } = full;
  void _unused;
  return { ...rest, ...overrides };
};

describe('pickPersona', () => {
  it('maps every one of the 14 expense categories to its exact persona', () => {
    for (const category of EXPENSE_CATEGORIES) {
      const expected = EXPECTED_CATEGORY_MAP[category];
      const recap = makeBaseRecap({
        topCategory: {
          category,
          displayName: category,
          amount: 100,
          share: 1,
          count: 1,
          perDay: 1,
        },
      });

      const persona = pickPersona(recap);
      expect(persona.id).toBe(expected.id);
      expect(persona.title).toBe(expected.title);
      expect(persona.subtitle.length).toBeGreaterThan(0);
      expect(persona.category).toBe(category);
    }
  });

  it('falls back to balanced when there are no expenses', () => {
    const recap = makeBaseRecap({ topCategory: null });
    const persona = pickPersona(recap);

    expect(persona.id).toBe('balanced');
    expect(persona.title).toBe('Балансиран');
    expect(persona.isSaver).toBe(false);
    expect(persona.category).toBeUndefined();
  });

  it('falls back safely to balanced for unknown/legacy DB categories', () => {
    const recap = makeBaseRecap({
      topCategory: {
        category: 'LegacyCategory' as ExpenseCategory,
        displayName: 'LegacyCategory',
        amount: 200,
        share: 1,
        count: 2,
        perDay: 2,
      },
    });
    const persona = pickPersona(recap);

    expect(persona.id).toBe('balanced');
    expect(persona.title).toBe('Балансиран');
  });

  it('sets isSaver when savingsRate >= 0.3 and income > 0', () => {
    const saverAtExactThreshold = pickPersona(
      makeBaseRecap({
        totals: { income: 1000, expenses: 700, net: 300, savingsRate: 0.3 },
      })
    );
    expect(saverAtExactThreshold.isSaver).toBe(true);

    const belowThreshold = pickPersona(
      makeBaseRecap({
        totals: { income: 1000, expenses: 701, net: 299, savingsRate: 0.299 },
      })
    );
    expect(belowThreshold.isSaver).toBe(false);

    const zeroIncome = pickPersona(
      makeBaseRecap({
        totals: { income: 0, expenses: 0, net: 0, savingsRate: 0.5 },
      })
    );
    expect(zeroIncome.isSaver).toBe(false);
  });

  it('defines copy for all 14 PersonaIds with no emoji characters', () => {
    const emojiPattern = /\p{Extended_Pictographic}/u;
    expect(Object.keys(PERSONAS)).toHaveLength(14);
    expect(Object.keys(CATEGORY_TO_PERSONA_ID)).toHaveLength(14);

    for (const def of Object.values(PERSONAS)) {
      expect(def.title.trim().length).toBeGreaterThan(0);
      expect(def.subtitle.trim().length).toBeGreaterThan(0);
      expect(emojiPattern.test(def.title)).toBe(false);
      expect(emojiPattern.test(def.subtitle)).toBe(false);
    }
  });
});
