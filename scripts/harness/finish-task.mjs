#!/usr/bin/env node
/**
 * One-command task closeout script.
 * Runs contract-guard, scope-guard, floor-guard, validate, optional build,
 * optional isolated mocked Playwright, optional graph:update, and scoped commit.
 *
 * Hard boundary:
 *   - NEVER flips feature status to "passing".
 *   - NEVER merges to main or pushes to origin.
 *   - NEVER uses --no-verify or blind `git add -A`.
 *
 * Usage:
 *   node scripts/harness/finish-task.mjs --feature <id> [--role coder|test-author] [--commit -m "msg"] [--skip-build] [--skip-e2e]
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { verifyContractLock } from './contract-guard.mjs';
import { collectFullDiff, scanDiffForViolations } from './floor-guard.mjs';
import { checkScope, collectChangedFiles } from './scope-guard.mjs';
import {
  getRepoRoot,
  git,
  isMainModule,
  killProcessTree,
  loadConfig,
  parseArgs,
  readJson,
  toPosixPath,
  truncateLines,
} from './utils.mjs';

function runCmd(cmd, args, { cwd, env = process.env, timeoutMs = 10 * 60 * 1000, useWinCmd = false } = {}) {
  const wrapCmd = useWinCmd && process.platform === 'win32';
  const bin = wrapCmd ? (process.env.ComSpec || 'cmd.exe') : cmd;
  const finalArgs = wrapCmd ? ['/d', '/s', '/c', cmd, ...args] : args;
  const res = spawnSync(bin, finalArgs, {
    cwd,
    env,
    encoding: 'utf8',
    shell: false,
    timeout: timeoutMs,
    maxBuffer: 20 * 1024 * 1024,
  });
  return {
    ok: res.status === 0 && !res.error,
    status: res.status ?? -1,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? '',
    error: res.error ? res.error.message : null,
  };
}

function waitForUrl(url, timeoutMs = 90000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve(true);
      });
      req.on('error', () => {
        if (Date.now() - started > timeoutMs) {
          reject(new Error(`Dev server did not respond at ${url} within ${timeoutMs}ms`));
          return;
        }
        setTimeout(attempt, 1000);
      });
      req.setTimeout(3000, () => req.destroy());
    };
    attempt();
  });
}

async function runPlaywrightChecks({ repoRoot, feature, port }) {
  const e2eChecks = (feature.featureVerification ?? []).filter(
    (c) => (c.type === 'e2e-mocked' || c.type === 'visual-playwright') && /^npx playwright test\b/.test(c.command.trim())
  );
  if (e2eChecks.length === 0) return { ok: true, skipped: true, ran: [] };

  const baseURL = `http://localhost:${port}`;
  const isWin = process.platform === 'win32';
  const server = spawn(
    isWin ? (process.env.ComSpec || 'cmd.exe') : 'npx',
    isWin ? ['/d', '/s', '/c', 'npx', 'next', 'dev', '-p', String(port)] : ['next', 'dev', '-p', String(port)],
    {
      cwd: repoRoot,
      env: {
        ...process.env,
        NODE_ENV: 'development',
        NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder-url.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key',
      },
      stdio: 'ignore',
      shell: false,
      detached: !isWin,
    }
  );

  const ran = [];
  try {
    await waitForUrl(`${baseURL}/login`, 120000);
    for (const check of e2eChecks) {
      const parts = check.command.trim().split(/\s+/);
      const res = runCmd(parts[0], parts.slice(1), {
        cwd: repoRoot,
        env: { ...process.env, PLAYWRIGHT_TEST_BASE_URL: baseURL },
        timeoutMs: 8 * 60 * 1000,
        useWinCmd: true,
      });
      ran.push({ id: check.id, command: check.command, ok: res.ok, output: `${res.stdout}\n${res.stderr}` });
      if (!res.ok) {
        return { ok: false, skipped: false, ran, failedCheck: check, output: `${res.stdout}\n${res.stderr}` };
      }
    }
    return { ok: true, skipped: false, ran };
  } finally {
    killProcessTree(server.pid);
  }
}

function writeFailureTail(repoRoot, featureId, step, output, maxLines) {
  const runDir = path.join(repoRoot, 'harness', 'runs', featureId);
  fs.mkdirSync(runDir, { recursive: true });
  const tail = truncateLines(output, maxLines);
  const target = path.join(runDir, 'last-failure.txt');
  fs.writeFileSync(target, `STEP: ${step}\nTIMESTAMP: ${new Date().toISOString()}\n---\n${tail}\n`, 'utf8');
  return target;
}

function needsBuildForFiles(files, feature) {
  if (feature.requiresBuild) return true;
  return files.some((f) =>
    f.startsWith('src/app/') ||
    f === 'src/proxy.ts' ||
    f === 'next.config.ts' ||
    f === 'tsconfig.json' ||
    f === 'package.json'
  );
}

function needsGraphUpdate(files, feature) {
  if (!feature.requiresGraphUpdate) return false;
  return files.some((f) => f.startsWith('src/') || f.startsWith('supabase/'));
}

function stageAndCommit(repoRoot, files, message) {
  if (files.length === 0) return { ok: true, committed: false, reason: 'no changes to commit' };
  const safeFiles = files.filter((f) => {
    const base = path.posix.basename(toPosixPath(f));
    return base !== '.env' && !base.startsWith('.env.');
  });
  for (const f of safeFiles) {
    const abs = path.join(repoRoot, f);
    if (fs.existsSync(abs)) {
      const addRes = git(['add', '--', f], { cwd: repoRoot });
      if (addRes === null) return { ok: false, error: `git add failed for ${f}` };
    } else {
      const rmRes = git(['add', '-u', '--', f], { cwd: repoRoot });
      if (rmRes === null) return { ok: false, error: `git add -u failed for deleted file ${f}` };
    }
  }
  const staged = (git(['diff', '--cached', '--name-only'], { cwd: repoRoot }) ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (staged.length === 0) {
    return { ok: true, committed: false, reason: 'no staged changes after filtering' };
  }
  for (const s of staged) {
    const base = path.posix.basename(toPosixPath(s));
    if (base === '.env' || base.startsWith('.env.')) {
      git(['reset', 'HEAD', '--', s], { cwd: repoRoot });
      return { ok: false, error: `Refusing to commit env file: ${s}` };
    }
  }
  const commitOut = runCmd('git', ['commit', '-m', message], { cwd: repoRoot, timeoutMs: 5 * 60 * 1000 });
  if (!commitOut.ok) {
    return { ok: false, error: `git commit failed:\n${commitOut.stdout}\n${commitOut.stderr}` };
  }
  const sha = git(['rev-parse', '--short', 'HEAD'], { cwd: repoRoot })?.trim() ?? null;
  return { ok: true, committed: true, sha, stagedCount: staged.length };
}

async function main() {
  const { flags } = parseArgs(process.argv.slice(2));
  const repoRoot = getRepoRoot();
  if (!repoRoot) {
    console.error('finish-task: not inside a git repository');
    process.exit(2);
  }
  const featureId = typeof flags.feature === 'string' ? flags.feature : null;
  if (!featureId) {
    console.error('Usage: node scripts/harness/finish-task.mjs --feature <id> [--role coder|test-author] [--commit -m "msg"]');
    process.exit(2);
  }
  const baseRef = typeof flags.base === 'string' ? flags.base : 'main';
  const role = typeof flags.role === 'string' ? flags.role : 'coder';
  const config = loadConfig(repoRoot);
  const maxFailLines = config.caps?.failureTailLines ?? 120;
  const feature = readJson(path.join(repoRoot, 'harness', 'features', `${featureId}.json`));

  const branch = git(['branch', '--show-current'], { cwd: repoRoot })?.trim() ?? '';
  if (branch === (config.mainBranch ?? 'main')) {
    console.error('finish-task: refusing to run on main branch. Switch to feat/<id>.');
    process.exit(1);
  }

  const steps = [];
  const fail = (step, output) => {
    const tailPath = writeFailureTail(repoRoot, featureId, step, output, maxFailLines);
    steps.push({ step, ok: false });
    const summary = { ok: false, featureId, role, branch, failedStep: step, tailPath, steps };
    console.error(`FINISH_RESULT: ${JSON.stringify(summary)}`);
    console.error(truncateLines(output, maxFailLines));
    process.exit(1);
  };

  // 1. Contract lock check
  const lockCheck = verifyContractLock(feature);
  if (!lockCheck.ok) fail('contract-guard', lockCheck.errors.join('\n'));
  steps.push({ step: 'contract-guard', ok: true });

  // 2. Scope guard check
  const changed = collectChangedFiles(repoRoot, baseRef);
  if (!changed.ok) fail('scope-guard', changed.error);
  const scopeRes = checkScope({ files: changed.files, feature, config, role });
  if (!scopeRes.ok) {
    fail('scope-guard', scopeRes.violations.map((v) => `[${v.rule}] ${v.file}: ${v.reason}`).join('\n'));
  }
  steps.push({ step: 'scope-guard', ok: true, files: changed.files.length });

  // 3. Floor guard check
  const fullDiff = collectFullDiff(repoRoot, baseRef);
  if (!fullDiff.ok) fail('floor-guard', fullDiff.error);
  const floorFindings = scanDiffForViolations(fullDiff.diff);
  if (floorFindings.length > 0) {
    fail('floor-guard', floorFindings.map((f) => `[${f.rule}] ${f.file}: ${f.text}`).join('\n'));
  }
  steps.push({ step: 'floor-guard', ok: true });

  if (role !== 'test-author') {
    // 4. Full deterministic validate (eslint + tsc + vitest + check:rls)
    const val = runCmd('npm', ['run', 'validate'], { cwd: repoRoot, useWinCmd: true });
    if (!val.ok) fail('validate', `${val.stdout}\n${val.stderr}\n${val.error ?? ''}`);
    steps.push({ step: 'validate', ok: true });

    // 5. RLS validator tests when migrations/validator touched
    if (changed.files.some((f) => f.startsWith('supabase/migrations/') || f.includes('check-rls-migrations'))) {
      const rlsTest = runCmd('node', ['--test', 'scripts/check-rls-migrations.test.mjs'], { cwd: repoRoot });
      if (!rlsTest.ok) fail('rls-validator-tests', `${rlsTest.stdout}\n${rlsTest.stderr}`);
      steps.push({ step: 'rls-validator-tests', ok: true });
    }

    // 6. Conditional production build
    if (!flags['skip-build'] && needsBuildForFiles(changed.files, feature)) {
      const bld = runCmd('npm', ['run', 'build'], {
        cwd: repoRoot,
        env: {
          ...process.env,
          NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder-url.supabase.co',
          NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key',
        },
        timeoutMs: 10 * 60 * 1000,
        useWinCmd: true,
      });
      if (!bld.ok) fail('build', `${bld.stdout}\n${bld.stderr}\n${bld.error ?? ''}`);
      steps.push({ step: 'build', ok: true });
    }

    // 7. Isolated mocked Playwright E2E
    if (!flags['skip-e2e']) {
      const pw = await runPlaywrightChecks({
        repoRoot,
        feature,
        port: config.playwrightPort ?? 3100,
      });
      if (!pw.ok) fail(`playwright:${pw.failedCheck.id}`, pw.output);
      if (!pw.skipped) steps.push({ step: 'playwright', ok: true, count: pw.ran.length });
    }

    // 8. Refresh graphify report if app runtime or SQL changed
    if (needsGraphUpdate(changed.files, feature)) {
      const gr = runCmd('npm', ['run', 'graph:update'], { cwd: repoRoot, timeoutMs: 3 * 60 * 1000, useWinCmd: true });
      if (!gr.ok) fail('graph:update', `${gr.stdout}\n${gr.stderr}\n${gr.error ?? ''}`);
      steps.push({ step: 'graph:update', ok: true });
    }
  }

  // 9. Optional scoped commit
  let commitResult = null;
  if (flags.commit) {
    const msg = typeof flags.m === 'string' && flags.m.trim().length > 0
      ? flags.m.trim()
      : `${role === 'test-author' ? 'test' : 'feat'}(${featureId}): checkpoint verified harness task`;
    const postChanged = collectChangedFiles(repoRoot, baseRef);
    if (!postChanged.ok) fail('collect-post-changes', postChanged.error);
    // Filter to dirty/untracked files only (avoid re-adding already committed paths).
    const dirtySet = new Set([
      ...(git(['diff', '--name-only'], { cwd: repoRoot }) ?? '').split(/\r?\n/),
      ...(git(['diff', '--cached', '--name-only'], { cwd: repoRoot }) ?? '').split(/\r?\n/),
      ...(git(['ls-files', '--others', '--exclude-standard'], { cwd: repoRoot }) ?? '').split(/\r?\n/),
    ].map((s) => toPosixPath(s.trim())).filter(Boolean));
    const filesToStage = postChanged.files.filter((f) => dirtySet.has(toPosixPath(f)));
    commitResult = stageAndCommit(repoRoot, filesToStage, msg);
    if (!commitResult.ok) fail('git-commit', commitResult.error);
    steps.push({ step: 'git-commit', ok: true, ...commitResult });
  }

  const summary = { ok: true, featureId, role, branch, steps, commit: commitResult };
  console.log(`FINISH_RESULT: ${JSON.stringify(summary)}`);
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(`finish-task: unexpected error: ${err.message}`);
    process.exit(1);
  });
}
