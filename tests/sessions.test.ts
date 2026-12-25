import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { formatSessions, opencodeDbPath, readClaudeSessions, readOpencodeSessions, repoLabel } from '../src/core/sessions.ts';
import { makeCtx, makeHome, write } from './helpers.ts';

const NOW = Date.parse('2026-12-13T12:00:00Z');

test('sessions: Claude solo lista procesos vivos y saca rama y última acción del transcript', () => {
  const home = makeHome();
  const cwd = '/work/acme/web/.claude/worktrees/foo';
  const id = 'abc-123';
  write(join(home, '.claude', 'sessions', '1.json'), JSON.stringify({ pid: 1, sessionId: id, cwd, name: 'foo', status: 'waiting', statusUpdatedAt: NOW - 5 * 60000, hostSessionId: 'local_abc-1' }));
  write(join(home, '.claude', 'sessions', '2.json'), JSON.stringify({ pid: 2, sessionId: 'muerta', cwd, status: 'busy' }));
  write(join(home, '.claude', 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'), `${id}.jsonl`), [
    JSON.stringify({ type: 'user', gitBranch: 'feat/x', message: { content: 'hola' } }),
    JSON.stringify({ type: 'assistant', gitBranch: 'feat/x', message: { content: [{ type: 'tool_use', name: 'Bash', input: { description: 'Ejecuta los tests' } }] } }),
  ].join('\n'));
  const { sessions } = readClaudeSessions(makeCtx(home), { isAlive: (pid) => pid === 1 });
  assert.equal(sessions.length, 1);
  assert.deepEqual([sessions[0]!.status, sessions[0]!.branch, sessions[0]!.last], ['waiting', 'feat/x', 'Bash: Ejecuta los tests']);
  assert.equal(sessions[0]!.hostSessionId, 'local_abc-1');
  const text = formatSessions({ sessions, errors: [] }, NOW);
  assert.match(text, /claude\s+esperando 5 min\s+web @ feat\/x · foo/);
  assert.match(text, /↳ Bash: Ejecuta los tests/);
});

test('sessions: OpenCode lee la base en solo lectura y distingue trabajando, esperando y libre', () => {
  const home = makeHome();
  const ctx = makeCtx(home);
  const file = opencodeDbPath(ctx);
  mkdirSync(join(file, '..'), { recursive: true });
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  const db = new DatabaseSync(file);
  db.exec(`create table session_v2 (id text, title text, directory text, model text, parent_id text, time_archived integer,
    time_updated integer, time_busy integer, time_idle integer);
    create table session_part (session_id text, type text, data text, time_updated integer);`);
  const ins = db.prepare('insert into session_v2 values (?, ?, ?, ?, null, null, ?, ?, ?)');
  ins.run('a', 'Revisión', '/p/web', '{"id":"gpt-x"}', NOW - 1000, NOW - 1000, NOW - 9000);
  ins.run('b', 'Pregunta', '/p/web', '{}', NOW - 2000, NOW - 2000, null);
  ins.run('c', 'Vieja', '/p/web', '{}', NOW - 3000, NOW - 9000, NOW - 3000);
  ins.run('d', 'Fuera de plazo', '/p/web', '{}', NOW - 30 * 86_400_000, null, null);
  const part = db.prepare('insert into session_part values (?, ?, ?, ?)');
  part.run('a', 'tool', JSON.stringify({ name: 'read', state: { status: 'completed', input: { path: 'src/a.ts' } } }), NOW);
  part.run('b', 'tool', JSON.stringify({ name: 'question', state: { status: 'running' } }), NOW);
  db.close();

  const { sessions, errors } = readOpencodeSessions(ctx, { now: NOW, opencodeRunning: true });
  assert.deepEqual(errors, []);
  assert.deepEqual(sessions.map((s) => [s.id, s.status]), [['a', 'busy'], ['b', 'waiting'], ['c', 'idle']]);
  assert.equal(sessions[0]!.last, 'read: src/a.ts');
  assert.equal(sessions[0]!.model, 'gpt-x');
  const stopped = readOpencodeSessions(ctx, { now: NOW, opencodeRunning: false }).sessions;
  assert.equal(stopped.find((s) => s.id === 'a')!.status, 'idle');
});

