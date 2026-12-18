import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerAppResource, registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import { StatsScanner, loadProfileConfig, saveProfileConfig } from './stats.mjs';
import { getLiveUsage } from './usage.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseArg(name) {
  const prefix = `--${name}=`;
  for (let i = 2; i < process.argv.length; i += 1) {
    const arg = process.argv[i];
    if (arg.startsWith(prefix)) return arg.slice(prefix.length);
    if (arg === `--${name}` && process.argv[i + 1]) return process.argv[i + 1];
  }
  return '';
}

const DATA_DIR =
  parseArg('data_dir') ||
  process.env.ANTIGRAVITY_PROFILE_DATA_DIR ||
  path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'antigravity-profile');

const HTML_OVERRIDE = parseArg('app_html') || process.env.ANTIGRAVITY_PROFILE_HTML || '';
const APP_URI = 'ui://antigravity-profile/app.html';

const SNAPSHOT_FILE = path.join(DATA_DIR, 'snapshot.json');
const STATS_CACHE_FILE = path.join(DATA_DIR, 'stats-cache.json');
const STATS_FRESH_MS = 20_000;
const USAGE_FRESH_MS = 30_000;

const scanner = new StatsScanner({ cacheFile: STATS_CACHE_FILE });

function statsConfigKey(profile, year) {
  return `${profile.includeCacheRead ? 1 : 0}:${profile.peakMode}:${year || 'latest'}`;
}

function loadSnapshot() {
  try {
    if (!fs.existsSync(SNAPSHOT_FILE)) return { stats: null, statsAt: 0, statsKey: '', usage: null, usageAt: 0 };
    const raw = JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf8'));
    return {
      stats: raw?.stats || null,
      statsAt: Number(raw?.statsAt) || 0,
      statsKey: typeof raw?.statsKey === 'string' ? raw.statsKey : '',
      usage: raw?.usage || null,
      usageAt: Number(raw?.usageAt) || 0,
    };
  } catch {
    return { stats: null, statsAt: 0, statsKey: '', usage: null, usageAt: 0 };
  }
}

let snapshot = loadSnapshot();
let snapshotSaveTimer = null;

function persistSnapshotSoon() {
  if (snapshotSaveTimer) return;
  snapshotSaveTimer = setTimeout(() => {
    snapshotSaveTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${SNAPSHOT_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(snapshot), 'utf8');
      fs.renameSync(tmp, SNAPSHOT_FILE);
    } catch {
      // Non-fatal
    }
  }, 50);
  if (typeof snapshotSaveTimer.unref === 'function') snapshotSaveTimer.unref();
}

function saveStatsSnapshot(stats, key) {
  snapshot.stats = stats;
  snapshot.statsAt = Date.now();
  snapshot.statsKey = key;
  persistSnapshotSoon();
}

function saveUsageSnapshot(usage) {
  if (!usage || usage.error) return;
  snapshot.usage = usage;
  snapshot.usageAt = Date.now();
  persistSnapshotSoon();
}

function resolveHtmlPath() {
  if (HTML_OVERRIDE && fs.existsSync(HTML_OVERRIDE)) return HTML_OVERRIDE;
  const sibling = path.join(__dirname, 'app.html');
  if (fs.existsSync(sibling)) return sibling;
  const distPath = path.join(__dirname, '..', 'dist', 'app.html');
  if (fs.existsSync(distPath)) return distPath;
  return sibling;
}

