import { describe, expect, it } from 'vitest';
import {
  BGN_PER_EUR,
  CURRENCY_TRANSITION_DATE,
  getCurrencySymbol,
} from './constants';

describe('constants', () => {
  it('exposes the fixed official BGN to EUR conversion rate', () => {
    expect(BGN_PER_EUR).toBe(1.95583);
  });

  it('uses BGN before transition date and EUR from transition date onwards', () => {
    expect(CURRENCY_TRANSITION_DATE).toBe('2026-01-01');
    expect(getCurrencySymbol('2025-12-31')).toBe('лв.');
    expect(getCurrencySymbol('2026-01-01')).toBe('€');
  });
});
