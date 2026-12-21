/**
 * Centralized Zustand store – single source of truth for all financial data.
 * Data is persisted in Supabase (global DB), not localStorage.
 * The store acts as a thin client-side cache that syncs with the database.
 *
 * All Supabase operations are wrapped with `withJwtRetry` to transparently
 * handle transient "JWT Issued at future" (PGRST303) clock-skew errors
 * with exponential back-off and session refresh.
 */
'use client';

import { create } from 'zustand';
import {
    FinancialStore,
    IncomeEntry,
    ExpenseEntry,
    UpdateIncomeInput,
    UpdateExpenseInput,
    ExpenseCategory,
    FilterScope,
    TransactionFilters,
    MutationResult,
} from '@/types';
import { toISODateString } from '@/lib/dateUtils';
import { DEFAULT_TRANSACTION_FILTERS } from '@/lib/filterTransactions';
import { supabase } from '@/lib/supabase';
import { logError, extractErrorMessage } from '@/lib/errorLogger';
import { withJwtRetry } from '@/lib/supabaseRetry';

/**
 * Minimum interval (ms) between two successive fetchTransactions calls.
 * Prevents redundant fetches when the user navigates between pages that
 * all call fetchTransactions on mount (Dashboard, History, Statistics).
 */
const FETCH_DEDUP_MS = 10_000;

/**
 * Maximum rows per PostgREST page when fetching a full calendar year.
 * Supabase defaults to a server-side 1,000-row cap per request; paging with
 * `.range()` ensures power users with >1,000 yearly entries never lose data.
 */
const SUPABASE_PAGE_SIZE = 1000;

type RangeCapableQuery<T> = PromiseLike<{ data: T[] | null; error: unknown }> & {
    range?: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>;
};

async function fetchAllYearRows<T>(buildQuery: () => RangeCapableQuery<T>): Promise<T[]> {
    const allRows: T[] = [];
    let offset = 0;

    while (true) {
        const query = buildQuery();
        const res =
            typeof query.range === 'function'
                ? await query.range(offset, offset + SUPABASE_PAGE_SIZE - 1)
                : await query;

        if (res.error) throw res.error;
        const page = res.data ?? [];
        allRows.push(...page);

        if (page.length < SUPABASE_PAGE_SIZE || typeof query.range !== 'function') {
            break;
        }
        offset += SUPABASE_PAGE_SIZE;
    }

    return allRows;
}