function formatCompact(n) {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function buildPayload(options = {}) {
  const profile = loadProfileConfig(DATA_DIR);
  const includeCacheRead =
    typeof options.includeCacheRead === 'boolean'
      ? options.includeCacheRead
      : profile.includeCacheRead;
  const peakMode = options.peakMode || profile.peakMode;
  const stats = scanner.scan({
    includeCacheRead,
    peakMode,
    year: options.year,
    forceRefresh: Boolean(options.forceRefresh),
  });
  saveStatsSnapshot(stats, statsConfigKey({ includeCacheRead, peakMode }, options.year));
  return { profile, stats };
}

function buildSummaryText({ profile, stats, usage }) {
  const lines = [
    `${profile.displayName} (${profile.handle})`,
    `Lifetime tokens: ${formatCompact(stats.totals.lifetimeTokens)}`,
    `Peak tokens (${stats.peakMode}): ${formatCompact(stats.totals.peakTokens)}`,
    `Longest streak: ${stats.totals.longestStreak} days | Current streak: ${stats.totals.currentStreak} days`,
    `Fast Mode: ${stats.insights.fastModePercent}% of runs | Most used reasoning: ${stats.insights.mostUsedReasoning.label} (${stats.insights.mostUsedReasoning.percent}%)`,
    `Skills explored: ${stats.insights.skillsExplored} | Total skills used: ${stats.insights.totalSkillsUsed}`,
    `Conversations scanned: ${stats.conversationCount}`,
  ];
  if (usage?.groups?.length) {
    lines.push('Quota:');
    for (const g of usage.groups) {
      for (const b of g.buckets) {
        const label = b.window === '5h' ? '5h' : 'weekly';
        lines.push(`- ${g.name} (${label}): ${b.usedPercent}% used`);
      }
    }
  }
  return lines.join('\n');
}

const server = new McpServer({
  name: 'antigravity-profile',
  version: '1.0.0',
});

registerAppResource(
  server,
  'Antigravity Profile UI',
  APP_URI,
  {
    description: 'Interactive Codex-style personal usage profile dashboard for Antigravity.',
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => {
    const htmlPath = resolveHtmlPath();
    const html = fs.readFileSync(htmlPath, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: 'text/html;profile=mcp-app',
          text: html,
        },
      ],
    };
  },
);

registerAppTool(
  server,
  'open_profile',
  {
    title: 'Profile & Usage',
    description:
      'Open the Antigravity Profile & Usage dashboard with a Profile page (tokens, heatmap, plugins, insights) and a Usage page (live 5-hour and weekly quota percentage bars).',
    inputSchema: {
      year: z.number().int().min(2020).max(2100).optional(),
      forceRefresh: z.boolean().optional(),
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
      },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'global', title: 'Profile & Usage' },
          { type: 'aux_pane', title: 'Profile & Usage', hideFloatingComposer: true },
        ],
      },
    },
  },
  async (args = {}) => {
    const profile = loadProfileConfig(DATA_DIR);
    const wantedKey = statsConfigKey(profile, args?.year);
    const force = Boolean(args?.forceRefresh);
    const now = Date.now();

    let stats = null;
    let statsStale = false;
    if (!force && snapshot.stats && snapshot.statsKey === wantedKey) {
      stats = snapshot.stats;
      statsStale = now - snapshot.statsAt > STATS_FRESH_MS;
    } else if (!force && snapshot.stats) {
      // Config changed — incremental scan via mtime cache is still ~25ms
      stats = scanner.scan({
        includeCacheRead: profile.includeCacheRead,
        peakMode: profile.peakMode,
        year: args?.year,
      });
      saveStatsSnapshot(stats, wantedKey);
    } else {
      stats = scanner.scan({
        includeCacheRead: profile.includeCacheRead,
        peakMode: profile.peakMode,
        year: args?.year,
        forceRefresh: force,
      });
      saveStatsSnapshot(stats, wantedKey);
    }

    const usageMatch =
      snapshot.usage && snapshot.usage.includeCacheRead === profile.includeCacheRead;
    const usage = !force && usageMatch ? snapshot.usage : null;
    const usageStale = !usage || now - snapshot.usageAt > USAGE_FRESH_MS;

    const payload = { profile, stats, usage, statsStale, usageStale };
    return {
      content: [{ type: 'text', text: buildSummaryText(payload) }],
      structuredContent: payload,
    };
  },
);

registerAppTool(
  server,
  'app_get_usage',
  {
    title: 'Get Usage Quota',
    description: 'Return live quota limits from agy usage combined with local window token estimates.',
    inputSchema: {
      forceRefresh: z.boolean().optional(),
      includeCacheRead: z.boolean().optional(),
    },
    _meta: {
      ui: {
        visibility: ['app'],
      },
    },
  },
  async (args = {}) => {
    const profile = loadProfileConfig(DATA_DIR);
    const includeCacheRead =
      typeof args?.includeCacheRead === 'boolean'
        ? args.includeCacheRead
        : profile.includeCacheRead;
    const usage = await getLiveUsage({
      forceRefresh: Boolean(args?.forceRefresh),
      includeCacheRead,
    });
    saveUsageSnapshot(usage);
    return {
      content: [{ type: 'text', text: 'Usage loaded.' }],
      structuredContent: { profile, usage },
    };
  },
);

