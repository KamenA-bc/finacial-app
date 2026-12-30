#!/usr/bin/env node
/**
 * Layer-1 Antigravity PreToolUse hook guard.
 *
 * IMPORTANT:
 * - Most rules are active ONLY when process.env.HARNESS_RUN_ID is set (normal interactive chat is unaffected).
 * - Exceptions enforced in ALL sessions (interactive and harness):
 *   1. invoke_subagent explicit Model routing.
 *   2. Branch isolation: editing application code (src/, supabase/, public/, e2e/) directly on "main" is blocked.
 * - Antigravity workspace PreToolUse hooks fail open on crash/timeout, so real enforcement
 *   lives in Layer-2 scripts (contract-guard, scope-guard, floor-guard, orchestrator).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  NEVER_ALLOWED_PATTERNS,
  getRepoRoot,
  isMainModule,
  matchesPattern,
  toPosixPath,
} from './utils.mjs';

const CODE_BRANCH_GUARD_PREFIXES = ['src/', 'supabase/', 'public/', 'e2e/'];

function detectCurrentBranch(cwd) {
  try {
    return execFileSync('git', ['branch', '--show-current'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    }).trim();
  } catch {
    return '';
  }
}

const READ_ONLY_ROLES = new Set(['reviewer', 'security-reviewer', 'ui-reviewer']);
const BLOCKED_COMMAND_PATTERNS = [
  { re: /\bgit\s+push\b/i, reason: 'Unattended harness workers may never run git push.' },
  { re: /\bgit\s+reset\s+--hard\b/i, reason: 'Hard reset is blocked in harness mode.' },
  { re: /\bgit\s+(?:checkout|switch)\s+main\b/i, reason: 'Workers must stay on their feat/<id> branch, never main.' },
  { re: /\bgit\s+merge\b/i, reason: 'Only orchestrator.mjs may merge branches into main.' },
  { re: /--no-verify\b/i, reason: 'Skipping git hooks with --no-verify is forbidden.' },
];
const READ_ONLY_MUTATING_CMD_RE = /\b(?:git\s+(?:commit|add|checkout|switch|clean|reset|rebase|merge|cherry-pick)|rm\s+-|Remove-Item|del\s+|Set-Content|Add-Content|Out-File)\b/i;

const CONFIG_PROTECTED_PATHS = [
  'eslint.config.mjs',
  'next.config.ts',
  'AGENTS.md',
];

function resolveRepoRelativePath(rawPath, cwd, resolveRoot) {
  if (!path.isAbsolute(rawPath)) {
    return toPosixPath(rawPath);
  }
  const repoRoot = resolveRoot(cwd) || cwd;
  return toPosixPath(path.relative(repoRoot, rawPath));
}

export function evaluateToolCall(payload, env = process.env, opts = {}) {
  const toolName = String(payload?.toolCall?.name ?? '').toLowerCase();
  const args = payload?.toolCall?.args ?? {};
  const getBranch = opts.getCurrentBranch ?? detectCurrentBranch;
  const resolveRoot = opts.getRepoRoot ?? getRepoRoot;

  // Enforce explicit subagent model routing in all sessions (matches AGENTS.md + model-router.mjs).
  if (toolName === 'invoke_subagent') {
    const typeName = String(args.TypeName ?? '').toLowerCase();
    const model = typeof args.Model === 'string' ? args.Model.trim() : '';
    if (typeName !== 'browser' && (!model || model.toLowerCase() === 'inherit')) {
      return {
        decision: 'deny',
        reason:
          'invoke_subagent must specify an explicit Model matching AGENTS.md / scripts/harness/model-router.mjs (do not omit Model or use "inherit"): trivial -> "Gemini Helium (Low)", standard -> "Gemini Helium (Medium)", complex/high-risk/UI/review -> "Gemini Neon (High)".',
      };
    }
    return { decision: 'allow' };
  }

  // Enforce branch isolation in ALL sessions: never edit application code directly on main.
  if (toolName === 'edit_file' || toolName === 'write_file') {
    const rawPath = String(args.Path ?? args.path ?? '');
    if (rawPath) {
      const cwd = payload?.cwd || process.cwd();
      const rel = resolveRepoRelativePath(rawPath, cwd, resolveRoot);
      const isAppCode = CODE_BRANCH_GUARD_PREFIXES.some((prefix) => rel.startsWith(prefix));
      if (isAppCode) {
        const branch = getBranch(cwd);
        if (branch === 'main') {
          return {
            decision: 'deny',
            reason: `Direct code edits on "main" are blocked (${rel}). Create and switch to a feature branch first (e.g. git checkout -b feat/<slug>) per AGENTS.md §2.`,
          };
        }
      }
    }
  }

  // Interactive chats (outside orchestrator) are untouched for all other tools.
  if (!env.HARNESS_RUN_ID) {
    return { decision: 'allow' };
  }

  const role = env.HARNESS_ROLE || 'coder';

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
    const rel = resolveRepoRelativePath(rawPath, cwd, resolveRoot);

    const baseName = path.posix.basename(rel);
    if (baseName === '.env' || baseName.startsWith('.env.')) {
      return { decision: 'deny', reason: 'Workers may never modify .env* files.' };
    }
    for (const pat of NEVER_ALLOWED_PATTERNS) {
      if (matchesPattern(rel, pat)) {
        return { decision: 'deny', reason: `Harness workers may not modify protected file: ${rel}` };
      }
    }
    if (CONFIG_PROTECTED_PATHS.some((pat) => matchesPattern(rel, pat))) {
      const allowedPaths = String(env.HARNESS_ALLOWED_PATHS ?? '')
        .split(',')
        .map((s) => toPosixPath(s.trim()))
        .filter(Boolean);
      const explicitlyAllowed = allowedPaths.some((p) => matchesPattern(rel, p));
      if (!explicitlyAllowed) {
        return { decision: 'deny', reason: `Harness workers may not modify protected file without allowedPaths entry: ${rel}` };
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

export function runHookCli() {
  try {
    const raw = fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, '');
    const payload = raw.trim() ? JSON.parse(raw) : {};
    const result = evaluateToolCall(payload, process.env);
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (err) {
    process.stderr.write(`hook-guard error: ${err?.message ?? String(err)}\n`);
    if (process.env.HARNESS_RUN_ID) {
      process.stdout.write(
        `${JSON.stringify({
          decision: 'deny',
          reason: 'hook-guard parse/runtime error (fail-closed in harness mode)',
        })}\n`,
      );
    } else {
      process.stdout.write('{"decision":"allow"}\n');
    }
  }
}

if (isMainModule(import.meta.url)) {
  runHookCli();
}
