import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  StatsScanner,
  loadProfileConfig,
  saveProfileConfig,
  normalizeHandle,
} from '../src/stats.mjs';

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeTranscript(root, convId, lines) {
  const dir = path.join(root, 'brain', convId, '.system_generated', 'logs');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'transcript.jsonl'),
    lines.map((o) => JSON.stringify(o)).join('\n') + '\n',
    'utf8',
  );
}

test('computes tokens, streaks, peak day/conv, task duration, models, skills, and plugins', () => {
  const tmp = makeTempDir('ag-profile-test-');
  const pluginsDir = path.join(tmp, 'plugins');
  const myPluginDir = path.join(pluginsDir, 'superpowers');
  fs.mkdirSync(myPluginDir, { recursive: true });
  fs.writeFileSync(
    path.join(myPluginDir, 'plugin.json'),
    JSON.stringify({ name: 'superpowers', displayName: 'Superpowers', description: 'Workflow skills' }),
    'utf8',
  );

  // Conv 1: active on 2026-12-16 and 2026-12-17, with a 10m task and a 2h overnight gap ignored
  writeTranscript(tmp, 'conv-1', [
    { type: 'USER_INPUT', created_at: '2026-12-16T03:00:00Z' },
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-16T03:05:00Z',
      model: 'gemini-4-hydrogen-high',
      input_tokens: 1000,
      cache_read_tokens: 5000,
      output_tokens: 200,
      tool_calls: [
        {
          name: 'read_file',
          args: {
            Path: '"C:\\\\Users\\\\Test\\\\.gemini\\\\config\\\\plugins\\\\superpowers\\\\skills\\\\brainstorming\\\\SKILL.md"',
          },
        },
      ],
    },
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-16T03:10:00Z',
      model: 'gemini-4-hydrogen-high',
      input_tokens: 500,
      cache_read_tokens: 1000,
      output_tokens: 100,
    },
    // Idle 3h gap — must NOT be counted as task duration
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-16T06:10:00Z',
      model: 'gemini-3.8-flash-high',
      input_tokens: 200,
      cache_read_tokens: 0,
      output_tokens: 50,
    },
    // Next day
    { type: 'USER_INPUT', created_at: '2026-12-17T04:00:00Z' },
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-17T04:02:00Z',
      model: 'gemini-4-hydrogen-medium',
      input_tokens: 300,
      cache_read_tokens: 100,
      output_tokens: 50,
      tool_calls: [
        {
          name: 'read_file',
          args: { Path: 'C:\\Users\\Test\\.gemini\\config\\plugins\\superpowers\\skills\\writing-plans\\SKILL.md' },
        },
      ],
    },
  ]);

  // Conv 2: active on 2026-12-18 (today)
  writeTranscript(tmp, 'conv-2', [
    { type: 'USER_INPUT', created_at: '2026-12-18T05:00:00Z' },
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-18T05:12:00Z',
      model: 'gemini-4-hydrogen-high',
      input_tokens: 400,
      cache_read_tokens: 200,
      output_tokens: 100,
      tool_calls: [
        {
          name: 'read_file',
          args: { Path: 'C:\\Users\\Test\\.gemini\\config\\plugins\\superpowers\\skills\\brainstorming\\SKILL.md' },
        },
      ],
    },
  ]);

  const scanner = new StatsScanner({
    antigravityDir: tmp,
    pluginsDir,
    timeZone: 'Asia/Ho_Chi_Minh',
  });

  const stats = scanner.scan({ todayKey: '2026-12-18', includeCacheRead: true, peakMode: 'day' });
  assert.equal(stats.conversationCount, 2);
  assert.equal(stats.totals.inputTokens, 2400);
  assert.equal(stats.totals.cacheReadTokens, 6300);
  assert.equal(stats.totals.outputTokens, 500);
  assert.equal(stats.totals.lifetimeTokens, 9200);
  assert.equal(stats.totals.peakDay.date, '2026-12-16');
  assert.equal(stats.totals.peakTokens, 8050);
  assert.equal(stats.totals.longestStreak, 3);
  assert.equal(stats.totals.currentStreak, 3);
  // Longest continuous task is 12 minutes in conv-2
  assert.equal(stats.totals.longestTaskMs, 12 * 60 * 1000);
  assert.equal(stats.insights.fastModePercent, 20); // 1 of 5 model runs is flash
  assert.equal(stats.insights.mostUsedReasoning.label, 'High');
  assert.equal(stats.insights.mostUsedReasoning.percent, 80); // 4 of 5 are high
  assert.equal(stats.insights.skillsExplored, 2);
  assert.equal(stats.insights.totalSkillsUsed, 3);
  assert.equal(stats.topPlugins[0].name, 'superpowers');
  assert.equal(stats.topPlugins[0].usageCount, 3);

  // Exclude cache_read_tokens
  const noCache = scanner.scan({ todayKey: '2026-12-18', includeCacheRead: false, peakMode: 'conversation' });
  assert.equal(noCache.totals.lifetimeTokens, 2900);
  assert.equal(noCache.totals.peakConversation.id, 'conv-1');
  assert.equal(noCache.totals.peakTokens, 2400);

  fs.rmSync(tmp, { recursive: true, force: true });
});

test('current streak resets to 0 when latest active day is before yesterday', () => {
  const tmp = makeTempDir('ag-profile-streak-');
  writeTranscript(tmp, 'old-conv', [
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-10T05:00:00Z',
      model: 'gemini-4-hydrogen-high',
      input_tokens: 100,
      cache_read_tokens: 0,
      output_tokens: 50,
    },
    {
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-11T05:00:00Z',
      model: 'gemini-4-hydrogen-high',
      input_tokens: 100,
      cache_read_tokens: 0,
      output_tokens: 50,
    },
  ]);

  const scanner = new StatsScanner({ antigravityDir: tmp, pluginsDir: path.join(tmp, 'none'), timeZone: 'UTC' });
  const stats = scanner.scan({ todayKey: '2026-12-18' });
  assert.equal(stats.totals.longestStreak, 2);
  assert.equal(stats.totals.currentStreak, 0);

  fs.rmSync(tmp, { recursive: true, force: true });
});

test('saves and loads profile config safely', () => {
  const tmp = makeTempDir('ag-profile-cfg-');
  const initial = loadProfileConfig(tmp);
  assert.equal(initial.handle, '@developer');

  const saved = saveProfileConfig(tmp, {
    displayName: 'Alice Developer',
    handle: '  my handle ',
    peakMode: 'conversation',
    includeCacheRead: false,
    avatarDataUrl: 'javascript:alert(1)', // rejected
  });
  assert.equal(saved.displayName, 'Alice Developer');
  assert.equal(saved.handle, '@myhandle');
  assert.equal(saved.peakMode, 'conversation');
  assert.equal(saved.includeCacheRead, false);
  assert.equal(saved.avatarDataUrl, '');

  const reloaded = loadProfileConfig(tmp);
  assert.deepEqual(reloaded, saved);
  assert.equal(normalizeHandle('@@hello'), '@hello');

  fs.rmSync(tmp, { recursive: true, force: true });
});
