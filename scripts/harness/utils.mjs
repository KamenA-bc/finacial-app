import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function isMainModule(metaUrl) {
  return Boolean(process.argv[1]) && metaUrl === pathToFileURL(path.resolve(process.argv[1])).href;
}

export function formatLocalDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

export function writeJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function canonicalize(value) {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value && typeof value === 'object') {
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = canonicalize(value[key]);
    }
    return sorted;
  }
  return value;
}

export function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

export function toPosixPath(p) {
  return p.replaceAll('\\', '/').replace(/^\.\//, '');
}

export function truncateLines(text, maxLines = 120) {
  if (!text) return '';
  const lines = text.split(/\r?\n/);
  if (lines.length <= maxLines) return text;
  const omitted = lines.length - maxLines;
  return `... (${omitted} earlier line(s) omitted) ...\n${lines.slice(-maxLines).join('\n')}`;
}

export function truncateHeadChars(text, maxChars = 60000) {
  if (!text || text.length <= maxChars) return text;
  return `${text.slice(0, maxChars)}\n... (truncated ${text.length - maxChars} trailing chars) ...`;
}

export function normalizeErrorFingerprint(errorText) {
  const normalized = String(errorText ?? '')
    .replace(/\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/g, '<TS>')
    .replace(/\b\d+ms\b/g, '<MS>')
    .replace(/\b\d+(?:\.\d+)?s\b/g, '<SEC>')
    .replace(/\b[0-9a-f]{7,40}\b/gi, '<HEX>')
    .replace(/:\d+:\d+/g, ':<L>:<C>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2000);
  return sha256(normalized);
}

export function git(args, { cwd = process.cwd(), diffExit = false } = {}) {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 20 * 1024 * 1024,
    });
  } catch (err) {
    if (diffExit && err && err.status === 1 && typeof err.stdout === 'string') {
      return err.stdout;
    }
    return null;
  }
}

export function getRepoRoot(cwd = process.cwd()) {
  const out = git(['rev-parse', '--show-toplevel'], { cwd });
  return out ? out.trim() : null;
}

export function loadConfig(repoRoot) {
  const configPath = path.join(repoRoot, 'harness', 'config.json');
  return readJson(configPath);
}

export function parseArgs(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    } else if (arg === '-m' && argv[i + 1] !== undefined) {
      flags.m = argv[i + 1];
      i += 1;
    } else {
      positional.push(arg);
    }
  }
  return { flags, positional };
}

export function getFreeDiskGB(targetPath) {
  try {
    const stats = fs.statfsSync(targetPath);
    return (Number(stats.bavail) * Number(stats.bsize)) / (1024 ** 3);
  } catch {
    return null;
  }
}

export function killProcessTree(pid) {
  if (!pid || !Number.isInteger(pid)) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
        stdio: 'ignore',
        timeout: 10000,
      });
    } else {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        process.kill(pid, 'SIGKILL');
      }
    }
  } catch {
    // Process already exited.
  }
}

export function matchesPattern(filePath, pattern) {
  const f = toPosixPath(filePath);
  const p = toPosixPath(pattern);
  if (p.endsWith('/')) {
    return f.startsWith(p);
  }
  if (p.includes('*')) {
    const escaped = p
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*/g, '<<<GLOBSTAR>>>')
      .replace(/\*/g, '[^/]*')
      .replace(/<<<GLOBSTAR>>>/g, '.*');
    return new RegExp(`^${escaped}$`).test(f);
  }
  if (p.startsWith('.env.')) {
    return path.posix.basename(f).startsWith('.env.');
  }
  return f === p || path.posix.basename(f) === p && p === '.env';
}

export function detectHighRiskHits(diffText, changedFiles, config) {
  const hits = new Set();
  const highRiskPaths = config.highRiskPaths ?? [];
  const highRiskPatterns = config.highRiskPatterns ?? [];

  for (const file of changedFiles) {
    if (highRiskPaths.some((p) => matchesPattern(file, p))) {
      hits.add(`path:${toPosixPath(file)}`);
    }
  }

  for (const line of String(diffText ?? '').split(/\r?\n/)) {
    if (!line.startsWith('+') || line.startsWith('+++')) continue;
    const content = line.slice(1);
    for (const pattern of highRiskPatterns) {
      if (content.includes(pattern)) {
        hits.add(`pattern:${pattern}`);
      }
    }
  }

  return Array.from(hits).sort();
}
