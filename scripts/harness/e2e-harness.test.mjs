import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { rmWithRetry } from './utils.mjs';

const SCRIPTS_SRC = path.resolve(process.cwd(), 'scripts', 'harness');

function makeFeature(id, title, risk = 'low', useTdd = false) {
  return {
    schemaVersion: 1,
    id,
    title,
    risk,
    hasUiChanges: risk === 'high',
    useTddTestAuthor: useTdd,
    dependsOn: [],
    lockedAt: null,
    contractHash: null,
    goal: `Verify full harness lifecycle for ${id}.`,
    requiredOutputs: ['Updated greeting exported'],
    allowedPaths: ['src/components/ui/'],
    requiresBuild: false,
    requiresGraphUpdate: false,
    tasks: [
      {
        id: 'T1',
        title: 'Update greeting export',
        complexity: 'trivial',
        description: 'Update hello export in src/components/ui/hello.ts.',
        requiredFeatures: ['Exports updated greeting'],
        expectedOutput: 'src/components/ui/hello.ts updated and validated.',
        filesLikelyTouched: ['src/components/ui/hello.ts'],
        tests: [
          {
            id: 'T1-val',
            type: 'validate',
            command: 'npm run validate',
            expected: 'Exits 0',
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
        id: 'F-val',
        type: 'validate',
        command: 'npm run validate',
        expected: 'Exits 0',
        tested: false,
        status: 'failing',
      },
      {
        id: 'F-db',
        type: 'e2e-live-db',
        command: 'manual-post-morning',
        expected: 'Manual live check',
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

function makeTempRepo({ features, mockAgentCode, hooksSetup = null, configOverrides = {} }) {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-e2e-'));
  const repo = path.join(parent, 'repo');
  fs.mkdirSync(repo, { recursive: true });

  execFileSync('git', ['init', '-b', 'main'], { cwd: repo, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: repo, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Harness Test'], { cwd: repo, stdio: 'ignore' });

  const destScripts = path.join(repo, 'scripts', 'harness');
  fs.mkdirSync(destScripts, { recursive: true });
  for (const name of fs.readdirSync(SCRIPTS_SRC)) {
    if (name.endsWith('.mjs') && !name.endsWith('.test.mjs')) {
      fs.copyFileSync(path.join(SCRIPTS_SRC, name), path.join(destScripts, name));
    }
  }

  fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({
    name: 'temp-harness-repo',
    version: '1.0.0',
    private: true,
    scripts: {
      validate: 'node -e "process.exit(0)"',
    },
  }, null, 2));
  fs.mkdirSync(path.join(repo, 'node_modules'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'src', 'components', 'ui'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'src', 'components', 'ui', 'hello.ts'), 'export const hello = "hi";\n');
  fs.writeFileSync(path.join(repo, 'CHANGELOG.md'), '# Changelog\n\nThe format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).\n');
  fs.writeFileSync(path.join(repo, '.gitignore'), '.env.local\nharness/runtime/\nharness/runs/*/evidence/\nharness/runs/*/last-failure.txt\nharness/runs/*/resume-state.json\nharness/MORNING_REPORT.md\n');

  const mockAgentJs = path.join(parent, 'mock-agent.mjs');
  fs.writeFileSync(mockAgentJs, mockAgentCode, 'utf8');

  fs.mkdirSync(path.join(repo, 'harness', 'features'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'harness', 'prompts'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'harness', 'runs'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'harness', 'PROJECT_GOAL.md'), '# Goal\nTest harness.\n');
  for (const p of ['coder', 'reviewer', 'security-reviewer', 'ui-reviewer', 'test-author']) {
    fs.writeFileSync(path.join(repo, 'harness', 'prompts', `${p}.md`), `# Role: ${p}\n`);
  }
  fs.writeFileSync(path.join(repo, 'harness', 'config.json'), JSON.stringify({
    schemaVersion: 1,
    maxRuntimeHours: null,
    maxSessionMinutes: 2,
    maxCoderAttempts: 2,
    maxReviewRounds: 2,
    maxInfraRetries: 1,
    maxConsecutiveBlocks: 3,
    sameErrorThreshold: 2,
    minFreeDiskGB: 0,
    worktreeParentDir: '../.worktrees',
    mainBranch: 'main',
    branchPrefix: 'feat/',
    playwrightPort: 3199,
    pushBranches: false,
    pushMain: false,
    agentCommand: process.execPath,
    agentArgs: [mockAgentJs],
    agentPermissionFlag: null,
    models: { fast: null, balanced: null, strong: null, strongXHigh: null },
    quotaProbe: { prompt: 'Reply OK', timeoutSeconds: 30, intervalsMinutes: [1] },
    caps: { handoffLines: 80, progressLines: 120, failureTailLines: 120, diffCharsForReviewer: 60000 },
    protectedPaths: ['eslint.config.mjs', 'scripts/harness/'],
    lockfilePaths: ['package.json', 'package-lock.json'],
    highRiskPaths: ['src/proxy.ts'],
    highRiskPatterns: ['localStorage'],
    quotaErrorPatterns: ['quota', '429'],
    authErrorPatterns: ['unauthenticated'],
    infraErrorPatterns: ['EBUSY'],
    ...configOverrides,
  }, null, 2));

  for (const f of features) {
    fs.writeFileSync(path.join(repo, 'harness', 'features', `${f.id}.json`), JSON.stringify(f, null, 2));
  }
  fs.writeFileSync(path.join(repo, 'harness', 'queue.json'), JSON.stringify({ schemaVersion: 1, updatedAt: null, features: [] }, null, 2));

  execFileSync('node', ['scripts/harness/lock-feature.mjs', '--all'], { cwd: repo, stdio: 'pipe' });
  if (hooksSetup) hooksSetup(repo);
  execFileSync('git', ['add', '.'], { cwd: repo, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'chore: initial harness test repo'], { cwd: repo, stdio: 'ignore' });

  return { parent, repo };
}

test('orchestrator end-to-end: merges passing TDD+parallel-review feature, blocks scope violation, leaves main clean', () => {
  const { parent, repo } = makeTempRepo({
    features: [
      makeFeature('feat-pass', 'Pass Feature', 'high', true),
      makeFeature('feat-blocked', 'Blocked Scope Feature', 'low', false),
    ],
    mockAgentCode: `
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const role = process.env.HARNESS_ROLE || 'coder';
const promptArg = process.argv[process.argv.indexOf('-p') + 1] || '';
const promptMatch = promptArg.match(/Read the file (.*?) and follow/);
const promptText = promptMatch && fs.existsSync(promptMatch[1]) ? fs.readFileSync(promptMatch[1], 'utf8') : promptArg;

if (role === 'probe') { console.log('OK'); process.exit(0); }
if (role === 'reviewer' || role === 'security-reviewer' || role === 'ui-reviewer') {
  console.log(JSON.stringify({
    verdict: 'APPROVE',
    summary: role + ' verified changes match contract with zero drift.',
    taskCompliance: [{ taskId: 'T1', met: true, evidence: 'File updated and committed.' }],
    scopeDrift: { hasDrift: false, unrequestedChanges: [] },
    qualityFindings: [],
    testQuality: { adequate: true, gaps: [] },
    mustFix: [],
  }));
  process.exit(0);
}
if (role === 'test-author') {
  const testFile = path.join(process.cwd(), 'src', 'components', 'ui', 'hello.test.ts');
  fs.writeFileSync(testFile, 'export const testMarker = true;\\n');
  execFileSync('git', ['add', 'src/components/ui/hello.test.ts'], { stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'test: tdd test'], { stdio: 'ignore' });
  console.log(JSON.stringify({ tddTestFiles: ['src/components/ui/hello.test.ts'] }));
  process.exit(0);
}
if (promptText.includes('feat-blocked')) {
  fs.writeFileSync(path.join(process.cwd(), 'eslint.config.mjs'), '// unauthorized edit\\n');
  process.exit(0);
}
// Uncommitted coder edit: orchestrator runs finish-task --commit -m once.
fs.writeFileSync(path.join(process.cwd(), 'src', 'components', 'ui', 'hello.ts'), 'export const hello = "updated by harness";\\n');
`,
  });

  try {
    execFileSync('node', ['scripts/harness/orchestrator.mjs', '--run'], { cwd: repo, stdio: 'pipe', timeout: 60000, env: { ...process.env, HARNESS_NO_DESKTOP_NOTIFY: '1' } });

    const featPass = JSON.parse(fs.readFileSync(path.join(repo, 'harness', 'features', 'feat-pass.json'), 'utf8'));
    const sessPath = path.join(repo, 'harness', 'runtime', 'runs', 'feat-pass', 'sessions.jsonl');
    const sess = fs.existsSync(sessPath) ? fs.readFileSync(sessPath, 'utf8') : '(none)';
    const hPath = path.join(repo, 'harness', 'runtime', 'handoffs', 'feat-pass', 'handoff.md');
    const hh = fs.existsSync(hPath) ? fs.readFileSync(hPath, 'utf8') : '(none)';
    assert.equal(featPass.runtime.status, 'passing', `blockedReason=${featPass.runtime.blockedReason}\nsessions=${sess}\nhandoff=${hh}`);
    assert.equal(featPass.runtime.tested, true);
    assert.ok(featPass.runtime.mergedCommit);
    assert.ok(featPass.runtime.tddLockedTests.includes('src/components/ui/hello.test.ts'));
    assert.equal(featPass.featureVerification.find((c) => c.type === 'e2e-live-db').status, 'failing');

    assert.ok(fs.existsSync(path.join(repo, 'harness', 'runs', 'feat-pass', 'review.json')));
    assert.ok(fs.existsSync(path.join(repo, 'harness', 'runs', 'feat-pass', 'security-review.json')));
    assert.ok(fs.existsSync(path.join(repo, 'harness', 'runs', 'feat-pass', 'ui-review.json')));
    assert.ok(fs.existsSync(path.join(repo, 'harness', 'runs', 'feat-pass', 'summary.md')));
    assert.ok(fs.readFileSync(path.join(repo, 'src', 'components', 'ui', 'hello.ts'), 'utf8').includes('updated by harness'));

    const featBlocked = JSON.parse(fs.readFileSync(path.join(repo, 'harness', 'features', 'feat-blocked.json'), 'utf8'));
    assert.equal(featBlocked.runtime.status, 'blocked');
    assert.ok(fs.existsSync(path.join(repo, 'harness', 'runtime', 'handoffs', 'feat-blocked', 'handoff.md')));
    assert.ok(execFileSync('git', ['branch', '--list'], { cwd: repo, encoding: 'utf8' }).includes('feat/feat-blocked'));
    assert.equal(fs.existsSync(path.join(repo, 'eslint.config.mjs')), false);
    assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' }).trim(), '');

    const report = fs.readFileSync(path.join(repo, 'harness', 'MORNING_REPORT.md'), 'utf8');
    assert.ok(report.includes(`git revert -m 1 ${featPass.runtime.mergedCommit}`));
    assert.ok(report.includes('High-Risk Spotlight'));
  } finally {
    rmWithRetry(parent, { recursive: true, force: true });
  }
});

test('orchestrator end-to-end: empty/handoff-only coder run is rejected with no_substantive_commits_ahead_of_main', () => {
  const { parent, repo } = makeTempRepo({
    features: [makeFeature('feat-empty', 'Empty Coder Run', 'low', false)],
    configOverrides: { maxCoderAttempts: 1, sameErrorThreshold: 1 },
    mockAgentCode: `
import fs from 'node:fs';
import path from 'node:path';
const role = process.env.HARNESS_ROLE || 'coder';
const repoRoot = path.resolve(process.cwd(), '..', '..', 'repo');
if (role === 'reviewer') {
  fs.writeFileSync(path.join(repoRoot, 'harness', 'runtime', 'REVIEWER_WAS_CALLED'), '1\\n');
  console.log(JSON.stringify({
    verdict: 'APPROVE', summary: 'Should never be called on empty run.',
    taskCompliance: [{ taskId: 'T1', met: true, evidence: 'n/a' }],
    scopeDrift: { hasDrift: false, unrequestedChanges: [] },
    qualityFindings: [], testQuality: { adequate: true, gaps: [] }, mustFix: [],
  }));
  process.exit(0);
}
// Write only to canonical runtime handoff path; no substantive code edits!
const hDir = path.join(repoRoot, 'harness', 'runtime', 'handoffs', 'feat-empty');
fs.mkdirSync(hDir, { recursive: true });
fs.writeFileSync(path.join(hDir, 'handoff.md'), '# Handoff\\nNo code changed.\\n');
`,
  });

  try {
    execFileSync('node', ['scripts/harness/orchestrator.mjs', '--run'], { cwd: repo, stdio: 'pipe', timeout: 60000, env: { ...process.env, HARNESS_NO_DESKTOP_NOTIFY: '1' } });
    const feat = JSON.parse(fs.readFileSync(path.join(repo, 'harness', 'features', 'feat-empty.json'), 'utf8'));
    assert.equal(feat.runtime.status, 'blocked');
    assert.equal(feat.runtime.mergedCommit, null);
    assert.equal(fs.existsSync(path.join(repo, 'harness', 'runtime', 'REVIEWER_WAS_CALLED')), false);
    assert.equal(fs.readFileSync(path.join(repo, 'src', 'components', 'ui', 'hello.ts'), 'utf8').includes('hi'), true);
    assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' }).trim(), '');
  } finally {
    rmWithRetry(parent, { recursive: true, force: true });
  }
});

test('orchestrator end-to-end: REQUEST_CHANGES -> fix -> APPROVE preserves canonical handoff.md across retry', () => {
  const { parent, repo } = makeTempRepo({
    features: [makeFeature('feat-review-loop', 'Review Loop Feature', 'low', false)],
    mockAgentCode: `
import fs from 'node:fs';
import path from 'node:path';
const role = process.env.HARNESS_ROLE || 'coder';
const promptArg = process.argv[process.argv.indexOf('-p') + 1] || '';
const promptMatch = promptArg.match(/Read the file (.*?) and follow/);
const promptText = promptMatch && fs.existsSync(promptMatch[1]) ? fs.readFileSync(promptMatch[1], 'utf8') : promptArg;
const target = path.join(process.cwd(), 'src', 'components', 'ui', 'hello.ts');

if (role === 'reviewer') {
  const current = fs.readFileSync(target, 'utf8');
  if (!current.includes('goodbye')) {
    console.log(JSON.stringify({
      verdict: 'REQUEST_CHANGES',
      summary: 'Missing goodbye export required by reviewer.',
      taskCompliance: [{ taskId: 'T1', met: false, evidence: 'goodbye missing' }],
      scopeDrift: { hasDrift: false, unrequestedChanges: [] },
      qualityFindings: [{ severity: 'blocker', rule: 'contract', file: 'src/components/ui/hello.ts', line: 1, message: 'Add goodbye export', fixHint: 'Export goodbye' }],
      testQuality: { adequate: true, gaps: [] },
      mustFix: ['Add export goodbye'],
    }));
  } else {
    console.log(JSON.stringify({
      verdict: 'APPROVE',
      summary: 'Approved after fix.',
      taskCompliance: [{ taskId: 'T1', met: true, evidence: 'goodbye exported' }],
      scopeDrift: { hasDrift: false, unrequestedChanges: [] },
      qualityFindings: [],
      testQuality: { adequate: true, gaps: [] },
      mustFix: [],
    }));
  }
  process.exit(0);
}

if (promptText.includes('Add export goodbye')) {
  fs.writeFileSync(target, 'export const hello = "updated";\\nexport const goodbye = "bye";\\n');
} else {
  fs.writeFileSync(target, 'export const hello = "updated";\\n');
}
`,
  });

  try {
    execFileSync('node', ['scripts/harness/orchestrator.mjs', '--run'], { cwd: repo, stdio: 'pipe', timeout: 60000, env: { ...process.env, HARNESS_NO_DESKTOP_NOTIFY: '1' } });
    const feat = JSON.parse(fs.readFileSync(path.join(repo, 'harness', 'features', 'feat-review-loop.json'), 'utf8'));
    const lfPath = path.join(repo, 'harness', 'runtime', 'runs', 'feat-review-loop', 'last-failure.txt');
    const lf = fs.existsSync(lfPath) ? fs.readFileSync(lfPath, 'utf8') : '(none)';
    assert.equal(feat.runtime.status, 'passing', `blockedReason=${feat.runtime.blockedReason}\nlast-failure=${lf}`);
    assert.equal(feat.runtime.reviewRounds, 1);
    assert.ok(fs.readFileSync(path.join(repo, 'src', 'components', 'ui', 'hello.ts'), 'utf8').includes('goodbye'));
    const handoff = fs.readFileSync(path.join(repo, 'harness', 'runtime', 'handoffs', 'feat-review-loop', 'handoff.md'), 'utf8');
    assert.ok(handoff.includes('Add export goodbye'));
    assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' }).trim(), '');
  } finally {
    rmWithRetry(parent, { recursive: true, force: true });
  }
});

test('orchestrator end-to-end: mid-feature STOP keeps main clean and --resume completes merge', () => {
  const { parent, repo } = makeTempRepo({
    features: [makeFeature('feat-stop', 'Stop Resume Feature', 'low', false)],
    mockAgentCode: `
import fs from 'node:fs';
import path from 'node:path';
const role = process.env.HARNESS_ROLE || 'coder';
const repoRoot = path.resolve(process.cwd(), '..', '..', 'repo');
const stopMarker = path.join(repoRoot, 'harness', 'runtime', 'STOP');
const didStopFlag = path.join(repoRoot, 'harness', 'runtime', 'DID_STOP');

if (role === 'reviewer') {
  console.log(JSON.stringify({
    verdict: 'APPROVE', summary: 'Looks good after resume.',
    taskCompliance: [{ taskId: 'T1', met: true, evidence: 'Updated.' }],
    scopeDrift: { hasDrift: false, unrequestedChanges: [] },
    qualityFindings: [], testQuality: { adequate: true, gaps: [] }, mustFix: [],
  }));
  process.exit(0);
}

if (!fs.existsSync(didStopFlag)) {
  fs.mkdirSync(path.dirname(stopMarker), { recursive: true });
  fs.writeFileSync(didStopFlag, '1\\n');
  fs.writeFileSync(stopMarker, 'stop\\n');
  // Exit without edits so loop hits STOP sentinel on next tick.
  process.exit(0);
}
fs.writeFileSync(path.join(process.cwd(), 'src', 'components', 'ui', 'hello.ts'), 'export const hello = "resumed and merged";\\n');
`,
  });

  try {
    execFileSync('node', ['scripts/harness/orchestrator.mjs', '--run'], { cwd: repo, stdio: 'pipe', timeout: 60000, env: { ...process.env, HARNESS_NO_DESKTOP_NOTIFY: '1' } });
    const midFeat = JSON.parse(fs.readFileSync(path.join(repo, 'harness', 'features', 'feat-stop.json'), 'utf8'));
    assert.equal(midFeat.runtime.status, 'failing');
    assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' }).trim(), '');
    assert.ok(fs.readFileSync(path.join(repo, 'harness', 'MORNING_REPORT.md'), 'utf8').includes('stop_sentinel'));
    assert.ok(fs.existsSync(path.join(repo, 'harness', 'runtime', 'runs', 'feat-stop', 'resume-state.json')));

    // Clear STOP sentinel and resume.
    fs.unlinkSync(path.join(repo, 'harness', 'runtime', 'STOP'));
    execFileSync('node', ['scripts/harness/orchestrator.mjs', '--resume'], { cwd: repo, stdio: 'pipe', timeout: 60000, env: { ...process.env, HARNESS_NO_DESKTOP_NOTIFY: '1' } });

    const doneFeat = JSON.parse(fs.readFileSync(path.join(repo, 'harness', 'features', 'feat-stop.json'), 'utf8'));
    assert.equal(doneFeat.runtime.status, 'passing', `blockedReason=${doneFeat.runtime.blockedReason}`);
    assert.ok(fs.readFileSync(path.join(repo, 'src', 'components', 'ui', 'hello.ts'), 'utf8').includes('resumed and merged'));
    assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' }).trim(), '');
  } finally {
    rmWithRetry(parent, { recursive: true, force: true });
  }
});

test('orchestrator end-to-end: post-merge main validation failure auto-reverts via git reset --hard', () => {
  const { parent, repo } = makeTempRepo({
    features: [makeFeature('feat-postmerge-fail', 'Post Merge Fail Feature', 'low', false)],
    hooksSetup: (r) => {
      const hooksDir = path.join(r, '.githooks');
      fs.mkdirSync(hooksDir, { recursive: true });
      const hookFile = path.join(hooksDir, 'pre-commit');
      fs.writeFileSync(hookFile, `#!/bin/sh
branch=$(git branch --show-current)
if [ "$branch" = "main" ] && [ -f "harness/runtime/FAIL_MAIN_COMMIT" ]; then
  rm -f "harness/runtime/FAIL_MAIN_COMMIT"
  echo "simulated post-merge main validate failure" >&2
  exit 1
fi
exit 0
`, { mode: 0o755 });
      execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: r, stdio: 'ignore' });
    },
    mockAgentCode: `
import fs from 'node:fs';
import path from 'node:path';
const role = process.env.HARNESS_ROLE || 'coder';
if (role === 'reviewer') {
  console.log(JSON.stringify({
    verdict: 'APPROVE', summary: 'Approved before simulated main hook failure.',
    taskCompliance: [{ taskId: 'T1', met: true, evidence: 'Updated.' }],
    scopeDrift: { hasDrift: false, unrequestedChanges: [] },
    qualityFindings: [], testQuality: { adequate: true, gaps: [] }, mustFix: [],
  }));
  process.exit(0);
}
fs.writeFileSync(path.join(process.cwd(), 'src', 'components', 'ui', 'hello.ts'), 'export const hello = "should be reverted";\\n');
`,
  });

  try {
    fs.mkdirSync(path.join(repo, 'harness', 'runtime'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'harness', 'runtime', 'FAIL_MAIN_COMMIT'), '1\n');
    execFileSync('node', ['scripts/harness/orchestrator.mjs', '--run'], { cwd: repo, stdio: 'pipe', timeout: 60000, env: { ...process.env, HARNESS_NO_DESKTOP_NOTIFY: '1' } });

    const feat = JSON.parse(fs.readFileSync(path.join(repo, 'harness', 'features', 'feat-postmerge-fail.json'), 'utf8'));
    assert.equal(feat.runtime.status, 'blocked');
    assert.ok(String(feat.runtime.blockedReason).includes('post_merge_main_validate_failed'), `actual blockedReason=${feat.runtime.blockedReason}`);
    // Merged change was auto-reverted from main!
    assert.equal(fs.readFileSync(path.join(repo, 'src', 'components', 'ui', 'hello.ts'), 'utf8').includes('should be reverted'), false);
    assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' }).trim(), '');
  } finally {
    rmWithRetry(parent, { recursive: true, force: true });
  }
});
