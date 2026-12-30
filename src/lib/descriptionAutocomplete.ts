/**
 * Pure 0ms in-memory description autocomplete and prediction engine.
 * Reads exclusively from already-loaded Zustand store entries:
 * zero DB queries and zero localStorage persistence.
 */
import type { ExpenseCategory, ExpenseEntry, IncomeEntry } from '@/types';

const MS_PER_DAY = 86_400_000;

export interface ExpenseSuggestion {
  readonly key: string;
  readonly description: string;
  readonly category: ExpenseCategory;
  readonly isWorkExpense: boolean;
  readonly isWithKami: boolean;
  readonly isWithOthers: boolean;
  readonly count: number;
  readonly lastDate: string;
  readonly score: number;
}

export interface IncomeSuggestion {
  readonly key: string;
  readonly description: string;
  readonly isWorkIncome: boolean;
  readonly count: number;
  readonly lastDate: string;
  readonly score: number;
}

interface FlagAccumulator {
  trueCount: number;
  lastValue: boolean;
  lastDate: string;
  lastIndex: number;
}

interface CategoryStats {
  count: number;
  lastDate: string;
  lastIndex: number;
}

/** Trim, collapse internal whitespace, and lowercase (Cyrillic + Latin safe). */
export function normalizeDescriptionKey(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

function collapseDisplayText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

function parseIsoDayMs(dateStr: string): number {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return 0;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return 0;
  return Date.UTC(year, month - 1, day);
}

function computeRecencyScore(count: number, lastDate: string, referenceMs: number): number {
  const daysAgo = Math.max(0, (referenceMs - parseIsoDayMs(lastDate)) / MS_PER_DAY);
  const recencyWeight = 1 / (1 + daysAgo / 30);
  return count * (0.4 + 0.6 * recencyWeight);
}

function updateFlag(acc: FlagAccumulator, value: boolean, date: string, index: number): void {
  if (value) acc.trueCount += 1;
  if (date > acc.lastDate || (date === acc.lastDate && index >= acc.lastIndex)) {
    acc.lastValue = value;
    acc.lastDate = date;
    acc.lastIndex = index;
  }
}

function resolveModalFlag(acc: FlagAccumulator, totalCount: number): boolean {
  const doubleTrue = acc.trueCount * 2;
  if (doubleTrue > totalCount) return true;
  if (doubleTrue < totalCount) return false;
  return acc.lastValue;
}

function resolveModalCategory(
  categories: Map<ExpenseCategory, CategoryStats>,
  fallback: ExpenseCategory
): ExpenseCategory {
  let bestCategory: ExpenseCategory = fallback;
  let bestCount = -1;
  let bestDate = '';
  let bestIndex = -1;

  for (const [category, stats] of categories) {
    const isBetter =
      stats.count > bestCount ||
      (stats.count === bestCount &&
        (stats.lastDate > bestDate ||
          (stats.lastDate === bestDate && stats.lastIndex > bestIndex)));
    if (isBetter) {
      bestCategory = category;
      bestCount = stats.count;
      bestDate = stats.lastDate;
      bestIndex = stats.lastIndex;
    }
  }

  return bestCategory;
}

function compareSuggestions<T extends { score: number; lastDate: string; count: number; description: string }>(
  a: T,
  b: T
): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.lastDate !== a.lastDate) return b.lastDate.localeCompare(a.lastDate);
  if (b.count !== a.count) return b.count - a.count;
  return a.description.localeCompare(b.description, 'bg');
}

function filterByQuery<T extends { key: string }>(
  index: readonly T[],
  query: string,
  limit = 5
): T[] {
  if (limit <= 0 || index.length === 0) return [];
  const normalizedQuery = normalizeDescriptionKey(query);
  if (!normalizedQuery) {
    return index.slice(0, Math.min(4, limit));
  }

  const prefixMatches: T[] = [];
  const substringMatches: T[] = [];

  for (const item of index) {
    if (item.key.startsWith(normalizedQuery)) {
      prefixMatches.push(item);
    } else if (item.key.includes(normalizedQuery)) {
      substringMatches.push(item);
    }
  }

  return [...prefixMatches, ...substringMatches].slice(0, limit);
}

/**
 * Aggregate in-memory expense entries into ranked suggestion items predicting
 * modal category and modal boolean flags (tie-broken by most recent entry).
 */
