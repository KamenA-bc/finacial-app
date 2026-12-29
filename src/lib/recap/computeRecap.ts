import {
  BGN_PER_EUR,
  CATEGORY_BG_MAP,
  CURRENCY_TRANSITION_DATE,
  EXPENSE_CATEGORIES,
  getCurrencySymbol,
} from '@/lib/constants';
import { toISODateString } from '@/lib/dateUtils';
import type { ExpenseCategory, ExpenseEntry } from '@/types';
import { convertAmount } from './currency';
import { formatPeriodLabel, getPreviousPeriod } from './period';
import { pickPersona } from './persona';
import type {
  ComputeRecapInput,
  RecapBiggestDay,
  RecapBiggestExpense,
  RecapBusiestWeekday,
  RecapCategoryDelta,
  RecapCategoryStat,
  RecapComparison,
  RecapData,
  RecapMerchantStat,
  RecapMonthStat,
  RecapTopCategory,
} from './types';

const MS_PER_DAY = 86_400_000;

const toCents = (amount: number): number => Math.round(amount * 100);

const fromCents = (cents: number): number => (cents === 0 ? 0 : cents / 100);

const parseYMD = (dateStr: string): [number, number, number] => {
  const year = Number(dateStr.slice(0, 4));
  const month = Number(dateStr.slice(5, 7));
  const day = Number(dateStr.slice(8, 10));
  return [year, month, day];
};

/** Timezone-independent integer day index from YYYY-MM-DD using UTC calendar math. */
const dayNumberFromYMD = (dateStr: string): number => {
  const [year, month, day] = parseYMD(dateStr);
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
};

/** Monday-first weekday index (0 = Monday .. 6 = Sunday) computed purely from Y-M-D parts. */
const weekdayFromYMD = (dateStr: string): number => {
  const [year, month, day] = parseYMD(dateStr);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return (utcDay + 6) % 7;
};

const categoryOrderIndex = (category: ExpenseCategory): number =>
  EXPENSE_CATEGORIES.indexOf(category);

const computeLongestConsecutiveRun = (uniqueDayNumbers: readonly number[]): number => {
  if (uniqueDayNumbers.length === 0) {
    return 0;
  }

  const sorted = [...uniqueDayNumbers].sort((a, b) => a - b);
  let longest = 1;
  let current = 1;

  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] === sorted[i - 1] + 1) {
      current += 1;
      if (current > longest) {
        longest = current;
      }
    } else {
      current = 1;
    }
  }

  return longest;
};

const computeTopMerchants = (
  expenses: readonly ExpenseEntry[]
): readonly RecapMerchantStat[] => {
  interface MerchantAccumulator {
    count: number;
    amountCents: number;
    spellings: Map<string, number>;
  }

  const groups = new Map<string, MerchantAccumulator>();

  for (const entry of expenses) {
    const cleaned = entry.description.trim().replace(/\s+/g, ' ');
    if (cleaned.length === 0) {
      continue;
    }

    const key = cleaned.toLocaleLowerCase('bg-BG');
    let group = groups.get(key);
    if (!group) {
      group = { count: 0, amountCents: 0, spellings: new Map() };
      groups.set(key, group);
    }

    group.count += 1;
    group.amountCents += toCents(entry.amount);
    group.spellings.set(cleaned, (group.spellings.get(cleaned) ?? 0) + 1);
  }

  const results: Array<{ label: string; count: number; amountCents: number }> = [];

  for (const group of groups.values()) {
    if (group.count < 2) {
      continue;
    }

    let bestLabel = '';
    let bestSpellingCount = -1;
    for (const [spelling, spellingCount] of group.spellings.entries()) {
      if (spellingCount > bestSpellingCount) {
        bestLabel = spelling;
        bestSpellingCount = spellingCount;
      }
    }

    results.push({
      label: bestLabel,
      count: group.count,
      amountCents: group.amountCents,
    });
  }

  results.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (b.amountCents !== a.amountCents) return b.amountCents - a.amountCents;
    return a.label.localeCompare(b.label, 'bg-BG');
  });

  return results.slice(0, 3).map((item) => ({
    label: item.label,
    count: item.count,
    amount: fromCents(item.amountCents),
  }));
};

