#!/usr/bin/env node
/**
 * Validates feature JSON contracts, computes/checks canonical SHA-256 contractHash,
 * validates allowed status transitions, and validates Reviewer JSON verdicts.
 */
import path from 'node:path';
import {
  canonicalize,
  getRepoRoot,
  isMainModule,
  parseArgs,
  readJson,
  sha256,
} from './utils.mjs';

const VALID_RISKS = new Set(['low', 'medium', 'high']);
const VALID_COMPLEXITIES = new Set(['trivial', 'standard', 'complex']);
const VALID_STATUSES = new Set(['failing', 'passing', 'blocked']);
const VALID_CHECK_TYPES = new Set([
  'unit',
  'integration',
  'lint',
  'tsc',
  'rls',
  'validate',
  'build',
  'e2e-mocked',
  'e2e-live-db',
  'visual-playwright',
]);
const VALID_VERDICTS = new Set(['APPROVE', 'REQUEST_CHANGES', 'BLOCK']);
const VALID_SEVERITIES = new Set(['blocker', 'nit']);

const FEATURE_ID_RE = /^[a-z0-9][a-z0-9-]{1,60}$/;
const TASK_ID_RE = /^T[0-9]+$/;

export function extractContractPayload(feature) {
  return {
    schemaVersion: feature.schemaVersion,
    id: feature.id,
    title: feature.title,
    risk: feature.risk,
    hasUiChanges: feature.hasUiChanges,
    useTddTestAuthor: feature.useTddTestAuthor,
    dependsOn: feature.dependsOn,
    goal: feature.goal,
    requiredOutputs: feature.requiredOutputs,
    allowedPaths: feature.allowedPaths,
    requiresBuild: feature.requiresBuild,
    requiresGraphUpdate: feature.requiresGraphUpdate,
    tasks: (feature.tasks ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      complexity: t.complexity,
      description: t.description,
      requiredFeatures: t.requiredFeatures,
      expectedOutput: t.expectedOutput,
      filesLikelyTouched: t.filesLikelyTouched,
      tests: (t.tests ?? []).map((c) => ({
        id: c.id,
        type: c.type,
        command: c.command,
        expected: c.expected,
      })),
    })),
    featureVerification: (feature.featureVerification ?? []).map((c) => ({
      id: c.id,
      type: c.type,
      command: c.command,
      expected: c.expected,
    })),
  };
}

export function computeContractHash(feature) {
  const canonical = canonicalize(extractContractPayload(feature));
  return sha256(JSON.stringify(canonical));
}

function validateCheck(check, label, errors) {
  if (!check || typeof check !== 'object') {
    errors.push(`${label}: must be an object`);
    return;
  }
  if (typeof check.id !== 'string' || check.id.length < 2) {
    errors.push(`${label}.id: must be a string (len >= 2)`);
  }
  if (!VALID_CHECK_TYPES.has(check.type)) {
    errors.push(`${label}.type: invalid type "${check.type}"`);
  }
  if (typeof check.command !== 'string' || check.command.length < 2) {
    errors.push(`${label}.command: must be a string (len >= 2)`);
  }
  if (typeof check.expected !== 'string' || check.expected.length < 3) {
    errors.push(`${label}.expected: must be a string (len >= 3)`);
  }
  if (typeof check.tested !== 'boolean') {
    errors.push(`${label}.tested: must be a boolean`);
  }
  if (!VALID_STATUSES.has(check.status)) {
    errors.push(`${label}.status: invalid status "${check.status}"`);
  }
}

