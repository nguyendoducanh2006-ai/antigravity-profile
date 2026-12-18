import { App, applyDocumentTheme, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps';

const state = {
  activeTab: 'profile', // 'profile' | 'usage'
  profile: null,
  stats: null,
  usage: null,
  usageLoading: false,
  hostTheme: 'dark',
  heatmapMode: 'daily', // 'daily' | 'weekly' | 'cumulative'
  previewMode: false,
  popoverOpen: false,
  expandedInsight: null, // 'reasoning' | 'models' | 'skills' | null
  modal: null, // 'edit' | 'settings' | 'share' | 'help' | null
  draftAvatar: '',
  refreshing: false,
};

const appEl = document.getElementById('app');
const tooltipEl = document.getElementById('tooltip');
const toastEl = document.getElementById('toast');
const modalRootEl = document.getElementById('modal-root');

const ICONS = {
  edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  globe: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/></svg>`,
  share: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/></svg>`,
  user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.8 18.2a6 6 0 0 1 10.4 0"/></svg>`,
  sliders: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1Z"/></svg>`,
  help: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="m14.5 9.5 3.9-3.9"/><path d="m5.6 18.4 3.9-3.9"/><path d="m9.5 9.5-3.9-3.9"/><path d="m18.4 18.4-3.9-3.9"/></svg>`,
  chevronRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.3"/><path d="M21 3v6h-6"/></svg>`,
  gauge: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14l4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>`,
};

function pluginIconSvg(name) {
  const key = String(name || '').toLowerCase();
  if (key.includes('computer')) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="#60a5fa" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>`;
  }
  if (key.includes('superpowers')) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h8l-1 8 10-12h-8l1-8Z"/></svg>`;
  }
  if (key.includes('pet')) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="#a78bfa" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c-4 0-7 5-7 10a7 7 0 0 0 14 0c0-5-3-10-7-10Z"/><circle cx="9.5" cy="12.5" r=".8" fill="#a78bfa"/><circle cx="14.5" cy="12.5" r=".8" fill="#a78bfa"/></svg>`;
  }
  if (key.includes('firebase')) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="#fb923c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17 8 4l4 7 4-5 3 11-7 4-7-4Z"/></svg>`;
  }
  if (key.includes('calendar')) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>`;
  }
  if (key.includes('gemini')) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="#60a5fa" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3c1.5 5 4 7.5 9 9-5 1.5-7.5 4-9 9-1.5-5-4-7.5-9-9 5-1.5 7.5-4 9-9Z"/></svg>`;
  }
  if (key.includes('hyperframes')) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="#f472b6" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3V9Z"/></svg>`;
  }
  if (key.includes('skill') || key.includes('agent')) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 7l8 4 8-4-8-4Z"/><path d="m4 12 8 4 8-4"/><path d="m4 17 8 4 8-4"/></svg>`;
  }
  if (key.includes('sdk')) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m8 9-4 3 4 3"/><path d="m16 9 4 3-4 3"/><path d="m14 5-4 14"/></svg>`;
  }
  if (key.includes('ui') || key.includes('ux')) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="#2dd4bf" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><circle cx="17" cy="17" r="4"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2-2 2.6-2.6Z"/></svg>`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTokens(n) {
  const v = Number(n) || 0;
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return String(v);
}

function formatExact(n) {
  return (Number(n) || 0).toLocaleString('en-US');
}

function formatDuration(ms) {
  const totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  if (totalSec === 0) return '0s';
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

function formatDays(n) {
  const v = Number(n) || 0;
  return `${v} ${v === 1 ? 'day' : 'days'}`;
}

function initials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return 'AG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function effectiveTheme() {
  const pref = state.profile?.theme || 'dark';
  if (pref === 'system') return state.hostTheme || 'dark';
  return pref;
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', effectiveTheme());
}

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('visible');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2400);
}

function showTooltip(event, html) {
  tooltipEl.innerHTML = html;
  tooltipEl.classList.add('visible');
  tooltipEl.setAttribute('aria-hidden', 'false');
  moveTooltip(event);
}

function moveTooltip(event) {
  const rect = tooltipEl.getBoundingClientRect();
  let x = event.clientX;
  let y = event.clientY - 12;
  const half = rect.width / 2;
  if (x - half < 8) x = half + 8;
  if (x + half > window.innerWidth - 8) x = window.innerWidth - half - 8;
  if (y - rect.height < 8) y = event.clientY + rect.height + 16;
  tooltipEl.style.left = `${x}px`;
  tooltipEl.style.top = `${y}px`;
}

function hideTooltip() {
  tooltipEl.classList.remove('visible');
  tooltipEl.setAttribute('aria-hidden', 'true');
}

