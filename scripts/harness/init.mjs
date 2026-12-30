#!/usr/bin/env node
/**
 * Standardized preflight / session-start script for the harness.
 * Checks tools, disk space, branch safety, env/deps, and prints compact orientation.
 *
 * Usage:
 *   node scripts/harness/init.mjs --main-preflight
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  getFreeDiskGB,
  getRepoRoot,
  git,
  isMainModule,
  loadConfig,
  parseArgs,
  readJson,
  toPosixPath,
} from './utils.mjs';

function hasBinary(cmd, args = ['--version']) {
  const res = spawnSync(cmd, args, { stdio: 'ignore', shell: process.platform === 'win32', timeout: 8000 });
  return res.status === 0;
}

function queuedFeaturesRequireGraphify(repoRoot) {
  const queuePath = path.join(repoRoot, 'harness', 'queue.json');
  if (!fs.existsSync(queuePath)) return false;
  let queue;
  try {
    queue = readJson(queuePath);
  } catch {
    return false;
  }
  const featuresDir = path.join(repoRoot, 'harness', 'features');
  for (const item of queue?.features ?? []) {
    if (item?.status !== 'failing') continue;
    const fPath = path.join(featuresDir, `${item.id}.json`);
    if (!fs.existsSync(fPath)) continue;
    try {
      const f = readJson(fPath);
      if (f?.requiresGraphUpdate === false) continue;
      const touchesSrcOrSupabase = (f?.allowedPaths ?? []).some((p) => {
        const norm = toPosixPath(String(p));
        return norm.startsWith('src/') || norm.startsWith('supabase/') || norm === 'src' || norm === 'supabase';
      });
      if (touchesSrcOrSupabase) return true;
    } catch {
      // Malformed feature file will be caught by contract verification.
    }
  }
  return false;
}

export function runPreflight({ repoRoot, mainPreflight = false }) {
  const config = loadConfig(repoRoot);
  const errors = [];
  const warnings = [];

  if (config.pushMain || config.pushBranches) {
    errors.push('Unattended push forbidden by AGENTS.md (pushMain/pushBranches must be false)');
  }

  const nodeMajor = Number(process.versions.node.split('.')[0]);
  if (nodeMajor < 22) errors.push(`Node >= 22 required, found ${process.versions.node}`);

  if (!hasBinary('git')) errors.push('git CLI not available');
  const needsGraphify = queuedFeaturesRequireGraphify(repoRoot);
  if (!hasBinary('python', ['-m', 'graphify', '--version'])) {
    if (needsGraphify) {
      errors.push('graphify_missing: python -m graphify is required because queued failing feature(s) touch src/ or supabase/');
    } else {
      warnings.push('python -m graphify not detected (graph:update may fail if src/ or supabase/ changes)');
    }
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

  const recentCommits = (git(['log', '-n', '5', '--oneline'], { cwd: repoRoot }) ?? '').trim().split(/\r?\n/).filter(Boolean);

  return {
    ok: errors.length === 0,
    branch,
    freeDiskGB: freeGB !== null ? Number(freeGB.toFixed(2)) : null,
    errors,
    warnings,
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
    mainPreflight: Boolean(flags['main-preflight']),
  });

  if (flags.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`=== Harness Init (branch: ${result.branch}, free disk: ${result.freeDiskGB ?? '?'} GB) ===`);
    if (result.recentCommits.length > 0) {
      console.log('Recent commits:');
      for (const c of result.recentCommits) console.log(`  ${c}`);
    }
    for (const w of result.warnings) console.warn(`WARN: ${w}`);
    for (const e of result.errors) console.error(`ERROR: ${e}`);
  }
  process.exit(result.ok ? 0 : 1);
}
