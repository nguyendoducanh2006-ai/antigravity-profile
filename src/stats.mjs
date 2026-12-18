import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const MAX_STEP_GAP_MS = 15 * 60 * 1000;
const MAX_LOGO_BYTES = 128 * 1024;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_PROFILE = {
  displayName: 'Antigravity User',
  handle: '@developer',
  avatarDataUrl: '',
  theme: 'dark',
  peakMode: 'day',
  includeCacheRead: true,
};

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

const FAST_MODEL_RE = /(?:^|[-_\s])(flash|lite|mini|fast)(?:$|[-_\s])/i;
const REASONING_RE = /(xhigh|high|medium|low)$/i;
const PLUGIN_SKILL_RE = /plugins[\\/]+([^\\/]+)[\\/]+skills[\\/]+([^\\/]+)[\\/]+SKILL\.md/gi;
const ANY_SKILL_RE = /skills[\\/]+([^\\/]+)[\\/]+SKILL\.md/gi;

function defaultAntigravityDir() {
  return path.join(os.homedir(), '.gemini', 'antigravity');
}

function defaultPluginsDir() {
  return path.join(os.homedir(), '.gemini', 'config', 'plugins');
}

function getLocalDateKey(isoString, timeZone) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return null;
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function dateKeyToEpochDay(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / ONE_DAY_MS);
}

function computeStreaks(activeDateKeys, todayKey) {
  if (!activeDateKeys.length) {
    return { longestStreak: 0, currentStreak: 0 };
  }
  const days = [...new Set(activeDateKeys)].sort().map(dateKeyToEpochDay);
  let longest = 1;
  let run = 1;
  for (let i = 1; i < days.length; i += 1) {
    if (days[i] === days[i - 1] + 1) {
      run += 1;
      if (run > longest) longest = run;
    } else if (days[i] > days[i - 1] + 1) {
      run = 1;
    }
  }
  const todayDay = dateKeyToEpochDay(todayKey);
  const lastDay = days[days.length - 1];
  let current = 0;
  if (lastDay === todayDay || lastDay === todayDay - 1) {
    current = 1;
    for (let i = days.length - 2; i >= 0; i -= 1) {
      if (days[i] === days[i + 1] - 1) {
        current += 1;
      } else {
        break;
      }
    }
  }
  return { longestStreak: longest, currentStreak: current };
}

function cleanArgString(value) {
  if (typeof value !== 'string') return '';
  let s = value.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    try {
      const parsed = JSON.parse(s);
      if (typeof parsed === 'string') s = parsed;
    } catch {
      s = s.slice(1, -1);
    }
  }
  return s.replace(/\\\\/g, '\\');
}

function extractReasoningTier(model) {
  if (!model || typeof model !== 'string') return null;
  const normalized = model.trim().toLowerCase();
  const match = normalized.match(REASONING_RE);
  if (!match) return null;
  const tier = match[1];
  if (tier === 'xhigh') return 'XHigh';
  if (tier === 'high') return 'High';
  if (tier === 'medium') return 'Medium';
  if (tier === 'low') return 'Low';
  return null;
}

