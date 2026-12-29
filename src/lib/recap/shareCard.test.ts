import { describe, expect, it, vi } from 'vitest';
import {
  CHART_COLORS,
  CURRENCY_FORMAT_OPTIONS,
  getCurrencySymbol,
  NUMBER_LOCALE,
} from '@/lib/constants';
import type { ExpenseEntry, IncomeEntry } from '@/types';
import { computeRecap } from './computeRecap';
import { parseRecapPeriod } from './period';
import {
  buildShareCardModel,
  DEFAULT_SHARE_THEME,
  drawShareCard,
  renderShareCardBlob,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
  type ShareCardModel,
} from './shareCard';
import type { RecapData } from './types';

const SENSITIVE_MERCHANT = 'Тайно кафене Звезда';
const SENSITIVE_BIGGEST_EXPENSE = 'Клиника Поверително 777';
const SENSITIVE_DAY_ENTRY = 'Лична поръчка Алфа';
const SENSITIVE_INCOME = 'Годишен бонус от шефа';

function createFixtureRecap(year: 2025 | 2026): RecapData {
  const today = new Date(year, 11, 31);
  const period = parseRecapPeriod(String(year), today)!;

  const income: IncomeEntry[] = [
    {
      id: 'inc-1',
      date: `${year}-02-05`,
      amount: 3200,
      description: SENSITIVE_INCOME,
      isWorkIncome: true,
      isWithKami: false,
    },
  ];

  const expenses: ExpenseEntry[] = [
    {
      id: 'exp-1',
      date: `${year}-02-10`,
      amount: 45.5,
      description: SENSITIVE_MERCHANT,
      category: 'Eating out',
      isWorkExpense: false,
      isWithKami: false,
      isWithOthers: false,
    },
    {
      id: 'exp-2',
      date: `${year}-02-14`,
      amount: 55.25,
      description: SENSITIVE_MERCHANT,
      category: 'Eating out',
      isWorkExpense: false,
      isWithKami: true,
      isWithOthers: false,
    },
    {
      id: 'exp-3',
      date: `${year}-03-01`,
      amount: 640,
      description: SENSITIVE_BIGGEST_EXPENSE,
      category: 'Health/Аптека',
      isWorkExpense: false,
      isWithKami: false,
      isWithOthers: false,
    },
    {
      id: 'exp-4',
      date: `${year}-03-01`,
      amount: 120,
      description: SENSITIVE_DAY_ENTRY,
      category: 'Shopping',
      isWorkExpense: false,
      isWithKami: false,
      isWithOthers: false,
    },
  ];

  const recap = computeRecap({ income, expenses, period, today });

  // Sanity check that fixture actually populated the sensitive fields we exclude.
  expect(recap.habits.topMerchants.some((m) => m.label === SENSITIVE_MERCHANT)).toBe(true);
  expect(recap.biggestExpense?.description).toBe(SENSITIVE_BIGGEST_EXPENSE);
  expect(recap.biggestDay?.entries.some((e) => e.description === SENSITIVE_DAY_ENTRY)).toBe(true);

  return recap;
}

function collectModelStrings(model: ShareCardModel): string[] {
  return [
    model.title,
    model.personaTitle,
    model.personaSubtitle,
    model.footer,
    model.yearLabel ?? '',
    ...model.lines.flatMap((line) => [line.label, line.value]),
  ];
}

function createFakeContext() {
  const fillTextCalls: string[] = [];
  const fontsUsed: string[] = [];

  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    textAlign: 'left',
    textBaseline: 'top',
    _font: '',
    get font() {
      return this._font;
    },
    set font(value: string) {
      this._font = value;
      fontsUsed.push(value);
    },
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    setLineDash: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: text.length * 14 })),
    fillText: vi.fn((text: string) => {
      fillTextCalls.push(text);
    }),
  };

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    mock: ctx,
    fillTextCalls,
    fontsUsed,
  };
}

describe('DEFAULT_SHARE_THEME', () => {
  it('uses the warm Swiss editorial poster palette', () => {
    expect(DEFAULT_SHARE_THEME).toEqual({
      bg: '#F6F2EA',
      accent: '#FF5A36',
      ink: '#141413',
    });
  });
});