function buildHeatmapSvg() {
  const year = state.stats.selectedYear;
  const mode = state.heatmapMode;
  const dayMap = new Map();
  for (const d of state.stats.daily) {
    dayMap.set(d.date, d);
  }

  const jan1 = new Date(Date.UTC(year, 0, 1));
  const dec31 = new Date(Date.UTC(year, 11, 31));
  const startDow = jan1.getUTCDay(); // 0 = Sun
  const startDate = new Date(jan1.getTime() - startDow * 86400000);

  const cells = [];
  const weeks = [];
  let maxDaily = 0;
  let running = 0;

  let cursor = new Date(startDate);
  let weekIdx = 0;
  while (cursor <= dec31 || cursor.getUTCDay() !== 0) {
    const colDays = [];
    let weekSum = { input: 0, cacheRead: 0, output: 0, total: 0, steps: 0, conversations: 0 };
    const weekStart = cursor.toISOString().slice(0, 10);

    for (let row = 0; row < 7; row += 1) {
      const iso = cursor.toISOString().slice(0, 10);
      const inYear = cursor.getUTCFullYear() === year;
      const d = inYear ? dayMap.get(iso) : null;
      const total = d ? d.total : 0;
      if (inYear && total > maxDaily) maxDaily = total;
      if (inYear) running += total;

      const cell = {
        weekIdx,
        row,
        date: iso,
        inYear,
        input: d ? d.input : 0,
        cacheRead: d ? d.cacheRead : 0,
        output: d ? d.output : 0,
        total,
        steps: d ? d.steps : 0,
        conversations: d ? d.conversations : 0,
        cumulative: running,
      };
      colDays.push(cell);
      if (d) {
        weekSum.input += d.input;
        weekSum.cacheRead += d.cacheRead;
        weekSum.output += d.output;
        weekSum.total += d.total;
        weekSum.steps += d.steps;
        weekSum.conversations += d.conversations;
      }
      cursor = new Date(cursor.getTime() + 86400000);
    }

    const weekEnd = new Date(cursor.getTime() - 86400000).toISOString().slice(0, 10);
    weeks.push({ weekIdx, start: weekStart, end: weekEnd, ...weekSum, days: colDays });
    cells.push(...colDays);
    weekIdx += 1;
    if (weekIdx > 54) break;
  }

  const maxWeekly = Math.max(0, ...weeks.map((w) => w.total));
  const maxCum = running;

  const dotLevel = (val, maxVal) => {
    if (!val || maxVal <= 0) return 0;
    const ratio = val / maxVal;
    // Slight sqrt boost so smaller active days remain visibly tinted
    const adj = Math.sqrt(ratio);
    if (adj < 0.22) return 1;
    if (adj < 0.42) return 2;
    if (adj < 0.64) return 3;
    if (adj < 0.84) return 4;
    return 5;
  };

  const cellSize = 10;
  const gap = 4.2;
  const step = cellSize + gap;
  const width = weeks.length * step - gap;
  const gridHeight = 7 * step - gap;
  const height = gridHeight + 22;

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthLabels = [];
  for (let m = 0; m < 12; m += 1) {
    const first = new Date(Date.UTC(year, m, 1));
    const offsetDays = Math.floor((first.getTime() - startDate.getTime()) / 86400000);
    const col = Math.max(0, Math.floor(offsetDays / 7));
    monthLabels.push(
      `<text class="month-label" x="${(col * step).toFixed(1)}" y="${(gridHeight + 17).toFixed(1)}">${monthNames[m]}</text>`,
    );
  }

  const rects = [];
  for (const w of weeks) {
    for (const c of w.days) {
      if (!c.inYear) continue;
      let level = 0;
      let dataAttrs = '';
      if (mode === 'daily') {
        level = dotLevel(c.total, maxDaily);
        dataAttrs = `data-tip-type="daily" data-date="${c.date}" data-total="${c.total}" data-input="${c.input}" data-cache="${c.cacheRead}" data-output="${c.output}" data-steps="${c.steps}" data-convs="${c.conversations}"`;
      } else if (mode === 'weekly') {
        level = dotLevel(w.total, maxWeekly);
        dataAttrs = `data-tip-type="weekly" data-start="${w.start}" data-end="${w.end}" data-total="${w.total}" data-input="${w.input}" data-cache="${w.cacheRead}" data-output="${w.output}" data-steps="${w.steps}"`;
      } else {
        // Cumulative: highlight progress up to today (or latest date)
        const cumLevel =
          maxCum <= 0 || c.cumulative <= 0
            ? 0
            : Math.min(5, Math.max(1, Math.ceil((c.cumulative / maxCum) * 5)));
        level = c.total > 0 || (c.date <= state.stats.dateRange.latest && c.cumulative > 0) ? cumLevel : 0;
        dataAttrs = `data-tip-type="cumulative" data-date="${c.date}" data-total="${c.total}" data-cum="${c.cumulative}"`;
      }

      const x = (c.weekIdx * step).toFixed(1);
      const y = (c.row * step).toFixed(1);
      rects.push(
        `<rect class="heatmap-dot" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3.2" ry="3.2" fill="var(--dot-${level})" ${dataAttrs}/>`,
      );
    }
  }

  return `<svg class="heatmap-svg" viewBox="0 0 ${width.toFixed(1)} ${height.toFixed(1)}" role="img" aria-label="Token activity heatmap for ${year}">${rects.join('')}${monthLabels.join('')}</svg>`;
}

function renderAvatar(imgUrl, name, fallbackClass) {
  if (imgUrl) {
    return `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(name)}" />`;
  }
  return `<span class="${fallbackClass}">${escapeHtml(initials(name))}</span>`;
}

function renderInsightDetail() {
  const ins = state.stats.insights;
  if (!state.expandedInsight) return '';
  if (state.expandedInsight === 'reasoning') {
    const maxCount = Math.max(1, ...ins.reasoningBreakdown.map((r) => r.count));
    return `
      <div class="insight-detail">
        <div class="insight-detail-title">Reasoning tier breakdown</div>
        <div class="bar-list">
          ${ins.reasoningBreakdown
            .map(
              (r) => `
            <div class="bar-row">
              <span class="bar-name">${escapeHtml(r.label)}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${((r.count / maxCount) * 100).toFixed(1)}%"></div></div>
              <span class="bar-meta">${r.percent}% · ${formatExact(r.count)}</span>
            </div>`,
            )
            .join('')}
        </div>
      </div>`;
  }
  if (state.expandedInsight === 'models') {
    const maxCount = Math.max(1, ...ins.topModels.map((m) => m.count));
    return `
      <div class="insight-detail">
        <div class="insight-detail-title">Models used</div>
        <div class="bar-list">
          ${ins.topModels
            .map(
              (m) => `
            <div class="bar-row">
              <span class="bar-name">${escapeHtml(m.name)}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${((m.count / maxCount) * 100).toFixed(1)}%"></div></div>
              <span class="bar-meta">${formatExact(m.count)} runs</span>
            </div>`,
            )
            .join('')}
        </div>
      </div>`;
  }
  if (state.expandedInsight === 'skills') {
    if (!ins.topSkills.length) return '';
    const maxCount = Math.max(1, ...ins.topSkills.map((s) => s.count));
    return `
      <div class="insight-detail">
        <div class="insight-detail-title">Top skills used</div>
        <div class="bar-list">
          ${ins.topSkills
            .map(
              (s) => `
            <div class="bar-row">
              <span class="bar-name">${escapeHtml(s.name)}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${((s.count / maxCount) * 100).toFixed(1)}%"></div></div>
              <span class="bar-meta">${formatExact(s.count)}×</span>
            </div>`,
            )
            .join('')}
        </div>
      </div>`;
  }
  return '';
}