registerAppTool(
  server,
  'app_get_profile_stats',
  {
    title: 'Get Profile Stats',
    description: 'Return updated profile config and computed Antigravity stats for the UI app.',
    inputSchema: {
      year: z.number().int().min(2020).max(2100).optional(),
      forceRefresh: z.boolean().optional(),
      includeCacheRead: z.boolean().optional(),
      peakMode: z.enum(['day', 'conversation']).optional(),
    },
    _meta: {
      ui: {
        visibility: ['app'],
      },
    },
  },
  async (args = {}) => {
    const payload = buildPayload(args || {});
    return {
      content: [{ type: 'text', text: 'Profile stats loaded.' }],
      structuredContent: payload,
    };
  },
);

function syncPluginLogo(avatarDataUrl, logoDataUrl) {
  try {
    const pluginRoot = path.resolve(__dirname, '..');
    const manifestPath = path.join(pluginRoot, 'plugin.json');
    const logoPngPath = path.join(pluginRoot, 'assets', 'profile-avatar.png');
    if (!fs.existsSync(manifestPath)) return;

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (avatarDataUrl === '') {
      manifest.logo = 'assets/logo.svg';
      fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
      return;
    }

    const srcUrl =
      typeof logoDataUrl === 'string' && logoDataUrl.startsWith('data:image/png;base64,')
        ? logoDataUrl
        : typeof avatarDataUrl === 'string' && avatarDataUrl.startsWith('data:image/png;base64,')
          ? avatarDataUrl
          : '';
    if (!srcUrl) return;

    const base64 = srcUrl.slice('data:image/png;base64,'.length);
    const buf = Buffer.from(base64, 'base64');
    if (buf.length > 0 && buf.length <= 400_000) {
      fs.mkdirSync(path.dirname(logoPngPath), { recursive: true });
      fs.writeFileSync(logoPngPath, buf);
      if (manifest.logo !== 'assets/profile-avatar.png') {
        manifest.logo = 'assets/profile-avatar.png';
        fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
      }
    }
  } catch {
    // Non-fatal: profile.json is still saved even if logo sync fails.
  }
}

registerAppTool(
  server,
  'app_save_profile',
  {
    title: 'Save Profile Config',
    description: 'Persist user profile settings (display name, handle, avatar, theme, metric preferences).',
    inputSchema: {
      displayName: z.string().max(80).optional(),
      handle: z.string().max(50).optional(),
      avatarDataUrl: z.string().max(400_000).optional(),
      logoDataUrl: z.string().max(400_000).optional(),
      theme: z.enum(['dark', 'light', 'system']).optional(),
      peakMode: z.enum(['day', 'conversation']).optional(),
      includeCacheRead: z.boolean().optional(),
    },
    _meta: {
      ui: {
        visibility: ['app'],
      },
    },
  },
  async (args = {}) => {
    const profile = saveProfileConfig(DATA_DIR, args || {});
    if (typeof args?.avatarDataUrl === 'string') {
      syncPluginLogo(profile.avatarDataUrl, args.logoDataUrl);
    }
    const stats = scanner.scan({
      includeCacheRead: profile.includeCacheRead,
      peakMode: profile.peakMode,
    });
    saveStatsSnapshot(stats, statsConfigKey(profile));
    const payload = { profile, stats };
    return {
      content: [{ type: 'text', text: 'Profile saved.' }],
      structuredContent: payload,
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);

// Non-blocking background pre-warm right after MCP connects
setImmediate(async () => {
  try {
    const profile = loadProfileConfig(DATA_DIR);
    const stats = scanner.scan({
      includeCacheRead: profile.includeCacheRead,
      peakMode: profile.peakMode,
    });
    saveStatsSnapshot(stats, statsConfigKey(profile));
    const usage = await getLiveUsage({ includeCacheRead: profile.includeCacheRead });
    saveUsageSnapshot(usage);
  } catch {
    // Non-fatal pre-warm error
  }
});
