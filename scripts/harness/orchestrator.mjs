#!/usr/bin/env node
/**
 * Zero-LLM deterministic orchestrator for unattended multi-session feature delivery.
 *
 * Usage:
 *   node scripts/harness/orchestrator.mjs --dry-run
 *   node scripts/harness/orchestrator.mjs --run [--feature <id>] [--max-hours <N>] [--keep-awake] [--discover] [--discover-autolock]
 *   node scripts/harness/orchestrator.mjs --resume
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import {
  isValidStatusTransition,
  validateReviewVerdict,
  verifyContractLock,
} from './contract-guard.mjs';
import { runDiscovery } from './discover.mjs';
import {
  collectFullDiff,
  detectModifiedExistingTests,
  scanDiffForViolations,
} from './floor-guard.mjs';
import { runPreflight } from './init.mjs';
import { selectModel } from './model-router.mjs';
import { checkScope, collectChangedFiles } from './scope-guard.mjs';
import {
  detectHighRiskHits,
  formatLocalDate,
  getFreeDiskGB,
  getRepoRoot,
  git,
  gitExec,
  isMainModule,
  killProcessTree,
  killProcessTreeAsync,
  loadConfig,
  matchesPattern,
  normalizeErrorFingerprint,
  parseArgs,
  readJson,
  readJsonSafe,
  releasePortListener,
  repairTrailingJsonl,
  rmWithRetry,
  sha256,
  toPosixPath,
  truncateHeadChars,
  truncateLines,
  writeJsonAtomic,
} from './utils.mjs';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const activeChildPids = new Set();
let activeKeepAwakeChild = null;
let signalShuttingDown = false;

function isAgyCommand(config) {
  return /(?:^|[\\/])agy(?:\.exe)?$/i.test(String(config?.agentCommand ?? 'agy'));
}

function isGitOk(res) {
  return Boolean(res && (res.ok === true || res.status === 0));
}

function runtimeRunDir(repoRoot, featureId) {
  return path.join(repoRoot, 'harness', 'runtime', 'runs', featureId);
}

function runtimeHandoffDir(repoRoot, featureId) {
  return path.join(repoRoot, 'harness', 'runtime', 'handoffs', featureId);
}

function runtimeHandoffPath(repoRoot, featureId) {
  return path.join(runtimeHandoffDir(repoRoot, featureId), 'handoff.md');
}

function runtimeScreenshotsDir(repoRoot, featureId) {
  return path.join(repoRoot, 'harness', 'runtime', 'screenshots', featureId);
}

function activePidsPath(repoRoot) {
  return path.join(repoRoot, 'harness', 'runtime', 'active-pids.json');
}

function tddLockPath(repoRoot, featureId) {
  return path.join(runtimeRunDir(repoRoot, featureId), 'tdd-lock.json');
}

function resumeStatePath(repoRoot, featureId) {
  return path.join(runtimeRunDir(repoRoot, featureId), 'resume-state.json');
}

function registerActivePid(repoRoot, pid) {
  if (!pid || !Number.isInteger(pid)) return;
  activeChildPids.add(pid);
  try {
    writeJsonAtomic(activePidsPath(repoRoot), {
      orchestratorPid: process.pid,
      updatedAt: new Date().toISOString(),
      childPids: Array.from(activeChildPids),
    });
  } catch {
    // Best-effort tracking.
  }
}

function unregisterActivePid(repoRoot, pid) {
  if (!pid || !Number.isInteger(pid)) return;
  activeChildPids.delete(pid);
  try {
    writeJsonAtomic(activePidsPath(repoRoot), {
      orchestratorPid: process.pid,
      updatedAt: new Date().toISOString(),
      childPids: Array.from(activeChildPids),
    });
  } catch {
    // Best-effort tracking.
  }
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function inspectWinProcessCommandLine(pid) {
  if (process.platform !== 'win32' || !Number.isInteger(pid) || pid <= 0) return null;
  try {
    const psCmd = `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}" -ErrorAction SilentlyContinue).CommandLine`;
    const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psCmd], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    });
    return out.trim() || null;
  } catch {
    return null;
  }
}

export function classifyAgentError(input, config) {
  let rawText = '';
  if (input && typeof input === 'object') {
    const stderrText = String(input.stderr ?? '');
    const cliLines = Array.isArray(input.cliErrorLines)
      ? input.cliErrorLines.join('\n')
      : String(input.cliErrorLines ?? '');
    // Strictly exclude raw tool stdout so app tests printing "unauthenticated" or "429" never abort runs.
    rawText = `${stderrText}\n${cliLines}`;
  } else {
    rawText = String(input ?? '');
  }
  const text = rawText.toLowerCase();
  if (!text.trim()) return 'task';

  const authPatterns = (config?.authErrorPatterns ?? []).map((p) => String(p).toLowerCase());
  if (authPatterns.some((p) => p && text.includes(p))) return 'auth';

  const quotaPatterns = (config?.quotaErrorPatterns ?? []).map((p) => String(p).toLowerCase());
  if (quotaPatterns.some((p) => p && text.includes(p))) return 'quota';

  const infraPatterns = (config?.infraErrorPatterns ?? []).map((p) => String(p).toLowerCase());
  if (infraPatterns.some((p) => p && text.includes(p))) return 'infra';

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

export function parseAgyUsageJson(rawText, targetModel = '', minRemainingPct = 10) {
  const text = String(rawText ?? '').trim();
  if (!text) {
    return { ok: false, remainingPct: null, resetAtIso: null, authError: false, groupName: null };
  }
  if (/not authenticated|unauthenticated|authentication required|login required|silent auth failed/i.test(text)) {
    return { ok: false, remainingPct: null, resetAtIso: null, authError: true, groupName: null };
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, remainingPct: null, resetAtIso: null, authError: false, groupName: null };
  }

  if (parsed?.status === 'ERROR' || parsed?.error) {
    const errText = JSON.stringify(parsed.error ?? parsed.message ?? '');
    const authError = /not authenticated|unauthenticated|auth|login/i.test(errText);
    return { ok: false, remainingPct: null, resetAtIso: null, authError, groupName: null };
  }

  const groups = parsed?.command?.data?.groups;
  if (!Array.isArray(groups) || groups.length === 0) {
    return { ok: false, remainingPct: null, resetAtIso: null, authError: false, groupName: null };
  }

  const modelLower = String(targetModel ?? '').toLowerCase();
  const wants3p = /claude|gpt/.test(modelLower);
  const groupRegex = wants3p ? /claude|gpt/i : /gemini/i;
  let group = groups.find((g) => groupRegex.test(String(g?.name ?? '')));
  if (!group) {
    return { ok: false, remainingPct: null, resetAtIso: null, authError: false, groupName: null };
  }

  const activeBuckets = (Array.isArray(group.buckets) ? group.buckets : []).filter(
    (b) => b && b.disabled !== true && typeof b.remaining_fraction === 'number' && Number.isFinite(b.remaining_fraction)
  );
  if (activeBuckets.length === 0) {
    return { ok: false, remainingPct: null, resetAtIso: null, authError: false, groupName: group.name ?? null };
  }

  const minFraction = Math.min(...activeBuckets.map((b) => b.remaining_fraction));
  const remainingPct = Math.round(minFraction * 10000) / 100;

  let resetAtIso = null;
  const belowThreshold = activeBuckets.filter((b) => b.remaining_fraction * 100 < minRemainingPct);
  if (belowThreshold.length > 0) {
    let latestMs = -Infinity;
    for (const b of belowThreshold) {
      if (typeof b.reset_time === 'string') {
        const ms = Date.parse(b.reset_time);
        if (Number.isFinite(ms) && ms > latestMs) {
          latestMs = ms;
          resetAtIso = b.reset_time;
        }
      }
    }
  }

  return {
    ok: true,
    remainingPct,
    resetAtIso,
    authError: false,
    groupName: group.name ?? null,
  };
}

export async function sleepInterruptible(totalMs, { repoRoot = null, deadlineMs = null, tickMs = 15000 } = {}) {
  if (!Number.isFinite(totalMs) || totalMs <= 0) {
    return { interrupted: null, sleptMs: 0 };
  }
  const stopFile = repoRoot ? path.join(repoRoot, 'harness', 'runtime', 'STOP') : null;
  const effectiveTick = Math.max(10, Math.min(tickMs, 15000));
  let remainingMs = totalMs;
  let sleptMs = 0;

  while (remainingMs > 0) {
    if (stopFile && fs.existsSync(stopFile)) {
      return { interrupted: 'stop_sentinel', sleptMs };
    }
    if (deadlineMs && Date.now() >= deadlineMs) {
      return { interrupted: 'max_hours_reached', sleptMs };
    }
    const stepMs = Math.min(remainingMs, effectiveTick);
    const wallStart = Date.now();
    const monoStart = Number(process.hrtime.bigint() / 1_000_000n);
    await sleep(stepMs);
    const wallElapsed = Date.now() - wallStart;
    const monoElapsed = Number(process.hrtime.bigint() / 1_000_000n) - monoStart;
    // Use monotonic elapsed if OS hibernated so wall-clock jumps do not prematurely skip cooldowns.
    const actualElapsed = Math.abs(wallElapsed - monoElapsed) > 60000 ? monoElapsed : wallElapsed;
    remainingMs -= Math.max(stepMs, actualElapsed);
    sleptMs += Math.max(stepMs, actualElapsed);
  }

  if (stopFile && fs.existsSync(stopFile)) {
    return { interrupted: 'stop_sentinel', sleptMs };
  }
  if (deadlineMs && Date.now() >= deadlineMs) {
    return { interrupted: 'max_hours_reached', sleptMs };
  }
  return { interrupted: null, sleptMs };
}

export function parseStreamJsonEvent(line) {
  const trimmed = String(line ?? '').trim();
  if (!trimmed || !trimmed.startsWith('{')) return null;
  try {
    const obj = JSON.parse(trimmed);
    if (!obj || typeof obj !== 'object') return null;
    return obj;
  } catch {
    return null;
  }
}

export function extractStreamFinalResult(rawText) {
  const text = String(rawText ?? '');
  const lines = text.split(/\r?\n/);
  let foundStreamEvents = false;
  let lastResult = null;
  let deltaChunks = '';
  let usage = { input_tokens: 0, output_tokens: 0, thinking_tokens: 0, cache_read_tokens: 0, total_tokens: 0 };
  let cliErrorLines = [];

  for (const line of lines) {
    const ev = parseStreamJsonEvent(line);
    if (!ev || !ev.event) continue;
    foundStreamEvents = true;
    if (ev.event === 'step_update' && ev.step_update) {
      if (typeof ev.step_update.text_delta === 'string') {
        deltaChunks += ev.step_update.text_delta;
      }
      if (ev.step_update.usage && typeof ev.step_update.usage === 'object') {
        usage = {
          input_tokens: ev.step_update.usage.input_tokens ?? usage.input_tokens,
          output_tokens: ev.step_update.usage.output_tokens ?? usage.output_tokens,
          thinking_tokens: ev.step_update.usage.thinking_tokens ?? usage.thinking_tokens,
          cache_read_tokens: ev.step_update.usage.cache_read_tokens ?? usage.cache_read_tokens,
          total_tokens: ev.step_update.usage.total_tokens ?? usage.total_tokens,
        };
      }
      if (ev.step_update.error) {
        cliErrorLines.push(typeof ev.step_update.error === 'string' ? ev.step_update.error : JSON.stringify(ev.step_update.error));
      }
    } else if (ev.event === 'result' && ev.result) {
      lastResult = ev.result;
      if (ev.result.usage && typeof ev.result.usage === 'object') {
        usage = {
          input_tokens: ev.result.usage.input_tokens ?? usage.input_tokens,
          output_tokens: ev.result.usage.output_tokens ?? usage.output_tokens,
          thinking_tokens: ev.result.usage.thinking_tokens ?? usage.thinking_tokens,
          cache_read_tokens: ev.result.usage.cache_read_tokens ?? usage.cache_read_tokens,
          total_tokens: ev.result.usage.total_tokens ?? usage.total_tokens,
        };
      }
      if (ev.result.error || (ev.result.status && ev.result.status !== 'SUCCESS')) {
        cliErrorLines.push(String(ev.result.error ?? ev.result.status));
      }
    } else if (ev.event === 'error' || ev.error) {
      cliErrorLines.push(typeof ev.error === 'string' ? ev.error : JSON.stringify(ev.error ?? ev));
    }
  }

  if (!foundStreamEvents) {
    return {
      isStreamJson: false,
      response: text,
      status: null,
      usage: null,
      cliErrorLines: [],
    };
  }

  const response = typeof lastResult?.response === 'string'
    ? lastResult.response
    : (lastResult?.response !== undefined ? JSON.stringify(lastResult.response) : deltaChunks);

  return {
    isStreamJson: true,
    response,
    status: lastResult?.status ?? null,
    durationSeconds: lastResult?.duration_seconds ?? null,
    numTurns: lastResult?.num_turns ?? null,
    usage,
    cliErrorLines,
  };
}

export function createStuckDetector() {
  const recentErrors = [];
  const recentObs = [];
  const recentCalls = [];

  const record = ({ tool, args, resultHash = '', isError = false }) => {
    const toolName = String(tool ?? '');
    if (!toolName) return { stuck: false, reason: null };
    const argsHash = sha256(typeof args === 'string' ? args : JSON.stringify(args ?? {}));
    const callSig = `${toolName}:${argsHash}`;

    // Track consecutive identical failing tool calls (>=3).
    if (isError) {
      const errSig = `${callSig}:ERR`;
      if (recentErrors.length === 0 || recentErrors[recentErrors.length - 1] === errSig) {
        recentErrors.push(errSig);
      } else {
        recentErrors.length = 0;
        recentErrors.push(errSig);
      }
      if (recentErrors.length >= 3) {
        return { stuck: true, reason: `repeated_error_tool_call:${toolName}` };
      }
    } else {
      recentErrors.length = 0;
    }

    // Track consecutive identical (tool, args, resultHash) (>=4).
    const obsSig = `${callSig}:${sha256(String(resultHash ?? ''))}`;
    if (recentObs.length === 0 || recentObs[recentObs.length - 1] === obsSig) {
      recentObs.push(obsSig);
    } else {
      recentObs.length = 0;
      recentObs.push(obsSig);
    }
    if (recentObs.length >= 4) {
      return { stuck: true, reason: `repeated_identical_tool_result:${toolName}` };
    }

    // Track alternating A-B-A-B-A-B cycles (>=6 calls).
    recentCalls.push(callSig);
    if (recentCalls.length > 12) recentCalls.shift();
    if (recentCalls.length >= 6) {
      const tail = recentCalls.slice(-6);
      if (
        tail[0] !== tail[1] &&
        tail[0] === tail[2] && tail[2] === tail[4] &&
        tail[1] === tail[3] && tail[3] === tail[5]
      ) {
        return { stuck: true, reason: `oscillating_tool_cycle:${toolName}` };
      }
    }

    return { stuck: false, reason: null };
  };

  const recordEvent = (ev) => {
    if (!ev || typeof ev !== 'object') return { stuck: false, reason: null };
    const su = ev.step_update;
    if (!su || su.step_type !== 'tool_call') return { stuck: false, reason: null };
    if (su.state && su.state !== 'DONE') return { stuck: false, reason: null };
    const tool = su.tool_name ?? su.tool ?? su.name;
    if (!tool) return { stuck: false, reason: null };
    const args = su.args ?? su.input ?? su.parameters ?? {};
    const resultHash = su.result_hash ?? su.output ?? su.result ?? '';
    const isError = Boolean(su.is_error || su.error || su.status === 'ERROR');
    return record({ tool, args, resultHash, isError });
  };

  return { record, recordEvent };
}

export function pickNextFeature(queue, featureMap, targetId = null) {
  const ordered = targetId
    ? queue.features.filter((entry) => entry.id === targetId)
    : queue.features;

  for (const entry of ordered) {
    const feature = featureMap.get(entry.id);
    if (!feature) continue;
    if (feature.runtime?.status !== 'failing') continue;
    if (!feature.contractHash) continue;
    const depsMet = (feature.dependsOn ?? []).every((depId) => {
      const dep = featureMap.get(depId);
      return dep?.runtime?.status === 'passing';
    });
    if (depsMet) return feature;
  }
  return null;
}

export function parseReviewerJson(rawText) {
  const unwrapped = extractStreamFinalResult(rawText);
  const text = String(unwrapped.response ?? '').trim();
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

  const blockers = [
    ...(parsed.qualityFindings ?? [])
      .filter((f) => f.severity === 'blocker')
      .map((f) => `[quality] ${f.file ?? ''}:${f.line ?? ''} ${f.message}`),
    ...(parsed.scopeDrift?.unrequestedChanges ?? [])
      .filter((u) => u.severity === 'blocker')
      .map((u) => `[scope] ${u.file}: ${u.summary}`),
    ...(parsed.taskCompliance ?? [])
      .filter((tc) => !tc.met)
      .map((tc) => `[task ${tc.taskId}] ${tc.evidence}`),
    ...(!parsed.testQuality?.adequate
      ? [`[tests] ${(parsed.testQuality?.gaps ?? []).join('; ') || 'Tests inadequate'}`]
      : []),
  ];

  // Symmetric fail-closed rules:
  if (blockers.length > 0 && parsed.verdict === 'APPROVE') {
    parsed.verdict = 'REQUEST_CHANGES';
    parsed.summary = `${parsed.summary} (escalated: ${blockers.length} blocker(s) present)`;
    const existing = Array.isArray(parsed.mustFix) ? parsed.mustFix : [];
    parsed.mustFix = Array.from(new Set([...existing, ...blockers]));
  }
  if (parsed.verdict === 'REQUEST_CHANGES' && blockers.length === 0 && (parsed.mustFix?.length ?? 0) === 0) {
    parsed.verdict = 'APPROVE';
    parsed.summary = `${parsed.summary} (auto-approved: nit-only findings)`;
  }
  if (parsed.verdict === 'REQUEST_CHANGES' && (parsed.mustFix?.length ?? 0) === 0) {
    parsed.mustFix = blockers.length > 0 ? blockers : [`[review] ${parsed.summary}`];
  }
  return { ok: true, error: null, verdict: parsed };
}

export function computeReviewPanelRoles({ feature, highRiskHits }) {
  const roles = ['reviewer'];
  if (feature.risk === 'high' || (highRiskHits?.length ?? 0) > 0) {
    roles.push('security-reviewer');
  }
  if (feature.hasUiChanges) {
    roles.push('ui-reviewer');
  }
  return roles;
}

export function collectReviewerDiff(wtPath, baseRef = 'main', maxChars = 60000) {
  const range = `${baseRef}...HEAD`;
  const numstatRaw = git(['diff', '--numstat', range], { cwd: wtPath }) ?? '';
  const files = [];
  for (const line of numstatRaw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const added = parts[0];
    const deleted = parts[1];
    const file = toPosixPath(parts.slice(2).join('\t'));
    files.push({ file, added, deleted });
  }

  if (files.length === 0) return '';

  const isSummarizedOnly = (f) =>
    f === 'graphify-out/GRAPH_REPORT.md' ||
    f === 'package-lock.json' ||
    f === 'CHANGELOG.md';

  const getPriority = (f) => {
    if (isSummarizedOnly(f)) return 99;
    if (
      f.startsWith('supabase/migrations/') ||
      f === 'src/proxy.ts' ||
      f.startsWith('src/app/api/') ||
      f.startsWith('src/store/') ||
      f.startsWith('src/components/auth/')
    ) return 1;
    if (f.startsWith('src/') || f.startsWith('e2e/')) return 2;
    return 3;
  };

  files.sort((a, b) => {
    const pa = getPriority(a.file);
    const pb = getPriority(b.file);
    if (pa !== pb) return pa - pb;
    return a.file.localeCompare(b.file);
  });

  const sections = [];
  const summarized = files.filter((f) => isSummarizedOnly(f.file));
  if (summarized.length > 0) {
    const summaryLines = summarized.map((f) => `  - ${f.file}: +${f.added}/-${f.deleted} lines (summarized only)`);
    sections.push(`### Summarized Generated/Lock/Log Files\n${summaryLines.join('\n')}`);
  }

  let usedChars = sections.join('\n\n').length;
  for (const entry of files) {
    if (isSummarizedOnly(entry.file)) continue;
    const diffChunk = (git(['diff', '--unified=3', range, '--', entry.file], { cwd: wtPath }) ?? '').trim();
    if (!diffChunk) continue;
    if (usedChars + diffChunk.length + 2 <= maxChars) {
      sections.push(diffChunk);
      usedChars += diffChunk.length + 2;
    } else {
      const remaining = Math.max(0, maxChars - usedChars - 120);
      if (remaining > 200) {
        sections.push(`${diffChunk.slice(0, remaining)}\n... (truncated file diff for ${entry.file}) ...`);
        usedChars = maxChars;
      } else {
        sections.push(`diff --git a/${entry.file} b/${entry.file}\n(omitted: exceeded ${maxChars}-char reviewer budget; +${entry.added}/-${entry.deleted})`);
      }
    }
  }

  return truncateHeadChars(sections.join('\n\n'), maxChars);
}

function appendSessionLog(repoRoot, featureId, record) {
  const dir = runtimeRunDir(repoRoot, featureId);
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(path.join(dir, 'sessions.jsonl'), `${JSON.stringify(record)}\n`, 'utf8');
}

function readAllFlakes(repoRoot) {
  const runsRoot = path.join(repoRoot, 'harness', 'runtime', 'runs');
  if (!fs.existsSync(runsRoot)) return [];
  const results = [];
  for (const name of fs.readdirSync(runsRoot).sort()) {
    const fPath = path.join(runsRoot, name, 'flakes.jsonl');
    if (!fs.existsSync(fPath)) continue;
    try {
      const lines = fs.readFileSync(fPath, 'utf8').split(/\r?\n/).filter(Boolean);
      for (const line of lines) {
        try {
          results.push(JSON.parse(line));
        } catch {
          // ignore malformed line
        }
      }
    } catch {
      // ignore
    }
  }
  return results;
}

function updateHandoff(repoRoot, featureId, content, maxLines = 80) {
  const dir = runtimeHandoffDir(repoRoot, featureId);
  fs.mkdirSync(dir, { recursive: true });
  const capped = truncateLines(content.trim(), maxLines);
  fs.writeFileSync(path.join(dir, 'handoff.md'), `${capped}\n`, 'utf8');
}

function saveResumeState(repoRoot, featureId, patch) {
  const target = resumeStatePath(repoRoot, featureId);
  const existing = fs.existsSync(target) ? readJsonSafe(target, { fallbackBak: true, defaultValue: {} }) : {};
  const payload = {
    ...existing,
    ...patch,
    savedAt: new Date().toISOString(),
  };
  writeJsonAtomic(target, payload, { backup: true });
  return payload;
}

function loadResumeState(repoRoot, featureId) {
  const target = resumeStatePath(repoRoot, featureId);
  if (!fs.existsSync(target)) return null;
  return readJsonSafe(target, { fallbackBak: true, defaultValue: null });
}

function clearResumeState(repoRoot, featureId) {
  const target = resumeStatePath(repoRoot, featureId);
  for (const p of [target, `${target}.bak`]) {
    if (fs.existsSync(p)) {
      try { fs.unlinkSync(p); } catch { /* ignore */ }
    }
  }
}