function formatCountdown(isoString) {
  if (!isoString) return '';
  const targetMs = Date.parse(isoString);
  if (Number.isNaN(targetMs)) return '';
  const diffSec = Math.max(0, Math.round((targetMs - Date.now()) / 1000));
  if (diffSec === 0) return 'Resetting soon';
  const d = Math.floor(diffSec / 86400);
  const h = Math.floor((diffSec % 86400) / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  if (d > 0) return `Resets in ${d}d ${h}h`;
  if (h > 0) return `Resets in ${h}h ${m}m`;
  return `Resets in ${m}m`;
}

function formatLocalReset(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleString(undefined, {
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return isoString;
  }
}

function renderAccountDock() {
  if (state.previewMode || !state.profile) return '';
  const { profile } = state;
  const popoverHtml = state.popoverOpen
    ? `
    <div class="account-popover" id="account-popover" role="menu">
      <div class="popover-header">
        <div class="popover-avatar">${renderAvatar(profile.avatarDataUrl, profile.displayName, '')}</div>
        <div class="popover-meta">
          <div class="popover-name">${escapeHtml(profile.displayName)}</div>
          <div class="popover-handle">${escapeHtml(profile.handle)}</div>
        </div>
      </div>
      <div class="popover-divider"></div>
      <button class="popover-item" role="menuitem" data-menu="profile">${ICONS.user}<span>Profile</span></button>
      <button class="popover-item" role="menuitem" data-menu="usage">${ICONS.gauge}<span>Usage</span></button>
      <button class="popover-item" role="menuitem" data-menu="personalization">${ICONS.sliders}<span>Personalization</span></button>
      <button class="popover-item" role="menuitem" data-menu="settings">${ICONS.settings}<span>Settings</span></button>
      <div class="popover-divider"></div>
      <button class="popover-item" role="menuitem" data-menu="help">${ICONS.help}<span>Help</span><span class="popover-item-chevron">${ICONS.chevronRight}</span></button>
    </div>`
    : '';
  return `
    <div class="account-dock" id="account-dock">
      ${popoverHtml}
      <button class="account-chip" id="account-chip" aria-expanded="${state.popoverOpen ? 'true' : 'false'}" aria-haspopup="menu">
        <span class="account-chip-avatar">${renderAvatar(profile.avatarDataUrl, profile.displayName, '')}</span>
        <span class="account-chip-name">${escapeHtml(profile.displayName)}</span>
      </button>
    </div>`;
}

function switchTab(tab) {
  state.activeTab = tab === 'usage' ? 'usage' : 'profile';
  state.popoverOpen = false;
  state.previewMode = false;
  hideTooltip();
  window.scrollTo({ top: 0, behavior: 'auto' });
  if (state.activeTab === 'usage' && !state.usage && !state.usageLoading) {
    render();
    fetchUsage({}, { quiet: true });
    return;
  }
  render();
}

function renderUsagePage() {
  applyTheme();
  const usage = state.usage;
  const syncMeta = usage?.fetchedAt
    ? `Updated ${new Date(usage.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}`
    : state.usageLoading
      ? 'Syncing live quota…'
      : '';

  let contentHtml = '';
  if (!usage && state.usageLoading) {
    contentHtml = `<div class="quota-card"><div class="loading-state" style="min-height:180px;"><div class="spinner"></div><p>Loading live quota…</p></div></div>`;
  } else if (usage?.error) {
    contentHtml = `<div class="error-card"><strong>Could not load live quota.</strong><p style="margin:6px 0 0;color:var(--text-muted);">${escapeHtml(usage.error)}</p></div>`;
  } else if (usage?.groups?.length) {
    contentHtml = usage.groups
      .map((g) => {
        const bucketsHtml = g.buckets
          .map((b) => {
            const label = b.window === '5h' ? '5-hour limit' : 'Weekly limit';
            const usedPct = Math.max(0, Math.min(100, Number(b.usedPercent) || 0));
            const leftPct = Math.max(0, Math.min(100, Number(b.remainingPercent) ?? 100 - usedPct));
            const fillClass = usedPct >= 85 ? 'low' : usedPct >= 60 ? 'warn' : 'healthy';
            const resetParts = [];
            if (b.resetTime) {
              const cd = formatCountdown(b.resetTime);
              const lr = formatLocalReset(b.resetTime);
              if (cd) resetParts.push(cd);
              if (lr) resetParts.push(lr);
            }
            const resetText = resetParts.length ? resetParts.join(' · ') : 'Full quota available';

            return `
            <div class="quota-bucket">
              <div class="quota-row-top">
                <span class="quota-bucket-label">${label}</span>
                <span class="quota-bucket-pct">${usedPct.toFixed(1)}% used<span>(${leftPct.toFixed(1)}% left)</span></span>
              </div>
              <div class="quota-track"
                data-usage-tip="1"
                data-label="${escapeHtml(g.name)} · ${label}"
                data-used="${usedPct.toFixed(1)}"
                data-left="${leftPct.toFixed(1)}"
                data-reset="${escapeHtml(resetText)}">
                <div class="quota-fill ${fillClass}" style="width:${usedPct}%"></div>
              </div>
              <div class="quota-meta-row">
                <span>${escapeHtml(resetText)}</span>
              </div>
            </div>`;
          })
          .join('');

        return `
        <section class="quota-card">
          <div class="quota-card-header">
            <h2 class="quota-group-name">${escapeHtml(g.name)}</h2>
            ${g.modelsLabel ? `<div class="quota-group-models">${escapeHtml(g.modelsLabel)}</div>` : ''}
          </div>
          ${bucketsHtml}
        </section>`;
      })
      .join('');
  } else {
    contentHtml = `<div class="quota-card"><span class="empty-note">No quota data available. Click Refresh to check agy usage.</span></div>`;
  }

  appEl.innerHTML = `
    <header class="topbar topbar-split">
      <div class="view-switcher" role="tablist" aria-label="Page">
        <button class="view-pill" role="tab" aria-selected="false" data-switch-tab="profile">Profile</button>
        <button class="view-pill active" role="tab" aria-selected="true" data-switch-tab="usage">Usage</button>
      </div>
      <div class="topbar-right">
        <button class="topbar-btn" id="btn-usage-refresh" ${state.usageLoading ? 'disabled' : ''}>
          <span style="display:inline-flex;" class="${state.usageLoading ? 'spin' : ''}">${ICONS.refresh}</span>
          <span>${state.usageLoading ? 'Syncing…' : 'Refresh'}</span>
        </button>
      </div>
    </header>

    <main class="profile-container">
      <section class="usage-header">
        <h1 class="usage-title">Usage</h1>
        <p class="usage-subtitle">${escapeHtml(syncMeta || 'Live 5-hour and weekly quota usage')}</p>
      </section>
      ${contentHtml}
    </main>

    ${renderAccountDock()}
  `;

  bindUsageEvents();
  bindSharedEvents();
  renderModal();
}

function bindUsageEvents() {
  const refBtn = document.getElementById('btn-usage-refresh');
  if (refBtn) refBtn.addEventListener('click', () => fetchUsage({ forceRefresh: true }));

  document.querySelectorAll('[data-usage-tip]').forEach((track) => {
    track.addEventListener('mouseenter', (e) => {
      showTooltip(
        e,
        `<div class="tooltip-title">${escapeHtml(track.dataset.label)}</div>
         <div class="tooltip-row"><span>Used</span><strong>${escapeHtml(track.dataset.used)}%</strong></div>
         <div class="tooltip-row"><span>Remaining</span><strong>${escapeHtml(track.dataset.left)}%</strong></div>
         <div class="tooltip-row"><span>Reset</span><strong>${escapeHtml(track.dataset.reset)}</strong></div>`,
      );
    });
    track.addEventListener('mousemove', moveTooltip);
    track.addEventListener('mouseleave', hideTooltip);
  });
}

function bindSharedEvents() {
  document.querySelectorAll('[data-switch-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.switchTab));
  });

  const chip = document.getElementById('account-chip');
  if (chip) {
    chip.addEventListener('click', (e) => {
      e.stopPropagation();
      state.popoverOpen = !state.popoverOpen;
      render();
    });
  }

  document.querySelectorAll('[data-menu]').forEach((item) => {
    item.addEventListener('click', () => {
      const action = item.dataset.menu;
      state.popoverOpen = false;
      if (action === 'profile') {
        switchTab('profile');
      } else if (action === 'usage') {
        switchTab('usage');
      } else if (action === 'personalization') {
        openModal('edit');
      } else if (action === 'settings') {
        openModal('settings');
      } else if (action === 'help') {
        openModal('help');
      }
    });
  });
}

function render() {
  if (state.activeTab === 'usage') {
    renderUsagePage();
    return;
  }
  if (!state.profile || !state.stats) return;
  applyTheme();
  const { profile, stats } = state;
  const { totals, insights } = stats;

  const peakLabel = stats.peakMode === 'conversation' ? 'Peak tokens' : 'Peak tokens';
  const peakSub =
    stats.peakMode === 'conversation'
      ? `Single conversation · ${stats.totals.peakConversation.date || '—'}`
      : `Best day · ${stats.totals.peakDay.date || '—'}`;

  const reasoningText =
    insights.mostUsedReasoning.count > 0
      ? `${insights.mostUsedReasoning.label} · ${insights.mostUsedReasoning.percent}%`
      : '—';

  const yearControl =
    stats.availableYears.length > 1
      ? `<select class="year-select" id="year-select" aria-label="Select year">${stats.availableYears
          .map((y) => `<option value="${y}" ${y === stats.selectedYear ? 'selected' : ''}>${y}</option>`)
          .join('')}</select>`
      : '';

  const pluginsHtml = stats.topPlugins.length
    ? stats.topPlugins
        .map(
          (p) => `
        <div class="plugin-tile ${p.usageCount === 0 ? 'unused' : ''}"
          data-plugin-name="${escapeHtml(p.displayName)}"
          data-plugin-usage="${p.usageCount}"
          data-plugin-desc="${escapeHtml(p.description || '')}">
          ${
            p.logoDataUrl
              ? `<img src="${escapeHtml(p.logoDataUrl)}" alt="${escapeHtml(p.displayName)}" />`
              : pluginIconSvg(p.name)
          }
        </div>`,
        )
        .join('')
    : `<span class="empty-note">No plugins detected yet.</span>`;

  const dockHtml = renderAccountDock();

  appEl.innerHTML = `
    <header class="topbar topbar-split">
      ${
        state.previewMode
          ? `<span></span>`
          : `<div class="view-switcher" role="tablist" aria-label="Page">
              <button class="view-pill active" role="tab" aria-selected="true" data-switch-tab="profile">Profile</button>
              <button class="view-pill" role="tab" aria-selected="false" data-switch-tab="usage">Usage</button>
            </div>`
      }
      <div class="topbar-right">
        ${
          state.previewMode
            ? ''
            : `<button class="topbar-btn" id="btn-edit">${ICONS.edit}<span>Edit</span></button>`
        }
        <button class="topbar-btn ${state.previewMode ? 'active' : ''}" id="btn-preview">
          ${ICONS.globe}<span>${state.previewMode ? 'Exit preview' : 'Preview'}</span>
        </button>
        <button class="topbar-btn" id="btn-share">${ICONS.share}<span>Share</span></button>
      </div>
    </header>

    <main class="profile-container">
      <section class="hero">
        <div class="avatar-wrap">
          ${renderAvatar(profile.avatarDataUrl, profile.displayName, 'avatar-fallback')}
        </div>
        <h1 class="hero-name">${escapeHtml(profile.displayName)}</h1>
        <p class="hero-handle">${escapeHtml(profile.handle)}</p>
      </section>

      <section class="stats-pill" aria-label="Profile statistics">
        <div class="stat-cell" data-stat="lifetime">
          <div class="stat-value">${formatTokens(totals.lifetimeTokens)}</div>
          <div class="stat-label">Lifetime tokens</div>
        </div>
        <div class="stat-cell" data-stat="peak" data-sub="${escapeHtml(peakSub)}">
          <div class="stat-value">${formatTokens(totals.peakTokens)}</div>
          <div class="stat-label">${peakLabel}</div>
        </div>
        <div class="stat-cell" data-stat="longest">
          <div class="stat-value">${formatDuration(totals.longestTaskMs)}</div>
          <div class="stat-label">Longest task</div>
        </div>
        <div class="stat-cell" data-stat="longest-streak">
          <div class="stat-value">${formatDays(totals.longestStreak)}</div>
          <div class="stat-label">Longest streak</div>
        </div>
        <div class="stat-cell" data-stat="current-streak">
          <div class="stat-value">${formatDays(totals.currentStreak)}</div>
          <div class="stat-label">Current streak</div>
        </div>
      </section>

      <section class="section">
        <div class="section-header">
          <h2 class="section-title">Token activity</h2>
          <div class="section-controls">
            ${yearControl}
            <div class="mode-tabs" role="tablist" aria-label="Activity mode">
              <button class="mode-tab ${state.heatmapMode === 'daily' ? 'active' : ''}" data-mode="daily">Daily</button>
              <button class="mode-tab ${state.heatmapMode === 'weekly' ? 'active' : ''}" data-mode="weekly">Weekly</button>
              <button class="mode-tab ${state.heatmapMode === 'cumulative' ? 'active' : ''}" data-mode="cumulative">Cumulative</button>
            </div>
          </div>
        </div>
        <div class="heatmap-wrap">
          ${buildHeatmapSvg()}
        </div>
      </section>

      <section class="section">
        <div class="section-header">
          <h2 class="section-title">Top plugins</h2>
        </div>
        <div class="plugins-row">${pluginsHtml}</div>
      </section>

      <section class="section">
        <div class="section-header">
          <h2 class="section-title">Insights</h2>
        </div>
        <div class="insights-list">
          <button class="insight-row" data-insight="models">
            <span class="insight-label">Fast Mode</span>
            <span class="insight-value">${insights.fastModePercent}% of runs</span>
          </button>
          <button class="insight-row" data-insight="reasoning">
            <span class="insight-label">Most used reasoning</span>
            <span class="insight-value">${escapeHtml(reasoningText)}</span>
          </button>
          <button class="insight-row" data-insight="skills">
            <span class="insight-label">Skills explored</span>
            <span class="insight-value">${formatExact(insights.skillsExplored)}</span>
          </button>
          <button class="insight-row" data-insight="skills">
            <span class="insight-label">Total skills used</span>
            <span class="insight-value">${formatExact(insights.totalSkillsUsed)}</span>
          </button>
        </div>
        ${renderInsightDetail()}
      </section>
    </main>

    ${dockHtml}
  `;

  bindEvents();
  renderModal();
}

function bindEvents() {
  const editBtn = document.getElementById('btn-edit');
  if (editBtn) {
    editBtn.addEventListener('click', () => openModal('edit'));
  }

  document.getElementById('btn-preview').addEventListener('click', () => {
    state.previewMode = !state.previewMode;
    state.popoverOpen = false;
    render();
  });

  document.getElementById('btn-share').addEventListener('click', () => openModal('share'));

  document.querySelectorAll('.mode-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.heatmapMode = btn.dataset.mode;
      render();
    });
  });

  const yearSelect = document.getElementById('year-select');
  if (yearSelect) {
    yearSelect.addEventListener('change', async () => {
      const year = Number(yearSelect.value);
      await fetchStats({ year });
    });
  }

  document.querySelectorAll('.insight-row').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.insight;
      state.expandedInsight = state.expandedInsight === key ? null : key;
      render();
    });
  });

  // Stat tooltips
  document.querySelectorAll('.stat-cell').forEach((cell) => {
    cell.addEventListener('mouseenter', (e) => {
      const { totals, conversationCount, totalSteps, activeDays, includeCacheRead } = state.stats;
      const type = cell.dataset.stat;
      let html = '';
      if (type === 'lifetime') {
        html = `<div class="tooltip-title">Lifetime tokens</div>
          <div class="tooltip-row"><span>Input</span><strong>${formatExact(totals.inputTokens)}</strong></div>
          <div class="tooltip-row"><span>Cache read${includeCacheRead ? '' : ' (excl.)'}</span><strong>${formatExact(totals.cacheReadTokens)}</strong></div>
          <div class="tooltip-row"><span>Output</span><strong>${formatExact(totals.outputTokens)}</strong></div>
          <div class="tooltip-row"><span>Conversations</span><strong>${conversationCount}</strong></div>`;
      } else if (type === 'peak') {
        html = `<div class="tooltip-title">Peak tokens</div>
          <div class="tooltip-row"><span>Best day (${totals.peakDay.date || '—'})</span><strong>${formatTokens(totals.peakDay.total)}</strong></div>
          <div class="tooltip-row"><span>Top conv (${totals.peakConversation.date || '—'})</span><strong>${formatTokens(totals.peakConversation.total)}</strong></div>`;
      } else if (type === 'longest') {
        html = `<div class="tooltip-title">Longest continuous task</div>
          <div class="tooltip-row"><span>Duration</span><strong>${formatDuration(totals.longestTaskMs)}</strong></div>
          <div class="tooltip-row"><span>Date</span><strong>${totals.longestTaskDate || '—'}</strong></div>
          <div class="tooltip-row"><span>Total steps</span><strong>${formatExact(totalSteps)}</strong></div>`;
      } else if (type === 'longest-streak') {
        html = `<div class="tooltip-title">Longest streak</div>
          <div class="tooltip-row"><span>Active days</span><strong>${activeDays}</strong></div>`;
      } else {
        html = `<div class="tooltip-title">Current streak</div>
          <div class="tooltip-row"><span>Latest active</span><strong>${state.stats.dateRange.latest || '—'}</strong></div>`;
      }
      showTooltip(e, html);
    });
    cell.addEventListener('mousemove', moveTooltip);
    cell.addEventListener('mouseleave', hideTooltip);
  });

  // Heatmap dot tooltips
  document.querySelectorAll('.heatmap-dot').forEach((dot) => {
    dot.addEventListener('mouseenter', (e) => {
      const tip = dot.dataset.tipType;
      let html = '';
      if (tip === 'daily') {
        const total = Number(dot.dataset.total);
        html = `<div class="tooltip-title">${dot.dataset.date}</div>
          <div class="tooltip-row"><span>Total</span><strong>${formatExact(total)}</strong></div>`;
        if (total > 0) {
          html += `<div class="tooltip-row"><span>Input</span><strong>${formatTokens(dot.dataset.input)}</strong></div>
            <div class="tooltip-row"><span>Cache read</span><strong>${formatTokens(dot.dataset.cache)}</strong></div>
            <div class="tooltip-row"><span>Output</span><strong>${formatTokens(dot.dataset.output)}</strong></div>
            <div class="tooltip-row"><span>Steps / Convs</span><strong>${dot.dataset.steps} / ${dot.dataset.convs}</strong></div>`;
        }
      } else if (tip === 'weekly') {
        html = `<div class="tooltip-title">${dot.dataset.start} → ${dot.dataset.end}</div>
          <div class="tooltip-row"><span>Week total</span><strong>${formatExact(dot.dataset.total)}</strong></div>
          <div class="tooltip-row"><span>Steps</span><strong>${dot.dataset.steps}</strong></div>`;
      } else {
        html = `<div class="tooltip-title">${dot.dataset.date}</div>
          <div class="tooltip-row"><span>Day delta</span><strong>${formatTokens(dot.dataset.total)}</strong></div>
          <div class="tooltip-row"><span>Cumulative</span><strong>${formatExact(dot.dataset.cum)}</strong></div>`;
      }
      showTooltip(e, html);
    });
    dot.addEventListener('mousemove', moveTooltip);
    dot.addEventListener('mouseleave', hideTooltip);
  });

  // Plugin tile tooltips
  document.querySelectorAll('.plugin-tile').forEach((tile) => {
    tile.addEventListener('mouseenter', (e) => {
      const name = tile.dataset.pluginName;
      const usage = Number(tile.dataset.pluginUsage);
      const status = usage > 0 ? `${usage} skill ${usage === 1 ? 'use' : 'uses'}` : 'Installed';
      showTooltip(
        e,
        `<div class="tooltip-title">${escapeHtml(name)}</div><div class="tooltip-row"><span>Activity</span><strong>${status}</strong></div>`,
      );
    });
    tile.addEventListener('mousemove', moveTooltip);
    tile.addEventListener('mouseleave', hideTooltip);
  });

  // Page switcher + bottom-left account chip + popover
  bindSharedEvents();
}

