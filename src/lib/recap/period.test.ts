import { describe, expect, it } from 'vitest';
import {
  formatPeriodLabel,
  getPreviousPeriod,
  parseRecapPeriod,
} from './period';

describe('parseRecapPeriod', () => {
  const today = new Date(2026, 5, 15); // 2026-06-15 (local)

  it('parses valid year periods with inclusive calendar bounds', () => {
    expect(parseRecapPeriod('2026', today)).toEqual({
      kind: 'year',
      year: 2026,
      from: '2026-01-01',
      to: '2026-12-31',
      key: '2026',
    });

    expect(parseRecapPeriod('2025', today)).toEqual({
      kind: 'year',
      year: 2025,
      from: '2025-01-01',
      to: '2025-12-31',
      key: '2025',
    });
  });

  it('parses valid month periods including leap and non-leap Februaries', () => {
    expect(parseRecapPeriod('2026-06', today)).toEqual({
      kind: 'month',
      year: 2026,
      month: 6,
      from: '2026-06-01',
      to: '2026-06-30',
      key: '2026-06',
    });

    expect(parseRecapPeriod('2024-02', today)).toEqual({
      kind: 'month',
      year: 2024,
      month: 2,
      from: '2024-02-01',
      to: '2024-02-29',
      key: '2024-02',
    });

    expect(parseRecapPeriod('2025-02', today)).toEqual({
      kind: 'month',
      year: 2025,
      month: 2,
      from: '2025-02-01',
      to: '2025-02-28',
      key: '2025-02',
    });
  });

  it('rejects malformed period strings via Zod validation', () => {
    const invalidInputs = [
      '',
      'abcd',
      '26',
      '2026-0',
      '2026-00',
      '2026-13',
      '2026-6',
      '2026-06-01',
      ' 2026 ',
      '2026/06',
      '2026-06 ',
      '20260',
    ];

    for (const raw of invalidInputs) {
      expect(parseRecapPeriod(raw, today)).toBeNull();
    }
  });

  it('rejects periods starting after today month', () => {
    expect(parseRecapPeriod('2026-07', today)).toBeNull();
    expect(parseRecapPeriod('2026-12', today)).toBeNull();
    expect(parseRecapPeriod('2027', today)).toBeNull();
    expect(parseRecapPeriod('2027-01', today)).toBeNull();
  });

  it('accepts boundary year containing (today - MAX_PAST_DAYS) and rejects earlier years', () => {
    // 2026-06-15 minus 730 days is in 2024, so earliest allowed start is 2024-01-01
    expect(parseRecapPeriod('2024', today)).not.toBeNull();
    expect(parseRecapPeriod('2024-01', today)).not.toBeNull();
    expect(parseRecapPeriod('2023-12', today)).toBeNull();
    expect(parseRecapPeriod('2023', today)).toBeNull();
  });

  it('returns null for an invalid today Date', () => {
    expect(parseRecapPeriod('2026', new Date(Number.NaN))).toBeNull();
  });
});

describe('getPreviousPeriod', () => {
  it('returns the previous year for year periods', () => {
    const year2026 = parseRecapPeriod('2026', new Date(2026, 5, 15))!;
    expect(getPreviousPeriod(year2026)).toEqual({
      kind: 'year',
      year: 2025,
      from: '2025-01-01',
      to: '2025-12-31',
      key: '2025',
    });
  });

  it('rolls January back to December of the previous year', () => {
    const jan2026 = parseRecapPeriod('2026-01', new Date(2026, 5, 15))!;
    expect(getPreviousPeriod(jan2026)).toEqual({
      kind: 'month',
      year: 2025,
      month: 12,
      from: '2025-12-01',
      to: '2025-12-31',
      key: '2025-12',
    });
  });

  it('returns previous month with accurate leap-year end date', () => {
    const mar2024 = parseRecapPeriod('2024-03', new Date(2025, 5, 15))!;
    expect(getPreviousPeriod(mar2024)).toEqual({
      kind: 'month',
      year: 2024,
      month: 2,
      from: '2024-02-01',
      to: '2024-02-29',
      key: '2024-02',
    });

    const mar2025 = parseRecapPeriod('2025-03', new Date(2026, 5, 15))!;
    expect(getPreviousPeriod(mar2025)).toEqual({
      kind: 'month',
      year: 2025,
      month: 2,
      from: '2025-02-01',
      to: '2025-02-28',
      key: '2025-02',
    });
  });
});

describe('formatPeriodLabel', () => {
  it('formats year periods as YYYY', () => {
    const year2026 = parseRecapPeriod('2026', new Date(2026, 11, 1))!;
    expect(formatPeriodLabel(year2026)).toBe('2026');
  });

  it('formats month periods in lowercase Bulgarian with year', () => {
    const today = new Date(2026, 11, 15);
    const nov2026 = parseRecapPeriod('2026-11', today)!;
    const jan2026 = parseRecapPeriod('2026-01', today)!;
    const dec2025 = parseRecapPeriod('2025-12', today)!;

    expect(formatPeriodLabel(nov2026)).toBe('ноември 2026');
    expect(formatPeriodLabel(jan2026)).toBe('януари 2026');
    expect(formatPeriodLabel(dec2025)).toBe('декември 2025');
  });
});
