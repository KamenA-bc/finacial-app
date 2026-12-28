#!/usr/bin/env node
/**
 * Static validator for Supabase SQL migrations (`supabase/migrations/*.sql`).
 *
 * Enforces AGENTS.md §3.6 & §4:
 *   1. Every table created in `public` enables Row Level Security (RLS).
 *   2. Every `public` table defines SELECT, INSERT, UPDATE, and DELETE policies
 *      (unless explicitly allowlisted below with required commands).
 *   3. Every `public` table with a `user_id` column has an index whose leading
 *      column is `user_id`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ALL_COMMANDS = ['SELECT', 'INSERT', 'UPDATE', 'DELETE'];

/** Tables with intentionally restricted client operations. */
export const POLICY_ALLOWLIST = new Map([
    [
        'public.error_logs',
        {
            required: ['SELECT', 'INSERT'],
            reason: 'Telemetry log table: service_role reads, authenticated inserts; no client UPDATE/DELETE.',
        },
    ],
]);

function stripSqlComments(sql) {
    return sql
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/--[^\r\n]*/g, ' ');
}

function normalizeTableName(raw) {
    const cleaned = raw.replace(/"/g, '').toLowerCase();
    return cleaned.includes('.') ? cleaned : `public.${cleaned}`;
}

export function validateMigrationsDir(migrationsDir) {
    if (!fs.existsSync(migrationsDir)) {
        return { ok: false, errors: [`Migrations directory not found: ${migrationsDir}`], tables: [] };
    }

    const files = fs
        .readdirSync(migrationsDir)
        .filter((name) => name.endsWith('.sql'))
        .sort();

    if (files.length === 0) {
        return { ok: false, errors: [`No .sql migration files found in ${migrationsDir}`], tables: [] };
    }

    /** @type {Map<string, { rlsEnabled: boolean, hasUserId: boolean, hasUserIdLeadingIndex: boolean, policies: Map<string, string> }>} */
    const tables = new Map();

    const ensureTable = (tableName) => {
        if (!tables.has(tableName)) {
            tables.set(tableName, {
                rlsEnabled: false,
                hasUserId: false,
                hasUserIdLeadingIndex: false,
                policies: new Map(),
            });
        }
        return tables.get(tableName);
    };

    for (const file of files) {
        const rawSql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        const sql = stripSqlComments(rawSql);

        // CREATE TABLE [IF NOT EXISTS] public.<table> ( ... );
        const createTableRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_."]+)\s*\(([\s\S]*?)\)\s*;/gi;
        for (const match of sql.matchAll(createTableRe)) {
            const tableName = normalizeTableName(match[1]);
            if (!tableName.startsWith('public.')) continue;
            const entry = ensureTable(tableName);
            if (/\buser_id\b/i.test(match[2])) {
                entry.hasUserId = true;
            }
        }

        // ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;
        const rlsRe = /ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?([a-zA-Z0-9_."]+)\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY\b/gi;
        for (const match of sql.matchAll(rlsRe)) {
            const tableName = normalizeTableName(match[1]);
            if (!tableName.startsWith('public.')) continue;
            ensureTable(tableName).rlsEnabled = true;
        }

        // CREATE [UNIQUE] INDEX ... ON public.<table> (user_id ...);
        const indexRe = /CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?[a-zA-Z0-9_."]+\s+ON\s+(?:ONLY\s+)?([a-zA-Z0-9_."]+)(?:\s+USING\s+[a-zA-Z0-9_]+)?\s*\(([^)]+)\)/gi;
        for (const match of sql.matchAll(indexRe)) {
            const tableName = normalizeTableName(match[1]);
            if (!tableName.startsWith('public.')) continue;
            const firstCol = match[2].split(',')[0].trim().replace(/"/g, '').split(/\s+/)[0].toLowerCase();
            if (firstCol === 'user_id') {
                ensureTable(tableName).hasUserIdLeadingIndex = true;
            }
        }

        // Replay DROP POLICY and CREATE POLICY in statement order so re-creations stay accurate.
        const statements = sql.split(';');
        for (const stmt of statements) {
            const dropMatch = stmt.match(/\bDROP\s+POLICY\s+(?:IF\s+EXISTS\s+)?"([^"]+)"\s+ON\s+([a-zA-Z0-9_."]+)/i);
            if (dropMatch) {
                const tableName = normalizeTableName(dropMatch[2]);
                if (tables.has(tableName)) {
                    tables.get(tableName).policies.delete(dropMatch[1].toLowerCase());
                }
                continue;
            }

            const createMatch = stmt.match(/\bCREATE\s+POLICY\s+"([^"]+)"\s+ON\s+([a-zA-Z0-9_."]+)(?:\s+AS\s+(?:PERMISSIVE|RESTRICTIVE))?\s+FOR\s+(ALL|SELECT|INSERT|UPDATE|DELETE)\b/i);
            if (createMatch) {
                const tableName = normalizeTableName(createMatch[2]);
                if (!tableName.startsWith('public.')) continue;
                ensureTable(tableName).policies.set(createMatch[1].toLowerCase(), createMatch[3].toUpperCase());
            }
        }
    }

    const errors = [];
    for (const [tableName, info] of tables.entries()) {
        if (!info.rlsEnabled) {
            errors.push(`${tableName}: missing ALTER TABLE ... ENABLE ROW LEVEL SECURITY`);
        }

        const allowEntry = POLICY_ALLOWLIST.get(tableName);
        const requiredCommands = allowEntry ? allowEntry.required : ALL_COMMANDS;
        const activeCommands = new Set(info.policies.values());
        const hasAll = activeCommands.has('ALL');

        for (const cmd of requiredCommands) {
            if (!hasAll && !activeCommands.has(cmd)) {
                errors.push(`${tableName}: missing active RLS policy FOR ${cmd}`);
            }
        }

        if (info.hasUserId && !info.hasUserIdLeadingIndex) {
            errors.push(`${tableName}: has user_id column but no index leading with user_id`);
        }
    }

    return { ok: errors.length === 0, errors, tables: Array.from(tables.keys()).sort() };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
    const targetDir = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(process.cwd(), 'supabase', 'migrations');
    const result = validateMigrationsDir(targetDir);
    if (!result.ok) {
        console.error('RLS migration check failed:');
        for (const err of result.errors) {
            console.error(`  - ${err}`);
        }
        process.exit(1);
    }
    console.log(`RLS migration check passed for ${result.tables.length} table(s): ${result.tables.join(', ')}`);
}