function syncQueueFromDisk(repoRoot, { writeQueue = false } = {}) {
  const featuresDir = path.join(repoRoot, 'harness', 'features');
  const queuePath = path.join(repoRoot, 'harness', 'queue.json');
  const queue = readJsonSafe(queuePath, { fallbackBak: true, defaultValue: { schemaVersion: 1, features: [] } });
  const featureMap = new Map();
  if (fs.existsSync(featuresDir)) {
    for (const name of fs.readdirSync(featuresDir).sort()) {
      if (!name.endsWith('.json')) continue;
      const f = readJsonSafe(path.join(featuresDir, name), { fallbackBak: true, defaultValue: null });
      if (f?.id) featureMap.set(f.id, f);
    }
  }
  const prevFeaturesJson = JSON.stringify(queue.features);
  const nextFeatures = queue.features.map((item) => {
    const f = featureMap.get(item.id);
    if (!f) return item;
    return {
      ...item,
      status: f.runtime.status,
      tested: f.runtime.tested,
      contractHash: f.contractHash,
    };
  });
  if (writeQueue && JSON.stringify(nextFeatures) !== prevFeaturesJson) {
    queue.features = nextFeatures;
    queue.updatedAt = new Date().toISOString();
    writeJsonAtomic(queuePath, queue);
  }
  return { queue, featureMap };
}

