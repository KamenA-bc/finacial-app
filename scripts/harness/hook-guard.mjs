#!/usr/bin/env node
/**
 * Layer-1 Antigravity PreToolUse hook guard.
 *
 * IMPORTANT:
 * - Active ONLY when process.env.HARNESS_RUN_ID is set (normal interactive chat is unaffected).
 * - Antigravity workspace PreToolUse hooks fail open on crash/timeout, so real enforcement
 *   lives in Layer-2 scripts (contract-guard, scope-guard, floor-guard, orchestrator).
 */
import fs from 'node:fs';
import path from 'node:path';
import { isMainModule, matchesPattern, toPosixPath } from './utils.mjs';

const READ_ONLY_ROLES = new Set(['reviewer', 'security-reviewer', 'ui-reviewer']);
const BLOCKED_COMMAND_PATTERNS = [
  { re: /\bgit\s+push\b/i, reason: 'Unattended harness workers may never run git push.' },
  { re: /\bgit\s+reset\s+--hard\b/i, reason: 'Hard reset is blocked in harness mode.' },
  { re: /\bgit\s+(?:checkout|switch)\s+main\b/i, reason: 'Workers must stay on their feat/<id> branch, never main.' },
  { re: /\bgit\s+merge\b/i, reason: 'Only orchestrator.mjs may merge branches into main.' },
  { re: /--no-verify\b/i, reason: 'Skipping git hooks with --no-verify is forbidden.' },
];
const READ_ONLY_MUTATING_CMD_RE = /\b(?:git\s+(?:commit|add|checkout|switch|clean|reset|rebase|merge|cherry-pick)|rm\s+-|Remove-Item|del\s+|Set-Content|Add-Content|Out-File)\b/i;

const HARD_DENY_EDIT_PATTERNS = [
  '.env',
  '.env.*',
  'harness/features/',
  'harness/queue.json',
  'harness/config.json',
  'harness/PROJECT_GOAL.md',
  'harness/schemas/',
  'harness/prompts/',
  'scripts/harness/',
  '.agents/hooks.json',
  '.githooks/',
  '.github/',
  'eslint.config.mjs',
  'next.config.ts',
  'AGENTS.md',
];

export function evaluateToolCall(payload, env = process.env) {
  // Interactive chats (outside orchestrator) are untouched.
  if (!env.HARNESS_RUN_ID) {
    return { decision: 'allow' };
  }

  const role = env.HARNESS_ROLE || 'coder';
  const toolName = String(payload?.toolCall?.name ?? '').toLowerCase();
  const args = payload?.toolCall?.args ?? {};

  // Unattended sessions have no human to answer interactive prompts.
  if (toolName === 'ask_question') {
    return {
      decision: 'deny',
      reason: 'Harness runs unattended; ask_question is unavailable. Document blockers in handoff.md and exit.',
    };
  }

  if (toolName === 'run_command') {
    const cmd = String(args.CommandLine ?? '');
    for (const rule of BLOCKED_COMMAND_PATTERNS) {
      if (rule.re.test(cmd)) {
        return { decision: 'deny', reason: rule.reason };
      }
    }
    if (READ_ONLY_ROLES.has(role) && READ_ONLY_MUTATING_CMD_RE.test(cmd)) {
      return { decision: 'deny', reason: `Role "${role}" is read-only and may not mutate files or git state.` };
    }
    return { decision: 'allow' };
  }

  if (toolName === 'edit_file' || toolName === 'write_file') {
    if (READ_ONLY_ROLES.has(role)) {
      return { decision: 'deny', reason: `Role "${role}" is read-only and may not modify files.` };
    }
    const rawPath = String(args.Path ?? args.path ?? '');
    if (!rawPath) return { decision: 'allow' };
    const cwd = payload?.cwd || process.cwd();
    const rel = toPosixPath(path.isAbsolute(rawPath) ? path.relative(cwd, rawPath) : rawPath);

    const baseName = path.posix.basename(rel);
    if (baseName === '.env' || baseName.startsWith('.env.')) {
      return { decision: 'deny', reason: 'Workers may never modify .env* files.' };
    }
    for (const pat of HARD_DENY_EDIT_PATTERNS) {
      if (matchesPattern(rel, pat)) {
        return { decision: 'deny', reason: `Harness workers may not modify protected file: ${rel}` };
      }
    }
    if (env.HARNESS_TDD_LOCKED_TESTS) {
      const locked = env.HARNESS_TDD_LOCKED_TESTS.split(',').map((s) => toPosixPath(s.trim())).filter(Boolean);
      if (role === 'coder' && locked.includes(rel)) {
        return { decision: 'deny', reason: `TDD test file is locked: ${rel}. Fix implementation instead of editing tests.` };
      }
    }
    return { decision: 'allow' };
  }

  return { decision: 'allow' };
}

if (isMainModule(import.meta.url)) {
  try {
    const raw = fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, '');
    const payload = raw.trim() ? JSON.parse(raw) : {};
    const result = evaluateToolCall(payload, process.env);
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (err) {
    process.stderr.write(`hook-guard error: ${err.message}\n`);
    process.stdout.write('{"decision":"allow"}\n');
  }
}
