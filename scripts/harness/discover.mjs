#!/usr/bin/env node
/**
 * Zero-dependency deterministic hygiene discovery scanner (U-18).
 * Opt-in only: generates schema-compliant draft feature contracts into
 * harness/features/auto-<kind>-<slug>.json when queue drains.
 *
 * Hard safety boundaries:
 *   - Zero new npm dependencies.
 *   - Enforces WIP cap on `chore/auto-*` branches.
 *   - Enforces cooldown & 30-day deduplication ledger.
 *   - Strictly excludes high-risk paths.
 *   - Never auto-mutates package.json or merges/pushes.
 *
 * Usage:
 *   node scripts/harness/discover.mjs [--autolock]
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { computeContractHash, validateFeatureSchema } from './contract-guard.mjs';
import {
  getRepoRoot,
  git,
  isMainModule,
  loadConfig,
  parseArgs,
  readJsonSafe,
  toPosixPath,
  writeJsonAtomic,
} from './utils.mjs';

const HIGH_RISK_EXCLUSIONS = [
  'supabase/',
  'src/proxy.ts',
  'AuthProvider.tsx',
  'src/app/api/',
  'transactionStore.ts',
  'next.config.ts',
];

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function isExcludedHighRisk(relPath) {
  const posix = toPosixPath(relPath);
  return HIGH_RISK_EXCLUSIONS.some((ex) => {
    if (ex.endsWith('/')) return posix.startsWith(ex) || posix.includes(`/${ex}`);
    return posix === ex || posix.endsWith(`/${ex}`) || posix.includes(ex);
  });
}

function toSlug(raw) {
  return String(raw || '')
    .replace(/\.[^.]+$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 42);
}

function buildAutoId(kind, name) {
  const slug = toSlug(name) || 'item';
  const raw = `auto-${kind}-${slug}`.replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/-$/, '');
  return raw.slice(0, 61);
}

function countOpenAutoBranches(repoRoot) {
  const out = git(['branch', '--list', 'chore/auto-*'], { cwd: repoRoot });
  if (!out) return 0;
  return out
    .split(/\r?\n/)
    .map((line) => line.replace(/^\*?\s+/, '').trim())
    .filter(Boolean).length;
}

function scanUntestedModules(repoRoot) {
  const targets = [];
  for (const dirRel of ['src/lib', 'src/hooks']) {
    const absDir = path.join(repoRoot, dirRel);
    if (!fs.existsSync(absDir)) continue;
    const entries = fs.readdirSync(absDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const name = entry.name;
      if (!name.endsWith('.ts')) continue;
      if (name.endsWith('.test.ts') || name.endsWith('.test.tsx') || name.endsWith('.d.ts')) continue;
      const rel = toPosixPath(path.join(dirRel, name));
      if (isExcludedHighRisk(rel)) continue;
      const base = name.slice(0, -3);
      const testTs = path.join(absDir, `${base}.test.ts`);
      const testTsx = path.join(absDir, `${base}.test.tsx`);
      if (!fs.existsSync(testTs) && !fs.existsSync(testTsx)) {
        targets.push({
          kind: 'test',
          sourceFile: rel,
          testFile: toPosixPath(path.join(dirRel, `${base}.test.ts`)),
          fingerprint: `untested:${rel}`,
        });
      }
    }
  }
  return targets;
}

function scanRecurringFlakes(repoRoot) {
  const runsDir = path.join(repoRoot, 'harness', 'runtime', 'runs');
  if (!fs.existsSync(runsDir)) return [];
  const counts = new Map();

  for (const entry of fs.readdirSync(runsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const flakePath = path.join(runsDir, entry.name, 'flakes.jsonl');
    if (!fs.existsSync(flakePath)) continue;
    let content = '';
    try {
      content = fs.readFileSync(flakePath, 'utf8');
    } catch {
      continue;
    }
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const rec = JSON.parse(trimmed);
        const testFile = rec?.testFile ? toPosixPath(String(rec.testFile)) : null;
        if (!testFile || isExcludedHighRisk(testFile)) continue;
        counts.set(testFile, (counts.get(testFile) ?? 0) + 1);
      } catch {
        // Ignore malformed JSONL lines.
      }
    }
  }

  const results = [];
  for (const [testFile, count] of counts.entries()) {
    if (count >= 2) {
      results.push({
        kind: 'flake',
        testFile,
        count,
        fingerprint: `flake:${testFile}`,
      });
    }
  }
  return results;
}

function scanNpmAudit(repoRoot) {
  try {
    const isWin = process.platform === 'win32';
    const bin = isWin ? (process.env.ComSpec || 'cmd.exe') : 'npm';
    const args = isWin
      ? ['/d', '/s', '/c', 'npm', 'audit', '--omit=dev', '--json']
      : ['audit', '--omit=dev', '--json'];
    const res = spawnSync(bin, args, {
      cwd: repoRoot,
      encoding: 'utf8',
      shell: false,
      timeout: 30000,
      maxBuffer: 10 * 1024 * 1024,
    });
    if (!res.stdout) return null;
    const parsed = JSON.parse(res.stdout);
    const vulns = parsed?.metadata?.vulnerabilities ?? null;
    return vulns
      ? {
          info: vulns.info ?? 0,
          low: vulns.low ?? 0,
          moderate: vulns.moderate ?? 0,
          high: vulns.high ?? 0,
          critical: vulns.critical ?? 0,
          total: vulns.total ?? 0,
        }
      : null;
  } catch {
    return null;
  }
}

function buildUntestedModuleContract(item) {
  const id = buildAutoId('test', path.posix.basename(item.sourceFile));
  return {
    schemaVersion: 1,
    id,
    title: `Add colocated unit tests for ${item.sourceFile}`,
    risk: 'low',
    hasUiChanges: false,
    useTddTestAuthor: false,
    dependsOn: [],
    lockedAt: null,
    contractHash: null,
    goal: `Add deterministic Vitest unit tests covering all public exports and edge cases of ${item.sourceFile}.`,
    requiredOutputs: [item.testFile],
    allowedPaths: [item.testFile],
    requiresBuild: false,
    requiresGraphUpdate: false,
    tasks: [
      {
        id: 'T1',
        title: `Write unit tests covering public exports of ${item.sourceFile}`,
        complexity: 'standard',
        description: `Create colocated Vitest suite testing exported helpers, boundary conditions, and error paths in ${item.sourceFile}.`,
        requiredFeatures: [`Covers public exports in ${item.sourceFile}`],
        expectedOutput: `Passing Vitest test suite in ${item.testFile}`,
        filesLikelyTouched: [item.testFile],
        tests: [
          {
            id: 'V1',
            type: 'unit',
            command: `npx vitest run ${item.testFile}`,
            expected: 'All unit tests pass with 0 warnings',
            tested: false,
            status: 'failing',
          },
        ],
        tested: false,
        status: 'failing',
      },
    ],
    featureVerification: [
      {
        id: 'FV1',
        type: 'validate',
        command: 'npm run validate',
        expected: 'Full validation passes cleanly',
        tested: false,
        status: 'failing',
      },
    ],
    runtime: {
      status: 'failing',
      tested: false,
      attempts: 0,
      reviewRounds: 0,
      branch: null,
      baseCommit: null,
      mergedCommit: null,
      lastErrorFingerprint: null,
      blockedReason: null,
      updatedAt: null,
    },
  };
}

function buildFlakeFixContract(item) {
  const id = buildAutoId('flake', path.posix.basename(item.testFile));
  return {
    schemaVersion: 1,
    id,
    title: `Stabilize flaky test ${item.testFile}`,
    risk: 'low',
    hasUiChanges: false,
    useTddTestAuthor: false,
    dependsOn: [],
    lockedAt: null,
    contractHash: null,
    goal: `Eliminate timing or state flakiness in ${item.testFile} (observed ${item.count} flakes in runtime logs).`,
    requiredOutputs: [item.testFile],
    allowedPaths: [item.testFile],
    requiresBuild: false,
    requiresGraphUpdate: false,
    tasks: [
      {
        id: 'T1',
        title: `Eliminate flakiness in ${item.testFile}`,
        complexity: 'standard',
        description: `Inspect and stabilize non-deterministic assertions, timers, or shared state in ${item.testFile}.`,
        requiredFeatures: [`Deterministic repeated execution of ${item.testFile}`],
        expectedOutput: `Stable passing test suite in ${item.testFile}`,
        filesLikelyTouched: [item.testFile],
        tests: [
          {
            id: 'V1',
            type: 'unit',
            command: `npx vitest run ${item.testFile}`,
            expected: 'Test file passes deterministically with 0 warnings',
            tested: false,
            status: 'failing',
          },
        ],
        tested: false,
        status: 'failing',
      },
    ],
    featureVerification: [
      {
        id: 'FV1',
        type: 'validate',
        command: 'npm run validate',
        expected: 'Full validation passes cleanly',
        tested: false,
        status: 'failing',
      },
    ],
    runtime: {
      status: 'failing',
      tested: false,
      attempts: 0,
      reviewRounds: 0,
      branch: null,
      baseCommit: null,
      mergedCommit: null,
      lastErrorFingerprint: null,
      blockedReason: null,
      updatedAt: null,
    },
  };
}

export function runDiscovery({ repoRoot, config = {}, autolock = false }) {
  const maxOpenBranches = config.discover?.maxOpenBranches ?? 3;
  const cooldownHours = config.discover?.cooldownHours ?? 24;
  const openAutoBranches = countOpenAutoBranches(repoRoot);

  if (openAutoBranches >= maxOpenBranches) {
    return { created: [], skippedReason: 'wip_cap_reached', openAutoBranches, auditSummary: null };
  }

  const ledgerPath = path.join(repoRoot, 'harness', 'runtime', 'discover-seen.json');
  const rawLedger = readJsonSafe(ledgerPath, { defaultValue: { lastRunAt: null, seen: {} } });
  const ledger = rawLedger && typeof rawLedger === 'object'
    ? {
        lastRunAt: rawLedger.lastRunAt ?? null,
        seen: rawLedger.seen && typeof rawLedger.seen === 'object' ? { ...rawLedger.seen } : {},
      }
    : { lastRunAt: null, seen: {} };

  const now = Date.now();
  if (ledger.lastRunAt) {
    const lastMs = Date.parse(ledger.lastRunAt);
    if (Number.isFinite(lastMs) && now - lastMs < cooldownHours * 3600 * 1000) {
      return { created: [], skippedReason: 'cooldown_active', openAutoBranches, auditSummary: null };
    }
  }

  // Prune ledger entries older than 30 days.
  for (const [key, ts] of Object.entries(ledger.seen)) {
    const entryMs = Date.parse(ts);
    if (!Number.isFinite(entryMs) || now - entryMs > THIRTY_DAYS_MS) {
      delete ledger.seen[key];
    }
  }

  const remainingSlots = Math.max(0, maxOpenBranches - openAutoBranches);
  const candidates = [
    ...scanRecurringFlakes(repoRoot).map((item) => ({ item, build: buildFlakeFixContract })),
    ...scanUntestedModules(repoRoot).map((item) => ({ item, build: buildUntestedModuleContract })),
  ];

  const featuresDir = path.join(repoRoot, 'harness', 'features');
  fs.mkdirSync(featuresDir, { recursive: true });

  const created = [];
  for (const { item, build } of candidates) {
    if (created.length >= remainingSlots) break;
    if (ledger.seen[item.fingerprint]) continue;

    const draft = build(item);
    const outPath = path.join(featuresDir, `${draft.id}.json`);
    if (fs.existsSync(outPath)) continue;

    const schemaErrors = validateFeatureSchema(draft);
    if (schemaErrors.length > 0) {
      continue;
    }

    if (autolock) {
      draft.lockedAt = new Date().toISOString();
      draft.contractHash = computeContractHash(draft);
    }

    writeJsonAtomic(outPath, draft);
    ledger.seen[item.fingerprint] = new Date(now).toISOString();
    created.push({
      id: draft.id,
      kind: item.kind,
      path: toPosixPath(path.relative(repoRoot, outPath)),
      locked: Boolean(autolock),
    });
  }

  const auditSummary = scanNpmAudit(repoRoot);
  ledger.lastRunAt = new Date(now).toISOString();
  writeJsonAtomic(ledgerPath, ledger);

  return {
    created,
    skippedReason: null,
    openAutoBranches,
    auditSummary,
  };
}

if (isMainModule(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  const repoRoot = getRepoRoot();
  if (!repoRoot) {
    console.error('discover: not inside a git repository');
    process.exit(2);
  }
  const config = loadConfig(repoRoot);
  const result = runDiscovery({
    repoRoot,
    config,
    autolock: Boolean(flags.autolock),
  });
  console.log(`DISCOVER_RESULT: ${JSON.stringify(result)}`);
}