function extractSharedGotchasSection(existingContent) {
  const text = String(existingContent ?? '');
  const match = text.match(/(## Shared Gotchas(?:\s*\([^)]*\))?[\s\S]*?)(?=\n## |\s*$)/i);
  return match ? match[1].trim() : null;
}

export function buildProgressBoard(queue, featureMap, maxLines = 120, existingContent = '') {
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

  const preservedGotchas = extractSharedGotchasSection(existingContent);
  if (preservedGotchas) {
    lines.push('', preservedGotchas);
  }
  return truncateLines(lines.join('\n'), maxLines);
}

export function buildMorningReport({
  outcomes,
  haltReason,
  startedAt,
  elapsedHours,
  config,
  flakes = [],
  dependencySkipped = [],
  discoverySummary = null,
}) {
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
      if (o.fallbackUsed) {
        lines.push(`- Model fallback used: \`${o.fallbackModel ?? 'yes'}\``);
      }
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

  lines.push('', '## Dependency-Skipped Features');
  if (!dependencySkipped || dependencySkipped.length === 0) {
    lines.push('_None._');
  } else {
    for (const dep of dependencySkipped) {
      lines.push(`- **\`${dep.id}\`** — waiting on blocked dependency: ${(dep.blockedDeps ?? []).join(', ')}`);
    }
  }

  lines.push('', '## Flake Watch');
  if (!flakes || flakes.length === 0) {
    lines.push('_No flaky tests recorded._');
  } else {
    for (const fl of flakes.slice(0, 20)) {
      lines.push(`- \`${fl.featureId ?? '?'}\`: \`${fl.testFile ?? fl.command ?? 'unknown'}\` (${fl.timestamp ?? ''})`);
    }
  }

  if (discoverySummary) {
    lines.push('', '## Discovery Loop (`--discover`)');
    lines.push(`- Drafts generated: ${discoverySummary.created?.length ?? 0}`);
    for (const item of discoverySummary.created ?? []) {
      const label = typeof item === 'string' ? item : item.id;
      lines.push(`  - \`${label}\``);
    }
    if (discoverySummary.skippedReason) {
      lines.push(`- Status: ${discoverySummary.skippedReason}`);
    }
  }

  return `${lines.join('\n')}\n`;
}

export function appendChangelogEntry(repoRoot, feature, mergedSha, diffStat) {
  const clPath = path.join(repoRoot, 'CHANGELOG.md');
  if (!fs.existsSync(clPath)) return;
  const current = fs.readFileSync(clPath, 'utf8');
  const today = formatLocalDate();
  const heading = `## [${today}]`;
  const subHeading = '### Added (Harness)';
  const bullet = `- **${feature.title} (\`${feature.id}\`)**: Merged locally (${mergedSha}). ${diffStat}`;

  const headingIdx = current.indexOf(heading);
  if (headingIdx !== -1) {
    // Find the section bounded by the next top-level ## [ heading.
    const afterHeading = current.slice(headingIdx + heading.length);
    const nextDateMatch = afterHeading.match(/\n## \[/);
    const sectionEnd = nextDateMatch ? headingIdx + heading.length + nextDateMatch.index : current.length;
    const section = current.slice(headingIdx, sectionEnd);
    const subIdx = section.indexOf(subHeading);
    if (subIdx !== -1) {
      const insertPos = headingIdx + subIdx + subHeading.length;
      const updated = `${current.slice(0, insertPos)}\n${bullet}${current.slice(insertPos)}`;
      fs.writeFileSync(clPath, updated, 'utf8');
      return;
    }
    const insertPos = headingIdx + heading.length;
    const updated = `${current.slice(0, insertPos)}\n\n${subHeading}\n${bullet}${current.slice(insertPos)}`;
    fs.writeFileSync(clPath, updated, 'utf8');
    return;
  }

  const marker = 'The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).\n';
  const entry = `\n\n${heading}\n\n${subHeading}\n${bullet}\n`;
  if (current.includes(marker)) {
    fs.writeFileSync(clPath, current.replace(marker, `${marker}${entry}`), 'utf8');
  } else {
    fs.writeFileSync(clPath, `${current}\n${entry}`, 'utf8');
  }
}

function getPromptOnlyDir(repoRoot, runId, sessionId) {
  return path.join(repoRoot, 'harness', 'runtime', 'prompts', runId, sessionId);
}

function rotateStreamLogIfNeeded(logPath, maxBytes = 5 * 1024 * 1024) {
  try {
    if (!fs.existsSync(logPath)) return;
    const st = fs.statSync(logPath);
    if (st.size > maxBytes) {
      const prev = `${logPath}.1`;
      if (fs.existsSync(prev)) fs.unlinkSync(prev);
      fs.renameSync(logPath, prev);
    }
  } catch {
    // ignore
  }
}

function touchHeartbeat(repoRoot) {
  try {
    const hbPath = path.join(repoRoot, 'harness', 'runtime', 'HEARTBEAT');
    fs.mkdirSync(path.dirname(hbPath), { recursive: true });
    fs.writeFileSync(hbPath, `${new Date().toISOString()}\n`, 'utf8');
  } catch {
    // ignore
  }
}

function runAgentProcess({
  prompt,
  cwd,
  repoRoot,
  model,
  effort = null,
  config,
  role,
  featureId = 'global',
  attempt = 0,
  runId,
  timeoutMinutes,
  tddLocked = [],
  allowedPaths = [],
  extraAddDirs = [],
  jsonSchemaPath = null,
}) {
  const root = repoRoot ?? cwd;
  const sessionId = `${role}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const promptDir = getPromptOnlyDir(root, runId, sessionId);
  fs.mkdirSync(promptDir, { recursive: true });
  const promptFile = path.join(promptDir, 'prompt.md');
  const runtimeDir = path.join(root, 'harness', 'runtime');
  fs.mkdirSync(runtimeDir, { recursive: true });
  const agentLogFile = path.join(runtimeDir, `agent-${sessionId}.log`);
  const streamDir = runtimeRunDir(root, featureId);
  fs.mkdirSync(streamDir, { recursive: true });
  const streamLogPath = path.join(streamDir, `stream-${role}-${attempt}.jsonl`);
  rotateStreamLogIfNeeded(streamLogPath);

  fs.writeFileSync(promptFile, prompt, 'utf8');
  const shortInstruction = `Read the file ${promptFile} and follow every instruction strictly.`;

  const rawCmd = config.agentCommand ?? 'agy';
  const isAgy = isAgyCommand(config);
  const args = [...(config.agentArgs ?? []), '-p', shortInstruction, '--print-timeout', `${timeoutMinutes}m`];
  if (isAgy) {
    args.push('--log-file', agentLogFile);
    args.push('--output-format', 'stream-json', '--no-server');
    args.push('--add-dir', promptDir);
    for (const dir of extraAddDirs) {
      if (dir && fs.existsSync(dir)) args.push('--add-dir', dir);
    }
    if (role === 'reviewer' || role === 'security-reviewer' || role === 'ui-reviewer') {
      args.push('--mode', 'plan', '--disable-slash-commands');
      if (jsonSchemaPath && fs.existsSync(jsonSchemaPath)) {
        args.push('--json-schema', jsonSchemaPath);
      }
    }
    if (effort) args.push('--effort', effort);
  }
  if (config.agentPermissionFlag) args.push(config.agentPermissionFlag);
  if (model) args.push('--model', model);

  const idleTimeoutMs = Math.max(1000, Number(config.idleTimeoutMinutes ?? 10) * 60 * 1000);
  const MAX_TAIL_BYTES = 200 * 1024;

  return new Promise((resolve) => {
    const env = {
      ...process.env,
      HARNESS_RUN_ID: runId,
      HARNESS_ROLE: role,
      HARNESS_TDD_LOCKED_TESTS: tddLocked.join(','),
      HARNESS_ALLOWED_PATHS: allowedPaths.join(','),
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

    if (child.pid) registerActivePid(root, child.pid);

    let stdoutTail = '';
    let stderr = '';
    let lineBuffer = '';
    let timedOut = false;
    let timeoutReason = null;
    let authAborted = false;
    let stuckReason = null;
    const cliErrorLines = [];
    const stuckDetector = createStuckDetector();

    let lastEventWallMs = Date.now();
    let lastEventMonoMs = Number(process.hrtime.bigint() / 1_000_000n);
    const streamFd = (() => {
      try { return fs.openSync(streamLogPath, 'a'); } catch { return null; }
    })();

    const appendTail = (chunk) => {
      stdoutTail += chunk;
      if (stdoutTail.length > MAX_TAIL_BYTES) {
        stdoutTail = stdoutTail.slice(-MAX_TAIL_BYTES);
      }
    };

    const readRedactedLogTail = () => {
      if (!fs.existsSync(agentLogFile)) return '';
      try {
        const raw = fs.readFileSync(agentLogFile, 'utf8');
        const redacted = raw.replace(/https?:\/\/accounts\.google\.com\/[^\s]+/gi, '[OAUTH_URL_REDACTED]');
        return truncateLines(redacted, 25);
      } catch {
        return '';
      }
    };

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (streamFd !== null) {
        try { fs.closeSync(streamFd); } catch { /* ignore */ }
      }
      if (child.pid) unregisterActivePid(root, child.pid);
      try { if (fs.existsSync(agentLogFile)) fs.unlinkSync(agentLogFile); } catch { /* ignore */ }
      try { rmWithRetry(promptDir, { recursive: true, force: true }); } catch { /* ignore */ }
    };

    const stopChild = (reason) => {
      if (!timeoutReason) timeoutReason = reason;
      if (child.pid) {
        killProcessTreeAsync(child.pid).catch(() => {});
      }
    };

    const authPatterns = (config.authErrorPatterns ?? []).map((p) => String(p).toLowerCase());
    const watchdog = setInterval(() => {
      // Check OS hibernation wall-clock jump.
      const nowWall = Date.now();
      const nowMono = Number(process.hrtime.bigint() / 1_000_000n);
      const wallElapsed = nowWall - lastEventWallMs;
      const monoElapsed = nowMono - lastEventMonoMs;
      if (Math.abs(wallElapsed - monoElapsed) > 60000) {
        lastEventWallMs = nowWall;
        lastEventMonoMs = nowMono;
        cliErrorLines.push('os_sleep_detected');
      } else if (monoElapsed >= idleTimeoutMs && !timedOut && !authAborted && !stuckReason) {
        timedOut = true;
        stopChild('idle');
      }

      if (isAgy && !authAborted) {
        const tail = readRedactedLogTail();
        const tailLower = tail.toLowerCase();
        if (tailLower && authPatterns.some((p) => p && tailLower.includes(p))) {
          authAborted = true;
          cliErrorLines.push(tail);
          stderr += `\n[harness] agy CLI auth required (aborted early instead of hanging).\n${tail}`;
          stopChild('auth');
        }
      }
    }, Math.min(15000, Math.max(500, Math.floor(idleTimeoutMs / 4))));

    const wallTimer = setTimeout(() => {
      if (!timedOut && !authAborted && !stuckReason) {
        timedOut = true;
        stopChild('wall_timeout');
      }
    }, (timeoutMinutes * 60 + 30) * 1000);

    const processLine = (line) => {
      const ev = parseStreamJsonEvent(line);
      if (!ev) return;
      const extracted = extractStreamFinalResult(line);
      if (extracted.cliErrorLines.length > 0) {
        cliErrorLines.push(...extracted.cliErrorLines);
      }
      const stuck = stuckDetector.recordEvent(ev);
      if (stuck.stuck && !stuckReason) {
        stuckReason = stuck.reason;
        cliErrorLines.push(`[stuck] ${stuck.reason}`);
        stopChild(`stuck:${stuck.reason}`);
      }
    };

    child.stdout.on('data', (d) => {
      const str = d.toString();
      lastEventWallMs = Date.now();
      lastEventMonoMs = Number(process.hrtime.bigint() / 1_000_000n);
      touchHeartbeat(root);
      if (streamFd !== null) {
        try { fs.writeSync(streamFd, str); } catch { /* ignore */ }
      }
      appendTail(str);
      lineBuffer += str;
      let nlIdx;
      while ((nlIdx = lineBuffer.indexOf('\n')) !== -1) {
        const line = lineBuffer.slice(0, nlIdx);
        lineBuffer = lineBuffer.slice(nlIdx + 1);
        processLine(line);
      }
    });

    child.stderr.on('data', (d) => {
      lastEventWallMs = Date.now();
      lastEventMonoMs = Number(process.hrtime.bigint() / 1_000_000n);
      stderr += d.toString();
    });

    child.on('error', (err) => {
      clearTimeout(wallTimer);
      clearInterval(watchdog);
      cleanup();
      resolve({
        ok: false,
        timedOut: false,
        timeoutReason: null,
        stuckReason: null,
        status: -1,
        stdout: stdoutTail,
        stderr: `${stderr}\n${err.message}`,
        cliErrorLines,
        usage: null,
      });
    });

    child.on('close', (code) => {
      clearTimeout(wallTimer);
      clearInterval(watchdog);
      if (lineBuffer.trim()) processLine(lineBuffer);
      if (!authAborted && code !== 0 && isAgy) {
        const tail = readRedactedLogTail();
        if (tail) {
          cliErrorLines.push(tail);
          stderr += `\n${tail}`;
        }
      }
      cleanup();
      const unwrapped = extractStreamFinalResult(stdoutTail);
      const mergedCliErrors = [...cliErrorLines, ...unwrapped.cliErrorLines];
      if (timeoutReason === 'idle' && config?.playwrightPort) {
        releasePortListener(config.playwrightPort);
      }
      resolve({
        ok: !timedOut && !authAborted && !stuckReason && code === 0,
        timedOut: timedOut && !authAborted,
        timeoutReason,
        stuckReason,
        status: code ?? -1,
        stdout: stdoutTail,
        response: unwrapped.response,
        stderr,
        cliErrorLines: mergedCliErrors,
        usage: unwrapped.usage,
      });
    });
  });
}

function defaultRunUsageJson(cwd, config) {
  return new Promise((resolve) => {
    const rawCmd = config.agentCommand ?? 'agy';
    const child = spawn(rawCmd, ['usage', '--json'], {
      cwd,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      if (child.pid) killProcessTree(child.pid);
    }, 30000);
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ ok: false, stdout, stderr: `${stderr}\n${err.message}` });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, stdout, stderr });
    });
  });
}

export async function waitForQuotaReset({
  repoRoot,
  cwd,
  config,
  errorOutput = '',
  failedTier = 'strong',
  failedModel = null,
  failedEffort = null,
  phase = 'CODER_SESSION',
  runId = 'run',
  deadlineMs = null,
  runProbeFn = null,
  runUsageFn = null,
}) {
  const root = repoRoot ?? cwd;
  const quotaLock = path.join(root, 'harness', 'runtime', 'SLEEPING_QUOTA.lock');
  const qp = config.quotaProbe ?? {};
  const minRemainingPct = qp.minRemainingPct ?? 10;
  const intervals = qp.intervalsMinutes ?? [5, 15, 30, 60];
  const jitterRatio = qp.jitterRatio ?? 0.2;
  const maxWaitMs = (qp.maxWaitHours ?? 12) * 3600 * 1000;
  const maxExplicitWaitMs = (qp.maxExplicitWaitHours ?? 24) * 3600 * 1000;
  const tickMs = (qp.tickSeconds ?? 15) * 1000;
  const waitStartedMs = Date.now();

  const effectiveProbe = runProbeFn ?? (() => runAgentProcess({
    prompt: qp.prompt ?? 'Reply OK',
    cwd: root,
    repoRoot: root,
    model: failedModel ?? config.models?.[failedTier] ?? null,
    effort: failedEffort ?? null,
    config,
    role: 'probe',
    runId,
    timeoutMinutes: Math.max(1, Math.ceil((qp.timeoutSeconds ?? 60) / 60)),
  }));

  const canUseUsageJson = qp.useUsageJson !== false && (Boolean(runUsageFn) || isAgyCommand(config));
  const effectiveUsage = runUsageFn ?? (() => defaultRunUsageJson(root, config));

  const writeQuotaLock = (nextRetryAtIso) => {
    try {
      writeJsonAtomic(quotaLock, {
        since: new Date(waitStartedMs).toISOString(),
        failedTier,
        failedModel,
        phase,
        nextRetryAt: nextRetryAtIso,
      });
    } catch {
      // ignore
    }
  };

  try {
    // 1. Zero-token usage inspection via `agy usage --json` (when enabled).
    if (canUseUsageJson) {
      const usageRes = await effectiveUsage();
      const parsed = parseAgyUsageJson(usageRes.stdout || usageRes.stderr, failedModel, minRemainingPct);
      if (parsed.authError) {
        return { resumed: false, stopped: false, authExpired: true };
      }
      if (parsed.ok) {
        if (parsed.remainingPct >= minRemainingPct) {
          return { resumed: true, stopped: false };
        }
        if (parsed.resetAtIso) {
          const resetMs = Date.parse(parsed.resetAtIso) - Date.now();
          if (Number.isFinite(resetMs) && resetMs > 0 && resetMs <= maxExplicitWaitMs) {
            const bufferMs = Math.floor((15 + Math.random() * 45) * 1000);
            const totalSleepMs = resetMs + bufferMs;
            writeQuotaLock(new Date(Date.now() + totalSleepMs).toISOString());
            console.log(`[quota] Usage reset at ${parsed.resetAtIso}; sleeping ${(totalSleepMs / 60000).toFixed(1)} min…`);
            const sleepRes = await sleepInterruptible(totalSleepMs, { repoRoot: root, deadlineMs, tickMs });
            if (sleepRes.interrupted) {
              return { resumed: false, stopped: sleepRes.interrupted === 'stop_sentinel', reason: sleepRes.interrupted };
            }
            const recheck = await effectiveUsage();
            const reparsed = parseAgyUsageJson(recheck.stdout || recheck.stderr, failedModel, minRemainingPct);
            if (reparsed.authError) return { resumed: false, stopped: false, authExpired: true };
            if (reparsed.ok && reparsed.remainingPct >= minRemainingPct) {
              return { resumed: true, stopped: false };
            }
          }
        }
      }
    }

    // 2. Fallback: explicit reset delay from CLI stderr (if within cap).
    const explicitDelay = parseResetDelayMs(errorOutput);
    if (explicitDelay && explicitDelay <= maxExplicitWaitMs) {
      const bufferMs = Math.floor((15 + Math.random() * 45) * 1000);
      const totalSleepMs = explicitDelay + bufferMs;
      writeQuotaLock(new Date(Date.now() + totalSleepMs).toISOString());
      console.log(`[quota] Explicit reset detected; sleeping ${(totalSleepMs / 60000).toFixed(1)} min…`);
      const sleepRes = await sleepInterruptible(totalSleepMs, { repoRoot: root, deadlineMs, tickMs });
      if (sleepRes.interrupted) {
        return { resumed: false, stopped: sleepRes.interrupted === 'stop_sentinel', reason: sleepRes.interrupted };
      }
    }

    // 3. Tier-matched backoff probe loop (ALWAYS sleeps initial cooldown first — zero 0ms hot spin!).
    let idx = 0;
    let nonQuotaProbeErrors = 0;
    while (true) {
      if (Date.now() - waitStartedMs >= maxWaitMs) {
        return { resumed: false, stopped: false, reason: 'quota_max_wait_exceeded' };
      }
      const baseMin = intervals[Math.min(idx, intervals.length - 1)];
      idx += 1;
      const jitter = 1 - jitterRatio + (Math.random() * jitterRatio * 2);
      const waitMs = Math.max(1000, Math.round(baseMin * 60 * 1000 * jitter));
      writeQuotaLock(new Date(Date.now() + waitMs).toISOString());
      console.log(`[quota] Sleeping ${(waitMs / 60000).toFixed(1)} min before probing ${failedModel ?? failedTier}…`);

      const sleepRes = await sleepInterruptible(waitMs, { repoRoot: root, deadlineMs, tickMs });
      if (sleepRes.interrupted) {
        return { resumed: false, stopped: sleepRes.interrupted === 'stop_sentinel', reason: sleepRes.interrupted };
      }

      const probeRes = await effectiveProbe();
      if (probeRes.ok) {
        return { resumed: true, stopped: false };
      }
      const errKind = classifyAgentError(
        { stderr: probeRes.stderr, cliErrorLines: probeRes.cliErrorLines, exitCode: probeRes.status },
        config
      );
      if (errKind === 'auth') {
        return { resumed: false, stopped: false, authExpired: true };
      }
      if (errKind !== 'quota') {
        nonQuotaProbeErrors += 1;
        if (nonQuotaProbeErrors >= 3) {
          return { resumed: false, stopped: false, reason: 'quota_probe_broken' };
        }
      }
    }
  } finally {
    try { if (fs.existsSync(quotaLock)) fs.unlinkSync(quotaLock); } catch { /* ignore */ }
  }
}

export function reapOrphanProcesses(repoRoot, config) {
  const pidFile = activePidsPath(repoRoot);
  if (fs.existsSync(pidFile)) {
    const data = readJsonSafe(pidFile, { fallbackBak: true, defaultValue: null });
    if (data && data.orchestratorPid !== process.pid && !isPidAlive(data.orchestratorPid)) {
      for (const pid of data.childPids ?? []) {
        if (!isPidAlive(pid)) continue;
        const cmdLine = process.platform === 'win32' ? inspectWinProcessCommandLine(pid) : 'agy';
        if (!cmdLine || /agy|\.worktrees/i.test(cmdLine)) {
          killProcessTree(pid);
        }
      }
    }
    try { fs.unlinkSync(pidFile); } catch { /* ignore */ }
  }
  if (config?.playwrightPort) {
    try { releasePortListener(config.playwrightPort); } catch { /* ignore */ }
  }
}

export function pruneStaleArtifacts(repoRoot, config, { activeFeatureId = null } = {}) {
  const wtParent = path.resolve(repoRoot, config.worktreeParentDir ?? '../.worktrees');
  if (fs.existsSync(wtParent)) {
    for (const name of fs.readdirSync(wtParent)) {
      if (activeFeatureId && name === activeFeatureId) continue;
      const wtPath = path.join(wtParent, name);
      cleanupWorktree(repoRoot, wtPath);
    }
    git(['worktree', 'prune'], { cwd: repoRoot });
  }

  const runsRoot = path.join(repoRoot, 'harness', 'runtime', 'runs');
  const maxAgeMs = 14 * 24 * 3600 * 1000;
  const now = Date.now();
  if (fs.existsSync(runsRoot)) {
    for (const name of fs.readdirSync(runsRoot)) {
      if (activeFeatureId && name === activeFeatureId) continue;
      const dir = path.join(runsRoot, name);
      try {
        const st = fs.statSync(dir);
        if (now - st.mtimeMs > maxAgeMs) {
          rmWithRetry(dir, { recursive: true, force: true });
        }
      } catch {
        // ignore
      }
    }
  }
}

function repairAllRuntimeJsonl(repoRoot) {
  const runsRoot = path.join(repoRoot, 'harness', 'runtime', 'runs');
  if (!fs.existsSync(runsRoot)) return;
  for (const name of fs.readdirSync(runsRoot)) {
    const dir = path.join(runsRoot, name);
    try {
      for (const f of fs.readdirSync(dir)) {
        if (f.endsWith('.jsonl')) {
          repairTrailingJsonl(path.join(dir, f));
        }
      }
    } catch {
      // ignore
    }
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
    const res = gitExec(args, { cwd: repoRoot });
    if (!isGitOk(res)) {
      throw new Error(`Failed creating git worktree at ${wtPath} for branch ${branch}: ${res?.stderr ?? ''}`);
    }
  }

  const wtModules = path.join(wtPath, 'node_modules');
  const mainModules = path.join(repoRoot, 'node_modules');
  const lockfileEditable = (feature.allowedPaths ?? []).some((p) => p.includes('package.json') || p.includes('package-lock.json'));
  if (lockfileEditable) {
    if (!fs.existsSync(wtModules) && fs.existsSync(path.join(wtPath, 'package-lock.json'))) {
      const bin = process.platform === 'win32' ? (process.env.ComSpec || 'cmd.exe') : 'npm';
      const args = process.platform === 'win32'
        ? ['/d', '/s', '/c', 'npm', 'ci', '--ignore-scripts', '--prefer-offline', '--no-audit', '--no-fund']
        : ['ci', '--ignore-scripts', '--prefer-offline', '--no-audit', '--no-fund'];
      execFileSync(bin, args, { cwd: wtPath, stdio: 'pipe', timeout: 180000 });
    }
  } else if (!fs.existsSync(wtModules) && fs.existsSync(mainModules)) {
    fs.symlinkSync(mainModules, wtModules, process.platform === 'win32' ? 'junction' : 'dir');
  }

  // Zero real secret exposure: write placeholder .env.local only.
  const wtEnv = path.join(wtPath, '.env.local');
  if (!fs.existsSync(wtEnv)) {
    fs.writeFileSync(
      wtEnv,
      'NEXT_PUBLIC_SUPABASE_URL=https://placeholder.supabase.co\nNEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder-anon-key\n',
      'utf8'
    );
  }

  return { branch, wtPath };
}

function cleanupWorktree(repoRoot, wtPath) {
  if (!wtPath) return;
  const wtModules = path.join(wtPath, 'node_modules');
  // Call lstatSync directly (without existsSync) so dangling Windows junctions are removed safely.
  try {
    const lstat = fs.lstatSync(wtModules);
    if (lstat.isSymbolicLink()) {
      try {
        fs.unlinkSync(wtModules);
      } catch {
        rmWithRetry(wtModules, { recursive: true, force: true });
      }
    }
  } catch {
    // Missing or already removed.
  }

  const delays = [100, 200, 400, 800];
  for (let i = 0; i <= delays.length; i += 1) {
    const res = gitExec(['worktree', 'remove', '--force', wtPath], { cwd: repoRoot });
    if (isGitOk(res) || !fs.existsSync(wtPath)) break;
    if (i < delays.length) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delays[i]);
    }
  }
  git(['worktree', 'prune'], { cwd: repoRoot });
}

function buildRolePrompt({
  repoRoot,
  role,
  feature,
  task,
  resumeState,
  lastFailure,
  strategyRetry,
  oscillationBanner,
  diffText,
  modifiedExistingTests = [],
  screenshotInfo = null,
}) {
  const promptFile = path.join(repoRoot, 'harness', 'prompts', `${role}.md`);
  const roleRules = fs.existsSync(promptFile) ? fs.readFileSync(promptFile, 'utf8') : '';
  const northStarPath = path.join(repoRoot, 'harness', 'PROJECT_GOAL.md');
  const northStar = fs.existsSync(northStarPath) ? fs.readFileSync(northStarPath, 'utf8') : '';
  const hPath = runtimeHandoffPath(repoRoot, feature.id);
  const handoff = fs.existsSync(hPath) ? fs.readFileSync(hPath, 'utf8') : '_No prior handoff._';

  if (role === 'reviewer' || role === 'security-reviewer' || role === 'ui-reviewer') {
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
    ];
    if (modifiedExistingTests.length > 0) {
      parts.push(`---\n## Modified Existing Tests (Audit for Test Weakening!)\n${modifiedExistingTests.map((f) => `- \`${f}\``).join('\n')}`);
    }
    if (role === 'ui-reviewer' && screenshotInfo) {
      parts.push(`---\n## Captured Visual Screenshots\nDirectory: \`${screenshotInfo.dir}\`\nConsole errors: ${screenshotInfo.consoleErrors ?? 0}\nFiles:\n${screenshotInfo.files.map((f) => `- \`${f}\``).join('\n')}`);
    }
    parts.push('---\n## Branch Diff (main...HEAD, prioritized --unified=3)\n' + diffText);
    return parts.join('\n\n');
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
    `## Handoff Notes (update \`${hPath}\` before exiting)\n${handoff}`,
  ];
  if (resumeState) {
    parts.push(`---\n## Resume Checkpoint (After Quota Pause / Timeout)\nDo NOT redo committed tasks or re-scan the whole repo.\n${JSON.stringify(resumeState, null, 2)}`);
  }
  if (lastFailure) {
    parts.push(`---\n## Last Verification / Review Failure\n${lastFailure}`);
  }
  if (oscillationBanner) {
    parts.push(`---\n## OSCILLATION WARNING (Tree Hash Repeat)\n${oscillationBanner}`);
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

function copyFrozenArtifacts(repoRoot, featureId) {
  const destDir = path.join(repoRoot, 'harness', 'runs', featureId);
  const srcHandoff = runtimeHandoffPath(repoRoot, featureId);
  if (fs.existsSync(srcHandoff)) {
    fs.mkdirSync(destDir, { recursive: true });
    fs.copyFileSync(srcHandoff, path.join(destDir, 'handoff.md'));
  }
  const rtDir = runtimeRunDir(repoRoot, featureId);
  for (const name of ['review.json', 'security-review.json', 'ui-review.json']) {
    const src = path.join(rtDir, name);
    if (fs.existsSync(src)) {
      fs.mkdirSync(destDir, { recursive: true });
      fs.copyFileSync(src, path.join(destDir, name));
    }
  }
}

async function runFinishScript(wtPath, featureId, role, {
  commit = false,
  commitMessage = null,
  taskId = null,
  deferFeatureE2e = false,
  tddLockedFile = null,
  captureScreenshots = false,
} = {}) {
  const args = ['scripts/harness/finish-task.mjs', '--feature', featureId, '--role', role];
  if (taskId) args.push('--task-id', taskId);
  if (deferFeatureE2e) args.push('--defer-feature-e2e');
  if (tddLockedFile && fs.existsSync(tddLockedFile)) args.push('--tdd-locked', tddLockedFile);
  if (captureScreenshots) args.push('--capture-screenshots');
  if (commit) {
    args.push('--commit', '-m', commitMessage || `feat(${featureId}): verified harness implementation`);
  }

  return new Promise((resolve) => {
    const child = spawn('node', args, {
      cwd: wtPath,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', (code) => resolve({ ok: code === 0, status: code ?? -1, stdout, stderr }));
    child.on('error', (err) => resolve({ ok: false, status: -1, stdout, stderr: err.message }));
  });
}

function parseFailedTestFile(output) {
  const match = String(output ?? '').match(/FAILED_TEST_FILE=([^\s\r\n]+)/);
  return match ? toPosixPath(match[1].trim()) : null;
}

function runCommandAsync(cmd, args, cwd, timeoutMs = 120000) {
  return new Promise((resolve) => {
    const isWinShim = process.platform === 'win32' && (/\.(?:cmd|bat)$/i.test(cmd) || /^(?:npm|npx)$/i.test(cmd));
    const bin = isWinShim ? (process.env.ComSpec || 'cmd.exe') : cmd;
    const finalArgs = isWinShim ? ['/d', '/s', '/c', cmd, ...args] : args;
    const child = spawn(bin, finalArgs, {
      cwd,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      if (child.pid) killProcessTree(child.pid);
    }, timeoutMs);
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ ok: false, status: -1, stdout, stderr: err.message });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, status: code ?? -1, stdout, stderr });
    });
  });
}

