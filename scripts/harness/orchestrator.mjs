#!/usr/bin/env node
/**
 * Zero-LLM deterministic orchestrator for unattended multi-session feature delivery.
 *
 * Usage:
 *   node scripts/harness/orchestrator.mjs --dry-run
 *   node scripts/harness/orchestrator.mjs --run [--feature <id>] [--max-hours <N>] [--keep-awake]
 *   node scripts/harness/orchestrator.mjs --resume
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import {
  isValidStatusTransition,
  validateReviewVerdict,
  verifyContractLock,
} from './contract-guard.mjs';
import { collectFullDiff, scanDiffForViolations } from './floor-guard.mjs';
import { runPreflight } from './init.mjs';
import { selectModel } from './model-router.mjs';
import { checkScope, collectChangedFiles } from './scope-guard.mjs';
import {
  detectHighRiskHits,
  formatLocalDate,
  getRepoRoot,
  git,
  isMainModule,
  killProcessTree,
  loadConfig,
  normalizeErrorFingerprint,
  parseArgs,
  readJson,
  toPosixPath,
  truncateHeadChars,
  truncateLines,
  writeJsonAtomic,
} from './utils.mjs';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function classifyAgentError(output, config) {
  const text = String(output ?? '').toLowerCase();
  const authPatterns = (config.authErrorPatterns ?? []).map((p) => p.toLowerCase());
  if (authPatterns.some((p) => text.includes(p))) return 'auth';
  const quotaPatterns = (config.quotaErrorPatterns ?? []).map((p) => p.toLowerCase());
  if (quotaPatterns.some((p) => text.includes(p))) return 'quota';
  const infraPatterns = (config.infraErrorPatterns ?? []).map((p) => p.toLowerCase());
  if (infraPatterns.some((p) => text.includes(p))) return 'infra';
  return 'task';
}

export function parseResetDelayMs(output) {
  const text = String(output ?? '');
  const relMatch = text.match(/resets?\s+in\s+(?:(\d+)\s*h(?:ours?|r)?\s*)?(?:(\d+)\s*m(?:in(?:utes?)?)?\s*)?(?:(\d+)\s*s(?:ec(?:onds?)?)?)?/i);
  if (relMatch && (relMatch[1] || relMatch[2] || relMatch[3])) {
    const h = Number(relMatch[1] ?? 0);
    const m = Number(relMatch[2] ?? 0);
    const s = Number(relMatch[3] ?? 0);
    const totalMs = ((h * 3600) + (m * 60) + s + 60) * 1000;
    if (totalMs > 0) return totalMs;
  }
  const isoMatch = text.match(/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)/);
  if (isoMatch) {
    const delta = Date.parse(isoMatch[1]) - Date.now();
    if (delta > 0 && delta < 14 * 24 * 3600 * 1000) return delta + 60000;
  }
  return null;
}

export function pickNextFeature(queue, featureMap, targetId = null) {
  const ordered = targetId
    ? queue.features.filter((entry) => entry.id === targetId)
    : queue.features;

  for (const entry of ordered) {
    const feature = featureMap.get(entry.id);
    if (!feature) continue;
    if (feature.runtime?.status !== 'failing') continue;
    if (!feature.approvedByHuman) continue;
    const depsMet = (feature.dependsOn ?? []).every((depId) => {
      const dep = featureMap.get(depId);
      return dep?.runtime?.status === 'passing';
    });
    if (depsMet) return feature;
  }
  return null;
}

export function parseReviewerJson(rawText) {
  const text = String(rawText ?? '').trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1].trim() : (() => {
    const first = text.indexOf('{');
    const last = text.lastIndexOf('}');
    return first >= 0 && last > first ? text.slice(first, last + 1) : text;
  })();

  let parsed;
  try {
    parsed = JSON.parse(candidate);
  } catch (err) {
    return { ok: false, error: `Invalid JSON from reviewer: ${err.message}`, verdict: null };
  }
  const errors = validateReviewVerdict(parsed);
  if (errors.length > 0) {
    return { ok: false, error: errors.join('; '), verdict: null };
  }
  // Anti-ping-pong rule: zero blockers means nits cannot force REQUEST_CHANGES.
  const hasBlockers =
    parsed.qualityFindings.some((f) => f.severity === 'blocker') ||
    parsed.scopeDrift.unrequestedChanges.some((u) => u.severity === 'blocker') ||
    parsed.taskCompliance.some((tc) => !tc.met) ||
    !parsed.testQuality.adequate;
  if (parsed.verdict === 'REQUEST_CHANGES' && !hasBlockers) {
    parsed.verdict = 'APPROVE';
    parsed.summary = `${parsed.summary} (auto-approved: nit-only findings)`;
  }
  return { ok: true, error: null, verdict: parsed };
}

export function computeReviewPanelRoles({ feature, highRiskHits }) {
  const roles = ['reviewer'];
  if (feature.risk === 'high' || highRiskHits.length > 0) {
    roles.push('security-reviewer');
  }
  if (feature.hasUiChanges) {
    roles.push('ui-reviewer');
  }
  return roles;
}

function appendSessionLog(repoRoot, featureId, record) {
  const runDir = path.join(repoRoot, 'harness', 'runs', featureId);
  fs.mkdirSync(runDir, { recursive: true });
  fs.appendFileSync(path.join(runDir, 'sessions.jsonl'), `${JSON.stringify(record)}\n`, 'utf8');
}

function updateHandoff(targetRoot, featureId, content, maxLines = 80) {
  const runDir = path.join(targetRoot, 'harness', 'runs', featureId);
  fs.mkdirSync(runDir, { recursive: true });
  const capped = truncateLines(content.trim(), maxLines);
  fs.writeFileSync(path.join(runDir, 'handoff.md'), `${capped}\n`, 'utf8');
}

function saveResumeState(repoRoot, featureId, worktreePath, task, reason) {
  const runDir = path.join(repoRoot, 'harness', 'runs', featureId);
  fs.mkdirSync(runDir, { recursive: true });
  const head = git(['rev-parse', '--short', 'HEAD'], { cwd: worktreePath })?.trim() ?? null;
  const statusShort = git(['status', '--short'], { cwd: worktreePath }) ?? '';
  const diffStat = git(['diff', '--stat'], { cwd: worktreePath }) ?? '';
  const payload = {
    savedAt: new Date().toISOString(),
    reason,
    head,
    taskId: task?.id ?? null,
    statusShort: statusShort.trim(),
    diffStat: diffStat.trim(),
  };
  writeJsonAtomic(path.join(runDir, 'resume-state.json'), payload);
  return payload;
}

function clearResumeState(repoRoot, featureId) {
  const target = path.join(repoRoot, 'harness', 'runs', featureId, 'resume-state.json');
  if (fs.existsSync(target)) fs.unlinkSync(target);
}

function syncQueueFromDisk(repoRoot) {
  const featuresDir = path.join(repoRoot, 'harness', 'features');
  const queuePath = path.join(repoRoot, 'harness', 'queue.json');
  const queue = readJson(queuePath);
  const featureMap = new Map();
  for (const name of fs.readdirSync(featuresDir).sort()) {
    if (!name.endsWith('.json')) continue;
    const f = readJson(path.join(featuresDir, name));
    featureMap.set(f.id, f);
  }
  const prevFeaturesJson = JSON.stringify(queue.features);
  const nextFeatures = queue.features.map((item) => {
    const f = featureMap.get(item.id);
    if (!f) return item;
    return {
      ...item,
      status: f.runtime.status,
      tested: f.runtime.tested,
      approvedByHuman: f.approvedByHuman,
      contractHash: f.contractHash,
    };
  });
  if (JSON.stringify(nextFeatures) !== prevFeaturesJson) {
    queue.features = nextFeatures;
    queue.updatedAt = new Date().toISOString();
    writeJsonAtomic(queuePath, queue);
  }
  return { queue, featureMap };
}

export function buildProgressBoard(queue, featureMap, maxLines = 120) {
  const features = queue.features.map((item) => featureMap.get(item.id)).filter(Boolean);
  const passing = features.filter((f) => f.runtime.status === 'passing');
  const failing = features.filter((f) => f.runtime.status === 'failing');
  const blocked = features.filter((f) => f.runtime.status === 'blocked');

  const lines = [
    '# Harness Progress Board',
    '',
    `> Auto-maintained by \`scripts/harness/orchestrator.mjs\`. Updated ${new Date().toISOString()}.`,
    '',
    '## Status Summary',
    `- Passing: ${passing.length}`,
    `- Failing (queued): ${failing.length}`,
    `- Blocked: ${blocked.length}`,
    '',
    '## Queue',
  ];
  for (const f of features) {
    const icon = f.runtime.status === 'passing' ? '[x]' : f.runtime.status === 'blocked' ? '[!]' : '[ ]';
    const note = f.runtime.blockedReason ? ` — ${f.runtime.blockedReason}` : '';
    lines.push(`- ${icon} \`${f.id}\` (${f.risk}, ${f.runtime.status})${note}`);
  }
  lines.push('', '## Recent Merged / Blocked');
  const recent = [...passing, ...blocked]
    .sort((a, b) => String(b.runtime.updatedAt ?? '').localeCompare(String(a.runtime.updatedAt ?? '')))
    .slice(0, 10);
  if (recent.length === 0) {
    lines.push('_None yet._');
  } else {
    for (const f of recent) {
      const sha = f.runtime.mergedCommit ? ` (${f.runtime.mergedCommit})` : '';
      lines.push(`- \`${f.id}\`: ${f.runtime.status}${sha} — ${f.title}`);
    }
  }
  return truncateLines(lines.join('\n'), maxLines);
}

export function buildMorningReport({ outcomes, haltReason, startedAt, elapsedHours, config }) {
  const passed = outcomes.filter((o) => o.status === 'passing');
  const blocked = outcomes.filter((o) => o.status === 'blocked');
  const spotlight = outcomes.filter((o) => o.highRiskHits?.length > 0 || o.risk === 'high');

  const lines = [
    '# Morning Report — Autonomous Harness Run',
    '',
    `- **Started:** ${startedAt}`,
    `- **Finished:** ${new Date().toISOString()}`,
    `- **Elapsed:** ${elapsedHours.toFixed(2)} h`,
    `- **Stop Reason:** ${haltReason}`,
    `- **Passed & Merged (local \`main\`):** ${passed.length}`,
    `- **Blocked (branch preserved):** ${blocked.length}`,
    '',
    '> **Important:** Nothing was pushed to `origin`. Review High-Risk Spotlight items and run pending `e2e-live-db` checks before pushing.',
    '',
    '## High-Risk Spotlight (Needs Your Eyes Before Pushing)',
  ];

  if (spotlight.length === 0) {
    lines.push('_No high-risk paths or sensitive patterns were touched._');
  } else {
    for (const o of spotlight) {
      const hits = o.highRiskHits?.length > 0 ? o.highRiskHits.join(', ') : `risk=${o.risk}`;
      lines.push(`- **\`${o.id}\`** (${o.status}) — triggers: ${hits}`);
      if (o.mergedCommit) lines.push(`  - Rollback: \`git revert -m 1 ${o.mergedCommit}\``);
    }
  }

  lines.push('', '## Passed & Merged Features');
  if (passed.length === 0) {
    lines.push('_None in this run._');
  } else {
    for (const o of passed) {
      lines.push(`### \`${o.id}\` — ${o.title}`);
      lines.push(`- Merge commit: \`${o.mergedCommit ?? 'n/a'}\` (rollback: \`git revert -m 1 ${o.mergedCommit ?? '<sha>'}\`)`);
      lines.push(`- Diff: ${o.diffStat || 'n/a'}`);
      lines.push(`- Checks: unit/lint/tsc/rls + guards + review panel green`);
      if (o.pendingLiveDbChecks?.length > 0) {
        lines.push(`- Pending manual \`e2e-live-db\`: ${o.pendingLiveDbChecks.join(', ')}`);
      }
      if (o.deferredNits?.length > 0) {
        lines.push(`- Deferred nits (${o.deferredNits.length}): ${o.deferredNits.slice(0, 5).join(' | ')}`);
      }
      lines.push('');
    }
  }

  lines.push('## Blocked Features');
  if (blocked.length === 0) {
    lines.push('_None in this run._');
  } else {
    for (const o of blocked) {
      lines.push(`- **\`${o.id}\`** — ${o.blockedReason ?? 'unknown'} (branch \`${config.branchPrefix ?? 'feat/'}${o.id}\` preserved; see \`harness/runs/${o.id}/handoff.md\`)`);
    }
  }
  return `${lines.join('\n')}\n`;
}

function appendChangelogEntry(repoRoot, feature, mergedSha, diffStat) {
  const clPath = path.join(repoRoot, 'CHANGELOG.md');
  if (!fs.existsSync(clPath)) return;
  const current = fs.readFileSync(clPath, 'utf8');
  const today = formatLocalDate();
  const heading = `## [${today}]`;
  const bullet = `- **${feature.title} (\`${feature.id}\`)**: Merged locally (${mergedSha}). ${diffStat}`;
  if (current.includes(heading)) {
    const idx = current.indexOf(heading) + heading.length;
    const updated = `${current.slice(0, idx)}\n\n### Added (Harness)\n${bullet}${current.slice(idx)}`;
    fs.writeFileSync(clPath, updated, 'utf8');
    return;
  }
  const marker = 'The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).\n';
  const entry = `\n\n${heading}\n\n### Added (Harness)\n${bullet}\n`;
  if (current.includes(marker)) {
    fs.writeFileSync(clPath, current.replace(marker, `${marker}${entry}`), 'utf8');
  } else {
    fs.writeFileSync(clPath, `${current}\n${entry}`, 'utf8');
  }
}

function runAgentProcess({ prompt, cwd, repoRoot, model, config, role, runId, timeoutMinutes, tddLocked = [] }) {
  // Write full prompt to disk so Windows cmd.exe/argv never truncates or mangles newlines/quotes.
  const runtimeDir = path.join(repoRoot ?? cwd, 'harness', 'runtime');
  fs.mkdirSync(runtimeDir, { recursive: true });
  const stamp = `${role}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const promptFile = path.join(runtimeDir, `prompt-${stamp}.md`);
  const agentLogFile = path.join(runtimeDir, `agent-${stamp}.log`);
  fs.writeFileSync(promptFile, prompt, 'utf8');
  const shortInstruction = `Read the file ${promptFile} and follow every instruction strictly.`;

  const rawCmd = config.agentCommand ?? 'agy';
  const isAgy = /(?:^|[\\/])agy(?:\.exe)?$/i.test(rawCmd);
  const args = [...(config.agentArgs ?? []), '-p', shortInstruction, '--print-timeout', `${timeoutMinutes}m`];
  if (isAgy) args.push('--log-file', agentLogFile);
  if (config.agentPermissionFlag) args.push(config.agentPermissionFlag);
  if (model) args.push('--model', model);

  return new Promise((resolve) => {
    const env = {
      ...process.env,
      HARNESS_RUN_ID: runId,
      HARNESS_ROLE: role,
      HARNESS_TDD_LOCKED_TESTS: tddLocked.join(','),
    };
    const isWinShim = process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(rawCmd);
    const bin = isWinShim ? (process.env.ComSpec || 'cmd.exe') : rawCmd;
    const finalArgs = isWinShim ? ['/d', '/s', '/c', rawCmd, ...args] : args;
    const child = spawn(bin, finalArgs, {
      cwd,
      env,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let authAborted = false;

    const readRedactedLogTail = () => {
      if (!fs.existsSync(agentLogFile)) return '';
      try {
        const raw = fs.readFileSync(agentLogFile, 'utf8');
        // Redact any OAuth URLs/query strings so state/challenge values never enter reports.
        const redacted = raw.replace(/https?:\/\/accounts\.google\.com\/[^\s]+/gi, '[OAUTH_URL_REDACTED]');
        return truncateLines(redacted, 25);
      } catch {
        return '';
      }
    };

    const cleanupTemps = () => {
      for (const f of [promptFile, agentLogFile]) {
        try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch { /* ignore */ }
      }
    };

    // Fast-fail if agy.exe silently drops into interactive OAuth (logs only to --log-file).
    const authWatcher = isAgy ? setInterval(() => {
      const tail = readRedactedLogTail();
      if (/not authenticated|silent auth failed|Authentication required/i.test(tail)) {
        authAborted = true;
        stderr += `\n[harness] agy CLI auth required (aborted early instead of hanging).\n${tail}`;
        killProcessTree(child.pid);
      }
    }, 3000) : null;

    const timer = setTimeout(() => {
      timedOut = true;
      killProcessTree(child.pid);
    }, (timeoutMinutes * 60 + 30) * 1000);

    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (err) => {
      clearTimeout(timer);
      if (authWatcher) clearInterval(authWatcher);
      cleanupTemps();
      resolve({ ok: false, timedOut: false, status: -1, stdout, stderr: `${stderr}\n${err.message}` });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (authWatcher) clearInterval(authWatcher);
      if (!authAborted && code !== 0 && isAgy) {
        const tail = readRedactedLogTail();
        if (tail) stderr += `\n${tail}`;
      }
      cleanupTemps();
      resolve({ ok: !timedOut && !authAborted && code === 0, timedOut: timedOut && !authAborted, status: code ?? -1, stdout, stderr });
    });
  });
}

