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
const DEFAULT_EFFORTS = {
  fast: 'low',
  balanced: 'medium',
  strong: 'high',
  strongXHigh: 'xhigh',
};

function maxComplexity(a, b) {
  return (COMPLEXITY_RANK[a] ?? 1) >= (COMPLEXITY_RANK[b] ?? 1) ? a : b;
}

function highestComplexity(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) return 'standard';
  let best = 'trivial';
  for (const t of tasks) {
    best = maxComplexity(best, t?.complexity ?? 'standard');
  }
  return best;
}

export function resolveEffectiveComplexity({ task, feature, config, changedFileCount = 0 }) {
  let effective = task ? (task.complexity ?? 'standard') : highestComplexity(feature?.tasks);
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
  const efforts = config?.efforts ?? DEFAULT_EFFORTS;
  const { complexity, reasons } = resolveEffectiveComplexity({ task, feature, config, changedFileCount });

  let tier;
  if (role === 'planner') {
    tier = 'strong';
    reasons.push('role:planner');
  } else if (role === 'security-reviewer') {
    tier = feature?.risk === 'high' ? 'strongXHigh' : 'strong';
    reasons.push(`role:security-reviewer(${tier})`);
  } else if (role === 'ui-reviewer') {
    tier = 'strong';
    reasons.push('role:ui-reviewer(strong)');
  } else if (role === 'reviewer') {
    tier = feature?.risk === 'high' || complexity === 'complex' ? 'strongXHigh' : 'strong';
    reasons.push(`role:reviewer(${tier})`);
  } else if (role === 'test-author') {
    tier = feature?.risk === 'high' || complexity === 'complex' ? 'strong' : 'balanced';
    reasons.push(`role:test-author(${tier})`);
  } else {
    // Coder role: Track 1 quality-first routing + failure escalation ladder.
    if (complexity === 'complex' || feature?.risk === 'high') {
      if (isStrategyRetry || attempts >= 2) {
        tier = 'strongXHigh';
        reasons.push(isStrategyRetry ? 'escalate:strategy-retry' : 'escalate:attempts>=2');
      } else {
        tier = 'strong';
        reasons.push('coder:complex-or-high-risk');
      }
    } else if (complexity === 'standard' && feature?.hasUiChanges === true) {
      if (isStrategyRetry || attempts >= 2) {
        tier = 'strongXHigh';
        reasons.push(isStrategyRetry ? 'escalate:strategy-retry' : 'escalate:attempts>=2');
      } else {
        tier = 'strong';
        reasons.push('coder:standard-ui');
      }
    } else if (complexity === 'trivial' && !feature?.hasUiChanges) {
      const baseIdx = 0;
      let targetIdx = baseIdx;
      if (isStrategyRetry) {
        targetIdx = 3;
        reasons.push('escalate:strategy-retry');
      } else if (attempts >= 4) {
        targetIdx = 2;
        reasons.push('escalate:attempts>=4');
      } else if (attempts >= 2) {
        targetIdx = 1;
        reasons.push('escalate:attempts>=2');
      }
      tier = TIER_LADDER[targetIdx];
      reasons.push('coder:trivial-non-ui');
    } else if (complexity === 'trivial' && feature?.hasUiChanges === true) {
      if (isStrategyRetry || attempts >= 2) {
        tier = 'strongXHigh';
        reasons.push(isStrategyRetry ? 'escalate:strategy-retry' : 'escalate:attempts>=2');
      } else {
        tier = 'strong';
        reasons.push('coder:trivial-ui');
      }
    } else {
      // standard (non-UI)
      if (isStrategyRetry || attempts >= 3) {
        tier = 'strongXHigh';
        reasons.push(isStrategyRetry ? 'escalate:strategy-retry' : 'escalate:attempts>=3');
      } else if (attempts >= 2) {
        tier = 'strong';
        reasons.push('escalate:attempts>=2');
      } else {
        tier = 'balanced';
        reasons.push('coder:standard-non-ui');
      }
    }
  }

  return {
    role,
    complexity,
    tier,
    model: models[tier] ?? null,
    effort: efforts[tier] ?? 'medium',
    reasons,
  };
}