const computeBiggestDayAndExpense = (
  expenses: readonly ExpenseEntry[]
): {
  biggestDay: RecapBiggestDay | null;
  biggestExpense: RecapBiggestExpense | null;
} => {
  if (expenses.length === 0) {
    return { biggestDay: null, biggestExpense: null };
  }

  interface DayAccumulator {
    totalCents: number;
    entries: ExpenseEntry[];
  }

  const byDate = new Map<string, DayAccumulator>();
  let topExpense: ExpenseEntry = expenses[0];
  let topExpenseCents = toCents(topExpense.amount);

  for (const entry of expenses) {
    const cents = toCents(entry.amount);

    if (
      cents > topExpenseCents ||
      (cents === topExpenseCents && entry.date < topExpense.date)
    ) {
      topExpense = entry;
      topExpenseCents = cents;
    }

    let day = byDate.get(entry.date);
    if (!day) {
      day = { totalCents: 0, entries: [] };
      byDate.set(entry.date, day);
    }
    day.totalCents += cents;
    day.entries.push(entry);
  }

  let bestDate = '';
  let bestDay: DayAccumulator | null = null;

  for (const [date, day] of byDate.entries()) {
    if (
      bestDay === null ||
      day.totalCents > bestDay.totalCents ||
      (day.totalCents === bestDay.totalCents && date < bestDate)
    ) {
      bestDate = date;
      bestDay = day;
    }
  }

  const topEntries = bestDay
    ? [...bestDay.entries]
        .sort((a, b) => toCents(b.amount) - toCents(a.amount))
        .slice(0, 3)
        .map((entry) => ({
          description: entry.description,
          amount: fromCents(toCents(entry.amount)),
          category: entry.category,
        }))
    : [];

  return {
    biggestDay: bestDay
      ? {
          date: bestDate,
          total: fromCents(bestDay.totalCents),
          entries: topEntries,
        }
      : null,
    biggestExpense: {
      date: topExpense.date,
      amount: fromCents(topExpenseCents),
      description: topExpense.description,
      category: topExpense.category,
    },
  };
};

/**
 * Pure aggregation engine turning income/expense entries and a RecapPeriod
 * into a complete RecapData snapshot with period-over-period comparison and persona.
 */
