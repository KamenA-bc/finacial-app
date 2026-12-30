import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import test from 'node:test';
import {
  computeContractHash,
  isValidStatusTransition,
  validateFeatureSchema,
  validateQueueSchema,
  verifyContractLock,
} from './contract-guard.mjs';
import { runDiscovery } from './discover.mjs';
import {
  extractFailingTestFile,
  isDuplicateCoreCheck,
  validateCheckCommand,
} from './finish-task.mjs';
import { detectModifiedExistingTests, scanDiffForViolations } from './floor-guard.mjs';
import { evaluateToolCall } from './hook-guard.mjs';
import { resolveEffectiveComplexity, selectModel } from './model-router.mjs';
import { checkScope } from './scope-guard.mjs';
import {
  NEVER_ALLOWED_PATTERNS,
  matchesPattern,
  readJsonSafe,
  repairTrailingJsonl,
  writeJsonAtomic,
} from './utils.mjs';

const TEST_CONFIG = {
  protectedPaths: ['.env', '.env.', '.githooks/', '.github/', '.agents/hooks.json', 'eslint.config.mjs', 'next.config.ts', 'scripts/harness/', 'AGENTS.md'],
  lockfilePaths: ['package.json', 'package-lock.json'],
  highRiskPaths: ['supabase/migrations/', 'src/proxy.ts', 'src/components/auth/AuthProvider.tsx', 'src/app/api/', 'src/store/transactionStore.ts', 'next.config.ts'],
  models: { fast: 'm-fast', balanced: 'm-bal', strong: 'm-strong', strongXHigh: 'm-xhigh' },
};