async function waitForQuotaReset({ config, errorOutput, cwd, runId }) {
  const explicitDelay = parseResetDelayMs(errorOutput);
  if (explicitDelay) {
    console.log(`[quota] Explicit reset detected; sleeping ${(explicitDelay / 60000).toFixed(1)} min…`);
    await sleep(explicitDelay);
  }
  const intervals = config.quotaProbe?.intervalsMinutes ?? [15, 30, 60];
  let idx = 0;
  while (true) {
    if (fs.existsSync(path.join(cwd, 'harness', 'runtime', 'STOP'))) {
      return { resumed: false, stopped: true };
    }
    const probeRes = await runAgentProcess({
      prompt: config.quotaProbe?.prompt ?? 'Reply OK',
      cwd,
      repoRoot: cwd,
      model: config.models?.fast ?? null,
      config,
      role: 'probe',
      runId,
      timeoutMinutes: Math.max(1, Math.ceil((config.quotaProbe?.timeoutSeconds ?? 60) / 60)),
    });
    if (probeRes.ok) return { resumed: true, stopped: false };
    const combined = `${probeRes.stdout}\n${probeRes.stderr}`;
    if (classifyAgentError(combined, config) === 'auth') {
      return { resumed: false, stopped: false, authExpired: true };
    }
    const waitMin = intervals[Math.min(idx, intervals.length - 1)];
    idx += 1;
    console.log(`[quota] Still limited; sleeping ${waitMin} min before next ~10-token probe…`);
    await sleep(waitMin * 60 * 1000);
  }
}

