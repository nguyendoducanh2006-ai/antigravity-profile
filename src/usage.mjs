import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const USAGE_CACHE_TTL_MS = 30_000;

let usageCache = { ts: 0, raw: null };

function defaultAntigravityDir() {
  return path.join(os.homedir(), '.gemini', 'antigravity');
}

function resolveAgyBinary() {
  if (process.env.AGY_BIN && fs.existsSync(process.env.AGY_BIN)) {
    return process.env.AGY_BIN;
  }
  const candidates = [];
  if (process.platform === 'win32') {
    if (process.env.LOCALAPPDATA) {
      candidates.push(path.join(process.env.LOCALAPPDATA, 'agy', 'bin', 'agy.exe'));
    }
    candidates.push(path.join(os.homedir(), 'AppData', 'Local', 'agy', 'bin', 'agy.exe'));
  } else {
    candidates.push('/usr/local/bin/agy', path.join(os.homedir(), '.local', 'bin', 'agy'));
  }
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return 'agy';
}

export async function fetchRawAgyUsage(options = {}) {
  const now = Date.now();
  if (!options.forceRefresh && usageCache.raw && now - usageCache.ts < USAGE_CACHE_TTL_MS) {
    return usageCache.raw;
  }

  const bin = resolveAgyBinary();
  const { stdout } = await execFileAsync(bin, ['usage', '--json'], {
    timeout: 15_000,
    maxBuffer: 2 * 1024 * 1024,
    windowsHide: true,
  });

  const parsed = JSON.parse(stdout);
  if (parsed?.status && parsed.status !== 'SUCCESS') {
    throw new Error(parsed.error || `agy usage returned status ${parsed.status}`);
  }
  usageCache = { ts: now, raw: parsed };
  return parsed;
}

export function matchModelToGroup(modelName, groupName) {
  const m = String(modelName || '').toLowerCase();
  const g = String(groupName || '').toLowerCase();
  if (!m) return false;
  if (g.includes('gemini')) {
    return m.includes('gemini') || m.includes('orchestrator');
  }
  if (g.includes('claude') || g.includes('gpt') || g.includes('3p')) {
    return /claude|gpt|opus|sonnet|haiku|\bo1\b|\bo3\b|\bo4\b/.test(m);
  }
  return false;
}

export function scanWindowTokens(windows, options = {}) {
  const antigravityDir = options.antigravityDir || defaultAntigravityDir();
  const brainDir = path.join(antigravityDir, 'brain');
  const includeCacheRead = options.includeCacheRead !== false;

  const activeWindows = windows
    .filter((w) => Number.isFinite(w.startMs) && Number.isFinite(w.endMs) && w.endMs > w.startMs)
    .map((w) => ({
      ...w,
      input: 0,
      cacheRead: 0,
      output: 0,
      steps: 0,
      models: new Map(), // modelName -> { input, cacheRead, output, total, steps }
    }));

  const byKey = new Map(activeWindows.map((w) => [w.key, w]));
  if (!activeWindows.length || !fs.existsSync(brainDir)) {
    return new Map();
  }

  const earliestStartMs = Math.min(...activeWindows.map((w) => w.startMs));

  let convDirs = [];
  try {
    convDirs = fs.readdirSync(brainDir, { withFileTypes: true });
  } catch {
    return new Map();
  }

  for (const entry of convDirs) {
    if (!entry.isDirectory()) continue;
    const transcriptPath = path.join(
      brainDir,
      entry.name,
      '.system_generated',
      'logs',
      'transcript.jsonl',
    );
    let stat;
    try {
      stat = fs.statSync(transcriptPath);
    } catch {
      continue;
    }
    // Skip conversations untouched since before the earliest quota window
    if (stat.mtimeMs < earliestStartMs - 60_000) continue;

    let raw;
    try {
      raw = fs.readFileSync(transcriptPath, 'utf8');
    } catch {
      continue;
    }

    const lines = raw.split(/\r?\n/);
    for (const line of lines) {
      if (!line || !line.trim()) continue;
      let obj;
      try {
        obj = JSON.parse(line);
      } catch {
        continue;
      }
      if (!obj.model || !obj.created_at) continue;
      const ts = Date.parse(obj.created_at);
      if (Number.isNaN(ts) || ts < earliestStartMs) continue;

      const input = Number(obj.input_tokens) || 0;
      const cacheRead = Number(obj.cache_read_tokens) || 0;
      const output = Number(obj.output_tokens) || 0;
      const modelName = String(obj.model).trim();

      for (const w of activeWindows) {
        if (ts < w.startMs || ts > w.endMs) continue;
        if (!matchModelToGroup(modelName, w.groupName)) continue;
        w.input += input;
        w.cacheRead += cacheRead;
        w.output += output;
        w.steps += 1;

        let mEntry = w.models.get(modelName);
        if (!mEntry) {
          mEntry = { name: modelName, input: 0, cacheRead: 0, output: 0, total: 0, steps: 0 };
          w.models.set(modelName, mEntry);
        }
        mEntry.input += input;
        mEntry.cacheRead += cacheRead;
        mEntry.output += output;
        mEntry.total += input + output + (includeCacheRead ? cacheRead : 0);
        mEntry.steps += 1;
      }
    }
  }

  const out = new Map();
  for (const [key, w] of byKey.entries()) {
    const total = w.input + w.output + (includeCacheRead ? w.cacheRead : 0);
    const perModel = [...w.models.values()].sort((a, b) => b.total - a.total);
    out.set(key, {
      input: w.input,
      cacheRead: w.cacheRead,
      output: w.output,
      total,
      steps: w.steps,
      perModel,
    });
  }
  return out;
}