function generateTempId(prefix: string): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `${prefix}_${crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

const isMockTestUser = (id: string | null | undefined): boolean =>
    id === 'e2e-test-user-id' || id === '00000000-0000-0000-0000-000000000001';

function resolveTargetYear(targetYear?: number, selectedDate?: string): number {
    if (typeof targetYear === 'number' && Number.isInteger(targetYear) && targetYear >= 2000 && targetYear <= 2100) {
        return targetYear;
    }
    if (selectedDate && typeof selectedDate === 'string' && selectedDate.length >= 4) {
        const parsed = parseInt(selectedDate.slice(0, 4), 10);
        if (Number.isInteger(parsed) && parsed >= 2000 && parsed <= 2100) {
            return parsed;
        }
    }
    return new Date().getFullYear();
}

// ── Purge any legacy localStorage store cache on client startup ──────────────
if (typeof window !== 'undefined') {
    try {
        localStorage.removeItem('finance-tracker-store-cache');
    } catch {
        // ignore storage access errors
    }
}

// ── Module-level in-flight fetch deduplication map ───────────────────────────
const inFlightFetches = new Map<string, Promise<void>>();

// Tracks temp_* IDs explicitly deleted by the user while their INSERT is in flight.
// Prevents fetchTransactions deduplication from triggering a spurious compensating DELETE.
const deletedTempIds = new Set<string>();

function getChangedFields(payload: Record<string, unknown>): string[] {
    return Object.keys(payload);
}

export const useFinancialStore = create<FinancialStore>()((set, get) => ({
    incomeEntries: [],
    expenseEntries: [],
    selectedDate: toISODateString(new Date()),
    transactionFilters: DEFAULT_TRANSACTION_FILTERS,
    userId: null,
    isLoading: false,
    error: null,
    lastFetchedAt: null,
    loadedYears: [],

    setUserId: (userId: string | null): void => {
        const currentUserId = get().userId;
        if (currentUserId !== null && userId !== null && currentUserId !== userId) {
            // User switched -> immediately flush prior user data to prevent cross-user leakage
            set({
                userId,
                incomeEntries: [],
                expenseEntries: [],
                loadedYears: [],
                lastFetchedAt: null,
                error: null,
                selectedDate: toISODateString(new Date()),
                transactionFilters: DEFAULT_TRANSACTION_FILTERS,
            });
            return;
        }
        set({ userId });
    },

    fetchTransactions: async (userId: string, targetYear?: number) => {
        const { lastFetchedAt, userId: currentUserId, loadedYears } = get();
        let { selectedDate } = get();

        // ── Cross-User Cache Guard ───────────────────────────────────────────
        if (currentUserId !== null && currentUserId !== userId) {
            selectedDate = toISODateString(new Date());
            set({
                userId,
                incomeEntries: [],
                expenseEntries: [],
                loadedYears: [],
                lastFetchedAt: null,
                error: null,
                selectedDate,
                transactionFilters: DEFAULT_TRANSACTION_FILTERS,
            });
        }

        const year = resolveTargetYear(targetYear, selectedDate);

        // ── In-Flight Deduplication Guard ────────────────────────────────────
        // Reuses active in-flight network promise when multiple components or rapid
        // re-renders call fetchTransactions concurrently within milliseconds.
        const inFlightKey = `${userId}:${year}`;
        const activeFetch = inFlightFetches.get(inFlightKey);
        if (activeFetch) {
            return activeFetch;
        }

        // ── Mock Test User Guard: skip real DB query in E2E mock sessions ──
        if (!userId || isMockTestUser(userId)) {
            set((state) => ({
                userId,
                loadedYears: state.loadedYears.includes(year) ? state.loadedYears : [...state.loadedYears, year],
                isLoading: false,
                lastFetchedAt: Date.now(),
            }));
            return;
        }

        // ── Cache guard: skip if year is already loaded and was fetched recently ──
        const isYearLoaded = loadedYears.includes(year);
        if (currentUserId === userId && isYearLoaded && lastFetchedAt && Date.now() - lastFetchedAt < FETCH_DEDUP_MS) {
            return;
        }

        const runFetch = async (): Promise<void> => {
            // Only set full-screen loader if the target year is not yet cached in memory
            if (!isYearLoaded) {
                set({ isLoading: true, error: null });
            }
            try {
                const startDate = `${year}-01-01`;
                const endDate = `${year}-12-31`;

                const [incomeRows, expenseRows] = await withJwtRetry(async () => {
                    return Promise.all([
                        fetchAllYearRows<{
                            id: string;
                            date: string;
                            amount: number | string;
                            description: string | null;
                            is_work_income: boolean | null;
                            is_with_kami: boolean | null;
                        }>(() =>
                            supabase
                                .from('income_entries')
                                .select('id, date, amount, description, is_work_income, is_with_kami')
                                .eq('user_id', userId)
                                .gte('date', startDate)
                                .lte('date', endDate)
                                .order('date', { ascending: true })
                        ),
                        fetchAllYearRows<{
                            id: string;
                            date: string;
                            amount: number | string;
                            description: string | null;
                            category: ExpenseCategory;
                            is_work_expense: boolean | null;
                            is_with_kami: boolean | null;
                            is_with_others: boolean | null;
                        }>(() =>
                            supabase
                                .from('expense_entries')
                                .select('id, date, amount, description, category, is_work_expense, is_with_kami, is_with_others')
                                .eq('user_id', userId)
                                .gte('date', startDate)
                                .lte('date', endDate)
                                .order('date', { ascending: true })
                        ),
                    ]);
                }, 'fetchTransactions');

                const newIncomeEntries: IncomeEntry[] = incomeRows.map((row) => ({
                    id: row.id,
                    date: row.date,
                    amount: Number(row.amount),
                    description: row.description ?? '',
                    isWorkIncome: Boolean(row.is_work_income),
                    isWithKami: Boolean(row.is_with_kami),
                }));

                const newExpenseEntries: ExpenseEntry[] = expenseRows.map((row) => ({
                    id: row.id,
                    date: row.date,
                    amount: Number(row.amount),
                    description: row.description ?? '',
                    category: row.category,
                    isWorkExpense: Boolean(row.is_work_expense),
                    isWithKami: Boolean(row.is_with_kami),
                    isWithOthers: Boolean(row.is_with_others),
                }));

                set((state) => {
                    const yearPrefix = `${year}-`;
                    const incomeMap = new Map<string, IncomeEntry>();
                    state.incomeEntries.forEach((e) => {
                        if (e.id.startsWith('temp_')) {
                            const matchingServer = newIncomeEntries.some(
                                (s) =>
                                    s.date === e.date &&
                                    s.amount === e.amount &&
                                    s.description === e.description &&
                                    s.isWorkIncome === e.isWorkIncome &&
                                    s.isWithKami === e.isWithKami
                            );
                            if (!matchingServer) {
                                incomeMap.set(e.id, e);
                            }
                        } else if (!e.date.startsWith(yearPrefix)) {
                            // Only retain persistent entries from OTHER years (Supabase is authoritative for `year`)
                            incomeMap.set(e.id, e);
                        }
                    });
                    newIncomeEntries.forEach((e) => incomeMap.set(e.id, e));

                    const expenseMap = new Map<string, ExpenseEntry>();
                    state.expenseEntries.forEach((e) => {
                        if (e.id.startsWith('temp_')) {
                            const matchingServer = newExpenseEntries.some(
                                (s) =>
                                    s.date === e.date &&
                                    s.amount === e.amount &&
                                    s.description === e.description &&
                                    s.category === e.category &&
                                    s.isWorkExpense === e.isWorkExpense &&
                                    s.isWithKami === e.isWithKami &&
                                    s.isWithOthers === e.isWithOthers
                            );
                            if (!matchingServer) {
                                expenseMap.set(e.id, e);
                            }
                        } else if (!e.date.startsWith(yearPrefix)) {
                            // Only retain persistent entries from OTHER years (Supabase is authoritative for `year`)
                            expenseMap.set(e.id, e);
                        }
                    });
                    newExpenseEntries.forEach((e) => expenseMap.set(e.id, e));

                    const updatedLoadedYears = state.loadedYears.includes(year)
                        ? state.loadedYears
                        : [...state.loadedYears, year];

                    return {
                        incomeEntries: Array.from(incomeMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
                        expenseEntries: Array.from(expenseMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
                        loadedYears: updatedLoadedYears,
                        userId,
                        isLoading: false,
                        error: null,
                        lastFetchedAt: Date.now(),
                    };
                });
            } catch (err) {
                const message = extractErrorMessage(err);
                const isUnloadAbort = typeof window !== 'undefined' && (!navigator.onLine || document.visibilityState === 'hidden');
                logError('fetchTransactions', err, { userId, year, isUnloadAbort }, isUnloadAbort ? 'warning' : 'error');
                set({ error: message, isLoading: false });
            }
        };

        const fetchPromise = runFetch().finally(() => {
            inFlightFetches.delete(inFlightKey);
        });

        inFlightFetches.set(inFlightKey, fetchPromise);
        return fetchPromise;
    },

    addIncome: async (entry: Omit<IncomeEntry, 'id'>): Promise<void> => {
        const userId = get().userId;
        if (!userId) {
            const message = 'Липсва активна потребителска сесия';
            logError(
                'addIncome:unauthorized',
                new Error('Attempted to add income without an authenticated userId'),
                { hasUserId: false },
                'warning'
            );
            set({ error: message });
            return;
        }

        const tempId = generateTempId('temp_inc');
        const optimisticEntry: IncomeEntry = {
            id: tempId,
            date: entry.date,
            amount: entry.amount,
            description: entry.description,
            isWorkIncome: entry.isWorkIncome,
            isWithKami: entry.isWithKami,
        };

        // 1. Optimistically insert into local state immediately (0ms UI latency)
        set((state) => ({
            incomeEntries: [...state.incomeEntries, optimisticEntry],
            error: null,
        }));

        if (isMockTestUser(userId)) return;

        try {
            const { data } = await withJwtRetry(async () => {
                const res = await supabase
                    .from('income_entries')
                    .insert({
                        user_id: userId,
                        date: entry.date,
                        amount: entry.amount,
                        description: entry.description,
                        is_work_income: entry.isWorkIncome,
                        is_with_kami: entry.isWithKami,
                    })
                    .select('id, date, amount, description, is_work_income, is_with_kami')
                    .single();

                if (res.error) throw res.error;
                return res;
            }, 'addIncome');

            const row = data as Record<string, unknown>;
            const mapped: IncomeEntry = {
                id: row.id as string,
                date: row.date as string,
                amount: Number(row.amount),
                description: (row.description as string | null) ?? '',
                isWorkIncome: Boolean(row.is_work_income),
                isWithKami: Boolean(row.is_with_kami),
            };

            // 2. Seamlessly swap temporary ID with persistent database ID
            if (deletedTempIds.has(tempId)) {
                deletedTempIds.delete(tempId);
                try {
                    await withJwtRetry(async () => {
                        const res = await supabase
                            .from('income_entries')
                            .delete()
                            .eq('id', mapped.id)
                            .eq('user_id', userId)
                            .select('id');
                        if (res.error) throw res.error;
                        if (!res.data || res.data.length === 0) {
                            throw new Error('Compensating delete affected 0 rows');
                        }
                    }, 'addIncome:compensatingDelete');
                } catch (delErr) {
                    logError('addIncome:compensatingDelete', delErr, { entryId: mapped.id, userId });
                }
                return;
            }

            const currentEntry = get().incomeEntries.find((e) => e.id === tempId);
            if (!currentEntry) {
                // Likely deduplicated by an overlapping fetchTransactions — never delete the real row.
                return;
            }

            const hasUserEdits =
                currentEntry.date !== mapped.date ||
                currentEntry.amount !== mapped.amount ||
                currentEntry.description !== mapped.description ||
                currentEntry.isWorkIncome !== mapped.isWorkIncome ||
                currentEntry.isWithKami !== mapped.isWithKami;

            let finalEntry: IncomeEntry = {
                ...mapped,
                date: currentEntry.date,
                amount: currentEntry.amount,
                description: currentEntry.description,
                isWorkIncome: currentEntry.isWorkIncome,
                isWithKami: currentEntry.isWithKami,
            };

            if (hasUserEdits) {
                try {
                    await withJwtRetry(async () => {
                        const res = await supabase
                            .from('income_entries')
                            .update({
                                date: finalEntry.date,
                                amount: finalEntry.amount,
                                description: finalEntry.description,
                                is_work_income: finalEntry.isWorkIncome,
                                is_with_kami: finalEntry.isWithKami,
                            })
                            .eq('id', mapped.id)
                            .eq('user_id', userId)
                            .select('id');
                        if (res.error) throw res.error;
                        if (!res.data || res.data.length === 0) {
                            throw new Error('Follow-up update affected 0 rows');
                        }
                    }, 'addIncome:followUpUpdate');
                } catch (updErr) {
                    logError('addIncome:followUpUpdate', updErr, { entryId: mapped.id, userId });
                    set({ error: extractErrorMessage(updErr) });
                    finalEntry = mapped;
                }
            }

            set((state) => {
                const updated = state.incomeEntries.map((e) => (e.id === tempId ? finalEntry : e));
                const seen = new Set<string>();
                const deduped: IncomeEntry[] = [];
                for (const e of updated) {
                    if (!seen.has(e.id)) {
                        seen.add(e.id);
                        deduped.push(e);
                    }
                }
                return { incomeEntries: deduped.sort((a, b) => a.date.localeCompare(b.date)) };
            });
        } catch (err) {
            deletedTempIds.delete(tempId);
            const message = extractErrorMessage(err);
            logError('addIncome', err, { userId });
            // 3. Roll back optimistic entry on failure
            set((state) => ({
                incomeEntries: state.incomeEntries.filter((e) => e.id !== tempId),
                error: message,
            }));
        }
    },

    addExpense: async (entry: Omit<ExpenseEntry, 'id'>): Promise<void> => {
        const userId = get().userId;
        if (!userId) {
            const message = 'Липсва активна потребителска сесия';
            logError(
                'addExpense:unauthorized',
                new Error('Attempted to add expense without an authenticated userId'),
                { hasUserId: false },
                'warning'
            );
            set({ error: message });
            return;
        }

        const tempId = generateTempId('temp_exp');
        const optimisticEntry: ExpenseEntry = {
            id: tempId,
            date: entry.date,
            amount: entry.amount,
            description: entry.description,
            category: entry.category,
            isWorkExpense: entry.isWorkExpense,
            isWithKami: entry.isWithKami,
            isWithOthers: entry.isWithOthers,
        };

        // 1. Optimistically insert into local state immediately (0ms UI latency)
        set((state) => ({
            expenseEntries: [...state.expenseEntries, optimisticEntry],
            error: null,
        }));

        if (isMockTestUser(userId)) return;

        try {
            const { data } = await withJwtRetry(async () => {
                const res = await supabase
                    .from('expense_entries')
                    .insert({
                        user_id: userId,
                        date: entry.date,
                        amount: entry.amount,
                        description: entry.description,
                        category: entry.category,
                        is_work_expense: entry.isWorkExpense,
                        is_with_kami: entry.isWithKami,
                        is_with_others: entry.isWithOthers,
                    })
                    .select('id, date, amount, description, category, is_work_expense, is_with_kami, is_with_others')
                    .single();

                if (res.error) throw res.error;
                return res;
            }, 'addExpense');

            const row = data as Record<string, unknown>;
            const mapped: ExpenseEntry = {
                id: row.id as string,
                date: row.date as string,
                amount: Number(row.amount),
                description: (row.description as string | null) ?? '',
                category: row.category as ExpenseEntry['category'],
                isWorkExpense: Boolean(row.is_work_expense),
                isWithKami: Boolean(row.is_with_kami),
                isWithOthers: Boolean(row.is_with_others),
            };

            // 2. Seamlessly swap temporary ID with persistent database ID
            if (deletedTempIds.has(tempId)) {
                deletedTempIds.delete(tempId);
                try {
                    await withJwtRetry(async () => {
                        const res = await supabase
                            .from('expense_entries')
                            .delete()
                            .eq('id', mapped.id)
                            .eq('user_id', userId)
                            .select('id');
                        if (res.error) throw res.error;
                        if (!res.data || res.data.length === 0) {
                            throw new Error('Compensating delete affected 0 rows');
                        }
                    }, 'addExpense:compensatingDelete');
                } catch (delErr) {
                    logError('addExpense:compensatingDelete', delErr, { entryId: mapped.id, userId });
                }
                return;
            }

            const currentEntry = get().expenseEntries.find((e) => e.id === tempId);
            if (!currentEntry) {
                // Likely deduplicated by an overlapping fetchTransactions — never delete the real row.
                return;
            }

            const hasUserEdits =
                currentEntry.date !== mapped.date ||
                currentEntry.amount !== mapped.amount ||
                currentEntry.description !== mapped.description ||
                currentEntry.category !== mapped.category ||
                currentEntry.isWorkExpense !== mapped.isWorkExpense ||
                currentEntry.isWithKami !== mapped.isWithKami ||
                currentEntry.isWithOthers !== mapped.isWithOthers;

            let finalEntry: ExpenseEntry = {
                ...mapped,
                date: currentEntry.date,
                amount: currentEntry.amount,
                description: currentEntry.description,
                category: currentEntry.category,
                isWorkExpense: currentEntry.isWorkExpense,
                isWithKami: currentEntry.isWithKami,
                isWithOthers: currentEntry.isWithOthers,
            };

            if (hasUserEdits) {
                try {
                    await withJwtRetry(async () => {
                        const res = await supabase
                            .from('expense_entries')
                            .update({
                                date: finalEntry.date,
                                amount: finalEntry.amount,
                                description: finalEntry.description,
                                category: finalEntry.category,
                                is_work_expense: finalEntry.isWorkExpense,
                                is_with_kami: finalEntry.isWithKami,
                                is_with_others: finalEntry.isWithOthers,
                            })
                            .eq('id', mapped.id)
                            .eq('user_id', userId)
                            .select('id');
                        if (res.error) throw res.error;
                        if (!res.data || res.data.length === 0) {
                            throw new Error('Follow-up update affected 0 rows');
                        }
                    }, 'addExpense:followUpUpdate');
                } catch (updErr) {
                    logError('addExpense:followUpUpdate', updErr, { entryId: mapped.id, userId });
                    set({ error: extractErrorMessage(updErr) });
                    finalEntry = mapped;
                }
            }

            set((state) => {
                const updated = state.expenseEntries.map((e) => (e.id === tempId ? finalEntry : e));
                const seen = new Set<string>();
                const deduped: ExpenseEntry[] = [];
                for (const e of updated) {
                    if (!seen.has(e.id)) {
                        seen.add(e.id);
                        deduped.push(e);
                    }
                }
                return { expenseEntries: deduped.sort((a, b) => a.date.localeCompare(b.date)) };
            });
        } catch (err) {
            deletedTempIds.delete(tempId);
            const message = extractErrorMessage(err);
            logError('addExpense', err, { userId });
            // 3. Roll back optimistic entry on failure
            set((state) => ({
                expenseEntries: state.expenseEntries.filter((e) => e.id !== tempId),
                error: message,
            }));
        }
    },

    updateIncome: async (id: string, updates: UpdateIncomeInput): Promise<MutationResult> => {
        const userId = get().userId;
        const previousEntries = get().incomeEntries;
        const targetIndex = previousEntries.findIndex((e) => e.id === id);
        const changedFields = getChangedFields(updates as Record<string, unknown>);

        if (targetIndex === -1) {
            const message = 'Записът не беше намерен';
            logError(
                'updateIncome:notFound',
                new Error(`Attempted to update income with id ${id} not found in store`),
                { entryId: id, changedFields },
                'warning'
            );
            return { ok: false, error: message };
        }

        if (!id.startsWith('temp_') && !isMockTestUser(userId) && !userId) {
            const message = 'Липсва активна потребителска сесия';
            logError(
                'updateIncome:unauthorized',
                new Error('Attempted to update income without an authenticated userId'),
                { entryId: id, changedFields },
                'warning'
            );
            set({ error: message });
            return { ok: false, error: message };
        }

        const existing = previousEntries[targetIndex];
        const updatedEntry: IncomeEntry = {
            ...existing,
            ...(updates.amount !== undefined && { amount: updates.amount }),
            ...(updates.date !== undefined && { date: updates.date }),
            ...(updates.description !== undefined && { description: updates.description }),
            ...(updates.isWorkIncome !== undefined && { isWorkIncome: updates.isWorkIncome }),
            ...(updates.isWithKami !== undefined && { isWithKami: updates.isWithKami }),
        };

        // 1. Optimistically update local state immediately (0ms UI latency)
        set((state) => {
            const next = state.incomeEntries.map((e) => (e.id === id ? updatedEntry : e));
            return {
                incomeEntries: next.sort((a, b) => a.date.localeCompare(b.date)),
                error: null,
            };
        });

        if (id.startsWith('temp_') || isMockTestUser(userId)) {
            return { ok: true };
        }

        try {
            const dbPayload: Record<string, unknown> = {};
            if (updates.date !== undefined) dbPayload.date = updates.date;
            if (updates.amount !== undefined) dbPayload.amount = updates.amount;
            if (updates.description !== undefined) dbPayload.description = updates.description;
            if (updates.isWorkIncome !== undefined) dbPayload.is_work_income = updates.isWorkIncome;
            if (updates.isWithKami !== undefined) dbPayload.is_with_kami = updates.isWithKami;

            await withJwtRetry(async () => {
                const { data, error } = await supabase
                    .from('income_entries')
                    .update(dbPayload)
                    .eq('id', id)
                    .eq('user_id', userId)
                    .select('id');

                if (error) throw error;
                if (!data || data.length === 0) {
                    const zeroRowError = new Error('Записът не беше обновен в базата данни (0 засегнати реда).');
                    logError(
                        'updateIncome:zeroRows',
                        zeroRowError,
                        { entryId: id, userId, changedFields },
                        'error'
                    );
                    throw zeroRowError;
                }
            }, 'updateIncome');

            return { ok: true };
        } catch (err) {
            const message = extractErrorMessage(err);
            logError('updateIncome', err, { entryId: id, userId, changedFields });
            // 2. Targeted rollback: restore only this record without clobbering concurrent edits
            set((state) => ({
                incomeEntries: state.incomeEntries
                    .map((e) => (e.id === id ? existing : e))
                    .sort((a, b) => a.date.localeCompare(b.date)),
                error: message,
            }));
            return { ok: false, error: message };
        }
    },

    updateExpense: async (id: string, updates: UpdateExpenseInput): Promise<MutationResult> => {
        const userId = get().userId;
        const previousEntries = get().expenseEntries;
        const targetIndex = previousEntries.findIndex((e) => e.id === id);
        const changedFields = getChangedFields(updates as Record<string, unknown>);

        if (targetIndex === -1) {
            const message = 'Записът не беше намерен';
            logError(
                'updateExpense:notFound',
                new Error(`Attempted to update expense with id ${id} not found in store`),
                { entryId: id, changedFields },
                'warning'
            );
            return { ok: false, error: message };
        }

        if (!id.startsWith('temp_') && !isMockTestUser(userId) && !userId) {
            const message = 'Липсва активна потребителска сесия';
            logError(
                'updateExpense:unauthorized',
                new Error('Attempted to update expense without an authenticated userId'),
                { entryId: id, changedFields },
                'warning'
            );
            set({ error: message });
            return { ok: false, error: message };
        }

        const existing = previousEntries[targetIndex];
        const updatedEntry: ExpenseEntry = {
            ...existing,
            ...(updates.amount !== undefined && { amount: updates.amount }),
            ...(updates.date !== undefined && { date: updates.date }),
            ...(updates.description !== undefined && { description: updates.description }),
            ...(updates.category !== undefined && { category: updates.category }),
            ...(updates.isWorkExpense !== undefined && { isWorkExpense: updates.isWorkExpense }),
            ...(updates.isWithKami !== undefined && { isWithKami: updates.isWithKami }),
            ...(updates.isWithOthers !== undefined && { isWithOthers: updates.isWithOthers }),
        };

        // 1. Optimistically update local state immediately (0ms UI latency)
        set((state) => {
            const next = state.expenseEntries.map((e) => (e.id === id ? updatedEntry : e));
            return {
                expenseEntries: next.sort((a, b) => a.date.localeCompare(b.date)),
                error: null,
            };
        });

        if (id.startsWith('temp_') || isMockTestUser(userId)) {
            return { ok: true };
        }

        try {
            const dbPayload: Record<string, unknown> = {};
            if (updates.date !== undefined) dbPayload.date = updates.date;
            if (updates.amount !== undefined) dbPayload.amount = updates.amount;
            if (updates.description !== undefined) dbPayload.description = updates.description;
            if (updates.category !== undefined) dbPayload.category = updates.category;
            if (updates.isWorkExpense !== undefined) dbPayload.is_work_expense = updates.isWorkExpense;
            if (updates.isWithKami !== undefined) dbPayload.is_with_kami = updates.isWithKami;
            if (updates.isWithOthers !== undefined) dbPayload.is_with_others = updates.isWithOthers;

            await withJwtRetry(async () => {
                const { data, error } = await supabase
                    .from('expense_entries')
                    .update(dbPayload)
                    .eq('id', id)
                    .eq('user_id', userId)
                    .select('id');

                if (error) throw error;
                if (!data || data.length === 0) {
                    const zeroRowError = new Error('Записът не беше обновен в базата данни (0 засегнати реда).');
                    logError(
                        'updateExpense:zeroRows',
                        zeroRowError,
                        { entryId: id, userId, changedFields },
                        'error'
                    );
                    throw zeroRowError;
                }
            }, 'updateExpense');

            return { ok: true };
        } catch (err) {
            const message = extractErrorMessage(err);
            logError('updateExpense', err, { entryId: id, userId, changedFields });
            // 2. Targeted rollback: restore only this record without clobbering concurrent edits
            set((state) => ({
                expenseEntries: state.expenseEntries
                    .map((e) => (e.id === id ? existing : e))
                    .sort((a, b) => a.date.localeCompare(b.date)),
                error: message,
            }));
            return { ok: false, error: message };
        }
    },

    deleteIncome: async (id: string): Promise<MutationResult> => {
        const userId = get().userId;
        const previousEntries = get().incomeEntries;
        const target = previousEntries.find((e) => e.id === id);
        if (!target) {
            const message = 'Записът не беше намерен';
            logError(
                'deleteIncome:notFound',
                new Error(`Attempted to delete income with id ${id} not found in store`),
                { entryId: id },
                'warning'
            );
            return { ok: false, error: message };
        }

        if (!id.startsWith('temp_') && !isMockTestUser(userId) && !userId) {
            const message = 'Липсва активна потребителска сесия';
            logError(
                'deleteIncome:unauthorized',
                new Error('Attempted to delete income without an authenticated userId'),
                { entryId: id },
                'warning'
            );
            set({ error: message });
            return { ok: false, error: message };
        }

        if (id.startsWith('temp_') && !isMockTestUser(userId)) {
            deletedTempIds.add(id);
        }

        // 1. Optimistically remove immediately from local state
        set((state) => ({
            incomeEntries: state.incomeEntries.filter((e) => e.id !== id),
            error: null,
        }));

        if (id.startsWith('temp_') || isMockTestUser(userId)) {
            return { ok: true };
        }

        try {
            await withJwtRetry(async () => {
                const { data, error } = await supabase
                    .from('income_entries')
                    .delete()
                    .eq('id', id)
                    .eq('user_id', userId)
                    .select('id');

                if (error) throw error;
                if (!data || data.length === 0) {
                    const zeroRowError = new Error('Записът не беше изтрит от базата данни (0 засегнати реда).');
                    logError(
                        'deleteIncome:zeroRows',
                        zeroRowError,
                        { entryId: id, userId },
                        'error'
                    );
                    throw zeroRowError;
                }
            }, 'deleteIncome');

            return { ok: true };
        } catch (err) {
            const message = extractErrorMessage(err);
            logError('deleteIncome', err, { entryId: id, userId });
            // 2. Targeted rollback: restore only the deleted record
            set((state) => {
                const exists = state.incomeEntries.some((e) => e.id === id);
                const restored = exists ? state.incomeEntries : [...state.incomeEntries, target];
                return {
                    incomeEntries: restored.sort((a, b) => a.date.localeCompare(b.date)),
                    error: message,
                };
            });
            return { ok: false, error: message };
        }
    },

    deleteExpense: async (id: string): Promise<MutationResult> => {
        const userId = get().userId;
        const previousEntries = get().expenseEntries;
        const target = previousEntries.find((e) => e.id === id);
        if (!target) {
            const message = 'Записът не беше намерен';
            logError(
                'deleteExpense:notFound',
                new Error(`Attempted to delete expense with id ${id} not found in store`),
                { entryId: id },
                'warning'
            );
            return { ok: false, error: message };
        }

        if (!id.startsWith('temp_') && !isMockTestUser(userId) && !userId) {
            const message = 'Липсва активна потребителска сесия';
            logError(
                'deleteExpense:unauthorized',
                new Error('Attempted to delete expense without an authenticated userId'),
                { entryId: id },
                'warning'
            );
            set({ error: message });
            return { ok: false, error: message };
        }

        if (id.startsWith('temp_') && !isMockTestUser(userId)) {
            deletedTempIds.add(id);
        }

        // 1. Optimistically remove immediately from local state
        set((state) => ({
            expenseEntries: state.expenseEntries.filter((e) => e.id !== id),
            error: null,
        }));

        if (id.startsWith('temp_') || isMockTestUser(userId)) {
            return { ok: true };
        }

        try {
            await withJwtRetry(async () => {
                const { data, error } = await supabase
                    .from('expense_entries')
                    .delete()
                    .eq('id', id)
                    .eq('user_id', userId)
                    .select('id');

                if (error) throw error;
                if (!data || data.length === 0) {
                    const zeroRowError = new Error('Записът не беше изтрит от базата данни (0 засегнати реда).');
                    logError(
                        'deleteExpense:zeroRows',
                        zeroRowError,
                        { entryId: id, userId },
                        'error'
                    );
                    throw zeroRowError;
                }
            }, 'deleteExpense');

            return { ok: true };
        } catch (err) {
            const message = extractErrorMessage(err);
            logError('deleteExpense', err, { entryId: id, userId });
            // 2. Targeted rollback: restore only the deleted record
            set((state) => {
                const exists = state.expenseEntries.some((e) => e.id === id);
                const restored = exists ? state.expenseEntries : [...state.expenseEntries, target];
                return {
                    expenseEntries: restored.sort((a, b) => a.date.localeCompare(b.date)),
                    error: message,
                };
            });
            return { ok: false, error: message };
        }
    },

    setSelectedDate: (date: string): void => {
        set({ selectedDate: date });
    },

    setTransactionFilters: (updates: Partial<TransactionFilters>): void => {
        set((state) => ({
            transactionFilters: {
                ...state.transactionFilters,
                ...updates,
            },
        }));
    },

    toggleCategoryFilter: (category: ExpenseCategory | 'Останали', scope?: FilterScope): void => {
        set((state) => {
            const isSameCategory = state.transactionFilters.category === category;
            const isSameScope = !scope || state.transactionFilters.scope === scope;
            const nextCategory = isSameCategory && isSameScope ? null : category;
            return {
                transactionFilters: {
                    ...state.transactionFilters,
                    category: nextCategory,
                    ...(scope ? { scope: nextCategory === null ? 'day' : scope } : {}),
                },
            };
        });
    },

    resetTransactionFilters: (keepScope = false): void => {
        set((state) => ({
            transactionFilters: {
                ...DEFAULT_TRANSACTION_FILTERS,
                ...(keepScope ? { scope: state.transactionFilters.scope } : {}),
            },
        }));
    },

    clearStoreCache: (): void => {
        deletedTempIds.clear();
        if (typeof window !== 'undefined') {
            try {
                localStorage.removeItem('finance-tracker-store-cache');
            } catch (err) {
                logError('clearStoreCache:localStorage', err, {}, 'info');
            }
        }
        set({
            incomeEntries: [],
            expenseEntries: [],
            loadedYears: [],
            userId: null,
            isLoading: false,
            error: null,
            lastFetchedAt: null,
            selectedDate: toISODateString(new Date()),
            transactionFilters: DEFAULT_TRANSACTION_FILTERS,
        });
    },
}));

