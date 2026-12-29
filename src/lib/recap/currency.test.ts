import { describe, expect, it } from 'vitest';
import { BGN_PER_EUR } from '@/lib/constants';
import { convertAmount } from './currency';

describe('convertAmount', () => {
  it('converts BGN-era amounts to EUR-era by dividing by BGN_PER_EUR', () => {
    expect(convertAmount(195.583, '2025-06-01', '2026-06-01')).toBe(100);
    expect(convertAmount(195.583, '2025-12-31', '2026-01-01')).toBe(100);
  });

  it('converts EUR-era amounts to BGN-era by multiplying by BGN_PER_EUR', () => {
    expect(convertAmount(100, '2026-06-01', '2025-06-01')).toBe(195.583);
    expect(convertAmount(1, '2026-01-01', '2025-12-31')).toBe(BGN_PER_EUR);
  });

  it('returns the exact same amount within the same currency era', () => {
    expect(convertAmount(123.45, '2024-03-10', '2025-12-31')).toBe(123.45);
    expect(convertAmount(123.45, '2026-01-01', '2026-12-31')).toBe(123.45);
    expect(convertAmount(0, '2025-05-01', '2026-05-01')).toBe(0);
  });
});
