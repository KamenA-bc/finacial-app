#!/usr/bin/env node
/**
 * Standardized preflight / session-start script for the harness.
 * Checks tools, disk space, branch safety, env/deps, and prints compact orientation.
 *
 * Usage:
 *   node scripts/harness/init.mjs --main-preflight
 *   node scripts/harness/init.mjs --feature <id>
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { verifyContractLock } from './contract-guard.mjs';
import {
  getFreeDiskGB,
  getRepoRoot,
  git,
  isMainModule,
  loadConfig,
  parseArgs,
  readJson,
} from './utils.mjs';

function hasBinary(cmd, args = ['--version']) {
  const res = spawnSync(cmd, args, { stdio: 'ignore', shell: process.platform === 'win32', timeout: 8000 });
  return res.status === 0;
}

export function runPreflight({ repoRoot, featureId = null, mainPreflight = false }) {
  const config = loadConfig(repoRoot);
  const errors = [];
  const warnings = [];

  const nodeMajor = Number(process.versions.node.split('.')[0]);
  if (nodeMajor < 22) errors.push(`Node >= 22 required, found ${process.versions.node}`);

  if (!hasBinary('git')) errors.push('git CLI not available');
  if (!hasBinary('python', ['-m', 'graphify', '--version'])) {
    warnings.push('python -m graphify not detected (graph:update may fail if src/ or supabase/ changes)');
  }

  const freeGB = getFreeDiskGB(repoRoot);
  const minGB = config.minFreeDiskGB ?? 5;
  if (freeGB !== null && freeGB < minGB) {
    errors.push(`Low free disk space: ${freeGB.toFixed(1)} GB (minimum ${minGB} GB)`);
  }

  if (!fs.existsSync(path.join(repoRoot, 'node_modules'))) {
    errors.push('node_modules missing in working directory');
  }
  if (!fs.existsSync(path.join(repoRoot, '.env.local'))) {
    warnings.push('.env.local not present (mocked Playwright still works if NEXT_PUBLIC_* placeholders are set)');
  }

  const branch = git(['branch', '--show-current'], { cwd: repoRoot })?.trim() ?? '';
  const statusShort = git(['status', '--porcelain'], { cwd: repoRoot }) ?? '';

  if (mainPreflight) {
    if (branch !== (config.mainBranch ?? 'main')) {
      errors.push(`Expected branch "${config.mainBranch ?? 'main'}", currently on "${branch}"`);
    }
    if (statusShort.trim().length > 0) {
      errors.push(`Working tree is not clean:\n${statusShort.trim()}`);
    }
  }

  let featureSummary = null;
  if (featureId) {
    const expectedBranch = `${config.branchPrefix ?? 'feat/'}${featureId}`;
    if (branch !== expectedBranch) {
      errors.push(`Feature work must run on branch "${expectedBranch}", currently on "${branch}"`);
    }
    const fPath = path.join(repoRoot, 'harness', 'features', `${featureId}.json`);
    if (!fs.existsSync(fPath)) {
      errors.push(`Feature file not found: harness/features/${featureId}.json`);
    } else {
      const feature = readJson(fPath);
      const lockCheck = verifyContractLock(feature);
      if (!lockCheck.ok) {
        errors.push(`Contract lock invalid: ${lockCheck.errors.join('; ')}`);
      }
      const nextTask = feature.tasks.find((t) => t.status === 'failing') ?? null;
      featureSummary = {
        id: feature.id,
        title: feature.title,
        risk: feature.risk,
        status: feature.runtime.status,
        attempts: feature.runtime.attempts,
        nextTask: nextTask ? { id: nextTask.id, title: nextTask.title, complexity: nextTask.complexity } : null,
        tddLockedTests: feature.runtime.tddLockedTests ?? [],
      };
    }
  }

  const recentCommits = (git(['log', '-n', '5', '--oneline'], { cwd: repoRoot }) ?? '').trim().split(/\r?\n/).filter(Boolean);

  return {
    ok: errors.length === 0,
    branch,
    freeDiskGB: freeGB !== null ? Number(freeGB.toFixed(2)) : null,
    errors,
    warnings,
    feature: featureSummary,
    recentCommits,
  };
}

if (isMainModule(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  const repoRoot = getRepoRoot();
  if (!repoRoot) {
    console.error('init: not inside a git repository');
    process.exit(2);
  }
  const result = runPreflight({
    repoRoot,
    featureId: typeof flags.feature === 'string' ? flags.feature : null,
    mainPreflight: Boolean(flags['main-preflight']),
  });

  if (flags.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`=== Harness Init (branch: ${result.branch}, free disk: ${result.freeDiskGB ?? '?'} GB) ===`);
    if (result.feature) {
      console.log(`Feature: ${result.feature.id} (${result.feature.risk}) — ${result.feature.title}`);
      if (result.feature.nextTask) {
        console.log(`Next task: ${result.feature.nextTask.id} [${result.feature.nextTask.complexity}] ${result.feature.nextTask.title}`);
      }
      if (result.feature.tddLockedTests.length > 0) {
        console.log(`TDD-locked tests: ${result.feature.tddLockedTests.join(', ')}`);
      }
    }
    if (result.recentCommits.length > 0) {
      console.log('Recent commits:');
      for (const c of result.recentCommits) console.log(`  ${c}`);
    }
    for (const w of result.warnings) console.warn(`WARN: ${w}`);
    for (const e of result.errors) console.error(`ERROR: ${e}`);
  }
  process.exit(result.ok ? 0 : 1);
}
