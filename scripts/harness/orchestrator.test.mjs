import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import {
  appendChangelogEntry,
  buildMorningReport,
  buildProgressBoard,
  classifyAgentError,
  collectReviewerDiff,
  computeReviewPanelRoles,
  createStuckDetector,
  extractStreamFinalResult,
  parseAgyUsageJson,
  parseResetDelayMs,
  parseReviewerJson,
  parseStreamJsonEvent,
  pickNextFeature,
  waitForQuotaReset,
} from './orchestrator.mjs';
import { detectHighRiskHits, formatLocalDate, normalizeErrorFingerprint, truncateLines } from './utils.mjs';

const CFG = {
  quotaErrorPatterns: ['quota', 'rate limit', 'http 429', '429 too many requests'],
  authErrorPatterns: ['unauthenticated', 'login required'],
  infraErrorPatterns: ['EBUSY', 'ECONNRESET'],
  highRiskPaths: ['supabase/migrations/', 'src/proxy.ts'],
  highRiskPatterns: ['dangerouslySetInnerHTML', 'localStorage'],
  branchPrefix: 'feat/',
  models: { fast: 'm-fast', balanced: 'm-bal', strong: 'm-strong', strongXHigh: 'm-xhigh' },
};

test('classifyAgentError distinguishes auth, quota, infra, and ignores noisy test stdout', () => {
  assert.equal(classifyAgentError('Error: unauthenticated, please sign in', CFG), 'auth');
  assert.equal(classifyAgentError('Print mode: not authenticated, silent auth failed', { ...CFG, authErrorPatterns: [...CFG.authErrorPatterns, 'not authenticated', 'silent auth failed'] }), 'auth');
  assert.equal(classifyAgentError('HTTP 429 Too Many Requests: quota reached', CFG), 'quota');
  assert.equal(classifyAgentError('EBUSY: resource busy or locked', CFG), 'infra');
  assert.equal(classifyAgentError('TypeError: cannot read properties of undefined', CFG), 'task');

  // Structured input: test stdout containing "unauthenticated" or "429ms" must NOT trip auth/quota.
  assert.equal(
    classifyAgentError({ stdout: 'FAIL test: unauthenticated user returned 429ms', stderr: '', cliErrorLines: [] }, CFG),
    'task'
  );
  // CLI stderr with "http 429" or "rate limit" MUST classify as quota.
  assert.equal(
    classifyAgentError({ stdout: '', stderr: 'ERROR: HTTP 429 rate limit exceeded', cliErrorLines: [] }, CFG),
    'quota'
  );
});

test('parseResetDelayMs extracts relative and ISO reset timestamps with 60s buffer', () => {
  assert.equal(parseResetDelayMs('Quota resets in 2h 30m'), ((2 * 3600 + 30 * 60 + 60) * 1000));
  const futureIso = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const parsed = parseResetDelayMs(`Try again after ${futureIso}`);
  assert.ok(parsed > 10 * 60 * 1000 && parsed < 12 * 60 * 1000);
  assert.equal(parseResetDelayMs('no time here'), null);
});

test('parseAgyUsageJson parses real fixture for Gemini healthy, Claude exhausted, and malformed JSON', () => {
  const sample = fs.readFileSync(path.join(process.cwd(), 'scripts', 'harness', 'fixtures', 'agy-usage-sample.json'), 'utf8');

  const gemini = parseAgyUsageJson(sample, 'gemini-neon-high', 10);
  assert.equal(gemini.ok, true);
  assert.equal(gemini.remainingPct, 30.9);
  assert.equal(gemini.resetAtIso, null);
  assert.equal(gemini.authError, false);

  const claude = parseAgyUsageJson(sample, 'claude-sonnet-4-6', 10);
  assert.equal(claude.ok, true);
  assert.equal(claude.remainingPct, 0);
  assert.equal(claude.resetAtIso, '2027-01-05T13:20:54Z');
  assert.equal(claude.authError, false);

  const bad = parseAgyUsageJson('{not json', 'gemini-neon-high', 10);
  assert.equal(bad.ok, false);
  assert.equal(bad.authError, false);
});