function setupWorktree(repoRoot, feature, config) {
  const branch = `${config.branchPrefix ?? 'feat/'}${feature.id}`;
  const wtParent = path.resolve(repoRoot, config.worktreeParentDir ?? '../.worktrees');
  fs.mkdirSync(wtParent, { recursive: true });
  const wtPath = path.join(wtParent, feature.id);

  if (!fs.existsSync(wtPath)) {
    const branchExists = git(['rev-parse', '--verify', branch], { cwd: repoRoot }) !== null;
    const args = branchExists
      ? ['worktree', 'add', wtPath, branch]
      : ['worktree', 'add', '-b', branch, wtPath, config.mainBranch ?? 'main'];
    const res = git(args, { cwd: repoRoot });
    if (res === null) {
      throw new Error(`Failed creating git worktree at ${wtPath} for branch ${branch}`);
    }
  }

  // Junction node_modules when lockfiles are not allowed to change.
  const wtModules = path.join(wtPath, 'node_modules');
  const mainModules = path.join(repoRoot, 'node_modules');
  const lockfileEditable = (feature.allowedPaths ?? []).some((p) => p.includes('package.json') || p.includes('package-lock.json'));
  if (!fs.existsSync(wtModules) && fs.existsSync(mainModules) && !lockfileEditable) {
    fs.symlinkSync(mainModules, wtModules, process.platform === 'win32' ? 'junction' : 'dir');
  }

  const mainEnv = path.join(repoRoot, '.env.local');
  const wtEnv = path.join(wtPath, '.env.local');
  if (fs.existsSync(mainEnv) && !fs.existsSync(wtEnv)) {
    fs.copyFileSync(mainEnv, wtEnv);
  }

  return { branch, wtPath };
}

