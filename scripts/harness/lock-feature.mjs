#!/usr/bin/env node
/**
 * Human sign-off & locking CLI for harness feature contracts.
 *
 * Usage:
 *   node scripts/harness/lock-feature.mjs --feature <id>
 *   node scripts/harness/lock-feature.mjs --all
 *   node scripts/harness/lock-feature.mjs --unblock <id>
 *   node scripts/harness/lock-feature.mjs --verify
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  computeContractHash,
  validateFeatureSchema,
  verifyContractLock,
} from './contract-guard.mjs';
import {
  getRepoRoot,
  gitExec,
  isMainModule,
  parseArgs,
  readJson,
  writeJsonAtomic,
} from './utils.mjs';

function detectCycle(featureMap) {
  const visiting = new Set();
  const visited = new Set();

  const visit = (id) => {
    if (visited.has(id)) return false;
    if (visiting.has(id)) return true;
    visiting.add(id);
    const deps = featureMap.get(id)?.dependsOn ?? [];
    for (const dep of deps) {
      if (featureMap.has(dep) && visit(dep)) return true;
    }
    visiting.delete(id);
    visited.add(id);
    return false;
  };

  for (const id of featureMap.keys()) {
    if (visit(id)) return id;
  }
  return null;
}

function loadAllFeatures(featuresDir) {
  if (!fs.existsSync(featuresDir)) return new Map();
  const map = new Map();
  for (const name of fs.readdirSync(featuresDir).sort()) {
    if (!name.endsWith('.json')) continue;
    const f = readJson(path.join(featuresDir, name));
    map.set(f.id ?? name, f);
  }
  return map;
}

function syncQueue(queuePath, featureMap) {
  const existing = fs.existsSync(queuePath)
    ? readJson(queuePath)
    : { schemaVersion: 1, updatedAt: null, features: [] };

  const orderedIds = [];
  for (const item of existing.features ?? []) {
    if (featureMap.has(item.id) && !orderedIds.includes(item.id)) {
      orderedIds.push(item.id);
    }
  }
  for (const id of featureMap.keys()) {
    if (!orderedIds.includes(id)) orderedIds.push(id);
  }

  existing.updatedAt = new Date().toISOString();
  existing.features = orderedIds.map((id) => {
    const f = featureMap.get(id);
    return {
      id: f.id,
      title: f.title,
      risk: f.risk,
      dependsOn: f.dependsOn,
      contractHash: f.contractHash,
      status: f.runtime?.status ?? 'failing',
      tested: Boolean(f.runtime?.tested),
    };
  });
  writeJsonAtomic(queuePath, existing);
}

function lockOne(featurePath, feature) {
  const schemaErrors = validateFeatureSchema(feature);
  if (schemaErrors.length > 0) {
    return { ok: false, errors: schemaErrors };
  }
  if (!feature.contractHash) {
    // Enforce clean initial state before first lock.
    const badChecks = [];
    for (const t of feature.tasks) {
      if (t.status !== 'failing' || t.tested !== false) {
        badChecks.push(`Task ${t.id} must start as status="failing", tested=false`);
      }
      for (const c of t.tests) {
        if (c.status !== 'failing' || c.tested !== false) {
          badChecks.push(`Check ${c.id} must start as status="failing", tested=false`);
        }
      }
    }
    for (const c of feature.featureVerification) {
      if (c.status !== 'failing' || c.tested !== false) {
        badChecks.push(`Verification ${c.id} must start as status="failing", tested=false`);
      }
    }
    if (badChecks.length > 0) return { ok: false, errors: badChecks };
  }
  feature.contractHash = computeContractHash(feature);
  feature.lockedAt = new Date().toISOString();
  writeJsonAtomic(featurePath, feature);
  return { ok: true, hash: feature.contractHash };
}

if (isMainModule(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  const repoRoot = getRepoRoot();
  if (!repoRoot) {
    console.error('lock-feature: not inside a git repository');
    process.exit(2);
  }
  const featuresDir = path.join(repoRoot, 'harness', 'features');
  const queuePath = path.join(repoRoot, 'harness', 'queue.json');
  const featureMap = loadAllFeatures(featuresDir);

  if (flags.verify) {
    let failed = 0;
    for (const [id, f] of featureMap.entries()) {
      const res = verifyContractLock(f);
      if (!res.ok) {
        failed += 1;
        console.error(`FAIL ${id}: ${res.errors.join('; ')}`);
      } else {
        console.log(`OK   ${id} (${f.contractHash.slice(0, 12)})`);
      }
    }
    process.exit(failed > 0 ? 1 : 0);
  }

  if (typeof flags.unblock === 'string') {
    const id = flags.unblock;
    const fPath = path.join(featuresDir, `${id}.json`);
    if (!fs.existsSync(fPath)) {
      console.error(`lock-feature: feature not found: ${id}`);
      process.exit(1);
    }
    const f = readJson(fPath);
    if (f.runtime.status !== 'blocked') {
      console.error(`lock-feature: ${id} is "${f.runtime.status}", not "blocked"`);
      process.exit(1);
    }
    f.runtime.status = 'failing';
    f.runtime.tested = false;
    f.runtime.attempts = 0;
    f.runtime.reviewRounds = 0;
    f.runtime.blockedReason = null;
    f.runtime.lastErrorFingerprint = null;
    f.runtime.updatedAt = new Date().toISOString();
    for (const t of f.tasks) {
      if (t.status === 'blocked') {
        t.status = 'failing';
        t.tested = false;
      }
      for (const c of t.tests) {
        if (c.status === 'blocked') {
          c.status = 'failing';
          c.tested = false;
        }
      }
    }
    for (const c of f.featureVerification) {
      if (c.status === 'blocked') {
        c.status = 'failing';
        c.tested = false;
      }
    }
    writeJsonAtomic(fPath, f);
    featureMap.set(id, f);
    syncQueue(queuePath, featureMap);

    // Clean up stale runtime state & handoff artifacts for the unblocked feature.
    const runtimeRunDir = path.join(repoRoot, 'harness', 'runtime', 'runs', id);
    for (const staleFile of ['tdd-lock.json', 'resume-state.json']) {
      const target = path.join(runtimeRunDir, staleFile);
      if (fs.existsSync(target)) {
        fs.rmSync(target, { force: true });
      }
    }
    const handoffPath = path.join(repoRoot, 'harness', 'runtime', 'handoffs', id, 'handoff.md');
    if (fs.existsSync(handoffPath)) {
      fs.rmSync(handoffPath, { force: true });
    }

    console.log(`Unblocked ${id} -> failing`);
    if (flags['commit-unblock']) {
      const relFeaturePath = `harness/features/${id}.json`;
      const addRes = gitExec(['add', '--', relFeaturePath], { cwd: repoRoot });
      if (!addRes.ok) {
        console.error(`lock-feature: failed to stage ${relFeaturePath}: ${addRes.stderr.trim()}`);
        process.exit(1);
      }
      const commitRes = gitExec(['commit', '-m', `chore(harness): unblock ${id}`], { cwd: repoRoot });
      if (!commitRes.ok) {
        console.error(`lock-feature: failed to commit ${relFeaturePath}: ${commitRes.stderr.trim()}`);
        process.exit(1);
      }
      console.log(`Committed ${relFeaturePath}`);
    } else {
      console.log(`Reminder: commit harness/features/${id}.json (and harness/queue.json if tracked) on main before re-running the orchestrator.`);
    }
    process.exit(0);
  }

  const targets = flags.all
    ? Array.from(featureMap.keys())
    : typeof flags.feature === 'string'
      ? [flags.feature]
      : [];

  if (targets.length === 0) {
    console.error('Usage: node scripts/harness/lock-feature.mjs (--feature <id> | --all | --unblock <id> | --verify)');
    process.exit(2);
  }

  // Validate dependencies and DAG cycles before locking.
  for (const id of targets) {
    const f = featureMap.get(id);
    if (!f) {
      console.error(`lock-feature: missing harness/features/${id}.json`);
      process.exit(1);
    }
    for (const dep of f.dependsOn ?? []) {
      if (!featureMap.has(dep)) {
        console.error(`lock-feature: ${id} dependsOn unknown feature "${dep}"`);
        process.exit(1);
      }
    }
  }
  const cycleNode = detectCycle(featureMap);
  if (cycleNode) {
    console.error(`lock-feature: dependency cycle detected involving "${cycleNode}"`);
    process.exit(1);
  }

  for (const id of targets) {
    const fPath = path.join(featuresDir, `${id}.json`);
    const f = featureMap.get(id);
    const res = lockOne(fPath, f);
    if (!res.ok) {
      console.error(`lock-feature: FAIL ${id}:`);
      for (const e of res.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    featureMap.set(id, f);
    console.log(`Locked ${id} (hash=${res.hash.slice(0, 12)})`);
  }
  syncQueue(queuePath, featureMap);
}