test('parseStreamJsonEvent and extractStreamFinalResult parse agy stream-json fixture', () => {
  const sample = fs.readFileSync(path.join(process.cwd(), 'scripts', 'harness', 'fixtures', 'agy-stream-sample.jsonl'), 'utf8');
  const firstEvent = parseStreamJsonEvent(sample.split(/\r?\n/)[0]);
  assert.equal(firstEvent.event, 'init');
  assert.equal(parseStreamJsonEvent('not json'), null);

  const extracted = extractStreamFinalResult(sample);
  assert.equal(extracted.isStreamJson, true);
  assert.equal(extracted.response, 'OK');
  assert.equal(extracted.status, 'SUCCESS');
  assert.equal(extracted.usage.input_tokens, 120);
  assert.equal(extracted.usage.output_tokens, 4);
  assert.equal(extracted.usage.total_tokens, 134);
});

test('createStuckDetector trips on 3x error, 4x identical obs, and 6x A-B-A-B cycle', () => {
  const errDet = createStuckDetector();
  assert.equal(errDet.record({ tool: 'run_command', args: { cmd: 'x' }, isError: true }).stuck, false);
  assert.equal(errDet.record({ tool: 'run_command', args: { cmd: 'x' }, isError: true }).stuck, false);
  assert.equal(errDet.record({ tool: 'run_command', args: { cmd: 'x' }, isError: true }).stuck, true);

  const obsDet = createStuckDetector();
  for (let i = 0; i < 3; i += 1) {
    assert.equal(obsDet.record({ tool: 'read_file', args: { p: 'a' }, resultHash: 'same' }).stuck, false);
  }
  assert.equal(obsDet.record({ tool: 'read_file', args: { p: 'a' }, resultHash: 'same' }).stuck, true);

  const cycleDet = createStuckDetector();
  const seq = [
    { tool: 'read_file', args: { p: 'A' }, resultHash: '1' },
    { tool: 'read_file', args: { p: 'B' }, resultHash: '2' },
    { tool: 'read_file', args: { p: 'A' }, resultHash: '3' },
    { tool: 'read_file', args: { p: 'B' }, resultHash: '4' },
    { tool: 'read_file', args: { p: 'A' }, resultHash: '5' },
  ];
  for (const s of seq) {
    assert.equal(cycleDet.record(s).stuck, false);
  }
  assert.equal(cycleDet.record({ tool: 'read_file', args: { p: 'B' }, resultHash: '6' }).stuck, true);
});