async function runTddRedPhaseCheck(wtPath, lockedTests) {
  const vitestFiles = lockedTests.filter((f) => /\.test\.(ts|tsx|js|jsx|mjs)$/.test(f));
  const playwrightFiles = lockedTests.filter((f) => /^e2e\/.*\.spec\.(ts|tsx|js|jsx|mjs)$/.test(f));

  const hasVitest = fs.existsSync(path.join(wtPath, 'node_modules', '.bin', process.platform === 'win32' ? 'vitest.cmd' : 'vitest'));
  if (vitestFiles.length > 0 && hasVitest) {
    const res = await runCommandAsync('npx', ['vitest', 'run', ...vitestFiles], wtPath, 120000);
    const combined = `${res.stdout}\n${res.stderr}`;
    if (/SyntaxError|Parse error/i.test(combined)) {
      return { ok: false, reason: 'tdd_syntax_error' };
    }
    if (res.ok) {
      return { ok: false, reason: 'tdd_red_phase_unexpectedly_passed' };
    }
  }

  const hasPlaywright = fs.existsSync(path.join(wtPath, 'node_modules', '.bin', process.platform === 'win32' ? 'playwright.cmd' : 'playwright'));
  if (playwrightFiles.length > 0 && hasPlaywright) {
    const res = await runCommandAsync('npx', ['playwright', 'test', '--list', ...playwrightFiles], wtPath, 60000);
    if (!res.ok) {
      return { ok: false, reason: 'tdd_playwright_list_failed' };
    }
  }

  return { ok: true, reason: null };
}

