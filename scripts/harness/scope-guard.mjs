#!/usr/bin/env node
/**
 * Fail-closed diff scope validator for harness branches.
 * Enforces allowedPaths, protected paths, lockfiles, .env* ban,
 * read-only reviewer enforcement, and TDD-locked test files.
 */
import path from 'node:path';
import {
  NEVER_ALLOWED_PATTERNS,
  getRepoRoot,
  git,
  isMainModule,
  loadConfig,
  matchesPattern,
  parseArgs,
  readJson,
  toPosixPath,
} from './utils.mjs';

export function collectChangedFiles(repoRoot, baseRef = 'main') {
  const mergeBase = git(['merge-base', baseRef, 'HEAD'], { cwd: repoRoot })?.trim();
  if (!mergeBase) {
    return { ok: false, error: `No merge base found against "${baseRef}"`, files: [] };
  }
  const committed = git(['diff', '--name-only', mergeBase, 'HEAD'], { cwd: repoRoot });
  const worktree = git(['diff', '--name-only'], { cwd: repoRoot });
  const staged = git(['diff', '--cached', '--name-only'], { cwd: repoRoot });
  const untracked = git(['ls-files', '--others', '--exclude-standard'], { cwd: repoRoot });

  if (committed === null || worktree === null || staged === null || untracked === null) {
    return { ok: false, error: 'Failed reading changed files from git', files: [] };
  }

  const set = new Set();
  for (const out of [committed, worktree, staged, untracked]) {
    for (const line of out.split(/\r?\n/)) {
      const f = toPosixPath(line.trim());
      if (f) set.add(f);
    }
  }
  return { ok: true, error: null, files: Array.from(set).sort() };
}

export function checkScope({ files, feature, config, role = 'coder', allowGraphReport = true, tddModifiedFiles = null }) {
  const violations = [];
  const allowedPaths = feature.allowedPaths ?? [];
  const protectedPaths = config.protectedPaths ?? [];
  const lockfilePaths = config.lockfilePaths ?? [];
  const highRiskPaths = config.highRiskPaths ?? [];
  const tddLocked = new Set((feature.runtime?.tddLockedTests ?? []).map(toPosixPath));
  const tddModifiedSet = tddModifiedFiles !== null ? new Set(Array.from(tddModifiedFiles, toPosixPath)) : null;
  const ownRunPrefix = `harness/runs/${feature.id}/`;
  const isSoftScope = feature.softScope === true || allowedPaths.some((p) => toPosixPath(p) === 'src/**');
  const explicitNonBroad = allowedPaths.filter((p) => toPosixPath(p) !== 'src/**');

  for (const rawFile of files) {
    const file = toPosixPath(rawFile);

    // 1. Absolute bans (never allowed for workers, even if somehow listed).
    const baseName = path.posix.basename(file);
    if (baseName === '.env' || baseName.startsWith('.env.')) {
      violations.push({ rule: 'env-file-forbidden', file, reason: 'Environment secret files must never be modified or committed.' });
      continue;
    }

    if (role === 'reviewer' || role === 'security-reviewer' || role === 'ui-reviewer') {
      violations.push({ rule: 'reviewer-read-only', file, reason: `Role "${role}" must not modify any file.` });
      continue;
    }

    // 2. Disallow modifying another feature's run folder or harness contracts/config.
    if (NEVER_ALLOWED_PATTERNS.some((p) => matchesPattern(file, p))) {
      violations.push({ rule: 'harness-control-file', file, reason: 'Workers cannot modify harness contracts, queue, config, schemas, or prompts.' });
      continue;
    }
    if (file.startsWith('harness/runs/') && !file.startsWith(ownRunPrefix)) {
      violations.push({ rule: 'foreign-run-dir', file, reason: `Cannot edit another feature's run directory.` });
      continue;
    }

    // 3. Optional auto-generated graph report refresh.
    if (allowGraphReport && file === 'graphify-out/GRAPH_REPORT.md') {
      continue;
    }

    // 4. Protected paths, high-risk paths (in softScope), and lockfiles require explicit allowlist entry.
    const explicitlyAllowed = allowedPaths.some((p) => matchesPattern(file, p));
    const explicitlyAllowedNonBroad = explicitNonBroad.some((p) => matchesPattern(file, p));
    if (protectedPaths.some((p) => matchesPattern(file, p)) && !(isSoftScope ? explicitlyAllowedNonBroad : explicitlyAllowed)) {
      violations.push({ rule: 'protected-path', file, reason: 'Protected path is not explicitly listed in feature.allowedPaths.' });
      continue;
    }
    if (isSoftScope && highRiskPaths.some((p) => matchesPattern(file, p)) && !explicitlyAllowedNonBroad) {
      violations.push({ rule: 'high-risk-path', file, reason: 'High-risk path requires explicit entry in feature.allowedPaths under softScope.' });
      continue;
    }
    if (lockfilePaths.some((p) => matchesPattern(file, p)) && !(isSoftScope ? explicitlyAllowedNonBroad : explicitlyAllowed)) {
      violations.push({ rule: 'lockfile-protected', file, reason: 'Dependency manifest/lockfile is not explicitly listed in feature.allowedPaths.' });
      continue;
    }

    // 5. Test-Author may edit only test files within allowedPaths.
    if (role === 'test-author') {
      const isTestFile = /\.(test|spec)\.(ts|tsx|js|jsx|mjs)$/.test(file);
      if (!isTestFile) {
        violations.push({ rule: 'test-author-non-test', file, reason: 'Test-Author role may only edit test files (*.test.* / *.spec.*).' });
        continue;
      }
    }

    // 6. Coder cannot edit TDD-locked tests.
    if (role === 'coder' && tddLocked.has(file) && (tddModifiedSet === null || tddModifiedSet.has(file))) {
      violations.push({ rule: 'tdd-test-locked', file, reason: 'Test file is locked by Test-Author TDD phase; implement code to make it pass without editing the test.' });
      continue;
    }

    // 7. Must match feature.allowedPaths.
    if (!explicitlyAllowed) {
      violations.push({ rule: 'outside-allowed-paths', file, reason: `File is outside allowedPaths for feature "${feature.id}".` });
    }
  }

  return { ok: violations.length === 0, violations };
}

if (isMainModule(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  const repoRoot = getRepoRoot();
  if (!repoRoot) {
    console.error('scope-guard: not inside a git repository');
    process.exit(2);
  }
  if (!flags.feature) {
    console.error('Usage: node scripts/harness/scope-guard.mjs --feature <id> [--base main] [--role coder]');
    process.exit(2);
  }
  const baseRef = typeof flags.base === 'string' ? flags.base : 'main';
  const role = typeof flags.role === 'string' ? flags.role : 'coder';

  const config = loadConfig(repoRoot);
  const feature = readJson(path.join(repoRoot, 'harness', 'features', `${flags.feature}.json`));
  const changed = collectChangedFiles(repoRoot, baseRef);
  if (!changed.ok) {
    console.error(`scope-guard: ${changed.error}`);
    process.exit(2);
  }

  const res = checkScope({ files: changed.files, feature, config, role });
  if (!res.ok) {
    console.error(`scope-guard: ${res.violations.length} violation(s) for ${flags.feature}:`);
    for (const v of res.violations) {
      console.error(`  [${v.rule}] ${v.file}: ${v.reason}`);
    }
    process.exit(1);
  }
  console.log(`scope-guard: clean (${changed.files.length} changed file(s))`);
}
