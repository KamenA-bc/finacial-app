#!/usr/bin/env node
/**
 * Diff-scoped anti-cheat & secret guard (adapted from constraint-driven-development).
 * Exit codes: 0 clean, 1 violation(s), 2 guard could not run (never treat 2 as 0).
 */
import { getRepoRoot, git, isMainModule, parseArgs, toPosixPath } from './utils.mjs';

const SUPPRESSIONS_RE = /@ts-ignore|@ts-nocheck|eslint-disable|biome-ignore|# *noqa|# *type: *ignore|istanbul ignore|nosemgrep|gitleaks:allow|Stryker disable/;
const STUBS_RE = /throw new (?:Error|NotImplemented)\([^)]*not implemented|catch\s*\(\w*\)\s*\{\s*\}|catch\s*\{\s*\}|\bTODO\b|\bFIXME\b/i;
const SKIPS_RE = /\.(?:skip|todo|only)\s*\(|\bxit\s*\(|\bxdescribe\s*\(/;
const ASSERTION_RE = /\b(?:expect|assert)\s*[.(]/;
const MULTILINE_EMPTY_CATCH_RE = /catch\s*(?:\([^)]*\))?\s*\{\s*\}/;
const MULTILINE_SWALLOWED_PROMISE_RE = /\.then\s*\(\s*null\s*,\s*(?:\([^)]*\)\s*=>\s*\{\s*\}|function\s*\([^)]*\)\s*\{\s*\})?\s*\)/;
const VACUOUS_ASSERTION_PATTERNS = [
  {
    rule: 'vacuous-assertion',
    re: /expect\(\s*(true|false|\d+|'[^']*'|"[^"]*")\s*\)\.to(?:Be|Equal|StrictEqual)\(\s*\1\s*\)/,
  },
  {
    rule: 'vacuous-assertion',
    re: /expect\(\s*\(\)\s*=>\s*\{\s*\}\s*\)\.not\.toThrow/,
  },
  {
    rule: 'vacuous-assertion',
    re: /expect\(\s*true\s*\)\.toBeTruthy\(\)/,
  },
];
const REPO_SRC_BANS = [
  { rule: 'dark-mode-banned', re: /(?:^|[\s"'`])dark:[a-z0-9-]/ },
  { rule: 'lucide-banned', re: /from\s+['"]lucide-react['"]/ },
  { rule: 'unsafe-date-slice', re: /\.toISOString\(\)\.slice\s*\(/ },
  { rule: 'swallowed-promise', re: /\.then\s*\(\s*null\s*,/ },
];
const SECRET_PATTERNS = [
  { rule: 'secret-private-key', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { rule: 'secret-github-token', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/ },
  { rule: 'secret-aws-key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { rule: 'secret-openai-like', re: /\bsk-[A-Za-z0-9_-]{24,}\b/ },
  { rule: 'secret-jwt-assigned', re: /(?:SERVICE_ROLE_KEY|CRON_SECRET|API_KEY|SECRET)\s*[:=]\s*['"]?eyJ[A-Za-z0-9_-]{20,}/ },
];

const isTestFile = (f) => /\.(?:test|spec)\.(?:ts|tsx|js|jsx|mjs)$/.test(f);
const isHarnessSelf = (f) => f.startsWith('scripts/harness/') || f.startsWith('harness/prompts/') || f.startsWith('harness/README.md');

export function parseUnifiedDiff(diffText) {
  const added = [];
  const removed = [];
  const deleted = [];
  const pathOf = (s) => toPosixPath(s.replace(/^[ab]\//, '').trim());
  let file = '';
  let oldFile = '';
  let inHeader = false;

  for (const line of String(diffText ?? '').split(/\r?\n/)) {
    if (line.startsWith('diff ')) {
      inHeader = true;
    } else if (line.startsWith('@@')) {
      inHeader = false;
    } else if (inHeader) {
      if (line.startsWith('--- ')) {
        oldFile = pathOf(line.slice(4));
      } else if (line.startsWith('+++ ')) {
        const newFile = pathOf(line.slice(4));
        file = newFile === '/dev/null' ? oldFile : newFile;
        if (newFile === '/dev/null') deleted.push(file);
      }
    } else if (line.startsWith('+')) {
      added.push({ file, text: line.slice(1) });
    } else if (line.startsWith('-')) {
      removed.push({ file, text: line.slice(1) });
    }
  }
  return { added, removed, deleted };
}

export function detectModifiedExistingTests(diffText) {
  const pathOf = (s) => toPosixPath(s.replace(/^[ab]\//, '').trim());
  const modified = new Set();
  let oldFile = '';
  let inHeader = false;

  for (const line of String(diffText ?? '').split(/\r?\n/)) {
    if (line.startsWith('diff ')) {
      inHeader = true;
      oldFile = '';
    } else if (line.startsWith('@@')) {
      inHeader = false;
    } else if (inHeader) {
      if (line.startsWith('--- ')) {
        oldFile = pathOf(line.slice(4));
      } else if (line.startsWith('+++ ')) {
        const newFile = pathOf(line.slice(4));
        if (oldFile !== '/dev/null' && newFile !== '/dev/null' && isTestFile(newFile)) {
          modified.add(newFile);
        }
      }
    }
  }
  return Array.from(modified).sort();
}

export function scanDiffForViolations(diffText) {
  const { added, removed, deleted } = parseUnifiedDiff(diffText);
  const findings = [];
  const flag = (rule, file, snippet, redact = false) => {
    findings.push({
      rule,
      file,
      text: redact ? '[REDACTED]' : snippet.trim().slice(0, 120),
    });
  };

  const addedByFile = new Map();
  const singleLineFound = new Set();

  for (const { file, text } of added) {
    // Always scan for secrets even in harness files (redacted output only).
    for (const { rule, re } of SECRET_PATTERNS) {
      if (re.test(text)) flag(rule, file, '', true);
    }

    // Do not flag regex definitions/docs in the harness itself.
    if (isHarnessSelf(file)) continue;

    if (!addedByFile.has(file)) addedByFile.set(file, []);
    addedByFile.get(file).push(text);

    if (SUPPRESSIONS_RE.test(text)) flag('silenced-checker', file, text);
    if (STUBS_RE.test(text)) {
      flag('unfinished-work', file, text);
      singleLineFound.add(`unfinished-work:${file}`);
    }
    if (isTestFile(file)) {
      if (SKIPS_RE.test(text)) flag('test-made-easier', file, text);
      for (const { rule, re } of VACUOUS_ASSERTION_PATTERNS) {
        if (re.test(text)) flag(rule, file, text);
      }
    }

    if (file.startsWith('src/') && !isTestFile(file)) {
      for (const { rule, re } of REPO_SRC_BANS) {
        if (re.test(text)) {
          flag(rule, file, text);
          singleLineFound.add(`${rule}:${file}`);
        }
      }
    }
  }

  // Multi-line empty catch and swallowed promise scanning across reconstructed per-file added hunks.
  for (const [file, lines] of addedByFile.entries()) {
    const joined = lines.join('\n');
    if (!singleLineFound.has(`unfinished-work:${file}`) && MULTILINE_EMPTY_CATCH_RE.test(joined)) {
      const m = joined.match(MULTILINE_EMPTY_CATCH_RE);
      flag('unfinished-work', file, m ? m[0].replace(/\s+/g, ' ') : 'empty catch block');
    }
    if (
      file.startsWith('src/') &&
      !isTestFile(file) &&
      !singleLineFound.has(`swallowed-promise:${file}`) &&
      MULTILINE_SWALLOWED_PROMISE_RE.test(joined)
    ) {
      const m = joined.match(MULTILINE_SWALLOWED_PROMISE_RE);
      flag('swallowed-promise', file, m ? m[0].replace(/\s+/g, ' ') : '.then(null, ...)');
    }
  }

  for (const f of deleted) {
    if (isTestFile(f) && !isHarnessSelf(f)) flag('test-deleted', f, 'test file deleted');
  }

  // Per-test-file net assertion delta (removedAssertions > addedAssertions).
  const deletedSet = new Set(deleted);
  const removedAssertionsByFile = new Map();
  const addedAssertionsByFile = new Map();

  for (const { file, text } of removed) {
    if (isTestFile(file) && !deletedSet.has(file) && !isHarnessSelf(file) && ASSERTION_RE.test(text)) {
      removedAssertionsByFile.set(file, (removedAssertionsByFile.get(file) ?? 0) + 1);
    }
  }
  for (const { file, text } of added) {
    if (isTestFile(file) && !deletedSet.has(file) && !isHarnessSelf(file) && ASSERTION_RE.test(text)) {
      addedAssertionsByFile.set(file, (addedAssertionsByFile.get(file) ?? 0) + 1);
    }
  }
  for (const [file, removedCount] of removedAssertionsByFile.entries()) {
    const addedCount = addedAssertionsByFile.get(file) ?? 0;
    if (removedCount > addedCount) {
      flag('assertion-count-dropped', file, `removed ${removedCount}, added ${addedCount} (net ${addedCount - removedCount})`);
    }
  }

  return findings;
}

export function collectFullDiff(repoRoot, baseRef = 'main') {
  const mergeBase = git(['merge-base', baseRef, 'HEAD'], { cwd: repoRoot })?.trim();
  if (!mergeBase) {
    return { ok: false, error: `No merge base found against "${baseRef}"`, diff: '' };
  }
  const tracked = git(['diff', '--unified=0', mergeBase, '--'], { cwd: repoRoot });
  if (tracked === null) {
    return { ok: false, error: `Could not diff against ${mergeBase}`, diff: '' };
  }
  const untrackedOut = git(['ls-files', '--others', '--exclude-standard'], { cwd: repoRoot });
  if (untrackedOut === null) {
    return { ok: false, error: 'Could not list untracked files', diff: '' };
  }
  const untrackedParts = [];
  for (const raw of untrackedOut.split(/\r?\n/)) {
    const f = raw.trim();
    if (!f) continue;
    const nullDev = process.platform === 'win32' ? 'NUL' : '/dev/null';
    const d = git(['diff', '--no-index', '--unified=0', '--', nullDev, f], { cwd: repoRoot, diffExit: true });
    if (d === null) {
      return { ok: false, error: `Could not diff untracked file ${f}`, diff: '' };
    }
    // Normalize Windows NUL header if present.
    untrackedParts.push(d.replace(/^--- .*$/m, '--- /dev/null'));
  }
  return { ok: true, error: null, diff: `${tracked}\n${untrackedParts.join('\n')}` };
}

if (isMainModule(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  const repoRoot = getRepoRoot();
  if (!repoRoot) {
    console.error('floor-guard: not inside a git work tree');
    process.exit(2);
  }
  const baseRef = typeof flags.base === 'string' ? flags.base : 'main';
  const collected = collectFullDiff(repoRoot, baseRef);
  if (!collected.ok) {
    console.error(`floor-guard: ${collected.error}`);
    process.exit(2);
  }
  const findings = scanDiffForViolations(collected.diff);
  if (findings.length === 0) {
    console.log('floor-guard: clean');
    process.exit(0);
  }
  console.error(`floor-guard: ${findings.length} violation(s):`);
  for (const f of findings) {
    console.error(`  [${f.rule}] ${f.file}: ${f.text}`);
  }
  process.exit(1);
}