export const computeRecap = ({
  income,
  expenses,
  period,
  previousIncome,
  previousExpenses,
  today,
}: ComputeRecapInput): RecapData => {
  const filteredIncome = income.filter(
    (entry) => entry.date >= period.from && entry.date <= period.to
  );
  const filteredExpenses = expenses.filter(
    (entry) => entry.date >= period.from && entry.date <= period.to
  );

  const hasData = filteredIncome.length > 0 || filteredExpenses.length > 0;

  let incomeCents = 0;
  let workIncomeCents = 0;
  for (const entry of filteredIncome) {
    const cents = toCents(entry.amount);
    incomeCents += cents;
    if (entry.isWorkIncome) {
      workIncomeCents += cents;
    }
  }

  let expensesCents = 0;
  let kamiSpendingCents = 0;
  let kamiCount = 0;
  let sharedWithOthersCents = 0;
  let workExpensesCents = 0;
  let personalExpensesCents = 0;

  const categoryTotalsCents = new Map<
    ExpenseCategory,
    { amountCents: number; count: number }
  >();
  const weekdayTotalsCents = [0, 0, 0, 0, 0, 0, 0];

  for (const entry of filteredExpenses) {
    const cents = toCents(entry.amount);
    expensesCents += cents;

    if (entry.isWithKami) {
      kamiSpendingCents += cents;
      kamiCount += 1;
    }
    if (entry.isWithOthers) {
      sharedWithOthersCents += cents;
    }
    if (entry.isWorkExpense) {
      workExpensesCents += cents;
    } else {
      personalExpensesCents += cents;
    }

    const existingCategory = categoryTotalsCents.get(entry.category);
    if (existingCategory) {
      existingCategory.amountCents += cents;
      existingCategory.count += 1;
    } else {
      categoryTotalsCents.set(entry.category, { amountCents: cents, count: 1 });
    }

    weekdayTotalsCents[weekdayFromYMD(entry.date)] += cents;
  }

  const netCents = incomeCents - expensesCents;
  const savingsRate = incomeCents > 0 ? netCents / incomeCents : 0;

  const todayStr = toISODateString(today);
  const effectiveEnd = todayStr < period.to ? todayStr : period.to;
  const startDayNum = dayNumberFromYMD(period.from);
  const endDayNum = dayNumberFromYMD(effectiveEnd);
  const daysElapsed = effectiveEnd < period.from ? 0 : endDayNum - startDayNum + 1;

  const activeDayNumbers = new Set<number>();
  for (const entry of filteredIncome) {
    activeDayNumbers.add(dayNumberFromYMD(entry.date));
  }
  const expenseDayNumbers = new Set<number>();
  for (const entry of filteredExpenses) {
    const dayNum = dayNumberFromYMD(entry.date);
    activeDayNumbers.add(dayNum);
    expenseDayNumbers.add(dayNum);
  }

  const categories: RecapCategoryStat[] = [...categoryTotalsCents.entries()]
    .sort(([catA, statA], [catB, statB]) => {
      if (statB.amountCents !== statA.amountCents) {
        return statB.amountCents - statA.amountCents;
      }
      if (statB.count !== statA.count) {
        return statB.count - statA.count;
      }
      return categoryOrderIndex(catA) - categoryOrderIndex(catB);
    })
    .map(([category, stat]) => ({
      category,
      displayName: CATEGORY_BG_MAP[category],
      amount: fromCents(stat.amountCents),
      share: expensesCents > 0 ? stat.amountCents / expensesCents : 0,
      count: stat.count,
    }));

  const topCategory: RecapTopCategory | null =
    categories.length > 0
      ? {
          ...categories[0],
          perDay: daysElapsed > 0 ? categories[0].amount / daysElapsed : 0,
        }
      : null;

  let months: RecapMonthStat[] = [];
  let bestMonth: RecapMonthStat | null = null;
  let worstMonth: RecapMonthStat | null = null;

  if (period.kind === 'year') {
    const buckets = Array.from({ length: 12 }, () => ({
      incomeCents: 0,
      expensesCents: 0,
      hasEntries: false,
    }));

    for (const entry of filteredIncome) {
      const monthIndex = Number(entry.date.slice(5, 7)) - 1;
      if (monthIndex >= 0 && monthIndex < 12) {
        buckets[monthIndex].incomeCents += toCents(entry.amount);
        buckets[monthIndex].hasEntries = true;
      }
    }

    for (const entry of filteredExpenses) {
      const monthIndex = Number(entry.date.slice(5, 7)) - 1;
      if (monthIndex >= 0 && monthIndex < 12) {
        buckets[monthIndex].expensesCents += toCents(entry.amount);
        buckets[monthIndex].hasEntries = true;
      }
    }

    months = buckets.map((bucket, monthIndex) => ({
      monthIndex,
      income: fromCents(bucket.incomeCents),
      expenses: fromCents(bucket.expensesCents),
      net: fromCents(bucket.incomeCents - bucket.expensesCents),
    }));

    const monthsWithData = months.filter((_, index) => buckets[index].hasEntries);
    if (monthsWithData.length >= 2) {
      let best = monthsWithData[0];
      let worst = monthsWithData[0];
      for (let i = 1; i < monthsWithData.length; i += 1) {
        const candidate = monthsWithData[i];
        if (candidate.net > best.net) {
          best = candidate;
        }
        if (candidate.net < worst.net) {
          worst = candidate;
        }
      }
      bestMonth = best;
      worstMonth = worst;
    }
  }

  const { biggestDay, biggestExpense } =
    computeBiggestDayAndExpense(filteredExpenses);

  let busiestWeekday: RecapBusiestWeekday | null = null;
  if (filteredExpenses.length > 0) {
    let bestWeekday = 0;
    for (let i = 1; i < 7; i += 1) {
      if (weekdayTotalsCents[i] > weekdayTotalsCents[bestWeekday]) {
        bestWeekday = i;
      }
    }
    busiestWeekday = {
      weekday: bestWeekday,
      total: fromCents(weekdayTotalsCents[bestWeekday]),
    };
  }

  let noSpendDays = 0;
  let longestNoSpendStreak = 0;
  if (hasData && daysElapsed > 0) {
    let currentNoSpendStreak = 0;
    for (let dayNum = startDayNum; dayNum <= endDayNum; dayNum += 1) {
      if (!expenseDayNumbers.has(dayNum)) {
        noSpendDays += 1;
        currentNoSpendStreak += 1;
        if (currentNoSpendStreak > longestNoSpendStreak) {
          longestNoSpendStreak = currentNoSpendStreak;
        }
      } else {
        currentNoSpendStreak = 0;
      }
    }
  }

  const longestLoggingStreak = computeLongestConsecutiveRun([...activeDayNumbers]);
  const topMerchants = computeTopMerchants(filteredExpenses);

  // Period-over-period comparison with currency normalization
  const prevPeriod = getPreviousPeriod(period);
  const filteredPrevIncome = (previousIncome ?? []).filter(
    (entry) => entry.date >= prevPeriod.from && entry.date <= prevPeriod.to
  );
  const filteredPrevExpenses = (previousExpenses ?? []).filter(
    (entry) => entry.date >= prevPeriod.from && entry.date <= prevPeriod.to
  );

  let comparison: RecapComparison | null = null;
  if (filteredPrevIncome.length > 0 || filteredPrevExpenses.length > 0) {
    let prevIncomeCents = 0;
    for (const entry of filteredPrevIncome) {
      prevIncomeCents += toCents(
        convertAmount(entry.amount, entry.date, period.from)
      );
    }

    let prevExpensesCents = 0;
    const prevCategoryCents = new Map<ExpenseCategory, number>();
    for (const entry of filteredPrevExpenses) {
      const convertedCents = toCents(
        convertAmount(entry.amount, entry.date, period.from)
      );
      prevExpensesCents += convertedCents;
      prevCategoryCents.set(
        entry.category,
        (prevCategoryCents.get(entry.category) ?? 0) + convertedCents
      );
    }

    const allCategories = new Set<ExpenseCategory>([
      ...categoryTotalsCents.keys(),
      ...prevCategoryCents.keys(),
    ]);

    let biggestDrop: RecapCategoryDelta | null = null;
    let biggestDropCents = 0;
    let biggestRise: RecapCategoryDelta | null = null;
    let biggestRiseCents = 0;

    for (const category of allCategories) {
      const currCents = categoryTotalsCents.get(category)?.amountCents ?? 0;
      const prevCents = prevCategoryCents.get(category) ?? 0;
      const deltaCents = currCents - prevCents;

      if (deltaCents < 0) {
        if (
          biggestDrop === null ||
          deltaCents < biggestDropCents ||
          (deltaCents === biggestDropCents &&
            categoryOrderIndex(category) <
              categoryOrderIndex(biggestDrop.category))
        ) {
          biggestDropCents = deltaCents;
          biggestDrop = {
            category,
            displayName: CATEGORY_BG_MAP[category],
            deltaAmount: fromCents(deltaCents),
            deltaPct: prevCents > 0 ? deltaCents / prevCents : null,
          };
        }
      } else if (deltaCents > 0) {
        if (
          biggestRise === null ||
          deltaCents > biggestRiseCents ||
          (deltaCents === biggestRiseCents &&
            categoryOrderIndex(category) <
              categoryOrderIndex(biggestRise.category))
        ) {
          biggestRiseCents = deltaCents;
          biggestRise = {
            category,
            displayName: CATEGORY_BG_MAP[category],
            deltaAmount: fromCents(deltaCents),
            deltaPct: prevCents > 0 ? deltaCents / prevCents : null,
          };
        }
      }
    }

    comparison = {
      previousLabel: formatPeriodLabel(prevPeriod),
      previousExpenses: fromCents(prevExpensesCents),
      previousIncome: fromCents(prevIncomeCents),
      expensesDeltaPct:
        prevExpensesCents > 0
          ? (expensesCents - prevExpensesCents) / prevExpensesCents
          : null,
      incomeDeltaPct:
        prevIncomeCents > 0
          ? (incomeCents - prevIncomeCents) / prevIncomeCents
          : null,
      biggestDrop,
      biggestRise,
    };
  }

  const totalExpenses = fromCents(expensesCents);
  const entriesInEuro =
    filteredIncome.filter((entry) => entry.date >= CURRENCY_TRANSITION_DATE)
      .length +
    filteredExpenses.filter((entry) => entry.date >= CURRENCY_TRANSITION_DATE)
      .length;

  const baseRecap: Omit<RecapData, 'persona'> = {
    period,
    label: formatPeriodLabel(period),
    currencySymbol: getCurrencySymbol(period.from),
    hasData,
    totals: {
      income: fromCents(incomeCents),
      expenses: totalExpenses,
      net: fromCents(netCents),
      savingsRate,
    },
    counts: {
      entries: filteredIncome.length + filteredExpenses.length,
      incomeCount: filteredIncome.length,
      expenseCount: filteredExpenses.length,
      activeDays: activeDayNumbers.size,
      daysElapsed,
    },
    categories,
    topCategory,
    months,
    bestMonth,
    worstMonth,
    biggestDay,
    biggestExpense,
    habits: {
      topMerchants,
      busiestWeekday,
      noSpendDays,
      longestNoSpendStreak,
      longestLoggingStreak,
    },
    together: {
      kamiSpending: fromCents(kamiSpendingCents),
      kamiCount,
      sharedWithOthersSpending: fromCents(sharedWithOthersCents),
      workIncome: fromCents(workIncomeCents),
      workExpenses: fromCents(workExpensesCents),
      personalExpenses: fromCents(personalExpensesCents),
    },
    comparison,
    euro: {
      applicable: period.kind === 'year' && period.year === 2026,
      totalExpenses,
      totalExpensesInBgn: totalExpenses * BGN_PER_EUR,
      entriesInEuro,
    },
  };

  return {
    ...baseRecap,
    persona: pickPersona(baseRecap),
  };
};