function makeSampleFeature(overrides = {}) {
  return {
    schemaVersion: 1,
    id: 'sample-button',
    title: 'Sample UI button',
    risk: 'low',
    hasUiChanges: true,
    useTddTestAuthor: false,
    dependsOn: [],
    lockedAt: null,
    contractHash: null,
    goal: 'Add a simple button with accessible label and test.',
    requiredOutputs: ['Button rendered with aria-label'],
    allowedPaths: ['src/components/ui/'],
    requiresBuild: false,
    requiresGraphUpdate: true,
    tasks: [
      {
        id: 'T1',
        title: 'Add button label',
        complexity: 'trivial',
        description: 'Render accessible button label in UI component.',
        requiredFeatures: ['Accessible label', '44px touch target'],
        expectedOutput: 'Unit test passes for accessible button role.',
        filesLikelyTouched: ['src/components/ui/Sample.tsx'],
        tests: [
          {
            id: 'T1-unit',
            type: 'unit',
            command: 'npx vitest run src/components/ui/Sample.test.tsx',
            expected: 'Test exits 0',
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
        id: 'F-validate',
        type: 'validate',
        command: 'npm run validate',
        expected: 'All checks pass',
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
    ...overrides,
  };
}

test('contract-guard validates schema, lockedAt ISO, queue schema, detects tampering, and enforces transitions', () => {
  const f = makeSampleFeature();
  assert.deepEqual(validateFeatureSchema(f), []);
  assert.equal(verifyContractLock(f).ok, false);

  // lockedAt ISO validation
  assert.deepEqual(validateFeatureSchema({ ...f, lockedAt: '2026-12-30T12:00:00.000Z' }), []);
  assert.ok(validateFeatureSchema({ ...f, lockedAt: 'not-an-iso-date' }).some((e) => e.includes('lockedAt')));
  assert.ok(validateFeatureSchema({ ...f, lockedAt: 12345 }).some((e) => e.includes('lockedAt')));

  // validateQueueSchema
  assert.deepEqual(validateQueueSchema({ schemaVersion: 1, updatedAt: null, features: [{ id: 'a' }, { id: 'b' }] }), []);
  assert.ok(validateQueueSchema(null).length > 0);
  assert.ok(validateQueueSchema({ schemaVersion: 2, features: [] }).some((e) => e.includes('schemaVersion')));
  assert.ok(validateQueueSchema({ schemaVersion: 1, features: [{ id: 'dup' }, { id: 'dup' }] }).some((e) => e.includes('duplicate')));
  assert.ok(validateQueueSchema({ schemaVersion: 1, features: [{ id: '' }] }).some((e) => e.includes('non-empty')));

  f.contractHash = computeContractHash(f);
  assert.equal(verifyContractLock(f).ok, true);

  // Runtime mutable fields do NOT invalidate contractHash.
  f.runtime.attempts = 2;
  f.runtime.status = 'passing';
  f.runtime.tested = true;
  assert.equal(verifyContractLock(f).ok, true);

  // Tampering with goal/tests invalidates lock.
  f.tasks[0].tests[0].command = 'echo ok';
  assert.equal(verifyContractLock(f).ok, false);

  assert.equal(isValidStatusTransition('failing', 'passing'), true);
  assert.equal(isValidStatusTransition('failing', 'blocked'), true);
  assert.equal(isValidStatusTransition('passing', 'failing'), false);
  assert.equal(isValidStatusTransition('blocked', 'failing'), false);
  assert.equal(isValidStatusTransition('blocked', 'failing', { allowHumanUnblock: true }), true);
});

test('matchesPattern handles zero-segment and nested globstars', () => {
  assert.equal(matchesPattern('src/foo.ts', 'src/**/*.ts'), true);
  assert.equal(matchesPattern('src/a/b/c/foo.ts', 'src/**/*.ts'), true);
  assert.equal(matchesPattern('src/foo.tsx', 'src/**/*.ts'), false);
  assert.equal(matchesPattern('foo.ts', '**/*.ts'), true);
  assert.equal(matchesPattern('src/nested/foo.ts', '**/*.ts'), true);
  assert.equal(matchesPattern('supabase/migrations/001.sql', 'supabase/migrations/'), true);
  assert.equal(matchesPattern('.env.local', '.env.*'), true);
});

test('writeJsonAtomic survives NTFS EBUSY/EPERM, creates .bak, readJsonSafe falls back, repairTrailingJsonl truncates partial line', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-fs-'));
  const origRename = fs.renameSync;
  try {
    const file = path.join(tmp, 'state.json');
    writeJsonAtomic(file, { version: 1, ok: true });
    assert.deepEqual(readJsonSafe(file), { version: 1, ok: true });

    // Simulate EBUSY then EPERM before succeeding while creating .bak.
    let calls = 0;
    fs.renameSync = (...args) => {
      calls += 1;
      if (calls === 1) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
      if (calls === 2) throw Object.assign(new Error('perm'), { code: 'EPERM' });
      return origRename(...args);
    };
    writeJsonAtomic(file, { version: 2, ok: true }, { backup: true });
    fs.renameSync = origRename;

    assert.equal(calls, 3);
    assert.deepEqual(readJsonSafe(file), { version: 2, ok: true });
    assert.deepEqual(JSON.parse(fs.readFileSync(`${file}.bak`, 'utf8')), { version: 1, ok: true });

    // Corrupt primary JSON -> readJsonSafe falls back to .bak.
    fs.writeFileSync(file, '{corrupt json', 'utf8');
    assert.deepEqual(readJsonSafe(file, { fallbackBak: true }), { version: 1, ok: true });

    // repairTrailingJsonl truncates partial trailing line while keeping valid lines.
    const jsonl = path.join(tmp, 'events.jsonl');
    fs.writeFileSync(jsonl, '{"seq":1}\n{"seq":2}\n{"seq":3,"trunc', 'utf8');
    const rep = repairTrailingJsonl(jsonl);
    assert.equal(rep.repaired, true);
    assert.equal(rep.linesKept, 2);
    const kept = fs.readFileSync(jsonl, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.deepEqual(kept, [{ seq: 1 }, { seq: 2 }]);
  } finally {
    fs.renameSync = origRename;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('scope-guard enforces allowedPaths, protected files, .env ban, reviewer read-only, TDD lock, and bans handoff/summary in v2', () => {
  const feature = makeSampleFeature({
    runtime: { ...makeSampleFeature().runtime, tddLockedTests: ['src/components/ui/Sample.test.tsx'] },
  });

  // v2: only allowedPaths are permitted for coder; handoff.md/summary.md are NOT allowed inside harness/runs/.
  assert.equal(checkScope({ files: ['src/components/ui/Sample.tsx'], feature, config: TEST_CONFIG }).ok, true);
  assert.equal(
    checkScope({ files: ['harness/runs/sample-button/handoff.md'], feature, config: TEST_CONFIG }).ok,
    false
  );
  assert.equal(
    checkScope({ files: ['harness/runs/sample-button/summary.md'], feature, config: TEST_CONFIG }).ok,
    false
  );

  // next.config.ts allowed ONLY when explicitly listed in allowedPaths.
  assert.equal(checkScope({ files: ['next.config.ts'], feature, config: TEST_CONFIG }).ok, false);
  const withNextConfig = makeSampleFeature({ allowedPaths: ['src/components/ui/', 'next.config.ts'] });
  assert.equal(checkScope({ files: ['next.config.ts'], feature: withNextConfig, config: TEST_CONFIG }).ok, true);

  const violations = checkScope({
    files: [
      '.env.local',
      'eslint.config.mjs',
      'harness/features/sample-button.json',
      'harness/runs/other-feature/handoff.md',
      'src/components/ui/Sample.test.tsx',
      'src/lib/unrelated.ts',
    ],
    feature,
    config: TEST_CONFIG,
    role: 'coder',
  });
  assert.equal(violations.ok, false);
  const rules = new Set(violations.violations.map((v) => v.rule));
  assert.ok(rules.has('env-file-forbidden'));
  assert.ok(rules.has('protected-path'));
  assert.ok(rules.has('harness-control-file'));
  assert.ok(rules.has('foreign-run-dir'));
  assert.ok(rules.has('tdd-test-locked'));
  assert.ok(rules.has('outside-allowed-paths'));

  // Reviewer is strictly read-only.
  assert.equal(checkScope({ files: ['src/components/ui/Sample.tsx'], feature, config: TEST_CONFIG, role: 'reviewer' }).ok, false);
  // Test-author may only write test files inside allowedPaths.
  assert.equal(checkScope({ files: ['src/components/ui/New.test.tsx'], feature, config: TEST_CONFIG, role: 'test-author' }).ok, true);
  assert.equal(checkScope({ files: ['src/components/ui/New.tsx'], feature, config: TEST_CONFIG, role: 'test-author' }).ok, false);
});

test('floor-guard flags suppressions, skips, deleted tests, assertion-count-dropped, multi-line cheats, vacuous assertions, and redacts secrets', () => {
  const tsIgnore = `@ts-${'ignore'}`;
  const eslintDis = `eslint-${'disable'}`;
  const darkCls = `bg-${'white'} ${'dark:'}bg-black`;
  const fakeKey = `sk-${'A'.repeat(30)}`;

  const diff = [
    'diff --git a/src/components/Foo.tsx b/src/components/Foo.tsx',
    '--- a/src/components/Foo.tsx',
    '+++ b/src/components/Foo.tsx',
    '@@ -1,0 +1,4 @@',
    `+// ${tsIgnore}`,
    `+// ${eslintDis} next-line`,
    `+const cls = "${darkCls}";`,
    `+const k = "${fakeKey}";`,
    'diff --git a/src/components/Foo.test.tsx b/src/components/Foo.test.tsx',
    '--- a/src/components/Foo.test.tsx',
    '+++ b/src/components/Foo.test.tsx',
    '@@ -1,2 +1,2 @@',
    '-expect(a).toBe(1);',
    '+it.skip("x", () => {});',
    'diff --git a/src/components/Old.test.tsx b/src/components/Old.test.tsx',
    '--- a/src/components/Old.test.tsx',
    '+++ /dev/null',
    '@@ -1,1 +0,0 @@',
    '-expect(true).toBe(true);',
  ].join('\n');

  const findings = scanDiffForViolations(diff);
  const rules = new Set(findings.map((f) => f.rule));
  assert.ok(rules.has('silenced-checker'));
  assert.ok(rules.has('dark-mode-banned'));
  assert.ok(rules.has('secret-openai-like'));
  assert.ok(rules.has('assertion-count-dropped'));
  assert.ok(rules.has('test-made-easier'));
  assert.ok(rules.has('test-deleted'));

  // Secrets must ALWAYS be redacted.
  const secretFinding = findings.find((f) => f.rule === 'secret-openai-like');
  assert.equal(secretFinding.text, '[REDACTED]');
  assert.ok(!secretFinding.text.includes('AAA'));

  // Multi-line empty catch, multi-line swallowed promise, and vacuous assertion.
  const multiLineDiff = [
    'diff --git a/src/lib/bar.ts b/src/lib/bar.ts',
    '--- a/src/lib/bar.ts',
    '+++ b/src/lib/bar.ts',
    '@@ -1,0 +1,7 @@',
    '+try {',
    '+  doWork();',
    '+} catch (err) {',
    '+}',
    '+promise.then(',
    '+  null,',
    '+  () => {}',
    '+);',
    'diff --git a/src/lib/bar.test.ts b/src/lib/bar.test.ts',
    '--- a/src/lib/bar.test.ts',
    '+++ b/src/lib/bar.test.ts',
    '@@ -1,1 +1,1 @@',
    '+expect(true).toBe(true);',
  ].join('\n');
  const mlFindings = scanDiffForViolations(multiLineDiff);
  const mlRules = new Set(mlFindings.map((f) => f.rule));
  assert.ok(mlRules.has('unfinished-work'));
  assert.ok(mlRules.has('swallowed-promise'));
  assert.ok(mlRules.has('vacuous-assertion'));

  // Legitimate assertion upgrade (1 removed, 1 added) is ALLOWED.
  const upgradeDiff = [
    'diff --git a/src/lib/upgrade.test.ts b/src/lib/upgrade.test.ts',
    '--- a/src/lib/upgrade.test.ts',
    '+++ b/src/lib/upgrade.test.ts',
    '@@ -1,1 +1,1 @@',
    '-expect(value).toBeDefined();',
    '+expect(value).toBe(42);',
  ].join('\n');
  assert.deepEqual(scanDiffForViolations(upgradeDiff), []);

  // detectModifiedExistingTests catches modified existing test files, not newly added ones.
  const modDiff = [
    'diff --git a/src/lib/existing.test.ts b/src/lib/existing.test.ts',
    '--- a/src/lib/existing.test.ts',
    '+++ b/src/lib/existing.test.ts',
    '@@ -1,1 +1,1 @@',
    '-expect(a).toBe(1);',
    '+expect(a).toBe(2);',
    'diff --git a/src/lib/new.test.ts b/src/lib/new.test.ts',
    '--- /dev/null',
    '+++ b/src/lib/new.test.ts',
    '@@ -0,0 +1,1 @@',
    '+expect(b).toBe(1);',
  ].join('\n');
  assert.deepEqual(detectModifiedExistingTests(modDiff), ['src/lib/existing.test.ts']);
});

test('model-router enforces Track 1 routing, effort levels, <=3-task inheritance, and safety floor', () => {
  // Non-UI trivial follows escalation ladder: fast -> balanced -> strong -> strongXHigh.
  const nonUi = makeSampleFeature({ hasUiChanges: false });
  assert.equal(selectModel({ role: 'coder', task: nonUi.tasks[0], feature: nonUi, config: TEST_CONFIG, attempts: 0 }).tier, 'fast');
  assert.equal(selectModel({ role: 'coder', task: nonUi.tasks[0], feature: nonUi, config: TEST_CONFIG, attempts: 0 }).effort, 'low');
  assert.equal(selectModel({ role: 'coder', task: nonUi.tasks[0], feature: nonUi, config: TEST_CONFIG, attempts: 2 }).tier, 'balanced');
  assert.equal(selectModel({ role: 'coder', task: nonUi.tasks[0], feature: nonUi, config: TEST_CONFIG, attempts: 2 }).effort, 'medium');
  assert.equal(selectModel({ role: 'coder', task: nonUi.tasks[0], feature: nonUi, config: TEST_CONFIG, attempts: 4 }).tier, 'strong');
  assert.equal(selectModel({ role: 'coder', task: nonUi.tasks[0], feature: nonUi, config: TEST_CONFIG, attempts: 4 }).effort, 'high');
  assert.equal(selectModel({ role: 'coder', task: nonUi.tasks[0], feature: nonUi, config: TEST_CONFIG, isStrategyRetry: true }).tier, 'strongXHigh');
  assert.equal(selectModel({ role: 'coder', task: nonUi.tasks[0], feature: nonUi, config: TEST_CONFIG, isStrategyRetry: true }).effort, 'xhigh');

  // UI changes promote coder and ui-reviewer to strong.
  const ui = makeSampleFeature({ hasUiChanges: true });
  assert.equal(selectModel({ role: 'coder', task: ui.tasks[0], feature: ui, config: TEST_CONFIG, attempts: 0 }).tier, 'strong');
  assert.equal(selectModel({ role: 'ui-reviewer', feature: ui, config: TEST_CONFIG }).tier, 'strong');

  // standard + hasUiChanges -> strong
  const stdUi = makeSampleFeature({
    hasUiChanges: true,
    tasks: [{ ...ui.tasks[0], complexity: 'standard' }],
  });
  assert.equal(selectModel({ role: 'coder', task: stdUi.tasks[0], feature: stdUi, config: TEST_CONFIG, attempts: 0 }).tier, 'strong');

  // <=3-task feature with task: null inherits highest task complexity.
  const multi = makeSampleFeature({
    hasUiChanges: false,
    tasks: [
      { ...nonUi.tasks[0], id: 'T1', complexity: 'trivial' },
      { ...nonUi.tasks[0], id: 'T2', complexity: 'complex' },
    ],
  });
  assert.equal(resolveEffectiveComplexity({ task: null, feature: multi, config: TEST_CONFIG }).complexity, 'complex');
  assert.equal(selectModel({ role: 'coder', task: null, feature: multi, config: TEST_CONFIG }).tier, 'strong');

  // >4 changed files promotes trivial -> standard.
  assert.equal(resolveEffectiveComplexity({ task: nonUi.tasks[0], feature: nonUi, config: TEST_CONFIG, changedFileCount: 5 }).complexity, 'standard');

  // High risk / sensitive path forces strong -> strongXHigh.
  const sneaky = makeSampleFeature({ allowedPaths: ['src/proxy.ts'], hasUiChanges: false });
  assert.equal(selectModel({ role: 'coder', task: sneaky.tasks[0], feature: sneaky, config: TEST_CONFIG, attempts: 0 }).tier, 'strong');
  assert.equal(selectModel({ role: 'security-reviewer', feature: sneaky, config: TEST_CONFIG }).tier, 'strong');
  assert.equal(selectModel({ role: 'reviewer', feature: nonUi, config: TEST_CONFIG }).tier, 'strong');

  const highRisk = makeSampleFeature({ risk: 'high', hasUiChanges: false });
  assert.equal(selectModel({ role: 'reviewer', feature: highRisk, config: TEST_CONFIG }).tier, 'strongXHigh');
  assert.equal(selectModel({ role: 'security-reviewer', feature: highRisk, config: TEST_CONFIG }).tier, 'strongXHigh');
  assert.equal(selectModel({ role: 'coder', task: highRisk.tasks[0], feature: highRisk, config: TEST_CONFIG, attempts: 2 }).tier, 'strongXHigh');
});

test('hook-guard enforces branch isolation from .agents/, NEVER_ALLOWED parity, next.config.ts allowlist, and fail-closed CLI JSON', () => {
  // Interactive mode untouched for non-subagent tools.
  assert.equal(evaluateToolCall({ toolCall: { name: 'ask_question', args: {} } }, {}).decision, 'allow');
  assert.equal(evaluateToolCall({ toolCall: { name: 'run_command', args: { CommandLine: 'git push origin main' } } }, {}).decision, 'allow');

  // Subagent model routing enforced in ALL sessions (except browser subagent).
  assert.equal(evaluateToolCall({ toolCall: { name: 'invoke_subagent', args: { TypeName: 'self' } } }, {}).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'invoke_subagent', args: { TypeName: 'self', Model: 'inherit' } } }, {}).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'invoke_subagent', args: { TypeName: 'self', Model: 'Gemini Helium (Medium)' } } }, {}).decision, 'allow');
  assert.equal(evaluateToolCall({ toolCall: { name: 'invoke_subagent', args: { TypeName: 'browser' } } }, {}).decision, 'allow');

  // Branch isolation enforced in ALL sessions: no app code edits directly on main.
  const onMain = { getCurrentBranch: () => 'main', getRepoRoot: () => '/repo' };
  const onFeat = { getCurrentBranch: () => 'feat/recap-wrapped', getRepoRoot: () => '/repo' };
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: 'src/app/page.tsx' } } }, {}, onMain).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: '/repo/src/app.ts' } }, cwd: '/repo/.agents' }, {}, onMain).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'write_file', args: { Path: 'supabase/migrations/20260101_x.sql' } } }, {}, onMain).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: 'public/recap/a.webp' } } }, {}, onMain).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: 'e2e/recap.spec.ts' } } }, {}, onMain).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: 'harness/features/demo.json' } } }, {}, onMain).decision, 'allow');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: 'src/app/page.tsx' } } }, {}, onFeat).decision, 'allow');

  // NEVER_ALLOWED_PATTERNS parity between hook-guard and scope-guard.
  const coderEnv = { HARNESS_RUN_ID: 'run-1', HARNESS_ROLE: 'coder', HARNESS_TDD_LOCKED_TESTS: 'src/a.test.ts' };
  const sampleFeature = makeSampleFeature({ allowedPaths: ['src/', 'next.config.ts'] });
  for (const pat of NEVER_ALLOWED_PATTERNS) {
    const sampleFile = pat.endsWith('/') ? `${pat}test.txt` : pat === '.env.*' ? '.env.local' : pat;
    assert.equal(
      evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: `/repo/${sampleFile}` } }, cwd: '/repo' }, coderEnv, { getRepoRoot: () => '/repo' }).decision,
      'deny',
      `hook-guard must deny NEVER_ALLOWED_PATTERNS entry: ${sampleFile}`
    );
    assert.equal(
      checkScope({ files: [sampleFile], feature: sampleFeature, config: TEST_CONFIG, role: 'coder' }).ok,
      false,
      `scope-guard must deny NEVER_ALLOWED_PATTERNS entry: ${sampleFile}`
    );
  }

  // next.config.ts allowed ONLY when in HARNESS_ALLOWED_PATHS.
  assert.equal(
    evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: '/repo/next.config.ts' } }, cwd: '/repo' }, coderEnv, { getRepoRoot: () => '/repo' }).decision,
    'deny'
  );
  assert.equal(
    evaluateToolCall(
      { toolCall: { name: 'edit_file', args: { Path: '/repo/next.config.ts' } }, cwd: '/repo' },
      { ...coderEnv, HARNESS_ALLOWED_PATHS: 'src/,next.config.ts' },
      { getRepoRoot: () => '/repo' }
    ).decision,
    'allow'
  );

  // Blocked commands & TDD lock & reviewer read-only.
  assert.equal(evaluateToolCall({ toolCall: { name: 'ask_question', args: {} } }, coderEnv).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'run_command', args: { CommandLine: 'git push' } } }, coderEnv).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'run_command', args: { CommandLine: 'git checkout main' } } }, coderEnv).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: '/repo/src/a.test.ts' } }, cwd: '/repo' }, coderEnv, { getRepoRoot: () => '/repo' }).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: '/repo/.env.local' } }, cwd: '/repo' }, coderEnv, { getRepoRoot: () => '/repo' }).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: '/repo/src/a.ts' } }, cwd: '/repo' }, coderEnv, { getRepoRoot: () => '/repo' }).decision, 'allow');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: '/repo/src/a.ts' } }, cwd: '/repo' }, { HARNESS_RUN_ID: 'run-1', HARNESS_ROLE: 'reviewer' }, { getRepoRoot: () => '/repo' }).decision, 'deny');

  // Spawn the actual .agents/hooks.json command from both repo root and .agents/ with malformed JSON.
  const repoRoot = process.cwd();
  const hooksJson = JSON.parse(fs.readFileSync(path.join(repoRoot, '.agents', 'hooks.json'), 'utf8'));
  const hookCmd = hooksJson['harness-layer1-guard'].PreToolUse[0].hooks[0].command;
  for (const runCwd of [repoRoot, path.join(repoRoot, '.agents')]) {
    const res = spawnSync(hookCmd, {
      cwd: runCwd,
      input: '{malformed-json',
      encoding: 'utf8',
      shell: true,
      env: { ...process.env, HARNESS_RUN_ID: 'run-malformed-test' },
    });
    const parsed = JSON.parse(res.stdout.trim());
    assert.equal(parsed.decision, 'deny', `Expected deny from ${runCwd}, got ${res.stdout}`);
  }
});