function openModal(kind) {
  state.modal = kind;
  if (kind === 'edit') {
    state.draftAvatar = state.profile.avatarDataUrl || '';
  }
  state.popoverOpen = false;
  render();
}

function closeModal() {
  state.modal = null;
  renderModal();
}

function renderModal() {
  if (!state.modal || !state.profile) {
    modalRootEl.innerHTML = '';
    return;
  }

  if (state.modal === 'edit') {
    modalRootEl.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div class="modal-header">
            <h3 class="modal-title" id="modal-title">Edit profile</h3>
            <button class="modal-close" id="modal-close" aria-label="Close">${ICONS.close}</button>
          </div>
          <form id="edit-form">
            <div class="modal-body">
              <div class="avatar-editor">
                <div class="avatar-preview" id="draft-avatar-preview">
                  ${renderAvatar(state.draftAvatar, state.profile.displayName, '')}
                </div>
                <div class="avatar-actions">
                  <label class="btn">
                    Upload photo
                    <input type="file" id="avatar-file" accept="image/*" hidden />
                  </label>
                  ${
                    state.draftAvatar
                      ? `<button type="button" class="btn btn-danger" id="avatar-remove">Remove</button>`
                      : ''
                  }
                </div>
              </div>
              <div class="field">
                <label class="field-label" for="input-name">Display name</label>
                <input class="field-input" id="input-name" maxlength="80" value="${escapeHtml(state.profile.displayName)}" required />
              </div>
              <div class="field">
                <label class="field-label" for="input-handle">Handle</label>
                <input class="field-input" id="input-handle" maxlength="42" value="${escapeHtml(state.profile.handle)}" required />
              </div>
              <div class="field">
                <label class="field-label" for="input-theme">Theme</label>
                <select class="field-select" id="input-theme">
                  <option value="dark" ${state.profile.theme === 'dark' ? 'selected' : ''}>Dark (Codex)</option>
                  <option value="light" ${state.profile.theme === 'light' ? 'selected' : ''}>Light</option>
                  <option value="system" ${state.profile.theme === 'system' ? 'selected' : ''}>Match Antigravity</option>
                </select>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn" id="modal-cancel">Cancel</button>
              <button type="submit" class="btn btn-primary" id="save-profile-btn">Save</button>
            </div>
          </form>
        </div>
      </div>`;

    wireModalClose();
    const fileInput = document.getElementById('avatar-file');
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await resizeImageToDataUrl(file, 256);
        state.draftAvatar = dataUrl;
        const preview = document.getElementById('draft-avatar-preview');
        if (preview) preview.innerHTML = `<img src="${escapeHtml(dataUrl)}" alt="Preview" />`;
        const existingRemove = document.getElementById('avatar-remove');
        if (!existingRemove) renderModal();
      } catch {
        showToast('Could not read image file');
      }
    });

    const removeBtn = document.getElementById('avatar-remove');
    if (removeBtn) {
      removeBtn.addEventListener('click', () => {
        state.draftAvatar = '';
        renderModal();
      });
    }

    document.getElementById('edit-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const displayName = document.getElementById('input-name').value.trim();
      const handle = document.getElementById('input-handle').value.trim();
      const theme = document.getElementById('input-theme').value;
      const patch = {
        displayName,
        handle,
        theme,
      };
      if (state.draftAvatar !== (state.profile.avatarDataUrl || '')) {
        patch.avatarDataUrl = state.draftAvatar;
        if (state.draftAvatar) {
          try {
            patch.logoDataUrl = await makeCircularLogoDataUrl(state.draftAvatar, 256);
          } catch {
            // Fall back to server writing square PNG if canvas conversion fails.
          }
        }
      }
      await saveProfile(patch);
      closeModal();
      showToast('Profile saved');
    });
    return;
  }

  if (state.modal === 'settings') {
    modalRootEl.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div class="modal-header">
            <h3 class="modal-title" id="modal-title">Settings</h3>
            <button class="modal-close" id="modal-close" aria-label="Close">${ICONS.close}</button>
          </div>
          <div class="modal-body">
            <div class="field">
              <label class="field-label" for="setting-peak">Peak tokens metric</label>
              <select class="field-select" id="setting-peak">
                <option value="day" ${state.profile.peakMode === 'day' ? 'selected' : ''}>Highest single day</option>
                <option value="conversation" ${state.profile.peakMode === 'conversation' ? 'selected' : ''}>Highest single conversation</option>
              </select>
            </div>
            <label class="toggle-row" style="cursor:pointer;">
              <div class="toggle-copy">
                <span class="toggle-title">Include cache read tokens</span>
                <span class="toggle-desc">Matches Codex-scale token totals (input + cache read + output).</span>
              </div>
              <input type="checkbox" id="setting-cache" ${state.profile.includeCacheRead ? 'checked' : ''} style="width:18px;height:18px;accent-color:#3b82f6;" />
            </label>
            <div class="toggle-row">
              <div class="toggle-copy">
                <span class="toggle-title">Local conversation logs</span>
                <span class="toggle-desc">${state.stats ? `${state.stats.conversationCount} conversations · ${formatExact(state.stats.totalSteps)} steps` : 'Click Refresh to scan local logs'}</span>
              </div>
              <button type="button" class="btn" id="btn-rescan" ${state.refreshing ? 'disabled' : ''}>
                ${ICONS.refresh}<span>${state.refreshing ? 'Scanning…' : 'Refresh'}</span>
              </button>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-primary" id="modal-cancel">Done</button>
          </div>
        </div>
      </div>`;

    wireModalClose();
    document.getElementById('setting-peak').addEventListener('change', async (e) => {
      await saveProfile({ peakMode: e.target.value });
      showToast('Updated peak token metric');
    });
    document.getElementById('setting-cache').addEventListener('change', async (e) => {
      await saveProfile({ includeCacheRead: e.target.checked });
      showToast(e.target.checked ? 'Including cache read tokens' : 'Excluding cache read tokens');
    });
    document.getElementById('btn-rescan').addEventListener('click', async () => {
      state.refreshing = true;
      renderModal();
      await fetchStats({ forceRefresh: true });
      if (state.usage) await fetchUsage({ forceRefresh: true });
      state.refreshing = false;
      renderModal();
      showToast('Stats refreshed from local logs');
    });
    return;
  }

  if (state.modal === 'share') {
    modalRootEl.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div class="modal-header">
            <h3 class="modal-title" id="modal-title">Share profile card</h3>
            <button class="modal-close" id="modal-close" aria-label="Close">${ICONS.close}</button>
          </div>
          <div class="modal-body">
            <div class="share-canvas-wrap">
              <canvas id="share-canvas" width="960" height="540"></canvas>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" id="btn-copy-summary">Copy text</button>
            <button type="button" class="btn btn-primary" id="btn-download-png">Download PNG</button>
          </div>
        </div>
      </div>`;

    wireModalClose();
    const canvas = document.getElementById('share-canvas');
    drawShareCard(canvas);

    document.getElementById('btn-copy-summary').addEventListener('click', async () => {
      const text = buildShareText();
      const ok = await copyText(text);
      showToast(ok ? 'Summary copied to clipboard' : 'Copy blocked by iframe sandbox');
    });

    document.getElementById('btn-download-png').addEventListener('click', () => {
      try {
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `antigravity-profile-${state.stats.selectedYear}.png`;
        a.click();
        showToast('PNG card downloaded');
      } catch {
        showToast('Could not export PNG');
      }
    });
    return;
  }

  if (state.modal === 'help') {
    modalRootEl.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div class="modal-header">
            <h3 class="modal-title" id="modal-title">How metrics are calculated</h3>
            <button class="modal-close" id="modal-close" aria-label="Close">${ICONS.close}</button>
          </div>
          <div class="modal-body">
            <div class="help-list">
              <div><strong>Lifetime tokens:</strong> Sum of <code>input_tokens</code>, <code>cache_read_tokens</code> (toggleable in Settings), and <code>output_tokens</code> across all local Antigravity conversation transcripts.</div>
              <div><strong>Peak tokens:</strong> Highest single active day (or highest single conversation, switchable in Settings).</div>
              <div><strong>Longest task:</strong> Longest continuous turn from a user message to the last response step, ignoring idle gaps over 15 minutes.</div>
              <div><strong>Streaks:</strong> Consecutive local calendar days with recorded token activity. Current streak stays active if you were active today or yesterday.</div>
              <div><strong>Insights:</strong> <em>Fast Mode</em> counts flash/lite/mini/fast model runs. <em>Most used reasoning</em> extracts the tier suffix (XHigh / High / Medium / Low). <em>Skills</em> count reads of <code>SKILL.md</code> files.</div>
              <div><strong>Privacy:</strong> 100% local and offline. No data ever leaves your computer.</div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-primary" id="modal-cancel">Got it</button>
          </div>
        </div>
      </div>`;
    wireModalClose();
  }
}

