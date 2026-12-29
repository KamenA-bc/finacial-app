import { describe, it, expect } from 'vitest';
import { getActiveRecapPrompt } from './prompt';

const localDate = (year: number, month: number, day: number): Date =>
  new Date(year, month - 1, day, 12, 0, 0);

describe('getActiveRecapPrompt', () => {
  it('returns null on 14 December (day before yearly window starts)', () => {
    expect(getActiveRecapPrompt(localDate(2026, 12, 14))).toBeNull();
  });

  it('returns current year prompt from 15 December through 31 December', () => {
    expect(getActiveRecapPrompt(localDate(2026, 12, 15))).toEqual({
      kind: 'year',
      periodKey: '2026',
    });
    expect(getActiveRecapPrompt(localDate(2026, 12, 31))).toEqual({
      kind: 'year',
      periodKey: '2026',
    });
  });

  it('returns previous year prompt from 1 January through 6 January (every year)', () => {
    expect(getActiveRecapPrompt(localDate(2027, 1, 1))).toEqual({
      kind: 'year',
      periodKey: '2026',
    });
    expect(getActiveRecapPrompt(localDate(2027, 1, 6))).toEqual({
      kind: 'year',
      periodKey: '2026',
    });
    expect(getActiveRecapPrompt(localDate(2028, 1, 5))).toEqual({
      kind: 'year',
      periodKey: '2027',
    });
  });

  it('returns null on 7 January and 31 January (after yearly window ends)', () => {
    expect(getActiveRecapPrompt(localDate(2027, 1, 7))).toBeNull();
    expect(getActiveRecapPrompt(localDate(2027, 1, 31))).toBeNull();
  });

  it('returns previous month prompt on 1 February', () => {
    expect(getActiveRecapPrompt(localDate(2027, 2, 1))).toEqual({
      kind: 'month',
      periodKey: '2027-01',
    });
  });

  it('returns previous month prompt on 1 March', () => {
    expect(getActiveRecapPrompt(localDate(2027, 3, 1))).toEqual({
      kind: 'month',
      periodKey: '2027-02',
    });
  });

  it('returns null on 8 March', () => {
    expect(getActiveRecapPrompt(localDate(2027, 3, 8))).toBeNull();
  });

  it('returns null for an invalid Date', () => {
    expect(getActiveRecapPrompt(new Date(NaN))).toBeNull();
  });
});