function parseTranscriptFile(filePath, timeZone) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);

  const days = new Map(); // dateKey -> { input, cacheRead, output, steps }
  const modelCounts = new Map();
  const reasoningCounts = new Map();
  const skillCounts = new Map();
  const pluginCounts = new Map();

  let convInput = 0;
  let convCacheRead = 0;
  let convOutput = 0;
  let convSteps = 0;
  let fastRuns = 0;
  let modelRuns = 0;
  let earliestDate = null;
  let latestDate = null;

  // Turn duration tracking
  let currentTurnStart = null;
  let lastStepTime = null;
  let currentTurnActiveMs = 0;
  let longestTaskMs = 0;
  let longestTaskDate = null;

  const commitTurn = () => {
    if (currentTurnActiveMs > longestTaskMs) {
      longestTaskMs = currentTurnActiveMs;
      longestTaskDate = currentTurnStart ? getLocalDateKey(currentTurnStart, timeZone) : null;
    }
    currentTurnStart = null;
    lastStepTime = null;
    currentTurnActiveMs = 0;
  };

  for (const line of lines) {
    if (!line || !line.trim()) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }

    const input = Number(obj.input_tokens) || 0;
    const cacheRead = Number(obj.cache_read_tokens) || 0;
    const output = Number(obj.output_tokens) || 0;
    const stepTokens = input + cacheRead + output;

    const createdAt = typeof obj.created_at === 'string' ? obj.created_at : null;
    const ts = createdAt ? Date.parse(createdAt) : NaN;
    const dateKey = createdAt ? getLocalDateKey(createdAt, timeZone) : null;

    if (dateKey) {
      if (!earliestDate || dateKey < earliestDate) earliestDate = dateKey;
      if (!latestDate || dateKey > latestDate) latestDate = dateKey;
    }

    if (obj.type === 'USER_INPUT') {
      commitTurn();
      if (!Number.isNaN(ts)) {
        currentTurnStart = ts;
        lastStepTime = ts;
      }
    } else if (!Number.isNaN(ts) && currentTurnStart !== null) {
      if (lastStepTime !== null) {
        const gap = ts - lastStepTime;
        if (gap > 0 && gap <= MAX_STEP_GAP_MS) {
          currentTurnActiveMs += gap;
        }
      }
      lastStepTime = ts;
    }

    if (stepTokens > 0 || obj.type === 'PLANNER_RESPONSE') {
      convInput += input;
      convCacheRead += cacheRead;
      convOutput += output;
      convSteps += 1;

      if (dateKey) {
        let bucket = days.get(dateKey);
        if (!bucket) {
          bucket = { input: 0, cacheRead: 0, output: 0, steps: 0 };
          days.set(dateKey, bucket);
        }
        bucket.input += input;
        bucket.cacheRead += cacheRead;
        bucket.output += output;
        bucket.steps += 1;
      }
    }

    if (obj.model && typeof obj.model === 'string') {
      const m = obj.model.trim();
      modelCounts.set(m, (modelCounts.get(m) || 0) + 1);
      modelRuns += 1;
      if (FAST_MODEL_RE.test(m)) fastRuns += 1;
      const tier = extractReasoningTier(m);
      if (tier) {
        reasoningCounts.set(tier, (reasoningCounts.get(tier) || 0) + 1);
      }
    }

    if (Array.isArray(obj.tool_calls)) {
      for (const tc of obj.tool_calls) {
        if (!tc || typeof tc !== 'object') continue;
        const args = tc.args && typeof tc.args === 'object' ? tc.args : {};
        for (const val of Object.values(args)) {
          const s = cleanArgString(val);
          if (!s || !s.includes('SKILL.md')) continue;
          let matchedPlugin = false;
          PLUGIN_SKILL_RE.lastIndex = 0;
          let pm;
          while ((pm = PLUGIN_SKILL_RE.exec(s)) !== null) {
            matchedPlugin = true;
            const pluginName = pm[1].trim();
            const skillName = pm[2].trim();
            if (pluginName) pluginCounts.set(pluginName, (pluginCounts.get(pluginName) || 0) + 1);
            if (skillName) skillCounts.set(skillName, (skillCounts.get(skillName) || 0) + 1);
          }
          if (!matchedPlugin) {
            ANY_SKILL_RE.lastIndex = 0;
            let sm;
            while ((sm = ANY_SKILL_RE.exec(s)) !== null) {
              const skillName = sm[1].trim();
              if (skillName) skillCounts.set(skillName, (skillCounts.get(skillName) || 0) + 1);
            }
          }
        }
      }
    }
  }

  commitTurn();

  return {
    days: Object.fromEntries(days),
    modelCounts: Object.fromEntries(modelCounts),
    reasoningCounts: Object.fromEntries(reasoningCounts),
    skillCounts: Object.fromEntries(skillCounts),
    pluginCounts: Object.fromEntries(pluginCounts),
    convInput,
    convCacheRead,
    convOutput,
    convSteps,
    fastRuns,
    modelRuns,
    earliestDate,
    latestDate,
    longestTaskMs,
    longestTaskDate,
  };
}