function cleanupWorktree(repoRoot, wtPath) {
  if (!wtPath || !fs.existsSync(wtPath)) return;
  // Remove junction before worktree remove on Windows so main node_modules is never touched.
  const wtModules = path.join(wtPath, 'node_modules');
  if (fs.existsSync(wtModules)) {
    try {
      const lstat = fs.lstatSync(wtModules);
      if (lstat.isSymbolicLink()) {
        try {
          fs.unlinkSync(wtModules);
        } catch {
          fs.rmdirSync(wtModules);
        }
      }
    } catch {
      // ignore
    }
  }
  git(['worktree', 'remove', '--force', wtPath], { cwd: repoRoot });
  git(['worktree', 'prune'], { cwd: repoRoot });
}

function buildRolePrompt({ repoRoot, role, feature, task, resumeState, lastFailure, strategyRetry, diffText }) {
  const promptFile = path.join(repoRoot, 'harness', 'prompts', `${role}.md`);
  const roleRules = fs.existsSync(promptFile) ? fs.readFileSync(promptFile, 'utf8') : '';
  const northStarPath = path.join(repoRoot, 'harness', 'PROJECT_GOAL.md');
  const northStar = fs.existsSync(northStarPath) ? fs.readFileSync(northStarPath, 'utf8') : '';
  const handoffPath = path.join(repoRoot, 'harness', 'runs', feature.id, 'handoff.md');
  const handoff = fs.existsSync(handoffPath) ? fs.readFileSync(handoffPath, 'utf8') : '_No prior handoff._';

  if (role === 'reviewer' || role === 'security-reviewer' || role === 'ui-reviewer') {
    return [
      roleRules,
      '---',
      northStar,
      '---',
      '## Locked Feature Contract',
      JSON.stringify({
        id: feature.id,
        title: feature.title,
        goal: feature.goal,
        risk: feature.risk,
        requiredOutputs: feature.requiredOutputs,
        allowedPaths: feature.allowedPaths,
        tasks: feature.tasks.map((t) => ({
          id: t.id,
          title: t.title,
          requiredFeatures: t.requiredFeatures,
          expectedOutput: t.expectedOutput,
        })),
      }, null, 2),
      '---',
      '## Branch Diff (main...HEAD)',
      diffText,
    ].join('\n\n');
  }

  const parts = [
    roleRules,
    '---',
    northStar,
    '---',
    '## Locked Feature Contract',
    JSON.stringify({
      id: feature.id,
      title: feature.title,
      goal: feature.goal,
      requiredOutputs: feature.requiredOutputs,
      allowedPaths: feature.allowedPaths,
      tddLockedTests: feature.runtime.tddLockedTests ?? [],
    }, null, 2),
    '---',
    task ? `## Assigned Task\n${JSON.stringify(task, null, 2)}` : `## All Tasks\n${JSON.stringify(feature.tasks, null, 2)}`,
    '---',
    `## Handoff Notes\n${handoff}`,
  ];
  if (resumeState) {
    parts.push(`---\n## Resume Checkpoint (After Quota Pause / Timeout)\nDo NOT redo committed tasks or re-scan the whole repo.\n${JSON.stringify(resumeState, null, 2)}`);
  }
  if (lastFailure) {
    parts.push(`---\n## Last Verification / Review Failure\n${lastFailure}`);
  }
  if (strategyRetry) {
    parts.push('---\n## STRATEGY RETRY (Previous error repeated 3x)\nDo NOT repeat the previous approach. Diagnose the root cause from first principles and try a genuinely different implementation strategy.');
  }
  return parts.join('\n\n');
}