describe('buildShareCardModel', () => {
  it('includes formatted amounts with NBSP and currency symbol when hideAmounts is false', () => {
    const recap2026 = createFixtureRecap(2026);
    const eurSymbol = getCurrencySymbol('2026-06-15');
    const model = buildShareCardModel(recap2026, { hideAmounts: false });

    const byLabel = Object.fromEntries(model.lines.map((l) => [l.label, l.value]));

    expect(byLabel['Разходи']).toBe(
      `${recap2026.totals.expenses.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}\u00A0${eurSymbol}`,
    );
    expect(byLabel['Приходи']).toBe(
      `${recap2026.totals.income.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}\u00A0${eurSymbol}`,
    );
    expect(byLabel['Нетно']).toBe(
      `${recap2026.totals.net.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS)}\u00A0${eurSymbol}`,
    );
    expect(byLabel['Топ категория']).toContain(recap2026.topCategory!.displayName);
    expect(byLabel['Топ категория']).toContain('%');
    expect(byLabel['Активни дни']).toContain(String(recap2026.counts.activeDays));
    expect(model.personaTitle).toBe(recap2026.persona.title);
    expect(model.personaSubtitle).toBe(recap2026.persona.subtitle);
    expect(model.footer).toContain(recap2026.label);
  });

  it('populates non-PII visual fields (yearLabel, isSaver, categoryShares capped at 5)', () => {
    const recap2026 = createFixtureRecap(2026);
    const model = buildShareCardModel(recap2026, { hideAmounts: true });

    expect(model.yearLabel).toBe('2026');
    expect(model.isSaver).toBe(recap2026.persona.isSaver);
    expect(model.categoryShares).toBeDefined();
    expect(model.categoryShares!.length).toBeGreaterThan(0);
    expect(model.categoryShares!.length).toBeLessThanOrEqual(5);

    for (const slice of model.categoryShares!) {
      expect(Object.keys(slice).sort()).toEqual(['colorIndex', 'share']);
      expect(slice.share).toBeGreaterThan(0);
      expect(slice.share).toBeLessThanOrEqual(1);
      expect(slice.colorIndex).toBeGreaterThanOrEqual(0);
      expect(slice.colorIndex).toBeLessThan(CHART_COLORS.length);
    }
  });

  it('uses BGN symbol for 2025 recaps when hideAmounts is false', () => {
    const recap2025 = createFixtureRecap(2025);
    const bgnSymbol = getCurrencySymbol('2025-06-15');
    const model = buildShareCardModel(recap2025, { hideAmounts: false });

    const expensesLine = model.lines.find((l) => l.label === 'Разходи');
    expect(expensesLine?.value).toContain(`\u00A0${bgnSymbol}`);
    expect(model.yearLabel).toBe('2025');
  });

  it('removes all amounts and currency symbols for both 2025 and 2026 when hideAmounts is true', () => {
    const bgnSymbol = getCurrencySymbol('2025-12-31');
    const eurSymbol = getCurrencySymbol('2026-01-01');

    for (const year of [2025, 2026] as const) {
      const recap = createFixtureRecap(year);
      const model = buildShareCardModel(recap, { hideAmounts: true });
      const allText = collectModelStrings(model).join(' | ');

      expect(allText).not.toContain(bgnSymbol);
      expect(allText).not.toContain(eurSymbol);
      expect(allText).not.toMatch(/\d\s*(?:€|лв\.)/);

      const labels = model.lines.map((l) => l.label);
      expect(labels).toContain('Топ категория');
      expect(labels).toContain('Спестявания');
      expect(labels).toContain('Активни дни');
      expect(labels).toContain('Записи');
      expect(labels).not.toContain('Разходи');
      expect(labels).not.toContain('Приходи');
      expect(labels).not.toContain('Нетно');
    }
  });

  it('never includes entry descriptions or merchant names in either mode', () => {
    const recap = createFixtureRecap(2026);
    const sensitiveStrings = [
      SENSITIVE_MERCHANT,
      SENSITIVE_BIGGEST_EXPENSE,
      SENSITIVE_DAY_ENTRY,
      SENSITIVE_INCOME,
    ];

    for (const hideAmounts of [false, true]) {
      const model = buildShareCardModel(recap, { hideAmounts });
      const combined = collectModelStrings(model).join('\n');

      for (const secret of sensitiveStrings) {
        expect(combined).not.toContain(secret);
      }
    }
  });

  it('handles empty recaps with no topCategory gracefully', () => {
    const today = new Date(2026, 5, 15);
    const period = parseRecapPeriod('2026', today)!;
    const emptyRecap = computeRecap({ income: [], expenses: [], period, today });

    const visibleModel = buildShareCardModel(emptyRecap, { hideAmounts: false });
    const hiddenModel = buildShareCardModel(emptyRecap, { hideAmounts: true });

    expect(visibleModel.lines.find((l) => l.label === 'Топ категория')?.value).toBe('Няма данни');
    expect(hiddenModel.lines.find((l) => l.label === 'Топ категория')?.value).toBe('Няма данни');
    expect(visibleModel.categoryShares).toEqual([]);
  });
});

