import type { RecapData, SlideDescriptor, SlideKind } from './types';

const YEAR_HABITS_MIN_EXPENSES = 10;
const MONTH_HABITS_MIN_EXPENSES = 5;

const createSlide = (periodKey: string, kind: SlideKind): SlideDescriptor => ({
  id: `${periodKey}-${kind}`,
  kind,
  autoAdvance: kind !== 'summary',
});

/**
 * Build the ordered list of slides for a computed RecapData.
 * Omits slides whose underlying data thresholds are not met.
 */
export const buildSlides = (recap: RecapData): SlideDescriptor[] => {
  const key = recap.period.key;

  if (!recap.hasData) {
    return [createSlide(key, 'empty')];
  }

  const isYear = recap.period.kind === 'year';
  const slides: SlideDescriptor[] = [
    createSlide(key, 'intro'),
    createSlide(key, 'bigPicture'),
  ];

  if (recap.counts.expenseCount > 0 && recap.topCategory !== null) {
    slides.push(createSlide(key, 'topCategory'));
  }

  if (recap.categories.length >= 2) {
    slides.push(createSlide(key, 'podium'));
  }

  if (isYear) {
    const monthsWithData = recap.months.filter(
      (month) => month.income > 0 || month.expenses > 0
    ).length;
    if (recap.bestMonth !== null || monthsWithData >= 2) {
      slides.push(createSlide(key, 'yearInBars'));
    }
  }

  if (recap.biggestDay !== null) {
    slides.push(createSlide(key, 'biggestDay'));
  }

  const habitsMinExpenses = isYear
    ? YEAR_HABITS_MIN_EXPENSES
    : MONTH_HABITS_MIN_EXPENSES;
  if (recap.counts.expenseCount >= habitsMinExpenses) {
    slides.push(createSlide(key, 'habits'));
  }

  const { kamiSpending, sharedWithOthersSpending, workIncome, workExpenses } =
    recap.together;
  if (
    kamiSpending > 0 ||
    sharedWithOthersSpending > 0 ||
    workIncome > 0 ||
    workExpenses > 0
  ) {
    slides.push(createSlide(key, 'together'));
  }

  if (recap.comparison !== null) {
    slides.push(createSlide(key, 'comparison'));
  }

  if (isYear && recap.euro.applicable) {
    slides.push(createSlide(key, 'euroYear'));
  }

  slides.push(createSlide(key, 'summary'));
  return slides;
};
