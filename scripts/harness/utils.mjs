import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const NEVER_ALLOWED_PATTERNS = [
  '.env',
  '.env.*',
  'harness/features/',
  'harness/queue.json',
  'harness/config.json',
  'harness/PROJECT_GOAL.md',
  'harness/schemas/',
  'harness/prompts/',
  'scripts/harness/',
  '.agents/hooks.json',
  '.githooks/',
  '.github/',
];

const RETRYABLE_FS_CODES = new Set(['EPERM', 'EACCES', 'EBUSY']);
const FS_RETRY_BACKOFFS_MS = [50, 100, 200, 400, 800];

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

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

export function writeJsonAtomic(filePath, data, { backup = false } = {}) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  const content = `${JSON.stringify(data, null, 2)}\n`;
  let fd;
  try {
    fd = fs.openSync(tmpPath, 'w');
    const buf = Buffer.from(content, 'utf8');
    let offset = 0;
    while (offset < buf.length) {
      offset += fs.writeSync(fd, buf, offset, buf.length - offset);
    }
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;

    if (backup && fs.existsSync(filePath)) {
      fs.copyFileSync(filePath, `${filePath}.bak`);
    }

    let lastErr = null;
    for (let attempt = 0; attempt <= FS_RETRY_BACKOFFS_MS.length; attempt += 1) {
      try {
        fs.renameSync(tmpPath, filePath);
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (!RETRYABLE_FS_CODES.has(err?.code) || attempt === FS_RETRY_BACKOFFS_MS.length) {
          throw err;
        }
        sleepSync(FS_RETRY_BACKOFFS_MS[attempt]);
      }
    }
    if (lastErr) throw lastErr;
  } catch (err) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close error during cleanup.
      }
    }
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore unlink error during cleanup.
    }
    throw err;
  }
}

export function readJsonSafe(filePath, { fallbackBak = true, defaultValue = null } = {}) {
  try {
    return readJson(filePath);
  } catch {
    if (fallbackBak) {
      const bakPath = `${filePath}.bak`;
      if (fs.existsSync(bakPath)) {
        try {
          return readJson(bakPath);
        } catch {
          // Fall through to defaultValue.
        }
      }
    }
    return defaultValue;
  }
}

export function repairTrailingJsonl(filePath) {
  if (!fs.existsSync(filePath)) {
    return { repaired: false, linesKept: 0 };
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  // Trim trailing empty lines while tracking if anything non-empty is malformed.
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
    lines.pop();
  }
  let repaired = false;
  while (lines.length > 0) {
    const tail = lines[lines.length - 1];
    try {
      JSON.parse(tail);
      break;
    } catch {
      lines.pop();
      repaired = true;
    }
  }
  if (repaired) {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    const content = lines.length > 0 ? `${lines.join('\n')}\n` : '';
    const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, filePath);
  }
  return { repaired, linesKept: lines.length };
}

export function rmWithRetry(targetPath, options = { recursive: true, force: true }) {
  for (let attempt = 0; attempt <= FS_RETRY_BACKOFFS_MS.length; attempt += 1) {
    try {
      fs.rmSync(targetPath, options);
      return;
    } catch (err) {
      if (!RETRYABLE_FS_CODES.has(err?.code) || attempt === FS_RETRY_BACKOFFS_MS.length) {
        throw err;
      }
      sleepSync(FS_RETRY_BACKOFFS_MS[attempt]);
    }
  }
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

export function gitExec(args, { cwd = process.cwd() } = {}) {
  const res = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
  return {
    ok: res.status === 0,
    status: res.status ?? 1,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? '',
  };
}

export function getRepoRoot(cwd = process.cwd()) {
  const out = git(['rev-parse', '--show-toplevel'], { cwd });
  return out ? out.trim() : null;
}

export function getControlRoot(cwd = process.cwd()) {
  const out = git(['rev-parse', '--git-common-dir'], { cwd });
  if (out && out.trim()) {
    const resolved = path.resolve(cwd, out.trim());
    if (resolved.endsWith('/.git') || resolved.endsWith('\\.git')) {
      return path.dirname(resolved);
    }
  }
  return getRepoRoot(cwd);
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

export function killProcessTreeAsync(pid) {
  if (!pid || !Number.isInteger(pid)) return Promise.resolve();
  return new Promise((resolve) => {
    try {
      if (process.platform === 'win32') {
        const child = spawn('taskkill', ['/PID', String(pid), '/T', '/F'], {
          stdio: 'ignore',
        });
        const timer = setTimeout(() => {
          try {
            child.kill();
          } catch {
            // Ignore.
          }
          resolve();
        }, 10000);
        child.once('close', () => {
          clearTimeout(timer);
          resolve();
        });
        child.once('error', () => {
          clearTimeout(timer);
          resolve();
        });
      } else {
        try {
          process.kill(-pid, 'SIGKILL');
        } catch {
          try {
            process.kill(pid, 'SIGKILL');
          } catch {
            // Process already exited.
          }
        }
        resolve();
      }
    } catch {
      resolve();
    }
  });
}

export function releasePortListener(port) {
  const numPort = Number(port);
  if (!Number.isInteger(numPort) || numPort <= 0) return;
  try {
    if (process.platform === 'win32') {
      const res = spawnSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Get-NetTCPConnection -LocalPort ${numPort} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess`,
        ],
        { encoding: 'utf8', timeout: 10000 },
      );
      if (res.status === 0 && res.stdout) {
        const pids = new Set(
          res.stdout
            .split(/\r?\n/)
            .map((line) => Number.parseInt(line.trim(), 10))
            .filter((n) => Number.isInteger(n) && n > 0),
        );
        for (const pid of pids) {
          killProcessTree(pid);
        }
      }
    }
  } catch {
    // Best-effort cleanup; never throw.
  }
}

export function tokenizeShellCommand(cmd) {
  const str = String(cmd ?? '');
  const tokens = [];
  let current = '';
  let quote = null;
  let inToken = false;

  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < str.length) {
        const next = str[i + 1];
        if (next === '"' || next === '\\') {
          current += next;
          i += 1;
          continue;
        }
      }
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      inToken = true;
    } else if (/\s/.test(ch)) {
      if (inToken) {
        tokens.push(current);
        current = '';
        inToken = false;
      }
    } else {
      current += ch;
      inToken = true;
    }
  }
  if (inToken) {
    tokens.push(current);
  }
  return tokens;
}

export function matchesPattern(filePath, pattern) {
  const f = toPosixPath(filePath);
  const p = toPosixPath(pattern);
  if (p.endsWith('/')) {
    return f.startsWith(p);
  }
  if (p.startsWith('.env.')) {
    return path.posix.basename(f).startsWith('.env.');
  }
  if (p.includes('*')) {
    const escaped = p
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/^\*\*\//, '<<<LEAD_GS>>>')
      .replace(/\/\*\*\//g, '<<<MID_GS>>>')
      .replace(/\*\*/g, '<<<GLOBSTAR>>>')
      .replace(/\*/g, '[^/]*')
      .replace(/<<<LEAD_GS>>>/g, '(?:.*/)?')
      .replace(/<<<MID_GS>>>/g, '(?:/.+)?/')
      .replace(/<<<GLOBSTAR>>>/g, '.*');
    return new RegExp(`^${escaped}$`).test(f);
  }
  return f === p || (path.posix.basename(f) === p && p === '.env');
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