export function validateFeatureSchema(feature) {
  const errors = [];
  if (!feature || typeof feature !== 'object') {
    return ['Feature must be a JSON object'];
  }
  if (feature.schemaVersion !== 1) errors.push('schemaVersion must be 1');
  if (typeof feature.id !== 'string' || !FEATURE_ID_RE.test(feature.id)) {
    errors.push(`id must match ${FEATURE_ID_RE}`);
  }
  if (typeof feature.title !== 'string' || feature.title.length < 3) {
    errors.push('title must be a string (len >= 3)');
  }
  if (!VALID_RISKS.has(feature.risk)) errors.push(`invalid risk "${feature.risk}"`);
  for (const boolField of ['hasUiChanges', 'useTddTestAuthor', 'requiresBuild', 'requiresGraphUpdate']) {
    if (typeof feature[boolField] !== 'boolean') errors.push(`${boolField} must be boolean`);
  }
  if (!Array.isArray(feature.dependsOn) || !feature.dependsOn.every((d) => typeof d === 'string')) {
    errors.push('dependsOn must be string[]');
  }
  if (typeof feature.goal !== 'string' || feature.goal.length < 10) {
    errors.push('goal must be a string (len >= 10)');
  }
  for (const arrField of ['requiredOutputs', 'allowedPaths']) {
    if (!Array.isArray(feature[arrField]) || feature[arrField].length === 0 || !feature[arrField].every((x) => typeof x === 'string' && x.length > 0)) {
      errors.push(`${arrField} must be a non-empty string[]`);
    }
  }
  if (!Array.isArray(feature.tasks) || feature.tasks.length === 0) {
    errors.push('tasks must be a non-empty array');
  } else {
    const seenTaskIds = new Set();
    feature.tasks.forEach((t, idx) => {
      const label = `tasks[${idx}]`;
      if (!t || typeof t !== 'object') {
        errors.push(`${label}: must be an object`);
        return;
      }
      if (typeof t.id !== 'string' || !TASK_ID_RE.test(t.id)) {
        errors.push(`${label}.id: must match ${TASK_ID_RE}`);
      } else if (seenTaskIds.has(t.id)) {
        errors.push(`${label}.id: duplicate task id "${t.id}"`);
      } else {
        seenTaskIds.add(t.id);
      }
      if (typeof t.title !== 'string' || t.title.length < 3) errors.push(`${label}.title: len >= 3`);
      if (!VALID_COMPLEXITIES.has(t.complexity)) errors.push(`${label}.complexity: invalid "${t.complexity}"`);
      if (typeof t.description !== 'string' || t.description.length < 5) errors.push(`${label}.description: len >= 5`);
      if (!Array.isArray(t.requiredFeatures) || t.requiredFeatures.length === 0) {
        errors.push(`${label}.requiredFeatures: non-empty string[]`);
      }
      if (typeof t.expectedOutput !== 'string' || t.expectedOutput.length < 5) {
        errors.push(`${label}.expectedOutput: len >= 5`);
      }
      if (!Array.isArray(t.filesLikelyTouched)) errors.push(`${label}.filesLikelyTouched: must be array`);
      if (!Array.isArray(t.tests) || t.tests.length === 0) {
        errors.push(`${label}.tests: must be non-empty array`);
      } else {
        t.tests.forEach((c, ci) => validateCheck(c, `${label}.tests[${ci}]`, errors));
      }
      if (typeof t.tested !== 'boolean') errors.push(`${label}.tested: must be boolean`);
      if (!VALID_STATUSES.has(t.status)) errors.push(`${label}.status: invalid "${t.status}"`);
    });
  }
  if (!Array.isArray(feature.featureVerification) || feature.featureVerification.length === 0) {
    errors.push('featureVerification must be a non-empty array');
  } else {
    feature.featureVerification.forEach((c, ci) => validateCheck(c, `featureVerification[${ci}]`, errors));
  }
  if (
    feature.lockedAt !== null &&
    feature.lockedAt !== undefined &&
    (typeof feature.lockedAt !== 'string' || Number.isNaN(Date.parse(feature.lockedAt)))
  ) {
    errors.push('lockedAt must be null or a valid ISO timestamp string');
  }
  if (!feature.runtime || typeof feature.runtime !== 'object') {
    errors.push('runtime must be an object');
  } else {
    if (!VALID_STATUSES.has(feature.runtime.status)) {
      errors.push(`runtime.status: invalid "${feature.runtime.status}"`);
    }
    if (typeof feature.runtime.tested !== 'boolean') {
      errors.push('runtime.tested: must be boolean');
    }
    if (!Number.isInteger(feature.runtime.attempts) || feature.runtime.attempts < 0) {
      errors.push('runtime.attempts: must be integer >= 0');
    }
    if (!Number.isInteger(feature.runtime.reviewRounds) || feature.runtime.reviewRounds < 0) {
      errors.push('runtime.reviewRounds: must be integer >= 0');
    }
  }
  return errors;
}

export function validateQueueSchema(queue) {
  const errors = [];
  if (!queue || typeof queue !== 'object') {
    return ['Queue must be a JSON object'];
  }
  if (queue.schemaVersion !== 1) {
    errors.push('schemaVersion must be 1');
  }
  if (!Array.isArray(queue.features)) {
    errors.push('features must be an array');
  } else {
    const seenIds = new Set();
    queue.features.forEach((item, idx) => {
      const label = `features[${idx}]`;
      if (!item || typeof item !== 'object') {
        errors.push(`${label}: must be an object`);
        return;
      }
      if (typeof item.id !== 'string' || item.id.trim().length === 0) {
        errors.push(`${label}.id: must be a non-empty string`);
      } else if (seenIds.has(item.id)) {
        errors.push(`${label}.id: duplicate feature id "${item.id}"`);
      } else {
        seenIds.add(item.id);
      }
    });
  }
  return errors;
}