function wireModalClose() {
  const closeBtn = document.getElementById('modal-close');
  const cancelBtn = document.getElementById('modal-cancel');
  const backdrop = document.getElementById('modal-backdrop');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
  if (backdrop) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
  }
}

function makeCircularLogoDataUrl(dataUrl, size) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = reject;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, size, size);
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      resolve(canvas.toDataURL('image/png'));
    };
    img.src = dataUrl;
  });
}

function resizeImageToDataUrl(file, size) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function buildShareText() {
  const { profile, stats } = state;
  const t = stats.totals;
  const ins = stats.insights;
  return [
    `${profile.displayName} (${profile.handle})`,
    `Lifetime tokens: ${formatTokens(t.lifetimeTokens)}`,
    `Peak tokens: ${formatTokens(t.peakTokens)}`,
    `Longest task: ${formatDuration(t.longestTaskMs)}`,
    `Longest streak: ${formatDays(t.longestStreak)} | Current streak: ${formatDays(t.currentStreak)}`,
    `Fast Mode: ${ins.fastModePercent}% · Most used reasoning: ${ins.mostUsedReasoning.label} (${ins.mostUsedReasoning.percent}%)`,
    `Skills explored: ${ins.skillsExplored} · Total skills used: ${ins.totalSkillsUsed}`,
  ].join('\n');
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawShareCard(canvas) {
  const ctx = canvas.getContext('2d');
  const { profile, stats } = state;
  const W = canvas.width;
  const H = canvas.height;

  ctx.fillStyle = '#0f1115';
  ctx.fillRect(0, 0, W, H);

  // Subtle top glow
  const grad = ctx.createRadialGradient(W / 2, 70, 10, W / 2, 70, 380);
  grad.addColorStop(0, 'rgba(59, 130, 246, 0.16)');
  grad.addColorStop(1, 'rgba(15, 17, 21, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 20, 20, W - 40, H - 40, 22);
  ctx.stroke();

  const drawContent = (avatarImg) => {
    // Avatar
    const cx = W / 2;
    const cy = 104;
    const radius = 46;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (avatarImg) {
      ctx.drawImage(avatarImg, cx - radius, cy - radius, radius * 2, radius * 2);
    } else {
      const ag = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
      ag.addColorStop(0, '#2d3748');
      ag.addColorStop(1, '#3b82f6');
      ctx.fillStyle = ag;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      ctx.fillStyle = '#fff';
      ctx.font = '700 28px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initials(profile.displayName), cx, cy + 2);
    }
    ctx.restore();

    // Name & handle
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f3f4f6';
    ctx.font = '700 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(profile.displayName, cx, 190);
    ctx.fillStyle = '#8b93a1';
    ctx.font = '400 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(profile.handle, cx, 218);

    // Stats pill
    const px = 64;
    const py = 248;
    const pw = W - 128;
    const ph = 84;
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, px, py, pw, ph, 16);
    ctx.fill();
    ctx.stroke();

    const items = [
      [formatTokens(stats.totals.lifetimeTokens), 'Lifetime tokens'],
      [formatTokens(stats.totals.peakTokens), 'Peak tokens'],
      [formatDuration(stats.totals.longestTaskMs), 'Longest task'],
      [formatDays(stats.totals.longestStreak), 'Longest streak'],
      [formatDays(stats.totals.currentStreak), 'Current streak'],
    ];
    const colW = pw / 5;
    items.forEach(([val, lbl], i) => {
      const mx = px + colW * i + colW / 2;
      if (i > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.09)';
        ctx.beginPath();
        ctx.moveTo(px + colW * i, py + 18);
        ctx.lineTo(px + colW * i, py + ph - 18);
        ctx.stroke();
      }
      ctx.fillStyle = '#f3f4f6';
      ctx.font = '650 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(val, mx, py + 38);
      ctx.fillStyle = '#8b93a1';
      ctx.font = '400 12.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(lbl, mx, py + 60);
    });

    // Mini heatmap
    const year = stats.selectedYear;
    const dayMap = new Map(stats.daily.map((d) => [d.date, d.total]));
    const maxDaily = Math.max(1, ...stats.daily.filter((d) => d.date.startsWith(`${year}-`)).map((d) => d.total));
    const palette = ['#252931', '#1e3a5f', '#1d4ed8', '#3b82f6', '#60a5fa', '#bfdbfe'];
    const jan1 = new Date(Date.UTC(year, 0, 1));
    const start = new Date(jan1.getTime() - jan1.getUTCDay() * 86400000);
    const dot = 10.5;
    const step = 15.6;
    const hx = (W - 53 * step + 5) / 2;
    const hy = 362;
    for (let w = 0; w < 53; w += 1) {
      for (let r = 0; r < 7; r += 1) {
        const d = new Date(start.getTime() + (w * 7 + r) * 86400000);
        if (d.getUTCFullYear() !== year) continue;
        const val = dayMap.get(d.toISOString().slice(0, 10)) || 0;
        let lvl = 0;
        if (val > 0) {
          const adj = Math.sqrt(val / maxDaily);
          lvl = adj < 0.22 ? 1 : adj < 0.42 ? 2 : adj < 0.64 ? 3 : adj < 0.84 ? 4 : 5;
        }
        ctx.fillStyle = palette[lvl];
        drawRoundedRect(ctx, hx + w * step, hy + r * step, dot, dot, 3);
        ctx.fill();
      }
    }

    // Footer brand line
    ctx.fillStyle = '#626b79';
    ctx.font = '500 12.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      `Fast Mode ${stats.insights.fastModePercent}%  ·  ${stats.insights.mostUsedReasoning.label} ${stats.insights.mostUsedReasoning.percent}%  ·  ${stats.insights.skillsExplored} skills explored`,
      64,
      H - 36,
    );
    ctx.textAlign = 'right';
    ctx.fillText(`Antigravity Profile · ${year}`, W - 64, H - 36);
  };

  if (profile.avatarDataUrl) {
    const img = new Image();
    img.onload = () => drawContent(img);
    img.onerror = () => drawContent(null);
    img.src = profile.avatarDataUrl;
  } else {
    drawContent(null);
  }
}

