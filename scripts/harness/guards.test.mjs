import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import {
  computeContractHash,
  isValidStatusTransition,
  validateFeatureSchema,
  verifyContractLock,
} from './contract-guard.mjs';
import { scanDiffForViolations } from './floor-guard.mjs';
import { evaluateToolCall } from './hook-guard.mjs';
import { resolveEffectiveComplexity, selectModel } from './model-router.mjs';
import { checkScope } from './scope-guard.mjs';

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
    approvedByHuman: false,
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

test('contract-guard validates schema, detects tampering, and enforces transitions', () => {
  const f = makeSampleFeature();
  assert.deepEqual(validateFeatureSchema(f), []);
  assert.equal(verifyContractLock(f).ok, false);

  f.contractHash = computeContractHash(f);
  f.approvedByHuman = true;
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

test('scope-guard enforces allowedPaths, protected files, .env ban, reviewer read-only, and TDD lock', () => {
  const feature = makeSampleFeature({
    runtime: { ...makeSampleFeature().runtime, tddLockedTests: ['src/components/ui/Sample.test.tsx'] },
  });

  assert.equal(checkScope({ files: ['src/components/ui/Sample.tsx', 'harness/runs/sample-button/handoff.md'], feature, config: TEST_CONFIG }).ok, true);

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

test('floor-guard flags suppressions, skips, deleted tests, removed assertions, repo bans, and redacts secrets', () => {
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
  assert.ok(rules.has('assertion-removed'));
  assert.ok(rules.has('test-made-easier'));
  assert.ok(rules.has('test-deleted'));

  // Secrets must ALWAYS be redacted.
  const secretFinding = findings.find((f) => f.rule === 'secret-openai-like');
  assert.equal(secretFinding.text, '[REDACTED]');
  assert.ok(!secretFinding.text.includes('AAA'));
});

test('model-router routes by complexity, applies mechanical safety floor, and escalates on failure', () => {
  const low = makeSampleFeature();
  assert.equal(selectModel({ role: 'coder', task: low.tasks[0], feature: low, config: TEST_CONFIG, attempts: 0 }).tier, 'fast');
  assert.equal(selectModel({ role: 'coder', task: low.tasks[0], feature: low, config: TEST_CONFIG, attempts: 2 }).tier, 'balanced');
  assert.equal(selectModel({ role: 'coder', task: low.tasks[0], feature: low, config: TEST_CONFIG, attempts: 4 }).tier, 'strong');
  assert.equal(selectModel({ role: 'coder', task: low.tasks[0], feature: low, config: TEST_CONFIG, isStrategyRetry: true }).tier, 'strongXHigh');

  // >4 changed files promotes trivial -> standard.
  assert.equal(resolveEffectiveComplexity({ task: low.tasks[0], feature: low, config: TEST_CONFIG, changedFileCount: 5 }).complexity, 'standard');

  // Sensitive path forces complex even when declared trivial.
  const sneaky = makeSampleFeature({ allowedPaths: ['src/proxy.ts'] });
  assert.equal(selectModel({ role: 'coder', task: sneaky.tasks[0], feature: sneaky, config: TEST_CONFIG, attempts: 0 }).tier, 'strong');
  assert.equal(selectModel({ role: 'security-reviewer', feature: sneaky, config: TEST_CONFIG }).tier, 'strong');
  assert.equal(selectModel({ role: 'ui-reviewer', feature: low, config: TEST_CONFIG }).tier, 'balanced');
});

test('hook-guard is inert outside HARNESS_RUN_ID and blocks unsafe actions inside harness mode', () => {
  // Interactive mode untouched for non-subagent tools.
  assert.equal(evaluateToolCall({ toolCall: { name: 'ask_question', args: {} } }, {}).decision, 'allow');
  assert.equal(evaluateToolCall({ toolCall: { name: 'run_command', args: { CommandLine: 'git push origin main' } } }, {}).decision, 'allow');

  // Subagent model routing enforced in ALL sessions (except browser subagent).
  assert.equal(evaluateToolCall({ toolCall: { name: 'invoke_subagent', args: { TypeName: 'self' } } }, {}).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'invoke_subagent', args: { TypeName: 'self', Model: 'inherit' } } }, {}).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'invoke_subagent', args: { TypeName: 'self', Model: 'Gemini Helium (Medium)' } } }, {}).decision, 'allow');
  assert.equal(evaluateToolCall({ toolCall: { name: 'invoke_subagent', args: { TypeName: 'browser' } } }, {}).decision, 'allow');

  // Branch isolation enforced in ALL sessions: no app code edits directly on main.
  const onMain = { getCurrentBranch: () => 'main' };
  const onFeat = { getCurrentBranch: () => 'feat/recap-wrapped' };
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: 'src/app/page.tsx' } } }, {}, onMain).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'write_file', args: { Path: 'supabase/migrations/20260101_x.sql' } } }, {}, onMain).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: 'public/recap/a.webp' } } }, {}, onMain).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: 'e2e/recap.spec.ts' } } }, {}, onMain).decision, 'deny');
  // Planning/docs edits on main remain allowed; code edits on feature branch allowed.
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: 'harness/features/demo.json' } } }, {}, onMain).decision, 'allow');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: 'src/app/page.tsx' } } }, {}, onFeat).decision, 'allow');

  const coderEnv = { HARNESS_RUN_ID: 'run-1', HARNESS_ROLE: 'coder', HARNESS_TDD_LOCKED_TESTS: 'src/a.test.ts' };
  assert.equal(evaluateToolCall({ toolCall: { name: 'ask_question', args: {} } }, coderEnv).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'run_command', args: { CommandLine: 'git push' } } }, coderEnv).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'run_command', args: { CommandLine: 'git checkout main' } } }, coderEnv).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: '/repo/src/a.test.ts' } }, cwd: '/repo' }, coderEnv).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: '/repo/.env.local' } }, cwd: '/repo' }, coderEnv).decision, 'deny');
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: '/repo/src/a.ts' } }, cwd: '/repo' }, coderEnv).decision, 'allow');

  const revEnv = { HARNESS_RUN_ID: 'run-1', HARNESS_ROLE: 'reviewer' };
  assert.equal(evaluateToolCall({ toolCall: { name: 'edit_file', args: { Path: '/repo/src/a.ts' } }, cwd: '/repo' }, revEnv).decision, 'deny');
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
    unblockedA.approvedByHuman = false;
    fs.writeFileSync(path.join(tmp, 'harness', 'features', 'feat-a.json'), JSON.stringify(unblockedA, null, 2));
    assert.throws(() => execFileSync('node', [scriptPath, '--all'], { cwd: tmp, stdio: 'pipe' }));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