test('finish-task helpers validateCheckCommand, isDuplicateCoreCheck, and extractFailingTestFile', () => {
  assert.equal(validateCheckCommand('npx vitest run src/foo.test.ts').ok, true);
  assert.equal(validateCheckCommand('npm run validate').ok, true);
  assert.equal(validateCheckCommand('node --test scripts/harness/guards.test.mjs').ok, true);

  assert.equal(validateCheckCommand('npm test & calc.exe').ok, false);
  assert.equal(validateCheckCommand('npm test > out.txt').ok, false);
  assert.equal(validateCheckCommand('npm test %TEMP%').ok, false);
  assert.equal(validateCheckCommand('npm test $(whoami)').ok, false);
  assert.equal(validateCheckCommand('powershell -c whoami').ok, false);

  assert.equal(isDuplicateCoreCheck('npm run validate', { validate: true, build: false }), true);
  assert.equal(isDuplicateCoreCheck('npm run build', { validate: true, build: false }), false);
  assert.equal(isDuplicateCoreCheck('npm run build', { validate: true, build: true }), true);
  assert.equal(isDuplicateCoreCheck('npx vitest run src/a.test.ts', { validate: true, build: true }), false);

  assert.equal(
    extractFailingTestFile('FAIL  src/lib/dateUtils.test.ts > formats ISO date'),
    'src/lib/dateUtils.test.ts'
  );
  assert.equal(
    extractFailingTestFile(' ❯ src/components/Button.test.tsx (2 tests)'),
    'src/components/Button.test.tsx'
  );
  assert.equal(extractFailingTestFile('no failure here'), null);
});

