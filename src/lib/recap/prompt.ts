export interface RecapPrompt {
  kind: 'year' | 'month';
  periodKey: string;
}

/**
 * Configurable inclusive yearly recap popup window (local calendar dates,
 * repeats every year): December 15 through January 6.
 */
export const YEARLY_RECAP_START_MONTH = 12;
export const YEARLY_RECAP_START_DAY = 15;
export const YEARLY_RECAP_END_MONTH = 1;
export const YEARLY_RECAP_END_DAY = 6;

/**
 * Determine which recap (if any) to promote on the given local calendar date.
 * - Dec 15–31 -> current year ('YYYY')
 * - Jan 1–6 -> previous year ('YYYY') (repeats every year)
 * - Days 1–7 of Feb–Dec -> previous month ('YYYY-MM')
 * - Otherwise (incl. Jan 7–31) -> null
 */
export const getActiveRecapPrompt = (today: Date): RecapPrompt | null => {
  if (Number.isNaN(today.getTime())) {
    return null;
  }

  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  const day = today.getDate();

  if (month === YEARLY_RECAP_START_MONTH && day >= YEARLY_RECAP_START_DAY) {
    return { kind: 'year', periodKey: String(year) };
  }

  if (month === YEARLY_RECAP_END_MONTH && day <= YEARLY_RECAP_END_DAY) {
    return { kind: 'year', periodKey: String(year - 1) };
  }

  if (month >= 2 && day >= 1 && day <= 7) {
    const prevMonth = String(month - 1).padStart(2, '0');
    return { kind: 'month', periodKey: `${year}-${prevMonth}` };
  }

  return null;
};