function needsBuildForFiles(files) {
  return files.some((f) => {
    const p = toPosixPath(f);
    return (
      p === 'next.config.ts' ||
      p === 'src/proxy.ts' ||
      p === 'src/app/layout.tsx' ||
      p.startsWith('src/app/api/') ||
      p.endsWith('/page.tsx') ||
      p.endsWith('/route.ts')
    );
  });
}

function commitOrchestratorMetadata(repoRoot, featureId, finalStatus) {
  copyFrozenArtifacts(repoRoot, featureId);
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
  if (!staged) return { ok: true, committed: false };
  const commitRes = gitExec(['commit', '-m', `chore(harness): record ${finalStatus} status for ${featureId}`], { cwd: repoRoot });
  if (!isGitOk(commitRes)) {
    return {
      ok: false,
      committed: false,
      error: `${commitRes?.stdout ?? ''}\n${commitRes?.stderr ?? ''}`.trim() || 'git commit failed',
    };
  }
  return { ok: true, committed: true };
}

function isMetadataOnlyDirty(repoRoot, featureId) {
  const raw = (git(['status', '--porcelain', '--untracked-files=all'], { cwd: repoRoot }) ?? '').trim();
  if (!raw) return true;
  const allowPrefixes = [
    `harness/features/${featureId}.json`,
    'harness/queue.json',
    'harness/progress.md',
    `harness/runs/${featureId}/`,
    'harness/MORNING_REPORT.md',
    'CHANGELOG.md',
  ];
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const file = toPosixPath(line.slice(3).trim().replace(/^"(.*)"$/, '$1'));
    const ok = allowPrefixes.some((prefix) => (prefix.endsWith('/') ? file.startsWith(prefix) : file === prefix));
    if (!ok) return false;
  }
  return true;
}

export function acquireLock(lockPath) {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      fs.writeFileSync(fd, `${process.pid}\n`, 'utf8');
      fs.closeSync(fd);
      return;
    } catch (err) {
      if (err?.code !== 'EEXIST') throw err;
      let pid = NaN;
      try {
        pid = Number(fs.readFileSync(lockPath, 'utf8').trim());
      } catch {
        // Empty/unreadable stale lock.
      }
      if (Number.isInteger(pid) && pid > 0) {
        let alive = false;
        try {
          process.kill(pid, 0);
          alive = true;
        } catch (kErr) {
          if (kErr?.code === 'EPERM') {
            if (process.platform === 'win32') {
              const cmdLine = inspectWinProcessCommandLine(pid);
              alive = Boolean(cmdLine && /orchestrator\.mjs/i.test(cmdLine));
            } else {
              alive = true;
            }
          }
        }
        if (alive) {
          throw new Error(`Orchestrator already running (PID ${pid}). Remove ${lockPath} only if stale.`);
        }
      }
      try { fs.unlinkSync(lockPath); } catch { /* ignore */ }
    }
  }
  throw new Error(`Failed to acquire lock at ${lockPath}`);
}

export function buildNotificationPayload({ runId, haltReason, outcomes = [] }) {
  const mergedCount = outcomes.filter((o) => o.status === 'passing').length;
  const blockedCount = outcomes.filter((o) => o.status === 'blocked').length;
  return {
    runId,
    haltReason,
    mergedCount,
    blockedCount,
    timestamp: new Date().toISOString(),
  };
}

export async function sendTerminalNotification({ runId, haltReason, outcomes = [] }) {
  const payload = buildNotificationPayload({ runId, haltReason, outcomes });

  // Best-effort Windows PS 5.1 NotifyIcon balloon.
  if (process.platform === 'win32' && !process.env.HARNESS_NO_DESKTOP_NOTIFY) {
    try {
      const title = 'Financial App Harness';
      const body = `Done: ${payload.haltReason} (merged=${payload.mergedCount}, blocked=${payload.blockedCount})`;
      const psScript = [
        'Add-Type -AssemblyName System.Windows.Forms',
        '$n = New-Object System.Windows.Forms.NotifyIcon',
        '$n.Icon = [System.Drawing.SystemIcons]::Information',
        '$n.Visible = $true',
        `$n.ShowBalloonTip(5000, '${title}', '${body.replace(/'/g, '')}', [System.Windows.Forms.ToolTipIcon]::Info)`,
        'Start-Sleep -Seconds 1',
        '$n.Dispose()',
      ].join('; ');
      spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
        cwd: process.env.SystemRoot || 'C:\\Windows',
        stdio: 'ignore',
        detached: true,
      }).unref();
    } catch {
      // Best-effort only.
    }
  }

  // Optional PII-free webhook via Node built-in fetch().
  const webhookUrl = process.env.HARNESS_WEBHOOK_URL;
  if (webhookUrl) {
    try {
      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // Best-effort only.
    }
  }
  return payload;
}

function getTreeSha(wtPath) {
  return (git(['rev-parse', 'HEAD^{tree}'], { cwd: wtPath }) ?? '').trim() || null;
}

function checkSubstantiveDiff(wtPath, mainBranch, feature, tddLockedTests = []) {
  const statusPorcelain = (git(['status', '--porcelain'], { cwd: wtPath }) ?? '').trim();
  if (statusPorcelain) {
    return { ok: false, reason: 'worktree_dirty_after_finish', files: [] };
  }
  const rawFiles = (git(['diff', '--name-only', `${mainBranch}..HEAD`], { cwd: wtPath }) ?? '').trim();
  const changedFiles = rawFiles ? rawFiles.split(/\r?\n/).map(toPosixPath).filter(Boolean) : [];
  const lockedSet = new Set(tddLockedTests.map(toPosixPath));
  const substantiveFiles = changedFiles.filter((f) => {
    if (f.startsWith('harness/')) return false;
    if (f === 'graphify-out/GRAPH_REPORT.md') return false;
    if (lockedSet.has(f)) return false;
    return true;
  });
  const allowedPaths = feature.allowedPaths ?? [];
  const matching = substantiveFiles.filter((f) => allowedPaths.some((p) => matchesPattern(f, p)));
  if (matching.length === 0) {
    return { ok: false, reason: 'no_substantive_commits_ahead_of_main', files: substantiveFiles };
  }
  return { ok: true, reason: null, files: matching };
}

function readScreenshotsInfo(repoRoot, featureId) {
  const dir = runtimeScreenshotsDir(repoRoot, featureId);
  if (!fs.existsSync(dir)) return null;
  try {
    const files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.png')).sort();
    if (files.length === 0) return null;
    let consoleErrors = 0;
    const logPath = path.join(dir, 'console-errors.json');
    if (fs.existsSync(logPath)) {
      const data = readJsonSafe(logPath, { defaultValue: [] });
      consoleErrors = Array.isArray(data) ? data.length : (data?.count ?? 0);
    }
    return { dir, files, consoleErrors };
  } catch {
    return null;
  }
}

async function runBoundedParallel(items, maxConcurrency, workerFn) {
  const limit = Math.max(1, maxConcurrency);
  const results = new Array(items.length);
  let nextIdx = 0;
  const runWorker = async () => {
    while (true) {
      const i = nextIdx;
      nextIdx += 1;
      if (i >= items.length) return;
      results[i] = await workerFn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => runWorker()));
  return results;
}

function computeDependencySkipped(queue, featureMap) {
  const skipped = [];
  for (const item of queue.features) {
    const f = featureMap.get(item.id);
    if (!f || f.runtime?.status !== 'failing') continue;
    const blockedDeps = (f.dependsOn ?? []).filter((depId) => featureMap.get(depId)?.runtime?.status === 'blocked');
    if (blockedDeps.length > 0) {
      skipped.push({ id: f.id, blockedDeps });
    }
  }
  return skipped;
}

async function runPostMergeAndCommit({
  repoRoot,
  feature,
  fPath,
  wtPath,
  config,
  preMergeSha,
  mergeSha,
  diffStat,
  highRiskHits,
  pendingLiveDbChecks,
  deferredNits,
  fallbackUsed,
  fallbackModel,
  markBlocked,
}) {
  const changedMerged = (git(['diff', '--name-only', `${preMergeSha}..${mergeSha}`], { cwd: repoRoot }) ?? '')
    .split(/\r?\n/).map(toPosixPath).filter(Boolean);

  saveResumeState(repoRoot, feature.id, { phase: 'POST_MERGE_VALIDATE', preMergeSha, mergeSha, featureId: feature.id });

  const mustBuild = feature.requiresBuild || needsBuildForFiles(changedMerged);
  if (mustBuild) {
    const buildRes = await runCommandAsync('npm', ['run', 'build'], repoRoot, 300000);
    if (!buildRes.ok) {
      git(['reset', '--hard', preMergeSha], { cwd: repoRoot });
      git(['clean', '-fd', `harness/runs/${feature.id}`], { cwd: repoRoot });
      return markBlocked('post_merge_main_build_failed');
    }
  }

  // Fallback: if .githooks/pre-commit is not active on repoRoot, run npm run validate explicitly.
  const hooksPathRes = gitExec(['config', '--get', 'core.hooksPath'], { cwd: repoRoot });
  const hooksPath = isGitOk(hooksPathRes) ? String(hooksPathRes.stdout ?? '').trim() : '';
  const hasPreCommitHook = hooksPath === '.githooks' && fs.existsSync(path.join(repoRoot, '.githooks', 'pre-commit'));
  if (!hasPreCommitHook) {
    const validateRes = await runCommandAsync('npm', ['run', 'validate'], repoRoot, 300000);
    if (!validateRes.ok) {
      git(['reset', '--hard', preMergeSha], { cwd: repoRoot });
      git(['clean', '-fd', `harness/runs/${feature.id}`], { cwd: repoRoot });
      return markBlocked('post_merge_main_validate_failed');
    }
  }

  saveResumeState(repoRoot, feature.id, { phase: 'METADATA_COMMIT_PENDING', preMergeSha, mergeSha, featureId: feature.id });

  feature.runtime.status = 'passing';
  feature.runtime.tested = true;
  feature.runtime.mergedCommit = mergeSha;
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
  writeFeatureSummary({ repoRoot, feature, mergedSha: mergeSha, diffStat, highRiskHits, pendingLiveDbChecks, deferredNits });
  appendChangelogEntry(repoRoot, feature, mergeSha, diffStat);
  const { queue, featureMap } = syncQueueFromDisk(repoRoot, { writeQueue: true });
  const progressPath = path.join(repoRoot, 'harness', 'progress.md');
  const existingProgress = fs.existsSync(progressPath) ? fs.readFileSync(progressPath, 'utf8') : '';
  fs.writeFileSync(progressPath, `${buildProgressBoard(queue, featureMap, config.caps?.progressLines ?? 120, existingProgress)}\n`, 'utf8');

  const commitRes = commitOrchestratorMetadata(repoRoot, feature.id, 'passing');
  if (!commitRes.ok) {
    git(['reset', '--hard', preMergeSha], { cwd: repoRoot });
    git(['clean', '-fd', `harness/runs/${feature.id}`], { cwd: repoRoot });
    return markBlocked(`post_merge_main_validate_failed: ${truncateLines(commitRes.error ?? '', 10)}`);
  }

  const postStatus = (git(['status', '--porcelain'], { cwd: repoRoot }) ?? '').trim();
  if (postStatus) {
    git(['reset', '--hard', preMergeSha], { cwd: repoRoot });
    git(['clean', '-fd', `harness/runs/${feature.id}`], { cwd: repoRoot });
    return markBlocked('post_merge_main_dirty_after_commit');
  }

  clearResumeState(repoRoot, feature.id);
  cleanupWorktree(repoRoot, wtPath);

  return {
    id: feature.id,
    title: feature.title,
    risk: feature.risk,
    status: 'passing',
    mergedCommit: mergeSha,
    diffStat,
    highRiskHits,
    pendingLiveDbChecks,
    deferredNits,
    fallbackUsed,
    fallbackModel,
  };
}

