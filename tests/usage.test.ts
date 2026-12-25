import assert from 'node:assert/strict';
import { chmodSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { formatUsage, readClaudeUsage, readCodexUsage, readCopilotUsage, readUsage } from '../src/core/usage.ts';
import { makeCtx, makeHome, write } from './helpers.ts';

const NOW = Date.parse('2026-12-13T01:00:00Z');
const epoch = (iso: string) => Math.floor(Date.parse(iso) / 1000);

function codexLine(primary: number, secondary: number, resetsPrimary = '2026-12-13T04:00:00Z') {
  return JSON.stringify({
    timestamp: '2026-12-13T00:50:00Z',
    type: 'event_msg',
    payload: {
      type: 'token_count',
      rate_limits: {
        primary: { used_percent: primary, window_minutes: 300, resets_at: epoch(resetsPrimary) },
        secondary: { used_percent: secondary, window_minutes: 10080, resets_at: epoch('2026-12-18T00:00:00Z') },
      },
    },
  });
}

test('usage: sin datos de ninguna herramienta no pide ceder', () => {
  const ctx = makeCtx(makeHome());
  const list = readUsage(ctx, NOW);
  assert.deepEqual(list.map((u) => [u.tool, u.available, u.handOff]), [
    ['claude', false, false],
    ['codex', false, false],
    ['opencode', false, false],
    ['copilot', false, false],
  ]);
});

test('usage: Claude lee el fichero del plugin y aplica 85 % / 95 %', () => {
  const home = makeHome();
  write(join(home, '.aitk', 'usage', 'claude.json'), JSON.stringify({
    tool: 'claude',
    updatedAt: '2026-12-13T00:55:00Z',
    windows: [
      { kind: 'five_hour', percentUsed: 85, resetsAt: '2026-12-13T03:00:00Z' },
      { kind: 'seven_day', percentUsed: 94, resetsAt: '2026-12-18T00:00:00Z' },
    ],
  }));
  const u = readClaudeUsage(makeCtx(home), NOW);
  assert.equal(u.available, true);
  assert.deepEqual(u.windows.map((w) => [w.kind, w.overThreshold]), [['five_hour', true], ['seven_day', false]]);
  assert.equal(u.handOff, true);
});

test('usage: una ventana ya reiniciada se descarta', () => {
  const home = makeHome();
  write(join(home, '.aitk', 'usage', 'claude.json'), JSON.stringify({
    windows: [{ kind: 'five_hour', percentUsed: 99, resetsAt: '2026-12-13T00:30:00Z' }],
  }));
  const u = readClaudeUsage(makeCtx(home), NOW);
  assert.deepEqual(u.windows, []);
  assert.equal(u.handOff, false);
});

test('usage: Codex toma la última lectura del rollout más reciente', () => {
  const home = makeHome();
  const old = join(home, '.codex', 'sessions', '2026', '12', '12', 'rollout-a.jsonl');
  const recent = join(home, '.codex', 'sessions', '2026', '12', '13', 'rollout-b.jsonl');
  write(old, `${codexLine(99, 99)}\n`);
  write(recent, `{"type":"session_meta"}\n${codexLine(40, 10)}\n${codexLine(87, 20)}\n{"type":"response_item"}\n`);
  utimesSync(old, new Date(NOW - 3600_000), new Date(NOW - 3600_000));
  const u = readCodexUsage(makeCtx(home), NOW);
  assert.equal(u.available, true);
  assert.deepEqual(u.windows.map((w) => [w.kind, w.percentUsed]), [['five_hour', 87], ['seven_day', 20]]);
  assert.equal(u.handOff, true);
  assert.match(formatUsage([u], NOW), /codex\s+5 h 87 % ⚠ ≥85 .*→ cede el relevo/);
});

test('usage: Codex lee también los rollouts archivados si son los más recientes', () => {
  const home = makeHome();
  const live = join(home, '.codex', 'sessions', '2026', '12', '12', 'rollout-a.jsonl');
  const archived = join(home, '.codex', 'archived_sessions', 'rollout-b.jsonl');
  write(live, `${codexLine(10, 80)}\n`);
  write(archived, `${codexLine(92, 14)}\n`);
  utimesSync(live, new Date(NOW - 7200_000), new Date(NOW - 7200_000));
  utimesSync(archived, new Date(NOW - 600_000), new Date(NOW - 600_000));
  const u = readCodexUsage(makeCtx(home), NOW);
  assert.deepEqual(u.windows.map((w) => [w.kind, w.percentUsed]), [['five_hour', 92], ['seven_day', 14]]);
});

test('usage: respeta CODEX_HOME', () => {
  const home = makeHome();
  write(join(home, 'otro', 'sessions', '2026', '12', '13', 'r.jsonl'), `${codexLine(10, 96)}\n`);
  const u = readCodexUsage(makeCtx(home, { env: { CODEX_HOME: join(home, 'otro') } }), NOW);
  assert.deepEqual(u.windows.map((w) => [w.kind, w.overThreshold]), [['five_hour', false], ['seven_day', true]]);
});

function fakeGh(home: string, body: string) {
  const bin = join(home, '.local', 'bin', 'gh');
  // PATH de los tests solo tiene este directorio: el script usa printf, que es interno de sh.
  write(bin, `#!/bin/sh\nprintf '%s\\n' '${body}'\n`);
  chmodSync(bin, 0o755);
}

test('usage: Copilot lee el cupo mensual con gh y avisa al 95 %', () => {
  const home = makeHome();
  fakeGh(home, JSON.stringify({
    copilot_plan: 'enterprise',
    quota_reset_date: '2027-01-01',
    quota_snapshots: { premium_interactions: { percent_remaining: 4.5, unlimited: false, timestamp_utc: '2026-12-13T00:40:00Z' } },
  }));
  const u = readCopilotUsage(makeCtx(home), NOW);
  assert.equal(u.available, true);
  assert.deepEqual(u.windows.map((w) => [w.kind, w.percentUsed, w.overThreshold]), [['monthly', 95.5, true]]);
  assert.match(formatUsage([u], NOW), /copilot\s+mensual 95\.5 % ⚠ ≥95/);
});

test('usage: Copilot sin gh no rompe ni pide ceder', () => {
  const u = readCopilotUsage(makeCtx(makeHome()), NOW);
  assert.equal(u.available, false);
  assert.equal(u.handOff, false);
});