test('waitForQuotaReset respects STOP sentinel quickly, exits after 3 non-quota probe errors, and never probes fast for strong', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-quota-'));
  try {
    const stopPath = path.join(tmp, 'harness', 'runtime', 'STOP');
    fs.mkdirSync(path.dirname(stopPath), { recursive: true });
    fs.writeFileSync(stopPath, 'stop\n', 'utf8');

    const fastConfig = {
      ...CFG,
      quotaProbe: { intervalsMinutes: [0.001], jitterRatio: 0, maxWaitHours: 1, tickSeconds: 0.01, useUsageJson: false },
    };

    const stoppedRes = await waitForQuotaReset({
      repoRoot: tmp,
      config: fastConfig,
      failedTier: 'strong',
      failedModel: 'm-strong',
      runProbeFn: async () => ({ ok: true }),
    });
    assert.equal(stoppedRes.stopped, true);
    assert.equal(stoppedRes.resumed, false);

    fs.unlinkSync(stopPath);
    let probeCalls = 0;
    const brokenRes = await waitForQuotaReset({
      repoRoot: tmp,
      config: fastConfig,
      failedTier: 'strong',
      failedModel: 'm-strong',
      runProbeFn: async () => {
        probeCalls += 1;
        return { ok: false, stderr: 'SyntaxError: boom', cliErrorLines: [], status: 1 };
      },
    });
    assert.equal(brokenRes.resumed, false);
    assert.equal(brokenRes.reason, 'quota_probe_broken');
    assert.equal(probeCalls, 3);

    // Ensure probe config uses strong model when failedTier is strong (not fast).
    const src = fs.readFileSync(path.join(process.cwd(), 'scripts', 'harness', 'orchestrator.mjs'), 'utf8');
    assert.ok(src.includes('model: failedModel ?? config.models?.[failedTier] ?? null'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('pickNextFeature honors dependsOn, contractHash lock, and skips passing/blocked', () => {
  const queue = {
    features: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
  };
  const map = new Map([
    ['a', { id: 'a', contractHash: 'hash', dependsOn: [], runtime: { status: 'passing' } }],
    ['b', { id: 'b', contractHash: 'hash', dependsOn: ['a'], runtime: { status: 'blocked' } }],
    ['c', { id: 'c', contractHash: 'hash', dependsOn: ['b'], runtime: { status: 'failing' } }],
    ['d', { id: 'd', contractHash: 'hash', dependsOn: ['a'], runtime: { status: 'failing' } }],
  ]);
  assert.equal(pickNextFeature(queue, map)?.id, 'd');
  map.get('d').contractHash = null;
  assert.equal(pickNextFeature(queue, map), null);
});

test('parseReviewerJson enforces symmetric fail-closed rules and auto-approves nit-only REQUEST_CHANGES', () => {
  const nitOnly = JSON.stringify({
    verdict: 'REQUEST_CHANGES',
    summary: 'Minor naming note only.',
    taskCompliance: [{ taskId: 'T1', met: true, evidence: 'All checks green.' }],
    scopeDrift: { hasDrift: false, unrequestedChanges: [] },
    qualityFindings: [{ severity: 'nit', rule: 'style', file: 'src/a.ts', line: 3, message: 'Rename var', fixHint: 'Optional' }],
    testQuality: { adequate: true, gaps: [] },
    mustFix: [],
  });
  const ok = parseReviewerJson(`\`\`\`json\n${nitOnly}\n\`\`\``);
  assert.equal(ok.ok, true);
  assert.equal(ok.verdict.verdict, 'APPROVE');

  // APPROVE with scopeDrift blocker -> escalated to REQUEST_CHANGES with synthesized mustFix.
  const approveWithScopeBlocker = JSON.stringify({
    verdict: 'APPROVE',
    summary: 'Looks good overall.',
    taskCompliance: [{ taskId: 'T1', met: true, evidence: 'Done.' }],
    scopeDrift: { hasDrift: true, unrequestedChanges: [{ file: 'src/b.ts', summary: 'Edited unrelated file', severity: 'blocker' }] },
    qualityFindings: [],
    testQuality: { adequate: true, gaps: [] },
    mustFix: [],
  });
  const escScope = parseReviewerJson(approveWithScopeBlocker);
  assert.equal(escScope.ok, true);
  assert.equal(escScope.verdict.verdict, 'REQUEST_CHANGES');
  assert.ok(escScope.verdict.mustFix.some((m) => m.includes('Edited unrelated file')));

  // APPROVE with testQuality.adequate: false -> escalated to REQUEST_CHANGES with gaps[].
  const approveWithBadTests = JSON.stringify({
    verdict: 'APPROVE',
    summary: 'Code looks okay.',
    taskCompliance: [{ taskId: 'T1', met: true, evidence: 'Done.' }],
    scopeDrift: { hasDrift: false, unrequestedChanges: [] },
    qualityFindings: [],
    testQuality: { adequate: false, gaps: ['Missing negative edge case'] },
    mustFix: [],
  });
  const escTests = parseReviewerJson(approveWithBadTests);
  assert.equal(escTests.ok, true);
  assert.equal(escTests.verdict.verdict, 'REQUEST_CHANGES');
  assert.ok(escTests.verdict.mustFix.some((m) => m.includes('Missing negative edge case')));

  // REQUEST_CHANGES with blocker and empty mustFix -> stays REQUEST_CHANGES and synthesizes mustFix.
  const reqWithEmptyMustFix = JSON.stringify({
    verdict: 'REQUEST_CHANGES',
    summary: 'Missing user_id filter.',
    taskCompliance: [{ taskId: 'T1', met: false, evidence: 'Delete lacks user_id.' }],
    scopeDrift: { hasDrift: false, unrequestedChanges: [] },
    qualityFindings: [{ severity: 'blocker', rule: 'rls', file: 'src/store.ts', line: 10, message: 'Missing eq user_id', fixHint: 'Add .eq("user_id", userId)' }],
    testQuality: { adequate: false, gaps: ['Add cross-user check'] },
    mustFix: [],
  });
  const blocked = parseReviewerJson(reqWithEmptyMustFix);
  assert.equal(blocked.ok, true);
  assert.equal(blocked.verdict.verdict, 'REQUEST_CHANGES');
  assert.ok(blocked.verdict.mustFix.length >= 1);

  assert.equal(parseReviewerJson('not json at all').ok, false);
});

test('collectReviewerDiff prioritizes src/ before GRAPH_REPORT.md, uses --unified=3, and summarizes GRAPH_REPORT.md', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-diff-'));
  try {
    execFileSync('git', ['init', '-b', 'main'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.name', 'Harness Test'], { cwd: tmp, stdio: 'ignore' });

    fs.mkdirSync(path.join(tmp, 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'graphify-out'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'src', 'app.ts'), 'line1\nline2\nline3\nline4\nline5\n');
    fs.writeFileSync(path.join(tmp, 'graphify-out', 'GRAPH_REPORT.md'), 'old report\n');
    execFileSync('git', ['add', '.'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'init'], { cwd: tmp, stdio: 'ignore' });

    execFileSync('git', ['checkout', '-b', 'feat/test'], { cwd: tmp, stdio: 'ignore' });
    fs.writeFileSync(path.join(tmp, 'src', 'app.ts'), 'line1\nline2\nCHANGED\nline4\nline5\n');
    fs.writeFileSync(path.join(tmp, 'graphify-out', 'GRAPH_REPORT.md'), 'new huge report body\n');
    execFileSync('git', ['add', '.'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'change'], { cwd: tmp, stdio: 'ignore' });

    const diff = collectReviewerDiff(tmp, 'main', 60000);
    assert.ok(diff.includes('graphify-out/GRAPH_REPORT.md: +1/-1 lines (summarized only)'));
    assert.ok(!diff.includes('new huge report body'));
    assert.ok(diff.includes('diff --git a/src/app.ts b/src/app.ts'));
    // --unified=3 keeps surrounding context lines
    assert.ok(diff.includes(' line1'));
    assert.ok(diff.includes(' line5'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('computeReviewPanelRoles fans out parallel critics based on risk and UI changes', () => {
  assert.deepEqual(computeReviewPanelRoles({ feature: { risk: 'low', hasUiChanges: false }, highRiskHits: [] }), ['reviewer']);
  assert.deepEqual(computeReviewPanelRoles({ feature: { risk: 'high', hasUiChanges: true }, highRiskHits: [] }), ['reviewer', 'security-reviewer', 'ui-reviewer']);
  assert.deepEqual(computeReviewPanelRoles({ feature: { risk: 'low', hasUiChanges: false }, highRiskHits: ['pattern:localStorage'] }), ['reviewer', 'security-reviewer']);
});

test('detectHighRiskHits flags sensitive paths and added lines only', () => {
  const diff = [
    '+++ b/src/proxy.ts',
    '-localStorage.getItem("old")',
    '+const x = window.localStorage.getItem("y");',
  ].join('\n');
  const hits = detectHighRiskHits(diff, ['src/proxy.ts'], CFG);
  assert.ok(hits.includes('path:src/proxy.ts'));
  assert.ok(hits.includes('pattern:localStorage'));
});

test('buildProgressBoard preserves Shared Gotchas and appendChangelogEntry does not duplicate ### Added (Harness)', () => {
  const queue = { features: [{ id: 'f1' }, { id: 'f2' }] };
  const map = new Map([
    ['f1', { id: 'f1', title: 'Budgets', risk: 'high', runtime: { status: 'passing', mergedCommit: 'abc1234', updatedAt: '2026-12-29T00:00:00Z' } }],
    ['f2', { id: 'f2', title: 'Export', risk: 'low', runtime: { status: 'blocked', blockedReason: 'max_attempts', updatedAt: '2026-12-29T01:00:00Z' } }],
  ]);
  const existingBoard = '# Board\n\n## Shared Gotchas ("Signs")\n- Watch Windows junctions.\n';
  const board = buildProgressBoard(queue, map, 120, existingBoard);
  assert.ok(board.includes('## Shared Gotchas ("Signs")'));
  assert.ok(board.includes('Watch Windows junctions.'));

  const capped = buildProgressBoard(queue, map, 12);
  assert.ok(capped.split('\n').length <= 13);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-cl-'));
  try {
    fs.writeFileSync(path.join(tmp, 'CHANGELOG.md'), '# Changelog\n\nThe format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).\n');
    appendChangelogEntry(tmp, { id: 'f1', title: 'First' }, 'aaa1111', '1 file');
    appendChangelogEntry(tmp, { id: 'f2', title: 'Second' }, 'bbb2222', '2 files');
    const cl = fs.readFileSync(path.join(tmp, 'CHANGELOG.md'), 'utf8');
    const today = formatLocalDate();
    assert.equal((cl.match(new RegExp(`## \\[${today}\\]`, 'g')) ?? []).length, 1);
    assert.equal((cl.match(/### Added \(Harness\)/g) ?? []).length, 1);
    assert.ok(cl.includes('First'));
    assert.ok(cl.includes('Second'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  const report = buildMorningReport({
    outcomes: [
      { id: 'f1', title: 'Budgets', risk: 'high', status: 'passing', mergedCommit: 'abc1234', diffStat: '2 files changed', highRiskHits: ['path:src/proxy.ts'], pendingLiveDbChecks: ['F-e2e-db'], deferredNits: [] },
      { id: 'f2', title: 'Export', risk: 'low', status: 'blocked', blockedReason: 'same_error_4x' },
    ],
    haltReason: 'queue_complete',
    startedAt: '2026-12-29T00:00:00Z',
    elapsedHours: 4.5,
    config: CFG,
  });
  assert.ok(report.includes('High-Risk Spotlight'));
  assert.ok(report.includes('git revert -m 1 abc1234'));
  assert.ok(report.includes('F-e2e-db'));
  assert.ok(report.includes('feat/f2'));
});

test('orchestrator rejects config.pushMain === true and config.pushBranches === true', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-nopush-'));
  try {
    execFileSync('git', ['init', '-b', 'main'], { cwd: tmp, stdio: 'ignore' });
    fs.mkdirSync(path.join(tmp, 'harness', 'features'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'harness', 'queue.json'), JSON.stringify({ schemaVersion: 1, features: [] }));
    const scriptPath = path.resolve(process.cwd(), 'scripts', 'harness', 'orchestrator.mjs');

    fs.writeFileSync(path.join(tmp, 'harness', 'config.json'), JSON.stringify({ pushMain: true, pushBranches: false }));
    assert.throws(() => execFileSync('node', [scriptPath, '--dry-run'], { cwd: tmp, stdio: 'pipe' }));

    fs.writeFileSync(path.join(tmp, 'harness', 'config.json'), JSON.stringify({ pushMain: false, pushBranches: true }));
    assert.throws(() => execFileSync('node', [scriptPath, '--dry-run'], { cwd: tmp, stdio: 'pipe' }));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('normalizeErrorFingerprint collapses timestamps/durations/hashes and truncateLines caps output', () => {
  const a = normalizeErrorFingerprint('Error at 2026-12-29T01:02:03Z after 412ms in abc1234def56 file.ts:10:2');
  const b = normalizeErrorFingerprint('Error at 2026-12-29T09:59:59Z after 998ms in deadbeef0000 file.ts:99:7');
  assert.equal(a, b);
  assert.ok(truncateLines('1\n2\n3\n4\n5', 2).includes('omitted'));
});