export function buildUsagePayload(rawAgyData, options = {}) {
  const includeCacheRead = options.includeCacheRead !== false;
  const nowMs = Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
  const cmdData = rawAgyData?.command?.data || rawAgyData?.data || {};
  const rawGroups = Array.isArray(cmdData.groups) ? cmdData.groups : [];

  const windowsToScan = [];
  for (const g of rawGroups) {
    const buckets = Array.isArray(g.buckets) ? g.buckets : [];
    for (const b of buckets) {
      const resetMs = b.reset_time ? Date.parse(b.reset_time) : NaN;
      const durationMs = b.window === '5h' ? FIVE_HOURS_MS : SEVEN_DAYS_MS;
      const endMs = Number.isFinite(resetMs) ? resetMs : nowMs;
      const startMs = endMs - durationMs;
      windowsToScan.push({
        key: `${g.name}::${b.id || b.window}`,
        groupName: g.name,
        window: b.window,
        startMs,
        endMs,
      });
    }
  }

  const windowStats = scanWindowTokens(windowsToScan, {
    antigravityDir: options.antigravityDir,
    includeCacheRead,
  });

  const groups = rawGroups.map((g) => {
    const buckets = (Array.isArray(g.buckets) ? g.buckets : []).map((b) => {
      const key = `${g.name}::${b.id || b.window}`;
      const remainingFraction = Math.min(1, Math.max(0, Number(b.remaining_fraction ?? 1)));
      const usedFraction = Math.max(0, 1 - remainingFraction);
      const resetTime = b.reset_time || null;
      const resetMs = resetTime ? Date.parse(resetTime) : NaN;
      const durationMs = b.window === '5h' ? FIVE_HOURS_MS : SEVEN_DAYS_MS;
      const windowStart = Number.isFinite(resetMs)
        ? new Date(resetMs - durationMs).toISOString()
        : null;

      const measured = windowStats.get(key) || {
        input: 0,
        cacheRead: 0,
        output: 0,
        total: 0,
        steps: 0,
        perModel: [],
      };

      const canEstimate = usedFraction >= 0.01 && measured.total > 0;
      const estimatedTotalTokens = canEstimate ? Math.round(measured.total / usedFraction) : null;
      const estimatedRemainingTokens =
        estimatedTotalTokens !== null
          ? Math.max(0, Math.round(estimatedTotalTokens * remainingFraction))
          : null;

      return {
        id: b.id || b.window,
        name: b.name || (b.window === '5h' ? 'Five Hour Limit Remaining' : 'Weekly Limit Remaining'),
        description: b.description || '',
        window: b.window || 'weekly',
        remainingFraction,
        usedFraction,
        remainingPercent: Math.round(remainingFraction * 1000) / 10,
        usedPercent: Math.round(usedFraction * 1000) / 10,
        resetTime,
        windowStart,
        tokensUsed: measured,
        estimatedTotalTokens,
        estimatedRemainingTokens,
      };
    });

    // Sort 5h first, weekly second (cleaner for immediate reading)
    buckets.sort((a, b) => {
      if (a.window === b.window) return 0;
      return a.window === '5h' ? -1 : 1;
    });

    const modelsLabel = String(g.description || '').replace(/^Models within this group:\s*/i, '').trim();

    return {
      name: g.name || 'Models',
      description: g.description || '',
      modelsLabel,
      buckets,
    };
  });

  return {
    fetchedAt: new Date(nowMs).toISOString(),
    includeCacheRead,
    source: 'agy usage --json',
    description: cmdData.description || '',
    groups,
    error: null,
  };
}

export async function getLiveUsage(options = {}) {
  try {
    const raw = await fetchRawAgyUsage({ forceRefresh: options.forceRefresh });
    return buildUsagePayload(raw, options);
  } catch (err) {
    return {
      fetchedAt: new Date().toISOString(),
      includeCacheRead: options.includeCacheRead !== false,
      source: 'agy usage --json',
      description: '',
      groups: [],
      error: err?.message || String(err),
    };
  }
}