async function executeFeature({ repoRoot, feature, config, runId, statePath, state, deadlineMs = null, resuming = false }) {
  const fPath = path.join(repoRoot, 'harness', 'features', `${feature.id}.json`);
  const lockCheck = verifyContractLock(feature);
  if (!lockCheck.ok) {
    throw new Error(`Contract lock invalid for ${feature.id}: ${lockCheck.errors.join('; ')}`);
  }

  // Per-feature disk precheck (< minFreeDiskGB -> prune -> recheck -> DISK_LOW.lock).
  const minFreeGB = config.minFreeDiskGB ?? 5;
  if (minFreeGB > 0) {
    let freeGB = getFreeDiskGB(repoRoot);
    if (freeGB !== null && freeGB < minFreeGB) {
      pruneStaleArtifacts(repoRoot, config, { activeFeatureId: feature.id });
      freeGB = getFreeDiskGB(repoRoot);
      if (freeGB !== null && freeGB < minFreeGB) {
        writeJsonAtomic(path.join(repoRoot, 'harness', 'runtime', 'DISK_LOW.lock'), {
          at: new Date().toISOString(),
          freeDiskGB: freeGB,
          minFreeDiskGB: minFreeGB,
        });
        return { diskLow: true, freeDiskGB: freeGB };
      }
    }
  }

  const mainBranch = config.mainBranch ?? 'main';
  const branch = `${config.branchPrefix ?? 'feat/'}${feature.id}`;
  const wtParent = path.resolve(repoRoot, config.worktreeParentDir ?? '../.worktrees');
  const wtPath = path.join(wtParent, feature.id);

  // Hydrate resume state if present.
  const persistedResume = resuming ? loadResumeState(repoRoot, feature.id) : null;

  const markBlocked = (reason) => {
    if (!isValidStatusTransition(feature.runtime.status, 'blocked')) {
      feature.runtime.status = 'blocked';
    } else {
      feature.runtime.status = 'blocked';
    }
    feature.runtime.blockedReason = reason;
    feature.runtime.updatedAt = new Date().toISOString();
    writeJsonAtomic(fPath, feature);
    updateHandoff(repoRoot, feature.id, `# Handoff (${feature.id})\n\n- Status: BLOCKED\n- Reason: ${reason}\n- Branch preserved: \`${branch}\`\n`, config.caps?.handoffLines ?? 80);
    cleanupWorktree(repoRoot, wtPath);
    clearResumeState(repoRoot, feature.id);
    const { queue, featureMap } = syncQueueFromDisk(repoRoot, { writeQueue: true });
    const progressPath = path.join(repoRoot, 'harness', 'progress.md');
    const existingProgress = fs.existsSync(progressPath) ? fs.readFileSync(progressPath, 'utf8') : '';
    fs.writeFileSync(progressPath, `${buildProgressBoard(queue, featureMap, config.caps?.progressLines ?? 120, existingProgress)}\n`, 'utf8');
    commitOrchestratorMetadata(repoRoot, feature.id, 'blocked');
    return { id: feature.id, title: feature.title, risk: feature.risk, status: 'blocked', blockedReason: reason };
  };

  // Recover crash-safe merge sub-phases on --resume BEFORE opening worktree.
  if (persistedResume?.phase === 'METADATA_COMMIT_PENDING') {
    if (!isMetadataOnlyDirty(repoRoot, feature.id)) {
      return { humanDirtyMain: true };
    }
    const commitRes = commitOrchestratorMetadata(repoRoot, feature.id, 'passing');
    if (!commitRes.ok) {
      if (persistedResume.preMergeSha) {
        git(['reset', '--hard', persistedResume.preMergeSha], { cwd: repoRoot });
        git(['clean', '-fd', `harness/runs/${feature.id}`], { cwd: repoRoot });
      }
      return markBlocked('post_merge_main_validate_failed');
    }
    clearResumeState(repoRoot, feature.id);
    cleanupWorktree(repoRoot, wtPath);
    return {
      id: feature.id,
      title: feature.title,
      risk: feature.risk,
      status: 'passing',
      mergedCommit: persistedResume.mergeSha ?? null,
      diffStat: '',
      highRiskHits: [],
      pendingLiveDbChecks: feature.featureVerification.filter((c) => c.type === 'e2e-live-db').map((c) => c.id),
      deferredNits: [],
    };
  }

  if (persistedResume?.phase === 'POST_MERGE_VALIDATE' && persistedResume.preMergeSha && persistedResume.mergeSha) {
    return runPostMergeAndCommit({
      repoRoot,
      feature,
      fPath,
      wtPath,
      config,
      preMergeSha: persistedResume.preMergeSha,
      mergeSha: persistedResume.mergeSha,
      diffStat: '',
      highRiskHits: [],
      pendingLiveDbChecks: feature.featureVerification.filter((c) => c.type === 'e2e-live-db').map((c) => c.id),
      deferredNits: [],
      fallbackUsed: false,
      fallbackModel: null,
      markBlocked,
    });
  }

  if (persistedResume?.phase === 'MERGE_IN_PROGRESS' && persistedResume.preMergeSha) {
    const mergeHead = path.join(repoRoot, '.git', 'MERGE_HEAD');
    if (fs.existsSync(mergeHead)) {
      git(['merge', '--abort'], { cwd: repoRoot });
    } else if (isGitOk(gitExec(['merge-base', '--is-ancestor', branch, mainBranch], { cwd: repoRoot }))) {
      const mergeSha = (git(['rev-parse', '--short', 'HEAD'], { cwd: repoRoot }) ?? '').trim() || null;
      return runPostMergeAndCommit({
        repoRoot,
        feature,
        fPath,
        wtPath,
        config,
        preMergeSha: persistedResume.preMergeSha,
        mergeSha,
        diffStat: '',
        highRiskHits: [],
        pendingLiveDbChecks: feature.featureVerification.filter((c) => c.type === 'e2e-live-db').map((c) => c.id),
        deferredNits: [],
        fallbackUsed: false,
        fallbackModel: null,
        markBlocked,
      });
    }
  }

  // Set up worktree (in-flight feature state stays in gitignored resume-state.json so main stays clean!).
  setupWorktree(repoRoot, feature, config);
  feature.runtime.branch = branch;
  feature.runtime.baseCommit = (git(['rev-parse', '--short', mainBranch], { cwd: repoRoot }) ?? '').trim() || null;

  const stopFile = path.join(repoRoot, 'harness', 'runtime', 'STOP');
  const maxAttempts = config.maxCoderAttempts ?? 5;
  const maxReviewRounds = config.maxReviewRounds ?? 3;
  const sameErrorThreshold = config.sameErrorThreshold ?? 3;
  const sessionMinutes = config.maxSessionMinutes ?? 25;
  const handoffDir = runtimeHandoffDir(repoRoot, feature.id);
  fs.mkdirSync(handoffDir, { recursive: true });
  const tddFile = tddLockPath(repoRoot, feature.id);
  const reviewSchemaPath = path.join(repoRoot, 'harness', 'schemas', 'review.schema.json');

  // Hydrate counters from persisted resume state when resuming.
  let attempts = persistedResume?.attempts ?? feature.runtime.attempts ?? 0;
  let reviewRounds = persistedResume?.reviewRounds ?? feature.runtime.reviewRounds ?? 0;
  let lastErrorFingerprint = persistedResume?.lastErrorFingerprint ?? feature.runtime.lastErrorFingerprint ?? null;
  let sameErrorCount = persistedResume?.sameErrorCount ?? 0;
  let rebaseAttempts = persistedResume?.rebaseAttempts ?? 0;
  let treeHistory = Array.isArray(persistedResume?.treeHistory) ? [...persistedResume.treeHistory] : [];
  let completedTaskIds = Array.isArray(persistedResume?.completedTaskIds)
    ? [...persistedResume.completedTaskIds]
    : [...(state.completedTaskIds?.[feature.id] ?? [])];
  let tddLockedTests = Array.isArray(persistedResume?.tddLockedTests)
    ? [...persistedResume.tddLockedTests]
    : [...(feature.runtime.tddLockedTests ?? [])];
  if (tddLockedTests.length === 0 && fs.existsSync(tddFile)) {
    const tddData = readJsonSafe(tddFile, { defaultValue: null });
    if (Array.isArray(tddData)) tddLockedTests = tddData;
    else if (Array.isArray(tddData?.tddLockedTests)) tddLockedTests = tddData.tddLockedTests;
  }

  let strategyRetryDone = false;
  let infraRetries = 0;
  let lastFailureText = '';
  let oscillationBanner = null;
  let forceXHigh = false;
  let fallbackUsed = false;
  let fallbackModel = null;
  let resumeCheckpoint = persistedResume ?? null;

  const persistInFlight = (phase, extra = {}) => {
    feature.runtime.attempts = attempts;
    feature.runtime.reviewRounds = reviewRounds;
    feature.runtime.lastErrorFingerprint = lastErrorFingerprint;
    feature.runtime.tddLockedTests = tddLockedTests;
    state.activeFeature = feature.id;
    state.phase = phase;
    if (!state.completedTaskIds) state.completedTaskIds = {};
    state.completedTaskIds[feature.id] = completedTaskIds;
    writeJsonAtomic(statePath, state, { backup: true });
    return saveResumeState(repoRoot, feature.id, {
      featureId: feature.id,
      phase,
      attempts,
      reviewRounds,
      lastErrorFingerprint,
      sameErrorCount,
      completedTaskIds,
      rebaseAttempts,
      treeHistory,
      tddLockedTests,
      ...extra,
    });
  };

  try {
    // Optional TDD Test-Author step (runs once before Coder if enabled and not yet locked).
    if (feature.useTddTestAuthor && tddLockedTests.length === 0) {
      let tddDone = false;
      while (!tddDone) {
        if (fs.existsSync(stopFile)) return { stopped: true };
        const route = selectModel({ role: 'test-author', feature, config });
        const prompt = buildRolePrompt({
          repoRoot,
          role: 'test-author',
          feature,
          task: null,
          resumeState: null,
          lastFailure: null,
          strategyRetry: false,
          diffText: '',
        });
        const started = Date.now();
        const tddRes = await runAgentProcess({
          prompt,
          cwd: wtPath,
          repoRoot,
          model: route.model,
          effort: route.effort,
          config,
          role: 'test-author',
          featureId: feature.id,
          attempt: 0,
          runId,
          timeoutMinutes: sessionMinutes,
          allowedPaths: feature.allowedPaths ?? [],
          extraAddDirs: [handoffDir],
        });
        const durationSec = Math.round((Date.now() - started) / 1000);
        const errClass = tddRes.ok
          ? null
          : classifyAgentError({ stderr: tddRes.stderr, cliErrorLines: tddRes.cliErrorLines, exitCode: tddRes.status }, config);
        appendSessionLog(repoRoot, feature.id, {
          ts: new Date().toISOString(),
          runId,
          featureId: feature.id,
          role: 'test-author',
          taskId: 'ALL',
          attempt: 0,
          reviewRound: 0,
          tier: route.tier,
          model: route.model,
          effort: route.effort,
          durationSec,
          ok: tddRes.ok,
          timedOut: tddRes.timedOut,
          timeoutReason: tddRes.timeoutReason,
          tokensIn: tddRes.usage?.input_tokens ?? null,
          tokensOut: tddRes.usage?.output_tokens ?? null,
          errorClass: errClass,
        });

        if (!tddRes.ok && errClass === 'auth') return { authExpired: true };
        if (!tddRes.ok && errClass === 'quota') {
          const waitRes = await waitForQuotaReset({
            repoRoot,
            config,
            errorOutput: tddRes.stderr,
            failedTier: route.tier,
            failedModel: route.model,
            failedEffort: route.effort,
            phase: 'TDD_TEST_AUTHOR',
            runId,
            deadlineMs,
          });
          if (waitRes.stopped) return { stopped: true };
          if (waitRes.authExpired) return { authExpired: true };
          if (!waitRes.resumed) return markBlocked(waitRes.reason ?? 'quota_wait_failed');
          continue;
        }

        const changed = collectChangedFiles(wtPath, mainBranch);
        const scopeRes = changed.ok ? checkScope({ files: changed.files, feature, config, role: 'test-author' }) : { ok: false, violations: [] };
        const floorFindings = (() => {
          const d = collectFullDiff(wtPath, mainBranch);
          return d.ok ? scanDiffForViolations(d.diff) : [{ rule: 'diff-failed', file: '.', text: d.error }];
        })();
        if (tddRes.ok && scopeRes.ok && floorFindings.length === 0 && changed.files.length > 0) {
          const lockedTests = changed.files.filter((f) => /\.(test|spec)\.(ts|tsx|js|jsx|mjs)$/.test(f)).map(toPosixPath);
          const redCheck = await runTddRedPhaseCheck(wtPath, lockedTests);
          if (!redCheck.ok) {
            return markBlocked(redCheck.reason ?? 'tdd_red_phase_failed');
          }
          const tddCommit = await runFinishScript(wtPath, feature.id, 'test-author', {
            commit: true,
            commitMessage: `test(${feature.id}): lock TDD tests`,
          });
          if (!tddCommit.ok) {
            return markBlocked('tdd_lock_commit_failed');
          }
          const tddHeadSha = (git(['rev-parse', 'HEAD'], { cwd: wtPath }) ?? '').trim() || null;
          const fileHashes = {};
          for (const rel of lockedTests) {
            const abs = path.join(wtPath, rel);
            if (fs.existsSync(abs)) {
              fileHashes[rel] = sha256(fs.readFileSync(abs, 'utf8'));
            }
          }
          tddLockedTests = lockedTests;
          feature.runtime.tddLockedTests = tddLockedTests;
          writeJsonAtomic(tddFile, { featureId: feature.id, tddHeadSha, tddLockedTests, fileHashes }, { backup: true });
          persistInFlight('TDD_LOCKED');
          tddDone = true;
        } else {
          return markBlocked('tdd_test_author_failed');
        }
      }
    }

    while (attempts < maxAttempts && reviewRounds <= maxReviewRounds) {
      if (fs.existsSync(stopFile)) return { stopped: true };
      if (deadlineMs && Date.now() >= deadlineMs) return { maxHoursReached: true };

      const completedSet = new Set(completedTaskIds);
      const targetTask = feature.tasks.length > 3
        ? feature.tasks.find((t) => t.status === 'failing' && !completedSet.has(t.id)) ?? null
        : null;
      const isStrategyRetry = sameErrorCount >= sameErrorThreshold && !strategyRetryDone;
      if (isStrategyRetry) strategyRetryDone = true;

      const changedSoFar = collectChangedFiles(wtPath, mainBranch);
      const route = selectModel({
        role: 'coder',
        task: targetTask,
        feature,
        config,
        attempts,
        isStrategyRetry: isStrategyRetry || forceXHigh,
        changedFileCount: changedSoFar.ok ? changedSoFar.files.length : 0,
      });

      const activeModel = (fallbackUsed && fallbackModel) ? fallbackModel : route.model;
      const activeEffort = forceXHigh ? 'xhigh' : route.effort;
      persistInFlight('CODER_SESSION');

      const prompt = buildRolePrompt({
        repoRoot,
        role: 'coder',
        feature,
        task: targetTask,
        resumeState: resumeCheckpoint,
        lastFailure: lastFailureText,
        strategyRetry: isStrategyRetry,
        oscillationBanner,
        diffText: '',
      });
      oscillationBanner = null;

      const started = Date.now();
      const coderRes = await runAgentProcess({
        prompt,
        cwd: wtPath,
        repoRoot,
        model: activeModel,
        effort: activeEffort,
        config,
        role: 'coder',
        featureId: feature.id,
        attempt: attempts,
        runId,
        timeoutMinutes: sessionMinutes,
        tddLocked: tddLockedTests,
        allowedPaths: feature.allowedPaths ?? [],
        extraAddDirs: [handoffDir],
      });
      const durationSec = Math.round((Date.now() - started) / 1000);
      const errClass = coderRes.ok
        ? null
        : classifyAgentError({ stderr: coderRes.stderr, cliErrorLines: coderRes.cliErrorLines, exitCode: coderRes.status }, config);

      appendSessionLog(repoRoot, feature.id, {
        ts: new Date().toISOString(),
        runId,
        featureId: feature.id,
        role: 'coder',
        taskId: targetTask?.id ?? 'ALL',
        attempt: attempts,
        reviewRound: reviewRounds,
        tier: route.tier,
        model: activeModel,
        effort: activeEffort,
        durationSec,
        ok: coderRes.ok,
        timedOut: coderRes.timedOut,
        timeoutReason: coderRes.timeoutReason,
        tokensIn: coderRes.usage?.input_tokens ?? null,
        tokensOut: coderRes.usage?.output_tokens ?? null,
        errorClass: errClass,
        ...(fallbackUsed ? { fallbackUsed: true } : {}),
      });

      if (!coderRes.ok) {
        if (errClass === 'auth') return { authExpired: true };
        if (errClass === 'quota') {
          // Optional same-tier cross-family failover before sleeping.
          const candidateFallback = config.fallbackModels?.[route.tier] ?? null;
          if (candidateFallback && !fallbackUsed && candidateFallback !== activeModel) {
            fallbackUsed = true;
            fallbackModel = candidateFallback;
            continue;
          }
          resumeCheckpoint = persistInFlight('SLEEP_QUOTA', { reason: 'quota_exhausted', head: (git(['rev-parse', '--short', 'HEAD'], { cwd: wtPath }) ?? '').trim() || null });
          const waitRes = await waitForQuotaReset({
            repoRoot,
            config,
            errorOutput: coderRes.stderr,
            failedTier: route.tier,
            failedModel: activeModel,
            failedEffort: activeEffort,
            phase: 'CODER_SESSION',
            runId,
            deadlineMs,
          });
          if (waitRes.stopped) return { stopped: true };
          if (waitRes.authExpired) return { authExpired: true };
          if (!waitRes.resumed) return markBlocked(waitRes.reason ?? 'quota_wait_failed');
          continue;
        }
        if (errClass === 'infra' && infraRetries < (config.maxInfraRetries ?? 3)) {
          infraRetries += 1;
          const sleepRes = await sleepInterruptible(2 * 60 * 1000, { repoRoot, deadlineMs });
          if (sleepRes.interrupted === 'stop_sentinel') return { stopped: true };
          if (sleepRes.interrupted === 'max_hours_reached') return { maxHoursReached: true };
          continue;
        }
        resumeCheckpoint = persistInFlight('CODER_RETRY', {
          reason: coderRes.timeoutReason ?? (coderRes.timedOut ? 'timeout' : 'exit_nonzero'),
          head: (git(['rev-parse', '--short', 'HEAD'], { cwd: wtPath }) ?? '').trim() || null,
        });
      }

      // Layer 2 deterministic verification + sole authoritative commit via finish-task.mjs.
      persistInFlight('FINISH_VERIFY');
      const isIntermediateTask = Boolean(targetTask) && completedTaskIds.length + 1 < feature.tasks.length;
      const commitMsg = targetTask
        ? `feat(${feature.id}/${targetTask.id}): implement verified task`
        : `feat(${feature.id}): implement verified feature`;
      const finishRes = await runFinishScript(wtPath, feature.id, 'coder', {
        commit: true,
        commitMessage: commitMsg,
        taskId: targetTask?.id ?? null,
        deferFeatureE2e: isIntermediateTask,
        tddLockedFile: tddLockedTests.length > 0 ? tddFile : null,
        captureScreenshots: Boolean(feature.hasUiChanges && !isIntermediateTask),
      });

      if (!finishRes.ok) {
        const failedTestFile = parseFailedTestFile(`${finishRes.stdout}\n${finishRes.stderr}`);
        if (failedTestFile) {
          const isOutsideScope = !(feature.allowedPaths ?? []).some((p) => matchesPattern(failedTestFile, p));
          const sameAsPrev = state.lastFailedTestFile === failedTestFile;
          state.lastFailedTestFile = failedTestFile;
          if (isOutsideScope || sameAsPrev) {
            const baseCheck = await runCommandAsync('npx', ['vitest', 'run', failedTestFile], repoRoot, 120000);
            if (!baseCheck.ok) {
              writeJsonAtomic(path.join(repoRoot, 'harness', 'runtime', 'CIRCUIT_OPEN.lock'), {
                at: new Date().toISOString(),
                reason: `baseline_main_broken: ${failedTestFile}`,
              });
              return { baselineMainBroken: true, failedTestFile };
            }
          }
        }

        attempts += 1;
        lastFailureText = truncateLines(`${finishRes.stdout}\n${finishRes.stderr}`, config.caps?.failureTailLines ?? 120);
        const fp = normalizeErrorFingerprint(lastFailureText);
        sameErrorCount = fp === lastErrorFingerprint ? sameErrorCount + 1 : 1;
        lastErrorFingerprint = fp;
        persistInFlight('FINISH_FAILED');
        updateHandoff(repoRoot, feature.id, `# Handoff (${feature.id})\n\n- Attempt ${attempts}/${maxAttempts} failed verification.\n- Same error streak: ${sameErrorCount}\n\n\`\`\`\n${lastFailureText}\n\`\`\`\n`, config.caps?.handoffLines ?? 80);
        if (sameErrorCount > sameErrorThreshold) return markBlocked(`same_error_${sameErrorCount}x`);
        continue;
      }

      // Substantive-diff gate before entering REVIEW_PANEL.
      const subCheck = checkSubstantiveDiff(wtPath, mainBranch, feature, tddLockedTests);
      if (!subCheck.ok) {
        attempts += 1;
        lastFailureText = `Substantive diff gate failed: ${subCheck.reason}`;
        persistInFlight('NO_SUBSTANTIVE_DIFF');
        updateHandoff(repoRoot, feature.id, `# Handoff (${feature.id})\n\n- Attempt ${attempts}/${maxAttempts} failed: ${subCheck.reason}\n`, config.caps?.handoffLines ?? 80);
        continue;
      }

      // Record tree hash for oscillation detection across attempts/review rounds.
      const currentTreeSha = getTreeSha(wtPath);
      if (currentTreeSha) {
        const repeatCount = treeHistory.filter((sha) => sha === currentTreeSha).length;
        treeHistory.push(currentTreeSha);
        if (repeatCount === 1) {
          forceXHigh = true;
          oscillationBanner = `DO NOT REVERT prior fix; tree state ${currentTreeSha} already failed in an earlier attempt/round.`;
        } else if (repeatCount >= 2) {
          return markBlocked('review_oscillation');
        }
      }

      resumeCheckpoint = null;

      if (targetTask) {
        if (!completedTaskIds.includes(targetTask.id)) completedTaskIds.push(targetTask.id);
        persistInFlight('TASK_COMPLETED');
        if (completedTaskIds.length < feature.tasks.length) {
          lastFailureText = '';
          sameErrorCount = 0;
          continue;
        }
      }

      // Parallel Read-Only Review Panel (bounded by config.maxParallelReviewers).
      persistInFlight('REVIEW_PANEL');
      const fullDiffRes = collectFullDiff(wtPath, mainBranch);
      const changedFiles = collectChangedFiles(wtPath, mainBranch);
      const highRiskHits = detectHighRiskHits(fullDiffRes.ok ? fullDiffRes.diff : '', changedFiles.ok ? changedFiles.files : [], config);
      const modifiedExistingTests = fullDiffRes.ok ? detectModifiedExistingTests(fullDiffRes.diff) : [];
      const diffStat = (git(['diff', '--stat', `${mainBranch}...HEAD`], { cwd: wtPath }) ?? '').trim().split(/\r?\n/).pop() ?? '';
      const diffText = collectReviewerDiff(wtPath, mainBranch, config.caps?.diffCharsForReviewer ?? 60000);
      const panelRoles = computeReviewPanelRoles({ feature, highRiskHits });
      const screenshotInfo = feature.hasUiChanges ? readScreenshotsInfo(repoRoot, feature.id) : null;
      const maxParallelReviewers = config.maxParallelReviewers ?? 2;

      const statusBeforeReview = git(['status', '--porcelain', '--untracked-files=all'], { cwd: wtPath }) ?? '';
      const beforeUntracked = new Set(
        statusBeforeReview.split(/\r?\n/).filter((l) => l.startsWith('?? ')).map((l) => l.slice(3).trim())
      );

      let pendingRoles = [...panelRoles];
      const verdictByRole = new Map();
      let reviewPanelRetries = 0;
      let panelAuth = false;
      let panelBlocked = null;
      const deferredNits = [];

      while (pendingRoles.length > 0 && reviewPanelRetries < 2) {
        const results = await runBoundedParallel(pendingRoles, maxParallelReviewers, async (roleName) => {
          const revRoute = selectModel({ role: roleName, feature, config });
          const revPrompt = buildRolePrompt({
            repoRoot,
            role: roleName,
            feature,
            task: null,
            resumeState: null,
            lastFailure: null,
            strategyRetry: false,
            diffText,
            modifiedExistingTests,
            screenshotInfo,
          });
          const extraAddDirs = roleName === 'ui-reviewer' && screenshotInfo ? [screenshotInfo.dir] : [];
          const started = Date.now();
          const revRes = await runAgentProcess({
            prompt: revPrompt,
            cwd: wtPath,
            repoRoot,
            model: revRoute.model,
            effort: revRoute.effort,
            config,
            role: roleName,
            featureId: feature.id,
            attempt: reviewRounds,
            runId,
            timeoutMinutes: Math.min(15, sessionMinutes),
            allowedPaths: feature.allowedPaths ?? [],
            extraAddDirs,
            jsonSchemaPath: reviewSchemaPath,
          });
          const durationSec = Math.round((Date.now() - started) / 1000);
          return { roleName, revRoute, revRes, durationSec };
        });

        const statusAfterReview = git(['status', '--porcelain', '--untracked-files=all'], { cwd: wtPath }) ?? '';
        if (statusBeforeReview !== statusAfterReview) {
          git(['checkout', '--', '.'], { cwd: wtPath });
          const afterUntracked = statusAfterReview
            .split(/\r?\n/)
            .filter((l) => l.startsWith('?? '))
            .map((l) => l.slice(3).trim())
            .filter((f) => f && !beforeUntracked.has(f));
          if (afterUntracked.length > 0) {
            git(['clean', '-fd', '--', ...afterUntracked], { cwd: wtPath });
          }
          return markBlocked('reviewer_mutated_worktree');
        }

        const retryRoles = [];
        let quotaWaitInfo = null;
        for (const { roleName, revRoute, revRes, durationSec } of results) {
          const errClass = revRes.ok
            ? null
            : classifyAgentError({ stderr: revRes.stderr, cliErrorLines: revRes.cliErrorLines, exitCode: revRes.status }, config);
          appendSessionLog(repoRoot, feature.id, {
            ts: new Date().toISOString(),
            runId,
            featureId: feature.id,
            role: roleName,
            taskId: 'ALL',
            attempt: attempts,
            reviewRound: reviewRounds,
            tier: revRoute.tier,
            model: revRoute.model,
            effort: revRoute.effort,
            durationSec,
            ok: revRes.ok,
            timedOut: revRes.timedOut,
            timeoutReason: revRes.timeoutReason,
            tokensIn: revRes.usage?.input_tokens ?? null,
            tokensOut: revRes.usage?.output_tokens ?? null,
            errorClass: errClass,
          });

          if (!revRes.ok) {
            if (errClass === 'auth') {
              panelAuth = true;
              break;
            }
            if (errClass === 'quota') {
              quotaWaitInfo = { revRoute, stderr: revRes.stderr };
              retryRoles.push(roleName);
              continue;
            }
            retryRoles.push(roleName);
            continue;
          }

          const parsed = parseReviewerJson(revRes.response ?? revRes.stdout);
          if (!parsed.ok) {
            retryRoles.push(roleName);
            continue;
          }
          const fileName = roleName === 'reviewer'
            ? 'review.json'
            : roleName === 'security-reviewer'
              ? 'security-review.json'
              : 'ui-review.json';
          writeJsonAtomic(path.join(runtimeRunDir(repoRoot, feature.id), fileName), parsed.verdict);
          for (const f of parsed.verdict.qualityFindings ?? []) {
            if (f.severity === 'nit') deferredNits.push(`${f.file}: ${f.message}`);
          }
          verdictByRole.set(roleName, parsed.verdict);
        }

        if (panelAuth) return { authExpired: true };
        if (retryRoles.length === 0) {
          pendingRoles = [];
          break;
        }
        reviewPanelRetries += 1;
        if (quotaWaitInfo) {
          const waitRes = await waitForQuotaReset({
            repoRoot,
            config,
            errorOutput: quotaWaitInfo.stderr,
            failedTier: quotaWaitInfo.revRoute.tier,
            failedModel: quotaWaitInfo.revRoute.model,
            failedEffort: quotaWaitInfo.revRoute.effort,
            phase: 'REVIEW_PANEL',
            runId,
            deadlineMs,
          });
          if (waitRes.stopped) return { stopped: true };
          if (waitRes.authExpired) return { authExpired: true };
          if (!waitRes.resumed) return markBlocked(waitRes.reason ?? 'quota_wait_failed');
        }
        pendingRoles = retryRoles;
      }

      if (pendingRoles.length > 0 || verdictByRole.size !== panelRoles.length) {
        return markBlocked('reviewer_invalid_output');
      }

      const mustFixAll = [];
      for (const roleName of panelRoles) {
        const v = verdictByRole.get(roleName);
        if (v.verdict === 'BLOCK') {
          panelBlocked = `${roleName}: ${v.summary}`;
          break;
        }
        if (v.verdict === 'REQUEST_CHANGES') {
          for (const m of v.mustFix ?? []) mustFixAll.push(`[${roleName}] ${m}`);
        }
      }
      if (panelBlocked) return markBlocked(panelBlocked);

      const allApproved = Array.from(verdictByRole.values()).every((v) => v.verdict === 'APPROVE');
      if (!allApproved || mustFixAll.length > 0) {
        reviewRounds += 1;
        lastFailureText = mustFixAll.join('\n');
        persistInFlight('REVIEW_CHANGES_REQUESTED');
        updateHandoff(
          repoRoot,
          feature.id,
          `# Handoff (${feature.id})\n\n- Review round ${reviewRounds}/${maxReviewRounds} requested changes:\n${mustFixAll.map((m) => `- ${m}`).join('\n')}\n`,
          config.caps?.handoffLines ?? 80
        );
        if (reviewRounds >= maxReviewRounds) return markBlocked('max_review_rounds_reached');
        continue;
      }

      // Finalize substantive check before MERGE_GATE.
      const preMergeSubCheck = checkSubstantiveDiff(wtPath, mainBranch, feature, tddLockedTests);
      if (!preMergeSubCheck.ok) {
        return markBlocked(preMergeSubCheck.reason);
      }

      // Finalize & Merge (orchestrator only) with crash-safe sub-phases + 1x auto-rebase.
      const preMergeSha = (git(['rev-parse', 'HEAD'], { cwd: repoRoot }) ?? '').trim();
      persistInFlight('MERGE_IN_PROGRESS', { preMergeSha, featureId: feature.id });

      const pendingLiveDbChecks = feature.featureVerification
        .filter((c) => c.type === 'e2e-live-db')
        .map((c) => c.id);

      const mergeRes = gitExec(['merge', '--no-ff', branch, '-m', `feat(${feature.id}): merge verified harness feature`], { cwd: repoRoot });
      if (!isGitOk(mergeRes)) {
        git(['merge', '--abort'], { cwd: repoRoot });
        if (rebaseAttempts < 1) {
          rebaseAttempts += 1;
          const rebaseRes = gitExec(['rebase', mainBranch], { cwd: wtPath });
          if (isGitOk(rebaseRes)) {
            const reverify = await runFinishScript(wtPath, feature.id, 'coder', {
              commit: false,
              tddLockedFile: tddLockedTests.length > 0 ? tddFile : null,
            });
            if (reverify.ok) {
              const retryMerge = gitExec(['merge', '--no-ff', branch, '-m', `feat(${feature.id}): merge verified harness feature`], { cwd: repoRoot });
              if (!isGitOk(retryMerge)) {
                git(['merge', '--abort'], { cwd: repoRoot });
                return markBlocked('merge_conflict_with_main');
              }
            } else {
              return markBlocked('post_rebase_verify_failed');
            }
          } else {
            git(['rebase', '--abort'], { cwd: wtPath });
            return markBlocked('merge_conflict_with_main');
          }
        } else {
          return markBlocked('merge_conflict_with_main');
        }
      }

      const mergeSha = (git(['rev-parse', '--short', 'HEAD'], { cwd: repoRoot }) ?? '').trim() || null;
      return runPostMergeAndCommit({
        repoRoot,
        feature,
        fPath,
        wtPath,
        config,
        preMergeSha,
        mergeSha,
        diffStat,
        highRiskHits,
        pendingLiveDbChecks,
        deferredNits,
        fallbackUsed,
        fallbackModel,
        markBlocked,
      });
    }

    return markBlocked('max_attempts_exhausted');
  } finally {
    // Cleanup handled explicitly per exit path so blocked branches/worktrees remain inspectable.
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
  if (config.pushMain || config.pushBranches) {
    throw new Error('Unattended push forbidden by AGENTS.md (pushMain/pushBranches must be false).');
  }

  const queuePath = path.join(repoRoot, 'harness', 'queue.json');
  const featuresDir = path.join(repoRoot, 'harness', 'features');
  const statePath = path.join(repoRoot, 'harness', 'runtime', 'state.json');
  const lockPath = path.join(repoRoot, 'harness', 'runtime', 'orchestrator.lock');
  const stopFile = path.join(repoRoot, 'harness', 'runtime', 'STOP');
  const authLockPath = path.join(repoRoot, 'harness', 'runtime', 'BLOCKED_AUTH.lock');
  const quotaLockPath = path.join(repoRoot, 'harness', 'runtime', 'SLEEPING_QUOTA.lock');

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
      console.log(`  - ${f.id} [${f.runtime.status}] risk=${f.risk} lock=${lock.ok ? 'OK' : 'INVALID'} firstTaskTier=${route.tier} effort=${route.effort ?? 'default'}`);
    }
    const next = pickNextFeature(queue, featureMap, typeof flags.feature === 'string' ? flags.feature : null);
    console.log(`Next runnable feature: ${next ? next.id : '(none)'}`);
    process.exit(preflight.ok ? 0 : 1);
  }

  if (!flags.run && !flags.resume) {
    console.error('Usage: node scripts/harness/orchestrator.mjs (--dry-run | --run | --resume) [--feature <id>] [--max-hours <N>] [--keep-awake] [--discover] [--discover-autolock]');
    process.exit(2);
  }

  acquireLock(lockPath);
  repairAllRuntimeJsonl(repoRoot);
  reapOrphanProcesses(repoRoot, config);

  const startedMs = Date.now();
  const maxHours = typeof flags['max-hours'] === 'string' ? Number(flags['max-hours']) : config.maxRuntimeHours;
  const deadlineMs = maxHours ? startedMs + maxHours * 3600000 : null;
  const persistedState = flags.resume && fs.existsSync(statePath)
    ? readJsonSafe(statePath, { fallbackBak: true, defaultValue: null })
    : null;
  const runId = persistedState?.runId ?? `run-${Date.now()}`;
  const startedAt = persistedState?.startedAt ?? new Date(startedMs).toISOString();
  const state = persistedState ?? { runId, startedAt, outcomes: [], consecutiveBlocks: 0, phase: 'PREFLIGHT' };
  const outcomes = state.outcomes ?? [];
  let haltReason = 'queue_complete';
  let discoverySummary = null;

  const flushReport = (reason) => {
    const elapsedHours = (Date.now() - startedMs) / 3600000;
    const { queue, featureMap } = syncQueueFromDisk(repoRoot);
    const dependencySkipped = computeDependencySkipped(queue, featureMap);
    const flakes = readAllFlakes(repoRoot);
    const report = buildMorningReport({
      outcomes,
      haltReason: reason,
      startedAt,
      elapsedHours,
      config,
      flakes,
      dependencySkipped,
      discoverySummary,
    });
    fs.writeFileSync(path.join(repoRoot, 'harness', 'MORNING_REPORT.md'), report, 'utf8');
  };

  const handleSignal = async (sig, code) => {
    if (signalShuttingDown) return;
    signalShuttingDown = true;
    haltReason = `signal_${sig}`;
    for (const pid of Array.from(activeChildPids)) {
      killProcessTree(pid);
    }
    if (activeKeepAwakeChild?.pid) {
      killProcessTree(activeKeepAwakeChild.pid);
    }
    try { writeJsonAtomic(statePath, state, { backup: true }); } catch { /* ignore */ }
    try { flushReport(haltReason); } catch { /* ignore */ }
    try { if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath); } catch { /* ignore */ }
    process.exit(code);
  };
  process.on('SIGINT', () => { handleSignal('SIGINT', 130); });
  process.on('SIGTERM', () => { handleSignal('SIGTERM', 143); });

  try {
    if (flags['keep-awake'] && process.platform === 'win32') {
      activeKeepAwakeChild = spawn('powershell', ['-ExecutionPolicy', 'Bypass', '-File', path.join(repoRoot, 'scripts', 'harness', 'windows-keepawake.ps1')], {
        stdio: 'ignore',
      });
    }

    // Recover stale SLEEPING_QUOTA.lock and verify BLOCKED_AUTH.lock on --resume.
    if (flags.resume) {
      if (fs.existsSync(authLockPath)) {
        if (isAgyCommand(config)) {
          const usageRes = await defaultRunUsageJson(repoRoot, config);
          const parsed = parseAgyUsageJson(usageRes.stdout || usageRes.stderr, config.models?.balanced ?? '');
          if (parsed.authError || !usageRes.ok) {
            haltReason = 'auth_required (Run "agy login" first)';
            return;
          }
          try { fs.unlinkSync(authLockPath); } catch { /* ignore */ }
        } else {
          haltReason = 'auth_required (Run "agy login" first)';
          return;
        }
      }
      if (fs.existsSync(quotaLockPath)) {
        const ql = readJsonSafe(quotaLockPath, { defaultValue: null });
        const nextRetryMs = ql?.nextRetryAt ? Date.parse(ql.nextRetryAt) : NaN;
        if (Number.isFinite(nextRetryMs) && nextRetryMs > Date.now()) {
          const sleepRes = await sleepInterruptible(nextRetryMs - Date.now(), { repoRoot, deadlineMs });
          if (sleepRes.interrupted === 'stop_sentinel') {
            haltReason = 'stop_sentinel';
            return;
          }
          if (sleepRes.interrupted === 'max_hours_reached') {
            haltReason = `max_hours_reached (${maxHours}h)`;
            return;
          }
        }
        try { fs.unlinkSync(quotaLockPath); } catch { /* ignore */ }
      }
    }

    // Recover METADATA_COMMIT_PENDING BEFORE runPreflight so dirty metadata on main never deadlocks --resume.
    if (flags.resume && state.activeFeature) {
      const pendingFeatureId = state.activeFeature;
      const pendingResume = loadResumeState(repoRoot, pendingFeatureId);
      if (pendingResume?.phase === 'METADATA_COMMIT_PENDING') {
        if (!isMetadataOnlyDirty(repoRoot, pendingFeatureId)) {
          haltReason = 'preflight_failed: human_dirty_main';
          return;
        }
        const commitRes = commitOrchestratorMetadata(repoRoot, pendingFeatureId, 'passing');
        const wtPath = path.join(path.resolve(repoRoot, config.worktreeParentDir ?? '../.worktrees'), pendingFeatureId);
        if (!commitRes.ok) {
          if (pendingResume.preMergeSha) {
            git(['reset', '--hard', pendingResume.preMergeSha], { cwd: repoRoot });
            git(['clean', '-fd', `harness/runs/${pendingFeatureId}`], { cwd: repoRoot });
          }
          const fPath = path.join(featuresDir, `${pendingFeatureId}.json`);
          const fObj = readJsonSafe(fPath, { fallbackBak: true, defaultValue: null });
          if (fObj) {
            fObj.runtime.status = 'blocked';
            fObj.runtime.blockedReason = 'post_merge_main_validate_failed';
            fObj.runtime.updatedAt = new Date().toISOString();
            writeJsonAtomic(fPath, fObj);
            commitOrchestratorMetadata(repoRoot, pendingFeatureId, 'blocked');
          }
        }
        clearResumeState(repoRoot, pendingFeatureId);
        cleanupWorktree(repoRoot, wtPath);
        state.activeFeature = null;
        writeJsonAtomic(statePath, state, { backup: true });
      }
    }

    const preflight = runPreflight({ repoRoot, mainPreflight: true });
    if (!preflight.ok) {
      haltReason = `preflight_failed: ${preflight.errors.join('; ')}`;
      return;
    }

    const baselineRes = await runCommandAsync('npm', ['run', 'validate'], repoRoot, 300000);
    if (!baselineRes.ok) {
      haltReason = 'baseline_main_validate_failed';
      return;
    }

    let firstIteration = true;
    while (true) {
      if (fs.existsSync(stopFile)) {
        haltReason = 'stop_sentinel';
        break;
      }
      if (deadlineMs && Date.now() >= deadlineMs) {
        haltReason = `max_hours_reached (${maxHours}h)`;
        break;
      }
      const { queue, featureMap } = syncQueueFromDisk(repoRoot);
      const targetId = typeof flags.feature === 'string'
        ? flags.feature
        : (firstIteration && flags.resume && state.activeFeature ? state.activeFeature : null);
      const next = pickNextFeature(queue, featureMap, targetId);
      const isResumingThis = Boolean(firstIteration && flags.resume);
      firstIteration = false;

      if (!next) {
        if (flags.discover || flags['discover-autolock']) {
          try {
            discoverySummary = await runDiscovery({
              repoRoot,
              config,
              autolock: Boolean(flags['discover-autolock']),
            });
          } catch (err) {
            discoverySummary = { created: [], skippedReason: err.message };
          }
        }
        haltReason = 'queue_complete_or_all_blocked';
        break;
      }

      const outcome = await executeFeature({
        repoRoot,
        feature: next,
        config,
        runId,
        statePath,
        state,
        deadlineMs,
        resuming: isResumingThis,
      });

      if (outcome.stopped) {
        haltReason = 'stop_sentinel';
        break;
      }
      if (outcome.maxHoursReached) {
        haltReason = `max_hours_reached (${maxHours}h)`;
        break;
      }
      if (outcome.diskLow) {
        haltReason = `low_disk_space (${outcome.freeDiskGB?.toFixed(1) ?? '?'} GB)`;
        break;
      }
      if (outcome.humanDirtyMain) {
        haltReason = 'preflight_failed: human_dirty_main';
        break;
      }
      if (outcome.baselineMainBroken) {
        haltReason = `baseline_main_broken: ${outcome.failedTestFile}`;
        break;
      }
      if (outcome.authExpired) {
        writeJsonAtomic(authLockPath, { at: new Date().toISOString(), runId });
        haltReason = 'auth_required';
        break;
      }

      outcomes.push(outcome);
      state.outcomes = outcomes;
      state.activeFeature = null;
      state.consecutiveBlocks = outcome.status === 'blocked' ? (state.consecutiveBlocks ?? 0) + 1 : 0;
      writeJsonAtomic(statePath, state, { backup: true });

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
    if (activeKeepAwakeChild?.pid) killProcessTree(activeKeepAwakeChild.pid);
    flushReport(haltReason);
    if (fs.existsSync(lockPath)) {
      try { fs.unlinkSync(lockPath); } catch { /* ignore */ }
    }
    await sendTerminalNotification({ runId, haltReason, outcomes });
    console.log(`Orchestrator finished: ${haltReason}. See harness/MORNING_REPORT.md`);
  }
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(`orchestrator: fatal error: ${err.message}`);
    process.exit(1);
  });
}
