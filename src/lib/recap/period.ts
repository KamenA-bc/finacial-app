import { z } from 'zod';
import { MAX_PAST_DAYS, MONTH_NAMES_BG } from '@/lib/constants';
import { toISODateString } from '@/lib/dateUtils';
import type { RecapPeriod } from './types';

const YEAR_PATTERN = /^\d{4}$/;
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const recapPeriodStringSchema = z
  .string()
  .refine(
    (value) => YEAR_PATTERN.test(value) || MONTH_PATTERN.test(value),
    { message: 'Period must match YYYY or YYYY-MM.' }
  );

const makeLocalDate = (year: number, monthIndex: number, day: number): Date => {
  const date = new Date(year, monthIndex, day);
  date.setFullYear(year, monthIndex, day);
  return date;
};

const buildYearPeriod = (year: number): RecapPeriod => {
  const from = toISODateString(makeLocalDate(year, 0, 1));
  const to = toISODateString(makeLocalDate(year, 11, 31));
  return {
    kind: 'year',
    year,
    from,
    to,
    key: String(year).padStart(4, '0'),
  };
};

const buildMonthPeriod = (year: number, month: number): RecapPeriod => {
  const from = toISODateString(makeLocalDate(year, month - 1, 1));
  const to = toISODateString(makeLocalDate(year, month, 0));
  const paddedYear = String(year).padStart(4, '0');
  const paddedMonth = String(month).padStart(2, '0');
  return {
    kind: 'month',
    year,
    month,
    from,
    to,
    key: `${paddedYear}-${paddedMonth}`,
  };
};

/**
 * Parse and validate a recap period string ('YYYY' or 'YYYY-MM') against today.
 * Rejects malformed strings, periods starting after today's month, and periods
 * starting before 1 January of the year containing (today - MAX_PAST_DAYS).
 */
export const parseRecapPeriod = (raw: string, today: Date): RecapPeriod | null => {
  if (Number.isNaN(today.getTime())) {
    return null;
  }

  const parsed = recapPeriodStringSchema.safeParse(raw);
  if (!parsed.success) {
    return null;
  }

  const value = parsed.data;
  const isYear = YEAR_PATTERN.test(value);
  const year = Number(value.slice(0, 4));
  const month = isYear ? undefined : Number(value.slice(5, 7));

  const earliestDate = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - MAX_PAST_DAYS
  );
  const minYear = earliestDate.getFullYear();

  if (year < minYear) {
    return null;
  }

  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth() + 1;
  const periodStartMonth = month ?? 1;

  if (year > todayYear || (year === todayYear && periodStartMonth > todayMonth)) {
    return null;
  }

  return isYear ? buildYearPeriod(year) : buildMonthPeriod(year, month!);
};

/**
 * Return the immediately preceding RecapPeriod of the same kind.
 * Handles January-to-December year rollover (e.g. 2026-01 -> 2025-12).
 */
export const getPreviousPeriod = (period: RecapPeriod): RecapPeriod => {
  if (period.kind === 'year') {
    return buildYearPeriod(period.year - 1);
  }

  const currentMonth = period.month ?? 1;
  if (currentMonth === 1) {
    return buildMonthPeriod(period.year - 1, 12);
  }
  return buildMonthPeriod(period.year, currentMonth - 1);
};

/**
 * Format a RecapPeriod in Bulgarian (e.g. '2026' or 'ноември 2026').
 */
export const formatPeriodLabel = (period: RecapPeriod): string => {
  if (period.kind === 'year') {
    return String(period.year);
  }
  const monthIndex = (period.month ?? 1) - 1;
  const monthName = MONTH_NAMES_BG[monthIndex].toLocaleLowerCase('bg-BG');
  return `${monthName} ${period.year}`;
};