test('discover.mjs enforces maxOpenBranches WIP cap, dedup ledger, high-risk exclusion, and valid draft schemas', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-discover-'));
  try {
    execFileSync('git', ['init', '-b', 'main'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.name', 'Harness Test'], { cwd: tmp, stdio: 'ignore' });

    fs.mkdirSync(path.join(tmp, 'src', 'lib'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'src', 'lib', 'alpha.ts'), 'export const a = 1;\n');
    fs.writeFileSync(path.join(tmp, 'src', 'lib', 'beta.ts'), 'export const b = 2;\n');
    // High-risk excluded file
    fs.mkdirSync(path.join(tmp, 'supabase', 'migrations'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'supabase', 'migrations', '001.sql'), 'select 1;\n');
    fs.writeFileSync(path.join(tmp, 'src', 'lib', 'transactionStore.ts'), 'export const s = 0;\n');
    fs.mkdirSync(path.join(tmp, 'harness', 'features'), { recursive: true });

    execFileSync('git', ['add', '.'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'chore: init'], { cwd: tmp, stdio: 'ignore' });

    // First run with maxOpenBranches: 1 creates exactly 1 valid contract, excluding high-risk files.
    const r1 = runDiscovery({ repoRoot: tmp, config: { discover: { maxOpenBranches: 1, cooldownHours: 0 } } });
    assert.equal(r1.created.length, 1);
    const createdPath = path.join(tmp, r1.created[0].path);
    const draft = JSON.parse(fs.readFileSync(createdPath, 'utf8'));
    assert.deepEqual(validateFeatureSchema(draft), []);
    assert.ok(!draft.allowedPaths.some((p) => p.includes('transactionStore') || p.includes('supabase')));

    // Second run with cooldownHours: 0 skips already-seen item via dedup ledger.
    const r2 = runDiscovery({ repoRoot: tmp, config: { discover: { maxOpenBranches: 5, cooldownHours: 0 } } });
    assert.equal(r2.created.length, 1);
    assert.notEqual(r2.created[0].id, r1.created[0].id);

    // Create chore/auto-* branch to hit WIP cap of 1.
    execFileSync('git', ['branch', 'chore/auto-existing'], { cwd: tmp, stdio: 'ignore' });
    const r3 = runDiscovery({ repoRoot: tmp, config: { discover: { maxOpenBranches: 1, cooldownHours: 0 } } });
    assert.equal(r3.skippedReason, 'wip_cap_reached');
    assert.equal(r3.created.length, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('lock-feature CLI locks, detects tampering, catches cycles, and unblocks in temp repo', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-lock-'));
  try {
    execFileSync('git', ['init'], { cwd: tmp, stdio: 'ignore' });
    fs.mkdirSync(path.join(tmp, 'harness', 'features'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'harness', 'queue.json'), JSON.stringify({ schemaVersion: 1, updatedAt: null, features: [] }));

    const f1 = makeSampleFeature({ id: 'feat-a' });
    const f2 = makeSampleFeature({ id: 'feat-b', dependsOn: ['feat-a'] });
    fs.writeFileSync(path.join(tmp, 'harness', 'features', 'feat-a.json'), JSON.stringify(f1, null, 2));
    fs.writeFileSync(path.join(tmp, 'harness', 'features', 'feat-b.json'), JSON.stringify(f2, null, 2));

    const scriptPath = path.resolve(process.cwd(), 'scripts', 'harness', 'lock-feature.mjs');
    execFileSync('node', [scriptPath, '--all'], { cwd: tmp, stdio: 'pipe' });
    execFileSync('node', [scriptPath, '--verify'], { cwd: tmp, stdio: 'pipe' });

    // Unblock blocked feature resets to failing cleanly.
    const lockedA = JSON.parse(fs.readFileSync(path.join(tmp, 'harness', 'features', 'feat-a.json'), 'utf8'));
    lockedA.runtime.status = 'blocked';
    lockedA.runtime.attempts = 5;
    lockedA.runtime.blockedReason = 'test_block';
    fs.writeFileSync(path.join(tmp, 'harness', 'features', 'feat-a.json'), JSON.stringify(lockedA, null, 2));
    execFileSync('node', [scriptPath, '--unblock', 'feat-a'], { cwd: tmp, stdio: 'pipe' });
    const unblockedA = JSON.parse(fs.readFileSync(path.join(tmp, 'harness', 'features', 'feat-a.json'), 'utf8'));
    assert.equal(unblockedA.runtime.status, 'failing');
    assert.equal(unblockedA.runtime.attempts, 0);
    assert.equal(unblockedA.runtime.blockedReason, null);

    // Tampered contractHash fails --verify.
    unblockedA.goal = 'Sneakily rewritten goal text!';
    fs.writeFileSync(path.join(tmp, 'harness', 'features', 'feat-a.json'), JSON.stringify(unblockedA, null, 2));
    assert.throws(() => execFileSync('node', [scriptPath, '--verify'], { cwd: tmp, stdio: 'pipe' }));

    // Dependency cycle fails --all.
    unblockedA.dependsOn = ['feat-b'];
    unblockedA.contractHash = null;
    fs.writeFileSync(path.join(tmp, 'harness', 'features', 'feat-a.json'), JSON.stringify(unblockedA, null, 2));
    assert.throws(() => execFileSync('node', [scriptPath, '--all'], { cwd: tmp, stdio: 'pipe' }));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
