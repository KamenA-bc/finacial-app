import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';

const SCRIPTS_SRC = path.resolve(process.cwd(), 'scripts', 'harness');

function makeTempRepo() {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-e2e-'));
  const repo = path.join(parent, 'repo');
  fs.mkdirSync(repo, { recursive: true });

  execFileSync('git', ['init', '-b', 'main'], { cwd: repo, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: repo, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Harness Test'], { cwd: repo, stdio: 'ignore' });

  // Copy harness scripts into temp repo (as real orchestrator expects scripts/harness/ in repo).
  const destScripts = path.join(repo, 'scripts', 'harness');
  fs.mkdirSync(destScripts, { recursive: true });
  for (const name of fs.readdirSync(SCRIPTS_SRC)) {
    if (name.endsWith('.mjs') && !name.endsWith('.test.mjs')) {
      fs.copyFileSync(path.join(SCRIPTS_SRC, name), path.join(destScripts, name));
    }
  }

  // Minimal package.json + validate script (fast real npm run validate) + node_modules dir.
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
  fs.writeFileSync(path.join(repo, '.gitignore'), 'harness/runtime/\nharness/runs/*/evidence/\nharness/runs/*/last-failure.txt\nharness/runs/*/resume-state.json\nharness/MORNING_REPORT.md\n');

  // Mock agent script that behaves based on HARNESS_ROLE.
  const mockAgentJs = path.join(parent, 'mock-agent.mjs');
  fs.writeFileSync(mockAgentJs, `
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const role = process.env.HARNESS_ROLE || 'coder';
const promptArg = process.argv[process.argv.indexOf('-p') + 1] || '';
const promptMatch = promptArg.match(/Read the file (.*?) and follow/);
const promptText = promptMatch && fs.existsSync(promptMatch[1]) ? fs.readFileSync(promptMatch[1], 'utf8') : promptArg;

if (role === 'probe') {
  console.log('OK');
  process.exit(0);
}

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
  // Intentionally fail silently without valid edits to trigger circuit breaker.
  const badFile = path.join(process.cwd(), 'eslint.config.mjs');
  fs.writeFileSync(badFile, '// unauthorized edit\\n');
  process.exit(0);
}

// Normal coder: make an in-scope edit and commit cleanly via finish-task.mjs.
const target = path.join(process.cwd(), 'src', 'components', 'ui', 'hello.ts');
fs.writeFileSync(target, 'export const hello = "updated by harness";\\n');
execFileSync('node', ['scripts/harness/finish-task.mjs', '--feature', 'feat-pass', '--commit', '-m', 'feat(feat-pass/T1): update greeting'], { stdio: 'inherit' });
`);

  // Harness scaffolding.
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
  }, null, 2));

  const makeFeat = (id, title, risk, useTdd) => ({
    schemaVersion: 1,
    id,
    title,
    risk,
    hasUiChanges: true,
    useTddTestAuthor: useTdd,
    dependsOn: [],
    approvedByHuman: false,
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
  });

  fs.writeFileSync(path.join(repo, 'harness', 'features', 'feat-pass.json'), JSON.stringify(makeFeat('feat-pass', 'Pass Feature', 'high', true), null, 2));
  fs.writeFileSync(path.join(repo, 'harness', 'features', 'feat-blocked.json'), JSON.stringify(makeFeat('feat-blocked', 'Blocked Scope Feature', 'low', false), null, 2));
  fs.writeFileSync(path.join(repo, 'harness', 'queue.json'), JSON.stringify({ schemaVersion: 1, updatedAt: null, features: [] }, null, 2));

  execFileSync('node', ['scripts/harness/lock-feature.mjs', '--all'], { cwd: repo, stdio: 'pipe' });
  execFileSync('git', ['add', '.'], { cwd: repo, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'chore: initial harness test repo'], { cwd: repo, stdio: 'ignore' });

  return { parent, repo };
}

test('orchestrator end-to-end: merges passing TDD+parallel-review feature, blocks scope violation, leaves main clean', () => {
  const { parent, repo } = makeTempRepo();
  try {
    execFileSync('node', ['scripts/harness/orchestrator.mjs', '--run'], { cwd: repo, stdio: 'pipe', timeout: 60000 });

    const featPass = JSON.parse(fs.readFileSync(path.join(repo, 'harness', 'features', 'feat-pass.json'), 'utf8'));
    assert.equal(featPass.runtime.status, 'passing');
    assert.equal(featPass.runtime.tested, true);
    assert.ok(featPass.runtime.mergedCommit);
    assert.ok(featPass.runtime.tddLockedTests.includes('src/components/ui/hello.test.ts'));
    // Live-DB manual check must NOT be faked as passing.
    const liveDbCheck = featPass.featureVerification.find((c) => c.type === 'e2e-live-db');
    assert.equal(liveDbCheck.status, 'failing');
    assert.equal(liveDbCheck.tested, false);

    // Parallel read-only review panel wrote all 3 verdicts for high-risk UI feature.
    assert.ok(fs.existsSync(path.join(repo, 'harness', 'runs', 'feat-pass', 'review.json')));
    assert.ok(fs.existsSync(path.join(repo, 'harness', 'runs', 'feat-pass', 'security-review.json')));
    assert.ok(fs.existsSync(path.join(repo, 'harness', 'runs', 'feat-pass', 'ui-review.json')));
    assert.ok(fs.existsSync(path.join(repo, 'harness', 'runs', 'feat-pass', 'summary.md')));

    // Merged code actually landed on main.
    assert.ok(fs.readFileSync(path.join(repo, 'src', 'components', 'ui', 'hello.ts'), 'utf8').includes('updated by harness'));

    // Second feature tripped scope-guard (unauthorized eslint.config.mjs edit) and was blocked cleanly.
    const featBlocked = JSON.parse(fs.readFileSync(path.join(repo, 'harness', 'features', 'feat-blocked.json'), 'utf8'));
    assert.equal(featBlocked.runtime.status, 'blocked');
    assert.ok(featBlocked.runtime.blockedReason);
    // Preserved blocked branch still exists!
    const branches = execFileSync('git', ['branch', '--list'], { cwd: repo, encoding: 'utf8' });
    assert.ok(branches.includes('feat/feat-blocked'));
    // Unauthorized edit did NOT land on main.
    assert.equal(fs.existsSync(path.join(repo, 'eslint.config.mjs')), false);

    // Main working tree is spotless!
    const status = execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' });
    assert.equal(status.trim(), '');

    // Morning report exists and highlights both passing (with rollback + pending live DB) and blocked.
    const report = fs.readFileSync(path.join(repo, 'harness', 'MORNING_REPORT.md'), 'utf8');
    assert.ok(report.includes('feat-pass'));
    assert.ok(report.includes('feat-blocked'));
    assert.ok(report.includes(`git revert -m 1 ${featPass.runtime.mergedCommit}`));
    assert.ok(report.includes('F-db'));
    assert.ok(report.includes('High-Risk Spotlight'));
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});
