import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMorningReport,
  buildProgressBoard,
  classifyAgentError,
  computeReviewPanelRoles,
  parseResetDelayMs,
  parseReviewerJson,
  pickNextFeature,
} from './orchestrator.mjs';
import { detectHighRiskHits, normalizeErrorFingerprint, truncateLines } from './utils.mjs';

const CFG = {
  quotaErrorPatterns: ['quota', 'rate limit', '429'],
  authErrorPatterns: ['unauthenticated', 'login required'],
  infraErrorPatterns: ['EBUSY', 'ECONNRESET'],
  highRiskPaths: ['supabase/migrations/', 'src/proxy.ts'],
  highRiskPatterns: ['dangerouslySetInnerHTML', 'localStorage'],
  branchPrefix: 'feat/',
};

test('classifyAgentError distinguishes auth, quota, infra, and task errors', () => {
  assert.equal(classifyAgentError('Error: unauthenticated, please sign in', CFG), 'auth');
  assert.equal(classifyAgentError('Print mode: not authenticated, silent auth failed', { ...CFG, authErrorPatterns: [...CFG.authErrorPatterns, 'not authenticated', 'silent auth failed'] }), 'auth');
  assert.equal(classifyAgentError('HTTP 429 Too Many Requests: quota reached', CFG), 'quota');
  assert.equal(classifyAgentError('EBUSY: resource busy or locked', CFG), 'infra');
  assert.equal(classifyAgentError('TypeError: cannot read properties of undefined', CFG), 'task');
});

test('parseResetDelayMs extracts relative and ISO reset timestamps with 60s buffer', () => {
  assert.equal(parseResetDelayMs('Quota resets in 2h 30m'), ((2 * 3600 + 30 * 60 + 60) * 1000));
  const futureIso = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const parsed = parseResetDelayMs(`Try again after ${futureIso}`);
  assert.ok(parsed > 10 * 60 * 1000 && parsed < 12 * 60 * 1000);
  assert.equal(parseResetDelayMs('no time here'), null);
});

test('pickNextFeature honors dependsOn, approval lock, and skips passing/blocked', () => {
  const queue = {
    features: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
  };
  const map = new Map([
    ['a', { id: 'a', approvedByHuman: true, dependsOn: [], runtime: { status: 'passing' } }],
    ['b', { id: 'b', approvedByHuman: true, dependsOn: ['a'], runtime: { status: 'blocked' } }],
    ['c', { id: 'c', approvedByHuman: true, dependsOn: ['b'], runtime: { status: 'failing' } }],
    ['d', { id: 'd', approvedByHuman: true, dependsOn: ['a'], runtime: { status: 'failing' } }],
  ]);
  assert.equal(pickNextFeature(queue, map)?.id, 'd');
  map.get('d').approvedByHuman = false;
  assert.equal(pickNextFeature(queue, map), null);
});

test('parseReviewerJson validates schema and auto-approves nit-only REQUEST_CHANGES', () => {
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

  const withBlocker = JSON.stringify({
    verdict: 'REQUEST_CHANGES',
    summary: 'Missing user_id filter.',
    taskCompliance: [{ taskId: 'T1', met: false, evidence: 'Delete lacks user_id.' }],
    scopeDrift: { hasDrift: false, unrequestedChanges: [] },
    qualityFindings: [{ severity: 'blocker', rule: 'rls', file: 'src/store.ts', line: 10, message: 'Missing eq user_id', fixHint: 'Add .eq("user_id", userId)' }],
    testQuality: { adequate: false, gaps: ['Add cross-user check'] },
    mustFix: ['Add user_id filter'],
  });
  const blocked = parseReviewerJson(withBlocker);
  assert.equal(blocked.ok, true);
  assert.equal(blocked.verdict.verdict, 'REQUEST_CHANGES');

  assert.equal(parseReviewerJson('not json at all').ok, false);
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

test('buildProgressBoard caps lines and buildMorningReport includes spotlight and rollback', () => {
  const queue = { features: [{ id: 'f1' }, { id: 'f2' }] };
  const map = new Map([
    ['f1', { id: 'f1', title: 'Budgets', risk: 'high', runtime: { status: 'passing', mergedCommit: 'abc1234', updatedAt: '2026-12-29T00:00:00Z' } }],
    ['f2', { id: 'f2', title: 'Export', risk: 'low', runtime: { status: 'blocked', blockedReason: 'max_attempts', updatedAt: '2026-12-29T01:00:00Z' } }],
  ]);
  const board = buildProgressBoard(queue, map, 12);
  assert.ok(board.split('\n').length <= 13);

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

test('normalizeErrorFingerprint collapses timestamps/durations/hashes and truncateLines caps output', () => {
  const a = normalizeErrorFingerprint('Error at 2026-12-29T01:02:03Z after 412ms in abc1234def56 file.ts:10:2');
  const b = normalizeErrorFingerprint('Error at 2026-12-29T09:59:59Z after 998ms in deadbeef0000 file.ts:99:7');
  assert.equal(a, b);
  assert.ok(truncateLines('1\n2\n3\n4\n5', 2).includes('omitted'));
});