document.addEventListener('click', (e) => {
  if (!state.popoverOpen) return;
  const dock = document.getElementById('account-dock');
  if (dock && !dock.contains(e.target)) {
    state.popoverOpen = false;
    render();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state.modal) closeModal();
    else if (state.popoverOpen) {
      state.popoverOpen = false;
      render();
    }
  }
});

// --- MCP App Bridge ---
const mcpApp = new App({ name: 'Antigravity Profile', version: '1.0.0' }, {});

async function fetchStats(args = {}, opts = {}) {
  try {
    const res = await mcpApp.callServerTool({
      name: 'app_get_profile_stats',
      arguments: args,
    });
    if (res?.structuredContent?.profile && res?.structuredContent?.stats) {
      state.profile = res.structuredContent.profile;
      state.stats = res.structuredContent.stats;
      render();
    }
  } catch (err) {
    if (!opts.quiet) showToast(`Failed to refresh stats: ${err?.message || err}`);
  }
}

async function fetchUsage(args = {}, opts = {}) {
  state.usageLoading = true;
  if (!opts.quiet || !state.usage) render();
  try {
    const res = await mcpApp.callServerTool({
      name: 'app_get_usage',
      arguments: args,
    });
    if (res?.structuredContent?.profile) state.profile = res.structuredContent.profile;
    if (res?.structuredContent?.usage) state.usage = res.structuredContent.usage;
  } catch (err) {
    if (!opts.quiet) showToast(`Failed to load usage: ${err?.message || err}`);
  } finally {
    state.usageLoading = false;
    render();
  }
}