export function verifyContractLock(feature) {
  const schemaErrors = validateFeatureSchema(feature);
  if (schemaErrors.length > 0) {
    return { ok: false, errors: schemaErrors };
  }
  if (!feature.contractHash) {
    return { ok: false, errors: ['Feature is missing contractHash'] };
  }
  const actual = computeContractHash(feature);
  if (actual !== feature.contractHash) {
    return {
      ok: false,
      errors: [`contractHash mismatch: expected ${feature.contractHash}, got ${actual}`],
    };
  }
  return { ok: true, errors: [] };
}

export function isValidStatusTransition(fromStatus, toStatus, { allowHumanUnblock = false } = {}) {
  if (fromStatus === toStatus) return true;
  if (fromStatus === 'failing' && (toStatus === 'passing' || toStatus === 'blocked')) return true;
  if (fromStatus === 'blocked' && toStatus === 'failing' && allowHumanUnblock) return true;
  return false;
}

export function validateReviewVerdict(verdictObj) {
  const errors = [];
  if (!verdictObj || typeof verdictObj !== 'object') {
    return ['Verdict must be a JSON object'];
  }
  if (!VALID_VERDICTS.has(verdictObj.verdict)) {
    errors.push(`verdict must be APPROVE | REQUEST_CHANGES | BLOCK, got "${verdictObj.verdict}"`);
  }
  if (typeof verdictObj.summary !== 'string' || verdictObj.summary.length < 5) {
    errors.push('summary must be a string (len >= 5)');
  }
  if (!Array.isArray(verdictObj.taskCompliance)) {
    errors.push('taskCompliance must be an array');
  } else {
    verdictObj.taskCompliance.forEach((tc, i) => {
      if (!tc || typeof tc.taskId !== 'string' || typeof tc.met !== 'boolean' || typeof tc.evidence !== 'string') {
        errors.push(`taskCompliance[${i}] requires { taskId: string, met: boolean, evidence: string }`);
      }
    });
  }
  if (!verdictObj.scopeDrift || typeof verdictObj.scopeDrift.hasDrift !== 'boolean' || !Array.isArray(verdictObj.scopeDrift.unrequestedChanges)) {
    errors.push('scopeDrift requires { hasDrift: boolean, unrequestedChanges: array }');
  } else {
    verdictObj.scopeDrift.unrequestedChanges.forEach((u, i) => {
      if (!u || typeof u.file !== 'string' || typeof u.summary !== 'string' || !VALID_SEVERITIES.has(u.severity)) {
        errors.push(`scopeDrift.unrequestedChanges[${i}] invalid`);
      }
    });
  }
  if (!Array.isArray(verdictObj.qualityFindings)) {
    errors.push('qualityFindings must be an array');
  } else {
    verdictObj.qualityFindings.forEach((f, i) => {
      if (!f || !VALID_SEVERITIES.has(f.severity) || typeof f.rule !== 'string' || typeof f.file !== 'string' || typeof f.message !== 'string' || typeof f.fixHint !== 'string') {
        errors.push(`qualityFindings[${i}] invalid`);
      }
    });
  }
  if (!verdictObj.testQuality || typeof verdictObj.testQuality.adequate !== 'boolean' || !Array.isArray(verdictObj.testQuality.gaps)) {
    errors.push('testQuality requires { adequate: boolean, gaps: string[] }');
  }
  if (!Array.isArray(verdictObj.mustFix) || !verdictObj.mustFix.every((m) => typeof m === 'string')) {
    errors.push('mustFix must be string[]');
  }
  return errors;
}

if (isMainModule(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  const repoRoot = getRepoRoot();
  if (!repoRoot) {
    console.error('contract-guard: not inside a git repository');
    process.exit(2);
  }
  if (!flags.feature) {
    console.error('Usage: node scripts/harness/contract-guard.mjs --feature <id>');
    process.exit(2);
  }
  const featurePath = path.join(repoRoot, 'harness', 'features', `${flags.feature}.json`);
  let feature;
  try {
    feature = readJson(featurePath);
  } catch (err) {
    console.error(`contract-guard: failed reading ${featurePath}: ${err.message}`);
    process.exit(2);
  }
  const res = verifyContractLock(feature);
  if (!res.ok) {
    console.error(`contract-guard: FAIL for ${flags.feature}`);
    for (const e of res.errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(`contract-guard: OK (${flags.feature}, hash=${feature.contractHash.slice(0, 12)})`);
}