describe('drawShareCard', () => {
  it('draws amounts when hideAmounts is false, conic disc arcs, crosshair, and never draws descriptions or merchants', () => {
    const recap = createFixtureRecap(2026);
    const model = buildShareCardModel(recap, { hideAmounts: false });
    const { ctx, mock, fillTextCalls, fontsUsed } = createFakeContext();

    drawShareCard(ctx, model, DEFAULT_SHARE_THEME);

    const drawn = fillTextCalls.join('\n');
    expect(drawn).toContain('ТВОЯТА ГОДИНА');
    expect(drawn).toContain('ОБЗОР');
    expect(drawn).toContain(getCurrencySymbol('2026-01-01'));
    expect(drawn).toContain('РАЗХОДИ');
    expect(drawn).toContain('ПРИХОДИ');
    expect(drawn).toContain('НЕТНО');
    expect(drawn).toContain('АКТИВНИ ДНИ');
    expect(drawn).toContain(recap.persona.title);
    expect(drawn).toContain(recap.label);
    expect(drawn).toContain('2026');
    expect(drawn).toContain("'26");

    expect(drawn).not.toContain(SENSITIVE_MERCHANT);
    expect(drawn).not.toContain(SENSITIVE_BIGGEST_EXPENSE);
    expect(drawn).not.toContain(SENSITIVE_DAY_ENTRY);
    expect(drawn).not.toContain(SENSITIVE_INCOME);

    // Conic proportion disc + stamp seal arcs & crosshair dash
    expect(mock.arc).toHaveBeenCalled();
    expect(mock.arc.mock.calls.length).toBeGreaterThanOrEqual(model.categoryShares!.length + 4);
    expect(mock.setLineDash).toHaveBeenCalledWith([8, 8]);
    expect(mock.setLineDash).toHaveBeenCalledWith([]);
    expect(mock.clip).toHaveBeenCalled();

    expect(fontsUsed.some((f) => f.includes('Inter'))).toBe(true);
  });

  it('draws zero currency symbols for both 2025 and 2026 when hideAmounts is true', () => {
    const bgnSymbol = getCurrencySymbol('2025-12-31');
    const eurSymbol = getCurrencySymbol('2026-01-01');

    for (const year of [2025, 2026] as const) {
      const recap = createFixtureRecap(year);
      const model = buildShareCardModel(recap, { hideAmounts: true });
      const { ctx, fillTextCalls } = createFakeContext();

      drawShareCard(ctx, model, DEFAULT_SHARE_THEME);

      const drawn = fillTextCalls.join('\n');
      expect(drawn).not.toContain(bgnSymbol);
      expect(drawn).not.toContain(eurSymbol);
      expect(drawn).not.toContain(SENSITIVE_MERCHANT);
      expect(drawn).not.toContain(SENSITIVE_BIGGEST_EXPENSE);
      expect(drawn).not.toContain(SENSITIVE_DAY_ENTRY);
      expect(drawn).not.toContain(SENSITIVE_INCOME);
      expect(drawn).toContain('%');
    }
  });

  it('draws the rotated СТРАТЕГ stamp only when isSaver is true', () => {
    const recap = createFixtureRecap(2026);
    const baseModel = buildShareCardModel(recap, { hideAmounts: true });

    const saverCtx = createFakeContext();
    drawShareCard(saverCtx.ctx, { ...baseModel, isSaver: true }, DEFAULT_SHARE_THEME);
    expect(saverCtx.fillTextCalls).toContain('СТРАТЕГ');

    const nonSaverCtx = createFakeContext();
    drawShareCard(nonSaverCtx.ctx, { ...baseModel, isSaver: false }, DEFAULT_SHARE_THEME);
    expect(nonSaverCtx.fillTextCalls).not.toContain('СТРАТЕГ');
  });

  it('truncates overflowing subtitles cleanly with Unicode ellipsis without exceeding maxWidth', () => {
    const recap = createFixtureRecap(2026);
    const baseModel = buildShareCardModel(recap, { hideAmounts: true });
    const longSubtitle =
      'Дълга редакционна история за твоите навици, която съдържа много думи и умишлено надвишава максималния брой редове в плаката за споделяне.';
    const { ctx, mock, fillTextCalls } = createFakeContext();

    drawShareCard(
      ctx,
      { ...baseModel, personaSubtitle: longSubtitle },
      DEFAULT_SHARE_THEME,
    );

    const truncatedLine = fillTextCalls.find((line) => line.endsWith('…'));
    expect(truncatedLine).toBeDefined();

    // Hero text width = 1080 - 64*2 - 56*2 - 152*2 - 72 = 464px
    expect(mock.measureText(truncatedLine!).width).toBeLessThanOrEqual(464);
  });
});