function parseJsonc(text) {
  const stripped = text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/,\s*([}\]])/g, '$1');
  return JSON.parse(stripped);
}

function loadInstalledPlugins(pluginsDir) {
  const installed = new Map();
  if (!pluginsDir || !fs.existsSync(pluginsDir)) return installed;

  let entries = [];
  try {
    entries = fs.readdirSync(pluginsDir, { withFileTypes: true });
  } catch {
    return installed;
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(pluginsDir, entry.name);
    const manifestPath = path.join(dir, 'plugin.json');
    let manifest = {};
    if (fs.existsSync(manifestPath)) {
      try {
        manifest = parseJsonc(fs.readFileSync(manifestPath, 'utf8'));
      } catch {
        manifest = {};
      }
    }
    const name = typeof manifest.name === 'string' && manifest.name.trim() ? manifest.name.trim() : entry.name;
    const displayName =
      typeof manifest.displayName === 'string' && manifest.displayName.trim()
        ? manifest.displayName.trim()
        : name;

    let logoDataUrl = '';
    if (typeof manifest.logo === 'string' && manifest.logo.trim()) {
      const resolvedDir = path.resolve(dir);
      const candidate = path.resolve(resolvedDir, manifest.logo.trim());
      if (candidate.startsWith(resolvedDir + path.sep) && fs.existsSync(candidate)) {
        try {
          const stat = fs.statSync(candidate);
          const ext = path.extname(candidate).toLowerCase();
          const mime = MIME_BY_EXT[ext];
          if (mime && stat.size > 0 && stat.size <= MAX_LOGO_BYTES) {
            const buf = fs.readFileSync(candidate);
            logoDataUrl = `data:${mime};base64,${buf.toString('base64')}`;
          }
        } catch {
          logoDataUrl = '';
        }
      }
    }

    const meta = {
      name,
      dir: entry.name,
      displayName,
      description: typeof manifest.description === 'string' ? manifest.description.trim() : '',
      logoDataUrl,
      installed: true,
    };
    installed.set(name.toLowerCase(), meta);
    installed.set(entry.name.toLowerCase(), meta);
  }
  return installed;
}

export class StatsScanner {
  constructor(options = {}) {
    this.antigravityDir = options.antigravityDir || defaultAntigravityDir();
    this.pluginsDir = options.pluginsDir || defaultPluginsDir();
    this.timeZone = options.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    this.cacheFile = options.cacheFile || '';
    this.fileCache = new Map(); // filePath -> { mtimeMs, size, convId, parsed }
    this._loadCache();
  }

