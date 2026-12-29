import { BGN_PER_EUR, CURRENCY_TRANSITION_DATE } from '@/lib/constants';

/**
 * Convert a monetary amount between BGN-era (< 2026-01-01) and EUR-era (>= 2026-01-01).
 * Within the same currency era, returns the amount unchanged.
 */
export const convertAmount = (
  amount: number,
  fromDate: string,
  toDate: string
): number => {
  const fromIsBgn = fromDate < CURRENCY_TRANSITION_DATE;
  const toIsBgn = toDate < CURRENCY_TRANSITION_DATE;

  if (fromIsBgn === toIsBgn) {
    return amount;
  }

  if (fromIsBgn) {
    return amount / BGN_PER_EUR;
  }

  return amount * BGN_PER_EUR;
};
