import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildUsagePayload, matchModelToGroup } from '../src/usage.mjs';

test('matchModelToGroup maps Gemini and Claude/GPT families cleanly', () => {
  assert.equal(matchModelToGroup('gemini-4-hydrogen-high', 'Gemini Models'), true);
  assert.equal(matchModelToGroup('gemini-3.8-flash-high', 'Gemini Models'), true);
  assert.equal(matchModelToGroup('claude-sonnet-5-5-medium', 'Gemini Models'), false);
  assert.equal(matchModelToGroup('claude-sonnet-5-5-medium', 'Claude and GPT models'), true);
  assert.equal(matchModelToGroup('gpt-5-high', 'Claude and GPT models'), true);
  assert.equal(matchModelToGroup('gemini-4-neon-high', 'Claude and GPT models'), false);
});

test('buildUsagePayload computes window tokens and estimated capacity accurately', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-usage-test-'));
  const logDir = path.join(tmp, 'brain', 'c1', '.system_generated', 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  fs.writeFileSync(
    path.join(logDir, 'transcript.jsonl'),
    [
      // Inside 5h window (14:00Z - 19:00Z)
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-18T16:00:00Z',
        model: 'gemini-4-hydrogen-high',
        input_tokens: 1000,
        cache_read_tokens: 4000,
        output_tokens: 500,
      }),
      // Outside 5h window, inside weekly window (2026-12-14 - 2026-12-21)
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-16T10:00:00Z',
        model: 'gemini-4-neon-high',
        input_tokens: 2000,
        cache_read_tokens: 2000,
        output_tokens: 500,
      }),
      // Different model group (Claude) — must NOT count into Gemini
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-18T16:10:00Z',
        model: 'claude-sonnet-5-5-medium',
        input_tokens: 9999,
        cache_read_tokens: 0,
        output_tokens: 1,
      }),
    ].join('\n') + '\n',
    'utf8',
  );

  const raw = {
    status: 'SUCCESS',
    command: {
      data: {
        description: 'Quota test',
        groups: [
          {
            name: 'Gemini Models',
            description: 'Models within this group: Gemini 4 Neon, Gemini 4 Hydrogen',
            buckets: [
              {
                id: 'gemini-weekly',
                name: 'Weekly Limit Remaining',
                window: 'weekly',
                remaining_fraction: 0.9, // 10% used
                reset_time: '2026-12-21T07:00:00Z',
              },
              {
                id: 'gemini-5h',
                name: 'Five Hour Limit Remaining',
                window: '5h',
                remaining_fraction: 0.75, // 25% used
                reset_time: '2026-12-18T19:00:00Z',
              },
            ],
          },
          {
            name: 'Claude and GPT models',
            description: 'Models within this group: Claude Opus 5.5',
            buckets: [
              {
                id: '3p-5h',
                name: 'Five Hour Limit Remaining',
                window: '5h',
                remaining_fraction: 1,
              },
            ],
          },
        ],
      },
    },
  };

  const payload = buildUsagePayload(raw, {
    antigravityDir: tmp,
    includeCacheRead: true,
    nowMs: Date.parse('2026-12-18T17:00:00Z'),
  });

  const gemini = payload.groups[0];
  const fiveH = gemini.buckets[0]; // sorted 5h first
  const weekly = gemini.buckets[1];

  assert.equal(fiveH.window, '5h');
  assert.equal(fiveH.remainingPercent, 75);
  assert.equal(fiveH.tokensUsed.total, 5500);
  assert.equal(fiveH.estimatedTotalTokens, 22000); // 5500 / 0.25
  assert.equal(fiveH.estimatedRemainingTokens, 16500);

  assert.equal(weekly.window, 'weekly');
  assert.equal(weekly.remainingPercent, 90);
  assert.equal(weekly.tokensUsed.total, 10000); // 5500 + 4500
  assert.equal(weekly.estimatedTotalTokens, 100000); // 10000 / 0.10
  assert.equal(weekly.tokensUsed.perModel.length, 2);

  // Untouched 100% bucket must return null estimate
  const claude = payload.groups[1];
  assert.equal(claude.buckets[0].estimatedTotalTokens, null);
  assert.equal(claude.buckets[0].estimatedRemainingTokens, null);

  fs.rmSync(tmp, { recursive: true, force: true });
});