export function buildExpenseSuggestions(
  entries: readonly ExpenseEntry[],
  referenceDate?: string
): ExpenseSuggestion[] {
  interface Group {
    description: string;
    lastDate: string;
    lastIndex: number;
    count: number;
    firstCategory: ExpenseCategory;
    categories: Map<ExpenseCategory, CategoryStats>;
    isWorkExpense: FlagAccumulator;
    isWithKami: FlagAccumulator;
    isWithOthers: FlagAccumulator;
  }

  const groups = new Map<string, Group>();
  let maxDate = '';

  entries.forEach((entry, index) => {
    const key = normalizeDescriptionKey(entry.description);
    if (!key) return;
    const displayText = collapseDisplayText(entry.description);
    if (entry.date > maxDate) maxDate = entry.date;

    let group = groups.get(key);
    if (!group) {
      group = {
        description: displayText,
        lastDate: entry.date,
        lastIndex: index,
        count: 0,
        firstCategory: entry.category,
        categories: new Map(),
        isWorkExpense: { trueCount: 0, lastValue: false, lastDate: '', lastIndex: -1 },
        isWithKami: { trueCount: 0, lastValue: false, lastDate: '', lastIndex: -1 },
        isWithOthers: { trueCount: 0, lastValue: false, lastDate: '', lastIndex: -1 },
      };
      groups.set(key, group);
    }

    group.count += 1;
    if (entry.date > group.lastDate || (entry.date === group.lastDate && index >= group.lastIndex)) {
      group.description = displayText;
      group.lastDate = entry.date;
      group.lastIndex = index;
    }

    const catStats = group.categories.get(entry.category);
    if (!catStats) {
      group.categories.set(entry.category, { count: 1, lastDate: entry.date, lastIndex: index });
    } else {
      catStats.count += 1;
      if (entry.date > catStats.lastDate || (entry.date === catStats.lastDate && index >= catStats.lastIndex)) {
        catStats.lastDate = entry.date;
        catStats.lastIndex = index;
      }
    }

    updateFlag(group.isWorkExpense, entry.isWorkExpense, entry.date, index);
    updateFlag(group.isWithKami, entry.isWithKami, entry.date, index);
    updateFlag(group.isWithOthers, entry.isWithOthers, entry.date, index);
  });

  const referenceMs = parseIsoDayMs(referenceDate ?? maxDate);
  const suggestions: ExpenseSuggestion[] = [];

  for (const [key, group] of groups) {
    suggestions.push({
      key,
      description: group.description,
      category: resolveModalCategory(group.categories, group.firstCategory),
      isWorkExpense: resolveModalFlag(group.isWorkExpense, group.count),
      isWithKami: resolveModalFlag(group.isWithKami, group.count),
      isWithOthers: resolveModalFlag(group.isWithOthers, group.count),
      count: group.count,
      lastDate: group.lastDate,
      score: computeRecencyScore(group.count, group.lastDate, referenceMs),
    });
  }

  return suggestions.sort(compareSuggestions);
}

/**
 * Filter expense suggestions: top 4 frequent/recent picks when query is blank,
 * otherwise prefix matches strictly ahead of substring matches.
 */
export function filterExpenseSuggestions(
  index: readonly ExpenseSuggestion[],
  query: string,
  limit = 5
): ExpenseSuggestion[] {
  return filterByQuery(index, query, limit);
}

/**
 * Aggregate in-memory income entries into ranked suggestion items predicting
 * the modal `isWorkIncome` flag (tie-broken by most recent entry).
 */
export function buildIncomeSuggestions(
  entries: readonly IncomeEntry[],
  referenceDate?: string
): IncomeSuggestion[] {
  interface Group {
    description: string;
    lastDate: string;
    lastIndex: number;
    count: number;
    isWorkIncome: FlagAccumulator;
  }

  const groups = new Map<string, Group>();
  let maxDate = '';

  entries.forEach((entry, index) => {
    const key = normalizeDescriptionKey(entry.description);
    if (!key) return;
    const displayText = collapseDisplayText(entry.description);
    if (entry.date > maxDate) maxDate = entry.date;

    let group = groups.get(key);
    if (!group) {
      group = {
        description: displayText,
        lastDate: entry.date,
        lastIndex: index,
        count: 0,
        isWorkIncome: { trueCount: 0, lastValue: false, lastDate: '', lastIndex: -1 },
      };
      groups.set(key, group);
    }

    group.count += 1;
    if (entry.date > group.lastDate || (entry.date === group.lastDate && index >= group.lastIndex)) {
      group.description = displayText;
      group.lastDate = entry.date;
      group.lastIndex = index;
    }

    updateFlag(group.isWorkIncome, entry.isWorkIncome, entry.date, index);
  });

  const referenceMs = parseIsoDayMs(referenceDate ?? maxDate);
  const suggestions: IncomeSuggestion[] = [];

  for (const [key, group] of groups) {
    suggestions.push({
      key,
      description: group.description,
      isWorkIncome: resolveModalFlag(group.isWorkIncome, group.count),
      count: group.count,
      lastDate: group.lastDate,
      score: computeRecencyScore(group.count, group.lastDate, referenceMs),
    });
  }

  return suggestions.sort(compareSuggestions);
}

/**
 * Filter income suggestions: top 4 frequent/recent picks when query is blank,
 * otherwise prefix matches strictly ahead of substring matches.
 */
export function filterIncomeSuggestions(
  index: readonly IncomeSuggestion[],
  query: string,
  limit = 5
): IncomeSuggestion[] {
  return filterByQuery(index, query, limit);
}
