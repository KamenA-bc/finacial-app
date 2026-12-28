import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateMigrationsDir } from './check-rls-migrations.mjs';

function withTempMigrations(files, fn) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rls-check-'));
    try {
        for (const [name, content] of Object.entries(files)) {
            fs.writeFileSync(path.join(dir, name), content, 'utf8');
        }
        fn(dir);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

test('passes on repository supabase/migrations/', () => {
    const result = validateMigrationsDir(path.resolve(process.cwd(), 'supabase', 'migrations'));
    assert.equal(result.ok, true, result.errors.join('\n'));
    assert.deepEqual(result.tables, [
        'public.error_logs',
        'public.expense_entries',
        'public.income_entries',
    ]);
});

test('fails when a table with user_id lacks an UPDATE policy', () => {
    withTempMigrations(
        {
            '001_init.sql': `
                CREATE TABLE public.budgets (
                    id UUID PRIMARY KEY,
                    user_id UUID NOT NULL,
                    date DATE NOT NULL
                );
                CREATE INDEX idx_budgets_user_date ON public.budgets (user_id, date);
                ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;
                CREATE POLICY "select own" ON public.budgets FOR SELECT USING (auth.uid() = user_id);
                CREATE POLICY "insert own" ON public.budgets FOR INSERT WITH CHECK (auth.uid() = user_id);
                CREATE POLICY "delete own" ON public.budgets FOR DELETE USING (auth.uid() = user_id);
            `,
        },
        (dir) => {
            const result = validateMigrationsDir(dir);
            assert.equal(result.ok, false);
            assert.ok(result.errors.some((e) => e.includes('public.budgets: missing active RLS policy FOR UPDATE')));
        }
    );
});

test('fails when a dropped policy is not recreated and when RLS or user_id index is missing', () => {
    withTempMigrations(
        {
            '001_init.sql': `
                CREATE TABLE public.items (
                    id UUID PRIMARY KEY,
                    user_id UUID NOT NULL
                );
                CREATE POLICY "all own" ON public.items FOR ALL USING (auth.uid() = user_id);
            `,
            '002_drop.sql': `
                DROP POLICY IF EXISTS "all own" ON public.items;
            `,
        },
        (dir) => {
            const result = validateMigrationsDir(dir);
            assert.equal(result.ok, false);
            assert.ok(result.errors.some((e) => e.includes('ENABLE ROW LEVEL SECURITY')));
            assert.ok(result.errors.some((e) => e.includes('leading with user_id')));
            assert.ok(result.errors.some((e) => e.includes('FOR UPDATE')));
        }
    );
});
