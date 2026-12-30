#!/usr/bin/env node
/**
 * One-command task closeout script.
 * Runs contract-guard, scope-guard, floor-guard, canonical TDD-lock check,
 * allowlisted task/feature verification checks, conditional build, hardened
 * isolated Playwright + visual screenshots, graph:update, and atomic scoped
 * commit delegating validation to `.githooks/pre-commit`.
 *
 * Hard boundary:
 *   - NEVER flips feature status to "passing".
 *   - NEVER merges to main or pushes to origin.
 *   - NEVER uses --no-verify or blind `git add -A`.
 *
 * Usage:
 *   node scripts/harness/finish-task.mjs --feature <id> [--role coder|test-author] [--task-id T1] [--defer-feature-e2e] [--tdd-locked <path>] [--capture-screenshots] [--commit -m "msg"] [--skip-build] [--skip-e2e]
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { captureScreenshots } from './capture-screenshots.mjs';
import { verifyContractLock } from './contract-guard.mjs';
import { collectFullDiff, scanDiffForViolations } from './floor-guard.mjs';
import { checkScope, collectChangedFiles } from './scope-guard.mjs';
import {
  getControlRoot,
  getRepoRoot,
  git,
  gitExec,
  isMainModule,
  killProcessTreeAsync,
  loadConfig,
  parseArgs,
  readJson,
  readJsonSafe,
  releasePortListener,
  sha256,
  tokenizeShellCommand,
  toPosixPath,
  truncateLines,
} from './utils.mjs';

const CHECK_METACHAR_RE = /[;&|><^%`$\r\n()]/;
const ALLOWED_CHECK_PREFIX_RE = /^(?:npm|npx|node)\s+/;

export function validateCheckCommand(cmd) {
  if (typeof cmd !== 'string') {
    return { ok: false, error: 'Check command must be a string' };
  }
  const trimmed = cmd.trim();
  if (!trimmed) {
    return { ok: false, error: 'Check command must not be empty' };
  }
  if (!ALLOWED_CHECK_PREFIX_RE.test(trimmed)) {
    return { ok: false, error: `Command must start with "npm ", "npx ", or "node ": ${trimmed}` };
  }
  if (CHECK_METACHAR_RE.test(trimmed)) {
    return { ok: false, error: `Command contains disallowed shell metacharacter: ${trimmed}` };
  }
  const tokens = tokenizeShellCommand(trimmed);
  if (!Array.isArray(tokens) || tokens.length === 0) {
    return { ok: false, error: `Failed to tokenize command: ${trimmed}` };
  }
  return { ok: true, tokens };
}

export function extractFailingTestFile(output) {
  const text = String(output ?? '');
  // Vitest format: `FAIL  src/foo/bar.test.ts` or `❯ src/foo/bar.test.ts`
  const vitestMatch = text.match(/^\s*(?:FAIL|❯)\s+([^\s]+\.(?:test|spec)\.(?:[cm]?[jt]sx?))/m);
  if (vitestMatch) return toPosixPath(vitestMatch[1]);
  // Node --test format: `not ok ... - file.test.mjs` or `scripts/harness/foo.test.mjs`
  const nodeTestMatch = text.match(/(scripts\/harness\/[^\s:]+\.test\.mjs)/);
  if (nodeTestMatch) return toPosixPath(nodeTestMatch[1]);
  // Playwright format: `e2e/foo.spec.ts:12:3` or `[chromium] › e2e/foo.spec.ts`
  const pwMatch = text.match(/(e2e\/[^\s:]+\.spec\.(?:[cm]?[jt]sx?))/);
  if (pwMatch) return toPosixPath(pwMatch[1]);
  return null;
}

export function isDuplicateCoreCheck(cmd, coreRan = { validate: true, build: false }) {
  const norm = String(cmd ?? '').trim().replace(/\s+/g, ' ');
  if (coreRan.validate && /^npm run validate(?:\s|$)/.test(norm)) return true;
  if (coreRan.build && /^npm run build(?:\s|$)/.test(norm)) return true;
  return false;
}

function appendFlakeRecord(controlRoot, featureId, { command, testFile, failedTail }) {
  try {
    const runDir = path.join(controlRoot, 'harness', 'runtime', 'runs', featureId);
    fs.mkdirSync(runDir, { recursive: true });
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      featureId,
      command,
      testFile: testFile ?? null,
      failedTail: truncateLines(failedTail, 40),
    });
    fs.appendFileSync(path.join(runDir, 'flakes.jsonl'), `${line}\n`, 'utf8');
  } catch {
    // Non-fatal logging failure.
  }
}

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

function waitForUrl(url, timeoutMs = 90000, serverChild = null) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer = null;

    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (serverChild) {
        serverChild.off('exit', onExit);
      }
      if (err) reject(err);
      else resolve(value);
    };

    const onExit = (code, signal) => {
      finish(new Error(`Dev server exited early (code=${code}, signal=${signal ?? 'none'}) before responding at ${url}`));
    };

    if (serverChild) {
      if (serverChild.exitCode !== null || serverChild.killed) {
        onExit(serverChild.exitCode, serverChild.signalCode);
        return;
      }
      serverChild.once('exit', onExit);
    }

    const scheduleRetry = (reason) => {
      if (settled) return;
      if (Date.now() - started > timeoutMs) {
        finish(new Error(`Dev server did not respond with 2xx/3xx at ${url} within ${timeoutMs}ms (${reason})`));
        return;
      }
      timer = setTimeout(attempt, 1000);
    };

    const attempt = () => {
      if (settled) return;
      const req = http.get(url, (res) => {
        res.resume();
        const status = res.statusCode ?? 0;
        if (status >= 200 && status < 400) {
          finish(null, true);
        } else {
          scheduleRetry(`HTTP ${status}`);
        }
      });
      req.on('error', (err) => {
        scheduleRetry(err.message);
      });
      req.setTimeout(3000, () => req.destroy());
    };

    attempt();
  });
}

async function withDevServer({ wtPath, controlRoot, featureId, port }, fn) {
  const baseURL = `http://localhost:${port}`;
  const isWin = process.platform === 'win32';
  const runDir = path.join(controlRoot, 'harness', 'runtime', 'runs', featureId);
  fs.mkdirSync(runDir, { recursive: true });
  const logPath = path.join(runDir, 'devserver.log');
  const logFd = fs.openSync(logPath, 'w');

  const server = spawn(
    isWin ? (process.env.ComSpec || 'cmd.exe') : 'npx',
    isWin ? ['/d', '/s', '/c', 'npx', 'next', 'dev', '-p', String(port)] : ['next', 'dev', '-p', String(port)],
    {
      cwd: wtPath,
      env: {
        ...process.env,
        NODE_ENV: 'development',
        NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder-url.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key',
      },
      stdio: ['ignore', logFd, logFd],
      shell: false,
      detached: !isWin,
    }
  );

  try {
    await waitForUrl(`${baseURL}/login`, 120000, server);
    return await fn(baseURL);
  } finally {
    await killProcessTreeAsync(server.pid);
    try {
      fs.closeSync(logFd);
    } catch {
      // Already closed.
    }
    await releasePortListener(port);
  }
}

async function runPlaywrightChecks({
  wtPath,
  controlRoot,
  featureId,
  checks,
  port,
  maxFlakeRetries = 1,
  captureUiScreenshots = false,
  screenshotRoutes = ['/'],
}) {
  if (checks.length === 0 && !captureUiScreenshots) {
    return { ok: true, skipped: true, ran: [], screenshots: null };
  }

  if (checks.length === 0 && captureUiScreenshots) {
    const nextBin = path.join(
      wtPath,
      'node_modules',
      '.bin',
      process.platform === 'win32' ? 'next.cmd' : 'next'
    );
    if (!fs.existsSync(nextBin) && !fs.existsSync(path.join(wtPath, 'node_modules', 'next'))) {
      const warning = 'Next.js not installed in workspace; skipping optional UI screenshot capture';
      console.warn(`finish-task: [screenshots] ${warning}`);
      return {
        ok: true,
        skipped: true,
        ran: [],
        screenshots: {
          ok: false,
          screenshotDir: path.join(controlRoot || wtPath, 'harness', 'runtime', 'screenshots', featureId),
          files: [],
          consoleErrors: [],
          overflowDetected: false,
          warning,
        },
      };
    }
  }

  return await withDevServer({ wtPath, controlRoot, featureId, port }, async (baseURL) => {
    const ran = [];
    for (const check of checks) {
      const validation = validateCheckCommand(check.command);
      if (!validation.ok) {
        return { ok: false, skipped: false, ran, failedCheck: check, output: validation.error, screenshots: null };
      }
      const parts = validation.tokens;
      const runEnv = {
        ...process.env,
        PLAYWRIGHT_TEST_BASE_URL: baseURL,
        NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder-url.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key',
      };

      let res = runCmd(parts[0], parts.slice(1), {
        cwd: wtPath,
        env: runEnv,
        timeoutMs: 8 * 60 * 1000,
        useWinCmd: true,
      });

      if (!res.ok && maxFlakeRetries > 0) {
        const firstOutput = `${res.stdout}\n${res.stderr}\n${res.error ?? ''}`;
        const retryRes = runCmd(parts[0], parts.slice(1), {
          cwd: wtPath,
          env: runEnv,
          timeoutMs: 8 * 60 * 1000,
          useWinCmd: true,
        });
        if (retryRes.ok) {
          appendFlakeRecord(controlRoot, featureId, {
            command: check.command,
            testFile: extractFailingTestFile(firstOutput),
            failedTail: firstOutput,
          });
        }
        res = retryRes;
      }

      const output = `${res.stdout}\n${res.stderr}\n${res.error ?? ''}`;
      ran.push({ id: check.id, command: check.command, ok: res.ok, output });
      if (!res.ok) {
        return {
          ok: false,
          skipped: false,
          ran,
          failedCheck: check,
          output,
          failedTestFile: extractFailingTestFile(output),
          screenshots: null,
        };
      }
    }

    let screenshots = null;
    if (captureUiScreenshots) {
      screenshots = await captureScreenshots({
        wtPath,
        controlRoot,
        featureId,
        baseUrl: baseURL,
        routes: screenshotRoutes,
      });
      if (screenshots.warning) {
        console.warn(`finish-task: [screenshots] ${screenshots.warning}`);
      }
    }

    return { ok: true, skipped: false, ran, screenshots };
  });
}

export async function runFinishChecks({
  repoRoot,
  controlRoot,
  feature,
  taskId = null,
  deferFeatureE2e = false,
  coreRan = { validate: true, build: false },
  port = 3100,
  maxFlakeRetries = 1,
  captureUiScreenshots = false,
  runPlaywrightFn = null,
}) {
  const candidates = [];
  if (taskId) {
    const task = (feature.tasks ?? []).find((t) => t.id === taskId);
    if (task && Array.isArray(task.tests)) {
      candidates.push(...task.tests);
    }
  }
  if (!deferFeatureE2e && Array.isArray(feature.featureVerification)) {
    candidates.push(...feature.featureVerification);
  }

  const ran = [];
  const skipped = [];
  const playwrightChecks = [];

  for (const check of candidates) {
    if (check.type === 'e2e-live-db') {
      skipped.push({ id: check.id, reason: 'e2e-live-db' });
      continue;
    }
    const validation = validateCheckCommand(check.command);
    if (!validation.ok) {
      return {
        ok: false,
        ran,
        skipped,
        failedCheck: check,
        output: validation.error,
        failedTestFile: null,
      };
    }
    if (isDuplicateCoreCheck(check.command, coreRan)) {
      skipped.push({ id: check.id, reason: 'duplicate-core-check' });
      continue;
    }
    const isPlaywright =
      check.type === 'e2e-mocked' ||
      check.type === 'visual-playwright' ||
      /^npx\s+playwright\s+test(?:\s|$)/.test(check.command.trim());

    if (isPlaywright) {
      playwrightChecks.push(check);
      continue;
    }

    const res = runCmd(validation.tokens[0], validation.tokens.slice(1), {
      cwd: repoRoot,
      timeoutMs: 10 * 60 * 1000,
      useWinCmd: true,
    });
    const output = `${res.stdout}\n${res.stderr}\n${res.error ?? ''}`;
    ran.push({ id: check.id, command: check.command, ok: res.ok, output });
    if (!res.ok) {
      return {
        ok: false,
        ran,
        skipped,
        failedCheck: check,
        output,
        failedTestFile: extractFailingTestFile(output),
      };
    }
  }

  let screenshots = null;
  if (playwrightChecks.length > 0 || captureUiScreenshots) {
    const pwRunner = runPlaywrightFn ?? runPlaywrightChecks;
    let pwRes;
    try {
      pwRes = await pwRunner({
        wtPath: repoRoot,
        controlRoot: controlRoot || repoRoot,
        featureId: feature.id,
        checks: playwrightChecks,
        port,
        maxFlakeRetries,
        captureUiScreenshots,
      });
    } catch (err) {
      const output = err?.message ?? String(err);
      return {
        ok: false,
        ran,
        skipped,
        failedCheck: { id: 'playwright', command: 'npx playwright test' },
        output,
        failedTestFile: extractFailingTestFile(output),
        screenshots: null,
      };
    }
    if (Array.isArray(pwRes.ran)) ran.push(...pwRes.ran);
    screenshots = pwRes.screenshots ?? null;
    if (!pwRes.ok) {
      return {
        ok: false,
        ran,
        skipped,
        failedCheck: pwRes.failedCheck ?? { id: 'playwright', command: 'npx playwright test' },
        output: pwRes.output ?? 'Playwright check failed',
        failedTestFile: pwRes.failedTestFile ?? extractFailingTestFile(pwRes.output),
        screenshots,
      };
    }
  }

  return { ok: true, ran, skipped, screenshots };
}

function extractLockList(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.tddLockedTests)) return data.tddLockedTests;
  if (Array.isArray(data.lockedTests)) return data.lockedTests;
  if (Array.isArray(data.tests)) return data.tests;
  if (Array.isArray(data.files)) return data.files;
  return [];
}

function normalizeFileHashes(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' && v.trim()) {
      out[toPosixPath(k.trim())] = v.trim();
    }
  }
  return out;
}

function resolveTddLockInfo({ controlRoot, feature, tddLockedFlag }) {
  const canonicalLockPath = path.join(controlRoot, 'harness', 'runtime', 'runs', feature.id, 'tdd-lock.json');
  const canonicalData = readJsonSafe(canonicalLockPath, { defaultValue: null });
  const flagData = tddLockedFlag
    ? readJsonSafe(path.resolve(tddLockedFlag), { defaultValue: null })
    : null;

  const fromCanonical = extractLockList(canonicalData);
  const fromFlag = extractLockList(flagData);
  const fromFeature = Array.isArray(feature.runtime?.tddLockedTests) ? feature.runtime.tddLockedTests : [];

  const merged = new Set();
  for (const item of [...fromCanonical, ...fromFlag, ...fromFeature]) {
    if (typeof item === 'string' && item.trim()) {
      merged.add(toPosixPath(item.trim()));
    }
  }

  const tddHeadSha =
    (canonicalData && typeof canonicalData.tddHeadSha === 'string' && canonicalData.tddHeadSha.trim()) ||
    (flagData && typeof flagData.tddHeadSha === 'string' && flagData.tddHeadSha.trim()) ||
    null;

  const fileHashes = {
    ...normalizeFileHashes(flagData?.fileHashes),
    ...normalizeFileHashes(canonicalData?.fileHashes),
  };

  return {
    lockedTests: Array.from(merged),
    tddHeadSha,
    fileHashes,
  };
}

function computeDirtyFiles(wtPath) {
  const set = new Set();
  const sources = [
    git(['diff', '--name-only'], { cwd: wtPath }),
    git(['diff', '--cached', '--name-only'], { cwd: wtPath }),
    git(['ls-files', '--others', '--exclude-standard'], { cwd: wtPath }),
  ];
  for (const out of sources) {
    if (!out) continue;
    for (const line of out.split(/\r?\n/)) {
      const cleaned = toPosixPath(line.trim());
      if (cleaned) set.add(cleaned);
    }
  }
  return set;
}

function computeTddModifiedFiles({ wtPath, lockedTests, tddHeadSha, fileHashes }) {
  const modified = new Set();
  const hasHashes = fileHashes && Object.keys(fileHashes).length > 0;

  if (hasHashes) {
    const fallbackUncommitted = new Set();
    const uncommittedSources = [
      git(['diff', '--name-only'], { cwd: wtPath }),
      git(['diff', '--cached', '--name-only'], { cwd: wtPath }),
    ];
    for (const out of uncommittedSources) {
      if (!out) continue;
      for (const line of out.split(/\r?\n/)) {
        const cleaned = toPosixPath(line.trim());
        if (cleaned) fallbackUncommitted.add(cleaned);
      }
    }
    for (const file of lockedTests) {
      if (Object.prototype.hasOwnProperty.call(fileHashes, file)) {
        const absPath = path.join(wtPath, file);
        if (!fs.existsSync(absPath)) {
          modified.add(file);
        } else {
          const actualHash = sha256(fs.readFileSync(absPath, 'utf8'));
          if (actualHash !== fileHashes[file]) {
            modified.add(file);
          }
        }
      } else if (fallbackUncommitted.has(file)) {
        modified.add(file);
      }
    }
    return modified;
  }

  const sources = [
    tddHeadSha ? git(['diff', '--name-only', `${tddHeadSha}..HEAD`], { cwd: wtPath }) : null,
    git(['diff', '--name-only'], { cwd: wtPath }),
    git(['diff', '--cached', '--name-only'], { cwd: wtPath }),
  ];
  const touched = new Set();
  for (const out of sources) {
    if (!out) continue;
    for (const line of out.split(/\r?\n/)) {
      const cleaned = toPosixPath(line.trim());
      if (cleaned) touched.add(cleaned);
    }
  }
  for (const file of lockedTests) {
    if (touched.has(file)) {
      modified.add(file);
    }
  }
  return modified;
}

function writeFailureTail(controlRoot, featureId, step, output, maxLines) {
  const runDir = path.join(controlRoot, 'harness', 'runtime', 'runs', featureId);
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

function touchesHarnessFiles(files) {
  return files.some((f) => {
    const posix = toPosixPath(f);
    return posix.startsWith('scripts/harness/') || posix.startsWith('harness/');
  });
}

function isPreCommitValidationFailure(output) {
  return /\[Pre-Commit\] Validation failed!/i.test(output) || /^\s*(?:FAIL|❯)\s+[^\s]+\.(?:test|spec)\./m.test(output);
}

function stageAndCommit(wtPath, files, message, { controlRoot, featureId, maxFlakeRetries = 1 } = {}) {
  if (files.length === 0) return { ok: true, committed: false, reason: 'no changes to commit' };
  const safeFiles = files.filter((f) => {
    const base = path.posix.basename(toPosixPath(f));
    return base !== '.env' && !base.startsWith('.env.');
  });
  for (const f of safeFiles) {
    const abs = path.join(wtPath, f);
    if (fs.existsSync(abs)) {
      const addRes = git(['add', '--', f], { cwd: wtPath });
      if (addRes === null) return { ok: false, error: `git add failed for ${f}`, failedTestFile: null };
    } else {
      const rmRes = git(['add', '-u', '--', f], { cwd: wtPath });
      if (rmRes === null) return { ok: false, error: `git add -u failed for deleted file ${f}`, failedTestFile: null };
    }
  }
  const staged = (git(['diff', '--cached', '--name-only'], { cwd: wtPath }) ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (staged.length === 0) {
    return { ok: true, committed: false, reason: 'no staged changes after filtering' };
  }
  for (const s of staged) {
    const base = path.posix.basename(toPosixPath(s));
    if (base === '.env' || base.startsWith('.env.')) {
      git(['reset', 'HEAD', '--', s], { cwd: wtPath });
      return { ok: false, error: `Refusing to commit env file: ${s}`, failedTestFile: null };
    }
  }

  let commitOut = runCmd('git', ['commit', '-m', message], { cwd: wtPath, timeoutMs: 8 * 60 * 1000 });
  if (!commitOut.ok) {
    const firstOutput = `${commitOut.stdout}\n${commitOut.stderr}\n${commitOut.error ?? ''}`;
    if (maxFlakeRetries > 0 && isPreCommitValidationFailure(firstOutput)) {
      const retryOut = runCmd('git', ['commit', '-m', message], { cwd: wtPath, timeoutMs: 8 * 60 * 1000 });
      if (retryOut.ok) {
        appendFlakeRecord(controlRoot || wtPath, featureId, {
          command: 'pre-commit:validate',
          testFile: extractFailingTestFile(firstOutput),
          failedTail: firstOutput,
        });
        commitOut = retryOut;
      } else {
        const retryOutput = `${retryOut.stdout}\n${retryOut.stderr}\n${retryOut.error ?? ''}`;
        return {
          ok: false,
          error: `git commit failed (after 1 flake retry):\n${retryOutput}`,
          failedTestFile: extractFailingTestFile(retryOutput) ?? extractFailingTestFile(firstOutput),
        };
      }
    } else {
      return {
        ok: false,
        error: `git commit failed:\n${firstOutput}`,
        failedTestFile: extractFailingTestFile(firstOutput),
      };
    }
  }

  const sha = git(['rev-parse', '--short', 'HEAD'], { cwd: wtPath })?.trim() ?? null;
  return { ok: true, committed: true, sha, stagedCount: staged.length };
}

async function main() {
  const { flags } = parseArgs(process.argv.slice(2));
  const wtPath = getRepoRoot();
  if (!wtPath) {
    console.error('finish-task: not inside a git repository');
    process.exit(2);
  }
  const controlRoot = getControlRoot(wtPath) || wtPath;

  const featureId = typeof flags.feature === 'string' ? flags.feature : null;
  if (!featureId) {
    console.error('Usage: node scripts/harness/finish-task.mjs --feature <id> [--role coder|test-author] [--task-id T1] [--defer-feature-e2e] [--tdd-locked <path>] [--capture-screenshots] [--commit -m "msg"]');
    process.exit(2);
  }
  const baseRef = typeof flags.base === 'string' ? flags.base : 'main';
  const role = typeof flags.role === 'string' ? flags.role : 'coder';
  const taskId = typeof flags['task-id'] === 'string' ? flags['task-id'] : null;
  const deferFeatureE2e = Boolean(flags['defer-feature-e2e']);
  const tddLockedFlag = typeof flags['tdd-locked'] === 'string' ? flags['tdd-locked'] : null;
  const config = loadConfig(controlRoot);
  const maxFailLines = config.caps?.failureTailLines ?? 120;
  const maxFlakeRetries = config.maxFlakeRetries ?? 1;
  const feature = readJson(path.join(wtPath, 'harness', 'features', `${featureId}.json`));

  const branch = git(['branch', '--show-current'], { cwd: wtPath })?.trim() ?? '';
  if (branch === (config.mainBranch ?? 'main')) {
    console.error('finish-task: refusing to run on main branch. Switch to feat/<id>.');
    process.exit(1);
  }

  const steps = [];
  const fail = (step, output, failedTestFile = null) => {
    const tailPath = writeFailureTail(controlRoot, featureId, step, output, maxFailLines);
    steps.push({ step, ok: false });
    const summary = { ok: false, featureId, role, branch, failedStep: step, tailPath, failedTestFile, steps };
    console.error(`FINISH_RESULT: ${JSON.stringify(summary)}`);
    if (failedTestFile) {
      console.error(`FAILED_TEST_FILE=${failedTestFile}`);
    }
    console.error(truncateLines(output, maxFailLines));
    process.exit(1);
  };

  // 1. Contract lock check
  const lockCheck = verifyContractLock(feature);
  if (!lockCheck.ok) fail('contract-guard', lockCheck.errors.join('\n'));
  steps.push({ step: 'contract-guard', ok: true });

  // 2. Scope guard check (with accurate post-lock TDD modification detection, U-02)
  const changed = collectChangedFiles(wtPath, baseRef);
  if (!changed.ok) fail('scope-guard', changed.error);
  const tddLockInfo = role !== 'test-author'
    ? resolveTddLockInfo({ controlRoot, feature, tddLockedFlag })
    : { lockedTests: [], tddHeadSha: null, fileHashes: {} };
  const tddModifiedFiles = role !== 'test-author' && tddLockInfo.lockedTests.length > 0
    ? computeTddModifiedFiles({ wtPath, ...tddLockInfo })
    : null;
  const scopeRes = checkScope({ files: changed.files, feature, config, role, tddModifiedFiles });
  if (!scopeRes.ok) {
    fail('scope-guard', scopeRes.violations.map((v) => `[${v.rule}] ${v.file}: ${v.reason}`).join('\n'));
  }
  steps.push({ step: 'scope-guard', ok: true, files: changed.files.length });

  // 3. Floor guard check
  const fullDiff = collectFullDiff(wtPath, baseRef);
  if (!fullDiff.ok) fail('floor-guard', fullDiff.error);
  const floorFindings = scanDiffForViolations(fullDiff.diff);
  if (floorFindings.length > 0) {
    fail('floor-guard', floorFindings.map((f) => `[${f.rule}] ${f.file}: ${f.text}`).join('\n'));
  }
  steps.push({ step: 'floor-guard', ok: true });

  // 4. U-02 Canonical TDD lock check (fail closed if coder modifies any locked TDD test after lock)
  if (role !== 'test-author' && tddLockInfo.lockedTests.length > 0) {
    const violations = tddLockInfo.lockedTests.filter((locked) => tddModifiedFiles.has(locked));
    if (violations.length > 0) {
      fail('tdd-lock', `Locked TDD test file(s) modified:\n${violations.map((v) => `  - ${v}`).join('\n')}`);
    }
    steps.push({ step: 'tdd-lock', ok: true, count: tddLockInfo.lockedTests.length });
  }

  // Detect whether `.githooks/pre-commit` will execute authoritative validate + graph:update on commit (U-03).
  // Only delegate if there are actually dirty files to commit; otherwise run validate directly!
  const hooksPathRes = gitExec(['config', '--get', 'core.hooksPath'], { cwd: wtPath });
  const hooksPath = hooksPathRes?.ok ? hooksPathRes.stdout.trim() : '';
  const initialDirtySet = computeDirtyFiles(wtPath);
  const dirtyFilesToStage = changed.files.filter((f) => initialDirtySet.has(toPosixPath(f)));
  const delegateToPreCommit =
    Boolean(flags.commit) &&
    hooksPath === '.githooks' &&
    fs.existsSync(path.join(wtPath, '.githooks', 'pre-commit')) &&
    dirtyFilesToStage.length > 0;

  let ranCoreValidate = false;
  let ranCoreBuild = false;

  if (role !== 'test-author') {
    // 5. Direct validate when NOT delegating to `.githooks/pre-commit`
    if (!delegateToPreCommit) {
      let val = runCmd('npm', ['run', 'validate'], { cwd: wtPath, useWinCmd: true });
      if (!val.ok && maxFlakeRetries > 0) {
        const firstOutput = `${val.stdout}\n${val.stderr}\n${val.error ?? ''}`;
        const retryVal = runCmd('npm', ['run', 'validate'], { cwd: wtPath, useWinCmd: true });
        if (retryVal.ok) {
          appendFlakeRecord(controlRoot, featureId, {
            command: 'npm run validate',
            testFile: extractFailingTestFile(firstOutput),
            failedTail: firstOutput,
          });
        }
        val = retryVal;
      }
      if (!val.ok) {
        const out = `${val.stdout}\n${val.stderr}\n${val.error ?? ''}`;
        fail('validate', out, extractFailingTestFile(out));
      }
      ranCoreValidate = true;
      steps.push({ step: 'validate', ok: true });
    }

    // 6. RLS validator tests when migrations/validator touched
    if (changed.files.some((f) => f.startsWith('supabase/migrations/') || f.includes('check-rls-migrations'))) {
      const rlsTest = runCmd('node', ['--test', 'scripts/check-rls-migrations.test.mjs'], { cwd: wtPath });
      if (!rlsTest.ok) fail('rls-validator-tests', `${rlsTest.stdout}\n${rlsTest.stderr}`);
      steps.push({ step: 'rls-validator-tests', ok: true });
    }

    // 7. Auto-run full harness test suite when harness files are modified (U-13)
    if (touchesHarnessFiles(changed.files)) {
      const ht = runCmd('npm', ['run', 'test:harness'], { cwd: wtPath, useWinCmd: true });
      if (!ht.ok) {
        const out = `${ht.stdout}\n${ht.stderr}\n${ht.error ?? ''}`;
        fail('test:harness', out, extractFailingTestFile(out));
      }
      steps.push({ step: 'test:harness', ok: true });
    }

    // 8. Conditional production build
    if (!flags['skip-build'] && needsBuildForFiles(changed.files, feature)) {
      const bld = runCmd('npm', ['run', 'build'], {
        cwd: wtPath,
        env: {
          ...process.env,
          NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder-url.supabase.co',
          NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key',
        },
        timeoutMs: 10 * 60 * 1000,
        useWinCmd: true,
      });
      if (!bld.ok) fail('build', `${bld.stdout}\n${bld.stderr}\n${bld.error ?? ''}`);
      ranCoreBuild = true;
      steps.push({ step: 'build', ok: true });
    }

    // 9. Allowlisted checks (task tests[] & featureVerification[]) + Playwright + screenshots (U-11, U-15)
    const shouldCaptureScreenshots =
      !flags['skip-e2e'] &&
      ((Boolean(feature.hasUiChanges) && !deferFeatureE2e) || Boolean(flags['capture-screenshots']));

    const checkRes = await runFinishChecks({
      repoRoot: wtPath,
      controlRoot,
      feature,
      taskId,
      deferFeatureE2e: Boolean(flags['skip-e2e']) ? true : deferFeatureE2e,
      coreRan: { validate: ranCoreValidate || delegateToPreCommit, build: ranCoreBuild },
      port: config.playwrightPort ?? 3100,
      maxFlakeRetries,
      captureUiScreenshots: shouldCaptureScreenshots,
    });
    if (!checkRes.ok) {
      fail(`check:${checkRes.failedCheck.id}`, checkRes.output, checkRes.failedTestFile);
    }
    if (checkRes.ran.length > 0 || checkRes.screenshots) {
      steps.push({
        step: 'checks',
        ok: true,
        count: checkRes.ran.length,
        screenshots: checkRes.screenshots?.files?.length ?? 0,
      });
    }

    // 10. Refresh graphify report when NOT delegating to pre-commit
    if (!delegateToPreCommit && needsGraphUpdate(changed.files, feature)) {
      const gr = runCmd('npm', ['run', 'graph:update'], { cwd: wtPath, timeoutMs: 3 * 60 * 1000, useWinCmd: true });
      if (!gr.ok) fail('graph:update', `${gr.stdout}\n${gr.stderr}\n${gr.error ?? ''}`);
      steps.push({ step: 'graph:update', ok: true });
    }
  }

  // 11. Optional scoped commit (single unforgeable pre-commit validate + graph:update when hooksActive)
  let commitResult = null;
  if (flags.commit) {
    const msg = typeof flags.m === 'string' && flags.m.trim().length > 0
      ? flags.m.trim()
      : `${role === 'test-author' ? 'test' : 'feat'}(${featureId}): checkpoint verified harness task`;
    const postChanged = collectChangedFiles(wtPath, baseRef);
    if (!postChanged.ok) fail('collect-post-changes', postChanged.error);
    const dirtySet = new Set([
      ...(git(['diff', '--name-only'], { cwd: wtPath }) ?? '').split(/\r?\n/),
      ...(git(['diff', '--cached', '--name-only'], { cwd: wtPath }) ?? '').split(/\r?\n/),
      ...(git(['ls-files', '--others', '--exclude-standard'], { cwd: wtPath }) ?? '').split(/\r?\n/),
    ].map((s) => toPosixPath(s.trim())).filter(Boolean));
    const filesToStage = postChanged.files.filter((f) => dirtySet.has(toPosixPath(f)));
    commitResult = stageAndCommit(wtPath, filesToStage, msg, {
      controlRoot,
      featureId,
      maxFlakeRetries,
    });
    if (!commitResult.ok) fail('git-commit', commitResult.error, commitResult.failedTestFile);
    steps.push({ step: 'git-commit', ok: true, ...commitResult });
  }

  const summary = { ok: true, featureId, role, branch, delegateToPreCommit, steps, commit: commitResult };
  console.log(`FINISH_RESULT: ${JSON.stringify(summary)}`);
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(`finish-task: unexpected error: ${err.message}`);
    process.exit(1);
  });
}