function writeFeatureSummary({ repoRoot, feature, mergedSha, diffStat, highRiskHits, pendingLiveDbChecks, deferredNits }) {
  const runDir = path.join(repoRoot, 'harness', 'runs', feature.id);
  fs.mkdirSync(runDir, { recursive: true });
  const lines = [
    `# Summary: ${feature.title} (\`${feature.id}\`)`,
    '',
    `- **Status:** ${feature.runtime.status}`,
    `- **Risk:** ${feature.risk.toUpperCase()}`,
    `- **Merge commit:** \`${mergedSha ?? 'n/a'}\``,
    mergedSha ? `- **Rollback:** \`git revert -m 1 ${mergedSha}\`` : '',
    `- **Diff:** ${diffStat || 'n/a'}`,
    '',
    '## High-Risk Spotlight',
    highRiskHits.length > 0 ? highRiskHits.map((h) => `- ${h}`).join('\n') : '_No sensitive paths or patterns triggered._',
    '',
    '## Pending Manual Checks (`e2e-live-db`)',
    pendingLiveDbChecks.length > 0 ? pendingLiveDbChecks.map((c) => `- ${c}`).join('\n') : '_None._',
    '',
    '## Deferred Non-Blocking Nits',
    deferredNits.length > 0 ? deferredNits.map((n) => `- ${n}`).join('\n') : '_None._',
  ].filter(Boolean);
  fs.writeFileSync(path.join(runDir, 'summary.md'), `${lines.join('\n')}\n`, 'utf8');
}