test('sessions: una sesión libre de Claude solo sale finalizada si el resumen vigente de la app lo dice', () => {
  const home = makeHome();
  const summary = { status_category: 'completed', needs_action: '', summarizes_uuid: 'u1' };
  const cases: [string, string, unknown, true | undefined][] = [
    ['fin', 'idle', summary, true],
    ['trabajando', 'busy', summary, undefined],
    ['bloqueada', 'idle', { ...summary, status_category: 'blocked' }, undefined],
    ['pendiente', 'idle', { ...summary, needs_action: 'elegir opción' }, undefined],
    ['pregunta', 'idle', { ...summary, asks_user: true }, undefined],
    ['antiguo', 'idle', { ...summary, summarizes_uuid: 'u0' }, undefined],
    ['sin-resumen', 'idle', undefined, undefined],
  ];
  cases.forEach(([name, status, postTurnSummary], i) => {
    write(join(home, '.claude', 'sessions', `${i + 1}.json`), JSON.stringify({ pid: i + 1, sessionId: name, cwd: '/p', name, status, statusUpdatedAt: NOW, hostSessionId: `local_${name}` }));
    write(join(home, 'Library', 'Application Support', 'Claude', 'claude-code-sessions', 'a', 'b', `local_${name}.json`), JSON.stringify({ lastAssistantUuid: 'u1', postTurnSummary }));
  });
  const { sessions } = readClaudeSessions(makeCtx(home), { isAlive: () => true });
  for (const [name, , , done] of cases) assert.equal(sessions.find((s) => s.name === name)!.done, done, name);
  assert.match(formatSessions({ sessions: sessions.filter((s) => s.done), errors: [] }, NOW), /finalizada 0 min/);
});

test('sessions: OpenCode marca finalizada solo la sesión libre que acabó bien', () => {
  const ctx = makeCtx(makeHome());
  const file = opencodeDbPath(ctx);
  mkdirSync(join(file, '..'), { recursive: true });
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  const db = new DatabaseSync(file);
  db.exec(`create table session_v2 (id text, title text, directory text, model text, parent_id text, time_archived integer,
    time_updated integer, time_busy integer, time_idle integer, idle_outcome text);
    create table session_part (session_id text, type text, data text, time_updated integer);`);
  const ins = db.prepare("insert into session_v2 values (?, '', '/p', '{}', null, null, ?, ?, ?, ?)");
  ins.run('ok', NOW - 1, NOW - 9, NOW - 1, 'succeeded');
  ins.run('cortada', NOW - 2, NOW - 9, NOW - 2, 'interrupted');
  ins.run('otra-vez', NOW - 3, NOW - 3, NOW - 9, 'succeeded');
  db.close();
  for (const opencodeRunning of [true, false]) {
    const { sessions } = readOpencodeSessions(ctx, { now: NOW, opencodeRunning });
    assert.deepEqual(sessions.map((s) => [s.id, s.done]), [['ok', true], ['cortada', undefined], ['otra-vez', undefined]]);
  }
});

test('sessions: sin datos no falla', () => {
  const ctx = makeCtx(makeHome());
  assert.deepEqual(readClaudeSessions(ctx).sessions, []);
  assert.deepEqual(readOpencodeSessions(ctx).sessions, []);
  assert.match(formatSessions({ sessions: [], errors: [] }), /Sin sesiones vivas/);
});

test('sessions: repoLabel quita worktrees y carpetas genéricas', () => {
  assert.equal(repoLabel('/x/ai-toolkit/repo/.claude/worktrees/w'), 'ai-toolkit');
  assert.equal(repoLabel('/x/web-front/'), 'web-front');
});