  _loadCache() {
    if (!this.cacheFile || !fs.existsSync(this.cacheFile)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(this.cacheFile, 'utf8'));
      if (raw?.version !== 1 || raw?.timeZone !== this.timeZone || !raw?.files) return;
      for (const [fp, entry] of Object.entries(raw.files)) {
        if (entry && typeof entry.mtimeMs === 'number' && typeof entry.size === 'number' && entry.parsed) {
          this.fileCache.set(fp, entry);
        }
      }
    } catch {
      this.fileCache.clear();
    }
  }

  _saveCache() {
    if (!this.cacheFile) return;
    try {
      fs.mkdirSync(path.dirname(this.cacheFile), { recursive: true });
      const payload = {
        version: 1,
        timeZone: this.timeZone,
        files: Object.fromEntries(this.fileCache),
      };
      const tmp = `${this.cacheFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload), 'utf8');
      fs.renameSync(tmp, this.cacheFile);
    } catch {
      // Non-fatal cache write error
    }
  }

  scan(options = {}) {
    const includeCacheRead = options.includeCacheRead !== false;
    const peakMode = options.peakMode === 'conversation' ? 'conversation' : 'day';
    const forceRefresh = Boolean(options.forceRefresh);
    const brainDir = path.join(this.antigravityDir, 'brain');
    const todayKey = options.todayKey || getLocalDateKey(new Date().toISOString(), this.timeZone);
    let cacheDirty = false;

    if (forceRefresh) {
      this.fileCache.clear();
      cacheDirty = true;
    }

    const seenFiles = new Set();
    let conversationCount = 0;

    if (fs.existsSync(brainDir)) {
      let convDirs = [];
      try {
        convDirs = fs.readdirSync(brainDir, { withFileTypes: true });
      } catch {
        convDirs = [];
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
        if (!fs.existsSync(transcriptPath)) continue;
        conversationCount += 1;
        seenFiles.add(transcriptPath);

        let stat;
        try {
          stat = fs.statSync(transcriptPath);
        } catch {
          continue;
        }

        const cached = this.fileCache.get(transcriptPath);
        if (!cached || cached.mtimeMs !== stat.mtimeMs || cached.size !== stat.size) {
          try {
            const parsed = parseTranscriptFile(transcriptPath, this.timeZone);
            this.fileCache.set(transcriptPath, {
              mtimeMs: stat.mtimeMs,
              size: stat.size,
              convId: entry.name,
              parsed,
            });
            cacheDirty = true;
          } catch {
            // Skip unreadable transcript without crashing scan.
          }
        }
      }
    }

    // Evict deleted transcripts
    for (const filePath of this.fileCache.keys()) {
      if (!seenFiles.has(filePath)) {
        this.fileCache.delete(filePath);
        cacheDirty = true;
      }
    }

    if (cacheDirty) {
      this._saveCache();
    }

    const dailyAgg = new Map(); // dateKey -> { input, cacheRead, output, steps, conversations }
    const modelCounts = new Map();
    const reasoningCounts = new Map();
    const skillCounts = new Map();
    const pluginCounts = new Map();

    let totalInput = 0;
    let totalCacheRead = 0;
    let totalOutput = 0;
    let totalSteps = 0;
    let fastRuns = 0;
    let modelRuns = 0;
    let earliestDate = null;
    let latestDate = null;
    let longestTaskMs = 0;
    let longestTaskDate = null;
    let peakConv = { id: null, total: 0, input: 0, cacheRead: 0, output: 0, date: null };

    for (const entry of this.fileCache.values()) {
      const p = entry.parsed;
      totalInput += p.convInput;
      totalCacheRead += p.convCacheRead;
      totalOutput += p.convOutput;
      totalSteps += p.convSteps;
      fastRuns += p.fastRuns;
      modelRuns += p.modelRuns;

      if (p.earliestDate && (!earliestDate || p.earliestDate < earliestDate)) {
        earliestDate = p.earliestDate;
      }
      if (p.latestDate && (!latestDate || p.latestDate > latestDate)) {
        latestDate = p.latestDate;
      }
      if (p.longestTaskMs > longestTaskMs) {
        longestTaskMs = p.longestTaskMs;
        longestTaskDate = p.longestTaskDate;
      }

      const convTotal = p.convInput + p.convOutput + (includeCacheRead ? p.convCacheRead : 0);
      if (convTotal > peakConv.total) {
        peakConv = {
          id: entry.convId,
          total: convTotal,
          input: p.convInput,
          cacheRead: p.convCacheRead,
          output: p.convOutput,
          date: p.latestDate,
        };
      }

      for (const [dateKey, d] of Object.entries(p.days)) {
        let bucket = dailyAgg.get(dateKey);
        if (!bucket) {
          bucket = { input: 0, cacheRead: 0, output: 0, steps: 0, conversations: 0 };
          dailyAgg.set(dateKey, bucket);
        }
        bucket.input += d.input;
        bucket.cacheRead += d.cacheRead;
        bucket.output += d.output;
        bucket.steps += d.steps;
        bucket.conversations += 1;
      }

      for (const [k, v] of Object.entries(p.modelCounts)) {
        modelCounts.set(k, (modelCounts.get(k) || 0) + v);
      }
      for (const [k, v] of Object.entries(p.reasoningCounts)) {
        reasoningCounts.set(k, (reasoningCounts.get(k) || 0) + v);
      }
      for (const [k, v] of Object.entries(p.skillCounts)) {
        skillCounts.set(k, (skillCounts.get(k) || 0) + v);
      }
      for (const [k, v] of Object.entries(p.pluginCounts)) {
        pluginCounts.set(k, (pluginCounts.get(k) || 0) + v);
      }
    }

    const activeDateKeys = [];
    const dailyList = [];
    let peakDay = { date: null, total: 0, input: 0, cacheRead: 0, output: 0, steps: 0 };
    const yearsSet = new Set();

    for (const [dateKey, d] of dailyAgg.entries()) {
      const total = d.input + d.output + (includeCacheRead ? d.cacheRead : 0);
      yearsSet.add(Number(dateKey.slice(0, 4)));
      if (total > 0) activeDateKeys.push(dateKey);
      if (total > peakDay.total) {
        peakDay = { date: dateKey, total, input: d.input, cacheRead: d.cacheRead, output: d.output, steps: d.steps };
      }
      dailyList.push({
        date: dateKey,
        input: d.input,
        cacheRead: d.cacheRead,
        output: d.output,
        total,
        steps: d.steps,
        conversations: d.conversations,
      });
    }
    dailyList.sort((a, b) => a.date.localeCompare(b.date));

    const currentYear = Number(todayKey.slice(0, 4));
    yearsSet.add(currentYear);
    const availableYears = [...yearsSet].sort((a, b) => b - a);
    const selectedYear =
      options.year && availableYears.includes(Number(options.year))
        ? Number(options.year)
        : availableYears[0];

    const lifetimeTokens = totalInput + totalOutput + (includeCacheRead ? totalCacheRead : 0);
    const { longestStreak, currentStreak } = computeStreaks(activeDateKeys, todayKey);

    const reasoningTotal = [...reasoningCounts.values()].reduce((a, b) => a + b, 0);
    const reasoningBreakdown = [...reasoningCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => ({
        label,
        count,
        percent: reasoningTotal > 0 ? Math.round((count / reasoningTotal) * 100) : 0,
      }));
    const mostUsedReasoning = reasoningBreakdown[0] || { label: '—', count: 0, percent: 0 };

    const topSkills = [...skillCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));

    const topModels = [...modelCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));

    // Merge plugin usage with installed plugins
    const installed = loadInstalledPlugins(this.pluginsDir);
    const mergedPlugins = new Map();

    for (const [rawName, count] of pluginCounts.entries()) {
      if (rawName === 'antigravity-profile') continue;
      const meta = installed.get(rawName.toLowerCase());
      const key = meta ? meta.name.toLowerCase() : rawName.toLowerCase();
      const prev = mergedPlugins.get(key);
      if (prev) {
        prev.usageCount += count;
      } else {
        mergedPlugins.set(key, {
          name: meta ? meta.name : rawName,
          displayName: meta ? meta.displayName : rawName,
          description: meta ? meta.description : '',
          logoDataUrl: meta ? meta.logoDataUrl : '',
          installed: Boolean(meta),
          usageCount: count,
        });
      }
    }

    // Add installed plugins with 0 recorded skill reads if we have fewer than 8 total tiles
    const uniqueInstalled = new Map();
    for (const meta of installed.values()) {
      if (meta.name === 'antigravity-profile') continue;
      uniqueInstalled.set(meta.name.toLowerCase(), meta);
    }
    const sortedUsed = [...mergedPlugins.values()].sort((a, b) => b.usageCount - a.usageCount);
    const topPlugins = [...sortedUsed];
    for (const meta of uniqueInstalled.values()) {
      if (topPlugins.length >= 8) break;
      if (!mergedPlugins.has(meta.name.toLowerCase())) {
        topPlugins.push({
          name: meta.name,
          displayName: meta.displayName,
          description: meta.description,
          logoDataUrl: meta.logoDataUrl,
          installed: true,
          usageCount: 0,
        });
      }
    }

    const peakTokens = peakMode === 'conversation' ? peakConv.total : peakDay.total;
    const fastModePercent = modelRuns > 0 ? Math.round((fastRuns / modelRuns) * 100) : 0;

    return {
      generatedAt: new Date().toISOString(),
      timeZone: this.timeZone,
      selectedYear,
      availableYears,
      includeCacheRead,
      peakMode,
      conversationCount,
      totalSteps,
      activeDays: activeDateKeys.length,
      dateRange: { earliest: earliestDate, latest: latestDate },
      totals: {
        lifetimeTokens,
        inputTokens: totalInput,
        cacheReadTokens: totalCacheRead,
        outputTokens: totalOutput,
        peakTokens,
        peakDay,
        peakConversation: peakConv,
        longestTaskMs,
        longestTaskDate,
        longestStreak,
        currentStreak,
      },
      daily: dailyList,
      topPlugins: topPlugins.slice(0, 8),
      insights: {
        fastModePercent,
        fastRuns,
        modelRuns,
        mostUsedReasoning,
        reasoningBreakdown,
        skillsExplored: skillCounts.size,
        totalSkillsUsed: topSkills.reduce((sum, s) => sum + s.count, 0),
        topSkills: topSkills.slice(0, 10),
        topModels,
      },
    };
  }
}

export function loadProfileConfig(dataDir) {
  const filePath = path.join(dataDir, 'profile.json');
  if (!fs.existsSync(filePath)) return { ...DEFAULT_PROFILE };
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return {
      displayName:
        typeof raw.displayName === 'string' && raw.displayName.trim()
          ? raw.displayName.trim().slice(0, 80)
          : DEFAULT_PROFILE.displayName,
      handle:
        typeof raw.handle === 'string' && raw.handle.trim()
          ? normalizeHandle(raw.handle)
          : DEFAULT_PROFILE.handle,
      avatarDataUrl:
        typeof raw.avatarDataUrl === 'string' &&
        (raw.avatarDataUrl === '' || raw.avatarDataUrl.startsWith('data:image/'))
          ? raw.avatarDataUrl.slice(0, 400_000)
          : '',
      theme: raw.theme === 'light' || raw.theme === 'system' ? raw.theme : 'dark',
      peakMode: raw.peakMode === 'conversation' ? 'conversation' : 'day',
      includeCacheRead: raw.includeCacheRead !== false,
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfileConfig(dataDir, patch = {}) {
  const current = loadProfileConfig(dataDir);
  const next = {
    displayName:
      typeof patch.displayName === 'string' && patch.displayName.trim()
        ? patch.displayName.trim().slice(0, 80)
        : current.displayName,
    handle:
      typeof patch.handle === 'string' && patch.handle.trim()
        ? normalizeHandle(patch.handle)
        : current.handle,
    avatarDataUrl:
      typeof patch.avatarDataUrl === 'string'
        ? patch.avatarDataUrl === '' || patch.avatarDataUrl.startsWith('data:image/')
          ? patch.avatarDataUrl.slice(0, 400_000)
          : current.avatarDataUrl
        : current.avatarDataUrl,
    theme:
      patch.theme === 'light' || patch.theme === 'dark' || patch.theme === 'system'
        ? patch.theme
        : current.theme,
    peakMode:
      patch.peakMode === 'conversation' || patch.peakMode === 'day'
        ? patch.peakMode
        : current.peakMode,
    includeCacheRead:
      typeof patch.includeCacheRead === 'boolean' ? patch.includeCacheRead : current.includeCacheRead,
  };
  fs.mkdirSync(dataDir, { recursive: true });
  const target = path.join(dataDir, 'profile.json');
  const tmp = `${target}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tmp, target);
  return next;
}

export function normalizeHandle(input) {
  const cleaned = String(input || '')
    .trim()
    .replace(/^@+/, '')
    .replace(/\s+/g, '');
  return cleaned ? `@${cleaned.slice(0, 40)}` : DEFAULT_PROFILE.handle;
}