describe('renderShareCardBlob', () => {
  it('returns null when canvas.getContext returns null', async () => {
    const recap = createFixtureRecap(2026);
    const model = buildShareCardModel(recap, { hideAmounts: false });

    const spy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(null);

    try {
      const blob = await renderShareCardBlob(model, DEFAULT_SHARE_THEME);
      expect(blob).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it('awaits document.fonts.ready, draws a 1080x1920 canvas, and resolves with a PNG Blob', async () => {
    const recap = createFixtureRecap(2026);
    const model = buildShareCardModel(recap, { hideAmounts: true });
    const { ctx, fillTextCalls } = createFakeContext();
    const expectedBlob = new Blob(['png-bytes'], { type: 'image/png' });

    let createdCanvas: HTMLCanvasElement | null = null;
    const originalCreateElement = document.createElement.bind(document);
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
      const el = originalCreateElement(tagName);
      if (tagName === 'canvas') {
        createdCanvas = el as HTMLCanvasElement;
        vi.spyOn(createdCanvas, 'getContext').mockReturnValue(ctx);
        createdCanvas.toBlob = vi.fn((cb: BlobCallback) => {
          cb(expectedBlob);
        });
      }
      return el;
    }) as typeof document.createElement);

    let fontsResolved = false;
    const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts');
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: {
        load: vi.fn().mockResolvedValue([]),
        ready: Promise.resolve().then(() => {
          fontsResolved = true;
        }),
      },
    });

    try {
      const blob = await renderShareCardBlob(model, DEFAULT_SHARE_THEME);
      expect(fontsResolved).toBe(true);
      expect(blob).toBe(expectedBlob);
      expect(createdCanvas).not.toBeNull();
      expect(createdCanvas!.width).toBe(SHARE_CARD_WIDTH);
      expect(createdCanvas!.height).toBe(SHARE_CARD_HEIGHT);
      expect(fillTextCalls.length).toBeGreaterThan(0);
    } finally {
      createSpy.mockRestore();
      if (originalFonts) {
        Object.defineProperty(document, 'fonts', originalFonts);
      } else {
        delete (document as unknown as { fonts?: unknown }).fonts;
      }
    }
  });
});