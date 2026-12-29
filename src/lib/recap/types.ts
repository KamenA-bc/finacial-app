import type { ExpenseCategory, ExpenseEntry, IncomeEntry } from '@/types';

/** Granularity supported by the recap engine. */
export type RecapPeriodKind = 'year' | 'month';

/** Normalized inclusive date bounds and metadata for a recap period. */
export interface RecapPeriod {
  readonly kind: RecapPeriodKind;
  readonly year: number;
  /** 1-indexed calendar month (1-12); present only when kind === 'month'. */
  readonly month?: number;
  /** Inclusive start date in YYYY-MM-DD format. */
  readonly from: string;
  /** Inclusive end date in YYYY-MM-DD format. */
  readonly to: string;
  /** Canonical period key: 'YYYY' or 'YYYY-MM'. */
  readonly key: string;
}

/** Exhaustive set of recap slide kinds. */
export type SlideKind =
  | 'intro'
  | 'bigPicture'
  | 'topCategory'
  | 'podium'
  | 'yearInBars'
  | 'biggestDay'
  | 'habits'
  | 'together'
  | 'comparison'
  | 'euroYear'
  | 'summary'
  | 'empty';

/** Descriptor for an ordered slide in a recap story. */
export interface SlideDescriptor {
  readonly id: string;
  readonly kind: SlideKind;
  readonly autoAdvance: boolean;
}

/** Deterministic financial persona identifiers (1-to-1 with all 14 expense categories). */
export type PersonaId =
  | 'gourmet'
  | 'traveler'
  | 'driver'
  | 'commuter'
  | 'homebuilder'
  | 'grocer'
  | 'hunter'
  | 'aesthete'
  | 'entertainer'
  | 'caretaker'
  | 'pillar'
  | 'entrepreneur'
  | 'generous'
  | 'balanced';

/** Static definition of a persona in the central PERSONAS registry. */
export interface PersonaDefinition {
  readonly id: PersonaId;
  readonly title: string;
  readonly subtitle: string;
  readonly category: ExpenseCategory;
}

/** Selected persona attached to a computed RecapData object. */
export interface RecapPersona {
  readonly id: PersonaId;
  readonly title: string;
  readonly subtitle: string;
  readonly isSaver: boolean;
  readonly category?: ExpenseCategory;
}

/** High-level income, expense, net and savings rate totals. */
export interface RecapTotals {
  readonly income: number;
  readonly expenses: number;
  readonly net: number;
  /** Net divided by income when income > 0, otherwise 0. */
  readonly savingsRate: number;
}

/** Activity and calendar day counts for the period. */
export interface RecapCounts {
  readonly entries: number;
  readonly incomeCount: number;
  readonly expenseCount: number;
  readonly activeDays: number;
  /** Inclusive calendar days from period.from to min(period.to, today). */
  readonly daysElapsed: number;
}

/** Aggregated spending for a single expense category. */
export interface RecapCategoryStat {
  readonly category: ExpenseCategory;
  readonly displayName: string;
  readonly amount: number;
  /** Fraction of total expenses in [0, 1]. */
  readonly share: number;
  readonly count: number;
}

/** Top spending category with average daily spend across elapsed days. */
export interface RecapTopCategory extends RecapCategoryStat {
  readonly perDay: number;
}

/** Monthly totals for a single calendar month within a year period. */
export interface RecapMonthStat {
  /** 0-indexed month (0 = January, 11 = December). */
  readonly monthIndex: number;
  readonly income: number;
  readonly expenses: number;
  readonly net: number;
}

/** Compact expense entry shown inside the biggest day receipt. */
export interface RecapDayEntry {
  readonly description: string;
  readonly amount: number;
  readonly category: ExpenseCategory;
}

/** Highest-spend day in the period and up to 3 largest expenses from that day. */
export interface RecapBiggestDay {
  readonly date: string;
  readonly total: number;
  readonly entries: readonly RecapDayEntry[];
}

/** Single largest expense entry in the period. */
export interface RecapBiggestExpense {
  readonly date: string;
  readonly amount: number;
  readonly description: string;
  readonly category: ExpenseCategory;
}

/** Recurring merchant/description group (count >= 2). */
export interface RecapMerchantStat {
  readonly label: string;
  readonly count: number;
  readonly amount: number;
}

/** Day of week with the highest total expenses (0 = Monday .. 6 = Sunday). */
export interface RecapBusiestWeekday {
  readonly weekday: number;
  readonly total: number;
}

/** Behavioural patterns and streaks for the period. */
export interface RecapHabits {
  readonly topMerchants: readonly RecapMerchantStat[];
  readonly busiestWeekday: RecapBusiestWeekday | null;
  readonly noSpendDays: number;
  readonly longestNoSpendStreak: number;
  readonly longestLoggingStreak: number;
}

/** Shared spending (Kami, others) and work vs personal split. */
export interface RecapTogether {
  readonly kamiSpending: number;
  readonly kamiCount: number;
  readonly sharedWithOthersSpending: number;
  readonly workIncome: number;
  readonly workExpenses: number;
  readonly personalExpenses: number;
}

/** Category-level period-over-period change. */
export interface RecapCategoryDelta {
  readonly category: ExpenseCategory;
  readonly displayName: string;
  readonly deltaAmount: number;
  readonly deltaPct: number | null;
}

/** Period-over-period comparison with currency normalization applied. */
export interface RecapComparison {
  readonly previousLabel: string;
  readonly previousExpenses: number;
  readonly previousIncome: number;
  readonly expensesDeltaPct: number | null;
  readonly incomeDeltaPct: number | null;
  readonly biggestDrop: RecapCategoryDelta | null;
  readonly biggestRise: RecapCategoryDelta | null;
}

/** First-euro-year metadata (applicable exclusively for year 2026). */
export interface RecapEuro {
  readonly applicable: boolean;
  readonly totalExpenses: number;
  readonly totalExpensesInBgn: number;
  readonly entriesInEuro: number;
}

/** Full immutable recap model produced by computeRecap. */
export interface RecapData {
  readonly period: RecapPeriod;
  readonly label: string;
  readonly currencySymbol: string;
  readonly hasData: boolean;
  readonly totals: RecapTotals;
  readonly counts: RecapCounts;
  readonly categories: readonly RecapCategoryStat[];
  readonly topCategory: RecapTopCategory | null;
  readonly months: readonly RecapMonthStat[];
  readonly bestMonth: RecapMonthStat | null;
  readonly worstMonth: RecapMonthStat | null;
  readonly biggestDay: RecapBiggestDay | null;
  readonly biggestExpense: RecapBiggestExpense | null;
  readonly habits: RecapHabits;
  readonly together: RecapTogether;
  readonly comparison: RecapComparison | null;
  readonly euro: RecapEuro;
  readonly persona: RecapPersona;
}

/** Props contract shared by every recap slide component. */
export interface RecapSlideProps {
  readonly recap: RecapData;
  readonly isActive: boolean;
  readonly reducedMotion: boolean;
}

/** Input payload for computeRecap. */
export interface ComputeRecapInput {
  readonly income: readonly IncomeEntry[];
  readonly expenses: readonly ExpenseEntry[];
  readonly period: RecapPeriod;
  readonly previousIncome?: readonly IncomeEntry[];
  readonly previousExpenses?: readonly ExpenseEntry[];
  readonly today: Date;
}