async function saveProfile(patch) {
  try {
    const res = await mcpApp.callServerTool({
      name: 'app_save_profile',
      arguments: patch,
    });
    if (res?.structuredContent?.profile && res?.structuredContent?.stats) {
      state.profile = res.structuredContent.profile;
      state.stats = res.structuredContent.stats;
      render();
    }
    if (typeof patch.includeCacheRead === 'boolean' && state.usage) {
      await fetchUsage({ includeCacheRead: patch.includeCacheRead });
    }
  } catch (err) {
    showToast(`Failed to save profile: ${err?.message || err}`);
  }
}

function applyHostContext(ctx) {
  if (!ctx) return;
  if (ctx.theme) {
    state.hostTheme = ctx.theme;
    applyDocumentTheme(ctx.theme);
  }
  if (ctx.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
  applyTheme();
}

// Register handlers BEFORE connect()
mcpApp.ontoolresult = (result) => {
  const sc = result?.structuredContent;
  if (sc?.profile && sc?.stats) {
    state.profile = sc.profile;
    state.stats = sc.stats;
    if (sc.usage) state.usage = sc.usage;
    render();
    // Refresh stale slices silently in the background without blocking first paint
    if (sc.statsStale) {
      fetchStats({}, { quiet: true });
    }
    if (sc.usageStale || !sc.usage) {
      fetchUsage({}, { quiet: true });
    }
  } else {
    fetchStats();
    fetchUsage({}, { quiet: true });
  }
};

mcpApp.onhostcontextchanged = (ctx) => applyHostContext(ctx);

async function boot() {
  try {
    await mcpApp.connect();
    applyHostContext(mcpApp.getHostContext());
    setTimeout(() => {
      if (!state.stats) fetchStats();
      if (!state.usage && !state.usageLoading) fetchUsage();
    }, 300);
  } catch (err) {
    appEl.innerHTML = `<div class="loading-state"><p>Failed to connect to Antigravity host: ${escapeHtml(err?.message || err)}</p></div>`;
  }
}

boot();