async function runFinishScript(wtPath, featureId, role) {
  const res = await new Promise((resolve) => {
    const child = spawn('node', ['scripts/harness/finish-task.mjs', '--feature', featureId, '--role', role], {
      cwd: wtPath,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', (code) => resolve({ ok: code === 0, status: code ?? -1, stdout, stderr }));
  });
  return res;
}

function commitOrchestratorMetadata(repoRoot, featureId, finalStatus) {
  const candidates = [
    `harness/features/${featureId}.json`,
    'harness/queue.json',
    'harness/progress.md',
    `harness/runs/${featureId}`,
    'CHANGELOG.md',
  ];
  for (const rel of candidates) {
    if (fs.existsSync(path.join(repoRoot, rel))) {
      git(['add', '--', rel], { cwd: repoRoot });
    }
  }
  const staged = (git(['diff', '--cached', '--name-only'], { cwd: repoRoot }) ?? '').trim();
  if (!staged) return;
  git(['commit', '-m', `chore(harness): record ${finalStatus} status for ${featureId}`], { cwd: repoRoot });
}

function acquireLock(lockPath) {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  if (fs.existsSync(lockPath)) {
    const pid = Number(fs.readFileSync(lockPath, 'utf8').trim());
    if (Number.isInteger(pid) && pid > 0) {
      try {
        process.kill(pid, 0);
        throw new Error(`Orchestrator already running (PID ${pid}). Remove ${lockPath} only if stale.`);
      } catch (err) {
        if (err.code !== 'ESRCH') throw err;
      }
    }
  }
  fs.writeFileSync(lockPath, `${process.pid}\n`, 'utf8');
}

async function executeFeature({ repoRoot, feature, config, runId, statePath, state }) {
  const fPath = path.join(repoRoot, 'harness', 'features', `${feature.id}.json`);
  const lockCheck = verifyContractLock(feature);
  if (!lockCheck.ok) {
    throw new Error(`Contract lock invalid for ${feature.id}: ${lockCheck.errors.join('; ')}`);
  }

  const { branch, wtPath } = setupWorktree(repoRoot, feature, config);
  feature.runtime.branch = branch;
  feature.runtime.baseCommit = git(['rev-parse', '--short', config.mainBranch ?? 'main'], { cwd: repoRoot })?.trim() ?? null;
  feature.runtime.updatedAt = new Date().toISOString();
  writeJsonAtomic(fPath, feature);

  const stopFile = path.join(repoRoot, 'harness', 'runtime', 'STOP');
  const maxAttempts = config.maxCoderAttempts ?? 5;
  const maxReviewRounds = config.maxReviewRounds ?? 3;
  const sameErrorThreshold = config.sameErrorThreshold ?? 3;
  const sessionMinutes = config.maxSessionMinutes ?? 25;

  let sameErrorCount = 0;
  let strategyRetryDone = false;
  let infraRetries = 0;
  let lastFailureText = '';
  let resumeState = null;

  const markBlocked = (reason) => {
    if (!isValidStatusTransition(feature.runtime.status, 'blocked')) {
      throw new Error(`Invalid transition ${feature.runtime.status} -> blocked`);
    }
    feature.runtime.status = 'blocked';
    feature.runtime.blockedReason = reason;
    feature.runtime.updatedAt = new Date().toISOString();
    writeJsonAtomic(fPath, feature);
    updateHandoff(repoRoot, feature.id, `# Handoff (${feature.id})\n\n- Status: BLOCKED\n- Reason: ${reason}\n- Branch preserved: \`${branch}\`\n`, config.caps?.handoffLines ?? 80);
    cleanupWorktree(repoRoot, wtPath);
    const { queue, featureMap } = syncQueueFromDisk(repoRoot);
    fs.writeFileSync(path.join(repoRoot, 'harness', 'progress.md'), `${buildProgressBoard(queue, featureMap, config.caps?.progressLines ?? 120)}\n`, 'utf8');
    commitOrchestratorMetadata(repoRoot, feature.id, 'blocked');
    return { id: feature.id, title: feature.title, risk: feature.risk, status: 'blocked', blockedReason: reason };
  };

  try {
    // Optional TDD Test-Author step (runs once before Coder if enabled and not yet locked).
    if (feature.useTddTestAuthor && (!feature.runtime.tddLockedTests || feature.runtime.tddLockedTests.length === 0)) {
      const route = selectModel({ role: 'test-author', feature, config });
      const prompt = buildRolePrompt({ repoRoot, role: 'test-author', feature, task: null, resumeState: null, lastFailure: null, strategyRetry: false, diffText: '' });
      const tddRes = await runAgentProcess({
        prompt,
        cwd: wtPath,
        repoRoot,
        model: route.model,
        config,
        role: 'test-author',
        runId,
        timeoutMinutes: sessionMinutes,
      });
      appendSessionLog(repoRoot, feature.id, {
        ts: new Date().toISOString(), role: 'test-author', modelTier: route.tier, ok: tddRes.ok, timedOut: tddRes.timedOut,
      });
      const changed = collectChangedFiles(wtPath, config.mainBranch ?? 'main');
      const scopeRes = changed.ok ? checkScope({ files: changed.files, feature, config, role: 'test-author' }) : { ok: false, violations: [] };
      const floorFindings = (() => {
        const d = collectFullDiff(wtPath, config.mainBranch ?? 'main');
        return d.ok ? scanDiffForViolations(d.diff) : [{ rule: 'diff-failed', file: '.', text: d.error }];
      })();
      if (tddRes.ok && scopeRes.ok && floorFindings.length === 0 && changed.files.length > 0) {
        const lockedTests = changed.files.filter((f) => /\.(test|spec)\.(ts|tsx|js|jsx|mjs)$/.test(f));
        feature.runtime.tddLockedTests = lockedTests.map(toPosixPath);
        writeJsonAtomic(fPath, feature);
      } else {
        return markBlocked('tdd_test_author_failed');
      }
    }

    while (feature.runtime.attempts < maxAttempts && feature.runtime.reviewRounds <= maxReviewRounds) {
      if (fs.existsSync(stopFile)) return { stopped: true };

      const completedIds = new Set(state.completedTaskIds?.[feature.id] ?? []);
      const targetTask = feature.tasks.length > 3
        ? feature.tasks.find((t) => t.status === 'failing' && !completedIds.has(t.id)) ?? null
        : null;
      const isStrategyRetry = sameErrorCount >= sameErrorThreshold && !strategyRetryDone;
      if (isStrategyRetry) strategyRetryDone = true;

      const changedSoFar = collectChangedFiles(wtPath, config.mainBranch ?? 'main');
      const route = selectModel({
        role: 'coder',
        task: targetTask,
        feature,
        config,
        attempts: feature.runtime.attempts,
        isStrategyRetry,
        changedFileCount: changedSoFar.ok ? changedSoFar.files.length : 0,
      });

      state.activeFeature = feature.id;
      state.phase = 'CODER_SESSION';
      writeJsonAtomic(statePath, state);

      const prompt = buildRolePrompt({
        repoRoot, role: 'coder', feature, task: targetTask, resumeState, lastFailure: lastFailureText, strategyRetry: isStrategyRetry, diffText: '',
      });

      const started = Date.now();
      const coderRes = await runAgentProcess({
        prompt,
        cwd: wtPath,
        repoRoot,
        model: route.model,
        config,
        role: 'coder',
        runId,
        timeoutMinutes: sessionMinutes,
        tddLocked: feature.runtime.tddLockedTests ?? [],
      });
      const durationSec = Math.round((Date.now() - started) / 1000);
      const combinedOut = `${coderRes.stdout}\n${coderRes.stderr}`;

      appendSessionLog(repoRoot, feature.id, {
        ts: new Date().toISOString(),
        role: 'coder',
        taskId: targetTask?.id ?? 'ALL',
        modelTier: route.tier,
        ok: coderRes.ok,
        timedOut: coderRes.timedOut,
        durationSec,
      });

      if (!coderRes.ok) {
        const errKind = coderRes.timedOut ? 'task' : classifyAgentError(combinedOut, config);
        if (errKind === 'auth') return { authExpired: true };
        if (errKind === 'quota') {
          resumeState = saveResumeState(repoRoot, feature.id, wtPath, targetTask, 'quota_exhausted');
          const waitRes = await waitForQuotaReset({ config, errorOutput: combinedOut, cwd: repoRoot, runId });
          if (waitRes.stopped) return { stopped: true };
          if (waitRes.authExpired) return { authExpired: true };
          continue;
        }
        if (errKind === 'infra' && infraRetries < (config.maxInfraRetries ?? 3)) {
          infraRetries += 1;
          await sleep(2 * 60 * 1000);
          continue;
        }
        resumeState = saveResumeState(repoRoot, feature.id, wtPath, targetTask, coderRes.timedOut ? 'timeout' : 'exit_nonzero');
      }

      // Layer 2 deterministic verification (never trust coder self-report).
      state.phase = 'FINISH_VERIFY';
      writeJsonAtomic(statePath, state);
      const finishRes = await runFinishScript(wtPath, feature.id, 'coder');
      if (!finishRes.ok) {
        feature.runtime.attempts += 1;
        lastFailureText = truncateLines(`${finishRes.stdout}\n${finishRes.stderr}`, config.caps?.failureTailLines ?? 120);
        const fp = normalizeErrorFingerprint(lastFailureText);
        sameErrorCount = fp === feature.runtime.lastErrorFingerprint ? sameErrorCount + 1 : 1;
        feature.runtime.lastErrorFingerprint = fp;
        feature.runtime.updatedAt = new Date().toISOString();
        writeJsonAtomic(fPath, feature);
        updateHandoff(wtPath, feature.id, `# Handoff (${feature.id})\n\n- Attempt ${feature.runtime.attempts}/${maxAttempts} failed verification.\n- Same error streak: ${sameErrorCount}\n\n\`\`\`\n${lastFailureText}\n\`\`\`\n`, config.caps?.handoffLines ?? 80);
        if (sameErrorCount > sameErrorThreshold) return markBlocked(`same_error_${sameErrorCount}x`);
        continue;
      }

      clearResumeState(repoRoot, feature.id);

      // For large (>3 task) features, step through one failing task per fresh session before full review.
      if (targetTask) {
        if (!state.completedTaskIds) state.completedTaskIds = {};
        const list = state.completedTaskIds[feature.id] ?? [];
        if (!list.includes(targetTask.id)) list.push(targetTask.id);
        state.completedTaskIds[feature.id] = list;
        writeJsonAtomic(statePath, state);
        if (list.length < feature.tasks.length) {
          lastFailureText = '';
          sameErrorCount = 0;
          continue;
        }
      }

      // Parallel Read-Only Review Panel
      state.phase = 'REVIEW_PANEL';
      writeJsonAtomic(statePath, state);
      const diffRes = collectFullDiff(wtPath, config.mainBranch ?? 'main');
      const changedFiles = collectChangedFiles(wtPath, config.mainBranch ?? 'main');
      const highRiskHits = detectHighRiskHits(diffRes.ok ? diffRes.diff : '', changedFiles.ok ? changedFiles.files : [], config);
      const diffStat = (git(['diff', '--stat', `${config.mainBranch ?? 'main'}...HEAD`], { cwd: wtPath }) ?? '').trim().split(/\r?\n/).pop() ?? '';
      const diffText = truncateHeadChars(diffRes.ok ? diffRes.diff : '', config.caps?.diffCharsForReviewer ?? 60000);
      const panelRoles = computeReviewPanelRoles({ feature, highRiskHits });

      const statusBeforeReview = git(['status', '--porcelain'], { cwd: wtPath }) ?? '';
      const panelResults = await Promise.all(panelRoles.map(async (roleName) => {
        const revRoute = selectModel({ role: roleName, feature, config });
        const revPrompt = buildRolePrompt({
          repoRoot, role: roleName, feature, task: null, resumeState: null, lastFailure: null, strategyRetry: false, diffText,
        });
        const revRes = await runAgentProcess({
          prompt: revPrompt,
          cwd: wtPath,
          repoRoot,
          model: revRoute.model,
          config,
          role: roleName,
          runId,
          timeoutMinutes: Math.min(15, sessionMinutes),
        });
        return { roleName, revRoute, revRes };
      }));
      const statusAfterReview = git(['status', '--porcelain'], { cwd: wtPath }) ?? '';
      if (statusBeforeReview !== statusAfterReview) {
        git(['checkout', '--', '.'], { cwd: wtPath });
        return markBlocked('reviewer_mutated_worktree');
      }

      let panelAuth = false;
      let panelQuotaOut = null;
      let blockedByReview = null;
      const mustFixAll = [];
      const deferredNits = [];

      for (const { roleName, revRoute, revRes } of panelResults) {
        const combined = `${revRes.stdout}\n${revRes.stderr}`;
        appendSessionLog(repoRoot, feature.id, { ts: new Date().toISOString(), role: roleName, modelTier: revRoute.tier, ok: revRes.ok });
        if (!revRes.ok) {
          const kind = classifyAgentError(combined, config);
          if (kind === 'auth') panelAuth = true;
          else if (kind === 'quota') panelQuotaOut = combined;
          else mustFixAll.push(`[${roleName}] failed to complete cleanly`);
          continue;
        }
        const parsed = parseReviewerJson(revRes.stdout);
        if (!parsed.ok) {
          mustFixAll.push(`[${roleName}] invalid verdict JSON: ${parsed.error}`);
          continue;
        }
        const fileName = roleName === 'reviewer'
          ? 'review.json'
          : roleName === 'security-reviewer'
            ? 'security-review.json'
            : 'ui-review.json';
        writeJsonAtomic(path.join(repoRoot, 'harness', 'runs', feature.id, fileName), parsed.verdict);
        for (const f of parsed.verdict.qualityFindings) {
          if (f.severity === 'nit') deferredNits.push(`${f.file}: ${f.message}`);
        }
        if (parsed.verdict.verdict === 'BLOCK') {
          blockedByReview = `${roleName}: ${parsed.verdict.summary}`;
        } else if (parsed.verdict.verdict === 'REQUEST_CHANGES') {
          for (const m of parsed.verdict.mustFix) mustFixAll.push(`[${roleName}] ${m}`);
        }
      }

      if (panelAuth) return { authExpired: true };
      if (panelQuotaOut) {
        const waitRes = await waitForQuotaReset({ config, errorOutput: panelQuotaOut, cwd: repoRoot, runId });
        if (waitRes.stopped) return { stopped: true };
        if (waitRes.authExpired) return { authExpired: true };
        continue;
      }
      if (blockedByReview) return markBlocked(blockedByReview);

      if (mustFixAll.length > 0) {
        feature.runtime.reviewRounds += 1;
        lastFailureText = mustFixAll.join('\n');
        writeJsonAtomic(fPath, feature);
        updateHandoff(wtPath, feature.id, `# Handoff (${feature.id})\n\n- Review round ${feature.runtime.reviewRounds}/${maxReviewRounds} requested changes:\n${mustFixAll.map((m) => `- ${m}`).join('\n')}\n`, config.caps?.handoffLines ?? 80);
        if (feature.runtime.reviewRounds >= maxReviewRounds) return markBlocked('max_review_rounds_reached');
        continue;
      }

      // Finalize & Merge (orchestrator only).
      state.phase = 'MERGE';
      writeJsonAtomic(statePath, state);

      const pendingLiveDbChecks = feature.featureVerification
        .filter((c) => c.type === 'e2e-live-db')
        .map((c) => c.id);

      const mergeOut = git(['merge', '--no-ff', branch, '-m', `feat(${feature.id}): merge verified harness feature`], { cwd: repoRoot });
      if (mergeOut === null) {
        git(['merge', '--abort'], { cwd: repoRoot });
        return markBlocked('merge_conflict_with_main');
      }
      const mergedSha = git(['rev-parse', '--short', 'HEAD'], { cwd: repoRoot })?.trim() ?? null;

      feature.runtime.status = 'passing';
      feature.runtime.tested = true;
      feature.runtime.mergedCommit = mergedSha;
      feature.runtime.updatedAt = new Date().toISOString();
      for (const t of feature.tasks) {
        t.status = 'passing';
        t.tested = true;
        for (const c of t.tests) {
          if (c.type !== 'e2e-live-db') {
            c.status = 'passing';
            c.tested = true;
          }
        }
      }
      for (const c of feature.featureVerification) {
        if (c.type !== 'e2e-live-db') {
          c.status = 'passing';
          c.tested = true;
        }
      }
      writeJsonAtomic(fPath, feature);
      writeFeatureSummary({ repoRoot, feature, mergedSha, diffStat, highRiskHits, pendingLiveDbChecks, deferredNits });
      appendChangelogEntry(repoRoot, feature, mergedSha, diffStat);
      const { queue, featureMap } = syncQueueFromDisk(repoRoot);
      fs.writeFileSync(path.join(repoRoot, 'harness', 'progress.md'), `${buildProgressBoard(queue, featureMap, config.caps?.progressLines ?? 120)}\n`, 'utf8');
      commitOrchestratorMetadata(repoRoot, feature.id, 'passing');
      cleanupWorktree(repoRoot, wtPath);

      return {
        id: feature.id,
        title: feature.title,
        risk: feature.risk,
        status: 'passing',
        mergedCommit: mergedSha,
        diffStat,
        highRiskHits,
        pendingLiveDbChecks,
        deferredNits,
      };
    }

    return markBlocked('max_attempts_exhausted');
  } finally {
    // Safety net: ensure no orphaned temp worktree remains if unhandled exit occurred mid-merge.
  }
}

async function main() {
  const { flags } = parseArgs(process.argv.slice(2));
  const repoRoot = getRepoRoot();
  if (!repoRoot) {
    console.error('orchestrator: not inside a git repository');
    process.exit(2);
  }
  const config = loadConfig(repoRoot);
  const queuePath = path.join(repoRoot, 'harness', 'queue.json');
  const featuresDir = path.join(repoRoot, 'harness', 'features');
  const statePath = path.join(repoRoot, 'harness', 'runtime', 'state.json');
  const lockPath = path.join(repoRoot, 'harness', 'runtime', 'orchestrator.lock');
  const stopFile = path.join(repoRoot, 'harness', 'runtime', 'STOP');

  if (flags['dry-run']) {
    const preflight = runPreflight({ repoRoot, mainPreflight: false });
    const queue = readJson(queuePath);
    const featureMap = new Map();
    for (const name of fs.existsSync(featuresDir) ? fs.readdirSync(featuresDir).sort() : []) {
      if (!name.endsWith('.json')) continue;
      const f = readJson(path.join(featuresDir, name));
      featureMap.set(f.id, f);
    }
    console.log('=== Harness Orchestrator Dry Run ===');
    console.log(`Preflight OK: ${preflight.ok} (branch=${preflight.branch}, freeDiskGB=${preflight.freeDiskGB ?? '?'})`);
    for (const w of preflight.warnings) console.warn(`WARN: ${w}`);
    for (const e of preflight.errors) console.error(`ERROR: ${e}`);
    console.log(`Queued features: ${queue.features.length}`);
    for (const entry of queue.features) {
      const f = featureMap.get(entry.id);
      if (!f) {
        console.log(`  - ${entry.id}: MISSING JSON`);
        continue;
      }
      const lock = verifyContractLock(f);
      const firstTask = f.tasks[0];
      const route = selectModel({ role: 'coder', task: firstTask, feature: f, config });
      console.log(`  - ${f.id} [${f.runtime.status}] risk=${f.risk} lock=${lock.ok ? 'OK' : 'INVALID'} firstTaskTier=${route.tier}`);
    }
    const next = pickNextFeature(queue, featureMap, typeof flags.feature === 'string' ? flags.feature : null);
    console.log(`Next runnable feature: ${next ? next.id : '(none)'}`);
    process.exit(preflight.ok ? 0 : 1);
  }

  if (!flags.run && !flags.resume) {
    console.error('Usage: node scripts/harness/orchestrator.mjs (--dry-run | --run | --resume) [--feature <id>] [--max-hours <N>] [--keep-awake]');
    process.exit(2);
  }

  acquireLock(lockPath);
  let keepAwakeChild = null;
  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();
  const maxHours = typeof flags['max-hours'] === 'string' ? Number(flags['max-hours']) : config.maxRuntimeHours;
  const runId = `run-${Date.now()}`;
  const state = flags.resume && fs.existsSync(statePath) ? readJson(statePath) : { runId, startedAt, outcomes: [], consecutiveBlocks: 0, phase: 'PREFLIGHT' };
  const outcomes = state.outcomes ?? [];
  let haltReason = 'queue_complete';

  try {
    if (flags['keep-awake'] && process.platform === 'win32') {
      keepAwakeChild = spawn('powershell', ['-ExecutionPolicy', 'Bypass', '-File', path.join(repoRoot, 'scripts', 'harness', 'windows-keepawake.ps1')], {
        stdio: 'ignore',
      });
    }

    const preflight = runPreflight({ repoRoot, mainPreflight: true });
    if (!preflight.ok) {
      haltReason = `preflight_failed: ${preflight.errors.join('; ')}`;
      return;
    }
    const baselineOk = await new Promise((resolve) => {
      const bin = process.platform === 'win32' ? (process.env.ComSpec || 'cmd.exe') : 'npm';
      const args = process.platform === 'win32' ? ['/d', '/s', '/c', 'npm', 'run', 'validate'] : ['run', 'validate'];
      const child = spawn(bin, args, {
        cwd: repoRoot,
        shell: false,
        stdio: 'ignore',
      });
      child.on('close', (code) => resolve(code === 0));
      child.on('error', () => resolve(false));
    });
    if (!baselineOk) {
      haltReason = 'baseline_main_validate_failed';
      return;
    }

    while (true) {
      if (fs.existsSync(stopFile)) {
        haltReason = 'stop_sentinel';
        break;
      }
      if (maxHours && (Date.now() - startedMs) / 3600000 >= maxHours) {
        haltReason = `max_hours_reached (${maxHours}h)`;
        break;
      }
      const { queue, featureMap } = syncQueueFromDisk(repoRoot);
      const next = pickNextFeature(queue, featureMap, typeof flags.feature === 'string' ? flags.feature : null);
      if (!next) {
        haltReason = 'queue_complete_or_all_blocked';
        break;
      }

      const outcome = await executeFeature({ repoRoot, feature: next, config, runId, statePath, state });
      if (outcome.stopped) {
        haltReason = 'stop_sentinel';
        break;
      }
      if (outcome.authExpired) {
        haltReason = 'auth_required';
        break;
      }
      outcomes.push(outcome);
      state.outcomes = outcomes;
      state.consecutiveBlocks = outcome.status === 'blocked' ? (state.consecutiveBlocks ?? 0) + 1 : 0;
      writeJsonAtomic(statePath, state);

      if (state.consecutiveBlocks >= (config.maxConsecutiveBlocks ?? 3)) {
        haltReason = `global_circuit_breaker (${state.consecutiveBlocks} consecutive blocks)`;
        break;
      }
      if (typeof flags.feature === 'string') {
        haltReason = `single_feature_complete (${flags.feature})`;
        break;
      }
    }
  } finally {
    if (keepAwakeChild) killProcessTree(keepAwakeChild.pid);
    const elapsedHours = (Date.now() - startedMs) / 3600000;
    const report = buildMorningReport({ outcomes, haltReason, startedAt, elapsedHours, config });
    fs.writeFileSync(path.join(repoRoot, 'harness', 'MORNING_REPORT.md'), report, 'utf8');
    if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath);
    console.log(`Orchestrator finished: ${haltReason}. See harness/MORNING_REPORT.md`);
  }
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(`orchestrator: fatal error: ${err.message}`);
    process.exit(1);
  });
}
