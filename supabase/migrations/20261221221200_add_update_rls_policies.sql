-- ==============================================================================
-- Migration: Ensure UPDATE RLS policies exist on income_entries & expense_entries
-- Root cause (2026-12-21): Live DB had SELECT/INSERT/DELETE policies only,
-- causing every PostgREST UPDATE to silently affect 0 rows with error = null.
-- Idempotent: safe to run whether or not policies already exist.
-- ==============================================================================

DROP POLICY IF EXISTS "Users can update their own income entries" ON public.income_entries;
CREATE POLICY "Users can update their own income entries"
    ON public.income_entries FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own expense entries" ON public.expense_entries;
CREATE POLICY "Users can update their own expense entries"
    ON public.expense_entries FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
