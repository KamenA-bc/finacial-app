#!/usr/bin/env node
/**
 * Deterministic difficulty/risk-based model router with mechanical safety floor
 * and automatic failure escalation.
 */
import { matchesPattern } from './utils.mjs';

const COMPLEXITY_RANK = {
  trivial: 0,
  standard: 1,
  complex: 2,
};

const TIER_LADDER = ['fast', 'balanced', 'strong', 'strongXHigh'];

function maxComplexity(a, b) {
  return (COMPLEXITY_RANK[a] ?? 1) >= (COMPLEXITY_RANK[b] ?? 1) ? a : b;
}

export function resolveEffectiveComplexity({ task, feature, config, changedFileCount = 0 }) {
  let effective = task?.complexity ?? 'standard';
  const reasons = [`declared:${effective}`];

  if (feature?.risk === 'high') {
    effective = maxComplexity(effective, 'complex');
    reasons.push('floor:feature-risk-high');
  }

  const pathsToCheck = [
    ...(feature?.allowedPaths ?? []),
    ...(task?.filesLikelyTouched ?? []),
  ];
  const highRiskPaths = config?.highRiskPaths ?? [];
  if (pathsToCheck.some((p) => highRiskPaths.some((hr) => matchesPattern(p, hr) || p.includes(hr)))) {
    effective = maxComplexity(effective, 'complex');
    reasons.push('floor:high-risk-path');
  }

  if (effective === 'trivial' && changedFileCount > 4) {
    effective = 'standard';
    reasons.push('floor:changed-gt-4-files');
  }

  return { complexity: effective, reasons };
}

export function selectModel({
  role,
  task = null,
  feature,
  config,
  attempts = 0,
  isStrategyRetry = false,
  changedFileCount = 0,
}) {
  const models = config?.models ?? {};
  const { complexity, reasons } = resolveEffectiveComplexity({ task, feature, config, changedFileCount });

  let tier;
  if (role === 'planner') {
    tier = 'strong';
    reasons.push('role:planner');
  } else if (role === 'security-reviewer') {
    tier = 'strong';
    reasons.push('role:security-reviewer');
  } else if (role === 'ui-reviewer') {
    tier = 'balanced';
    reasons.push('role:ui-reviewer');
  } else if (role === 'reviewer') {
    tier = feature?.risk === 'high' || complexity === 'complex' ? 'strong' : 'balanced';
    reasons.push(`role:reviewer(${tier})`);
  } else if (role === 'test-author') {
    tier = feature?.risk === 'high' ? 'strong' : 'balanced';
    reasons.push(`role:test-author(${tier})`);
  } else {
    // Coder role: route by effective complexity + escalation ladder.
    const baseIdx = complexity === 'trivial' ? 0 : complexity === 'standard' ? 1 : 2;
    let targetIdx = baseIdx;
    if (isStrategyRetry) {
      targetIdx = Math.min(TIER_LADDER.length - 1, Math.max(baseIdx + 1, 3));
      reasons.push('escalate:strategy-retry');
    } else if (attempts >= 4) {
      targetIdx = Math.min(TIER_LADDER.length - 1, baseIdx + 2);
      reasons.push('escalate:attempts>=4');
    } else if (attempts >= 2) {
      targetIdx = Math.min(TIER_LADDER.length - 1, baseIdx + 1);
      reasons.push('escalate:attempts>=2');
    }
    tier = TIER_LADDER[targetIdx];
  }

  return {
    role,
    complexity,
    tier,
    model: models[tier] ?? null,
    reasons,
  };
}
