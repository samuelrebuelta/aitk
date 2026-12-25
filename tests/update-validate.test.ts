import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { findBlock, removeBlock, renderBlock, upsertBlock } from '../src/core/blocks.ts';
import { loadToolkit } from '../src/core/definitions.ts';
import { parseJsonc } from '../src/core/jsonc.ts';
import { updateRepo } from '../src/core/update.ts';
import { validateRepo } from '../src/core/validate.ts';
import { copyRepo, makeCtx, makeHome, read, tempDir, write } from './helpers.ts';

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }).trim();
}

function remoteWithClone() {
  const base = tempDir();
  const remote = join(base, 'remote.git');
  git(base, 'init', '--bare', '-b', 'main', remote);
  const seed = copyRepo();
  git(seed, 'init', '-b', 'main');
  git(seed, 'add', '.');
  git(seed, 'commit', '-m', 'inicial');
  git(seed, 'remote', 'add', 'origin', remote);
  git(seed, 'push', '-u', 'origin', 'main');
  const local = join(base, 'local');
  git(base, 'clone', remote, local);
  const env = { HOME: makeHome(), PATH: process.env.PATH ?? '', AITK_NO_APP_DETECT: '1', GIT_CONFIG_NOSYSTEM: '1' };
  return { seed, local, ctx: makeCtx(env.HOME, { repoRoot: local, path: env.PATH }) };
}

describe('update', () => {
  it('hace fast-forward y muestra los cambios', () => {
    const { seed, ctx } = remoteWithClone();
    write(join(seed, 'config', 'instructions.md'), `${read(join(seed, 'config', 'instructions.md'))}\n<!-- cambio -->\n`);
    git(seed, 'commit', '-am', 'cambio remoto');
    git(seed, 'push');
    const r = updateRepo(ctx);
    assert.equal(r.ok, true, r.messages.join('\n'));
    assert.equal(r.changed, true);
    assert.match(r.log, /cambio remoto/);
  });

  it('no actualiza si hay cambios locales sin commitear', () => {
    const { local, ctx } = remoteWithClone();
    write(join(local, 'config', 'defaults.yaml'), 'cliLink: false\n');
    const r = updateRepo(ctx);
    assert.equal(r.ok, false);
    assert.match(r.messages[0]!, /cambios locales/);
    assert.equal(read(join(local, 'config', 'defaults.yaml')), 'cliLink: false\n');
  });

  it('no fuerza nada si las ramas han divergido', () => {
    const { seed, local, ctx } = remoteWithClone();
    write(join(seed, 'a.txt'), 'remoto\n');
    git(seed, 'add', '.');
    git(seed, 'commit', '-m', 'remoto');
    git(seed, 'push');
    write(join(local, 'b.txt'), 'local\n');
    git(local, 'add', '.');
    git(local, 'commit', '-m', 'local');
    const r = updateRepo(ctx);
    assert.equal(r.ok, false);
    assert.match(r.messages[0]!, /divergido/);
  });
});

describe('validate', () => {
  it('el repositorio real es válido', () => {
    const ctx = makeCtx(makeHome());
    const r = validateRepo(ctx, loadToolkit(ctx));
    assert.deepEqual(r.errors, []);
  });

  it('detecta enlaces rotos, secretos versionados y rutas personales', () => {
    const repo = copyRepo();
    write(join(repo, 'docs', 'x.md'), `[roto](no-existe.md)\nruta ${'/Users'}/alguien/proyecto/\n`);
    write(join(repo, 'config', 'leak.yaml'), `token: "${'ghp_'}${'a'.repeat(36)}"\n`);
    const ctx = makeCtx(makeHome(), { repoRoot: repo });
    const r = validateRepo(ctx, loadToolkit(ctx));
    assert.ok(r.errors.some((e) => e.includes('enlace roto')));
    assert.ok(r.errors.some((e) => e.includes('token de GitHub')));
    assert.ok(r.warnings.some((w) => w.includes('ruta absoluta personal')));
  });
});

describe('utilidades', () => {
  it('los bloques se insertan una vez, se actualizan y se retiran sin tocar el resto', () => {
    const original = '# A\n\ntexto\n';
    const b1 = renderBlock('uno');
    const once = upsertBlock(original, b1);
    assert.equal(upsertBlock(once, b1), once);
    const updated = upsertBlock(once, renderBlock('dos'));
    assert.ok(updated.includes('dos') && !updated.includes('uno'));
    assert.equal(removeBlock(updated), original);
    assert.equal(findBlock(`${b1}\n${b1}`), 'duplicated');
  });

  it('JSONC: tolera comentarios para leer pero marca el fichero como no editable', () => {
    const doc = parseJsonc('{\n // c\n "a": "http://x", /* b */ "b": [1,],\n}');
    assert.equal(doc.editable, false);
    assert.equal(doc.data.a, 'http://x');
    assert.equal(parseJsonc('{"a":1}').editable, true);
  });
});

describe('evals', () => {
  it('carga los casos del repositorio y cada skill con caso existe', async () => {
    const { loadActivationCases } = await import('../src/core/evals.ts');
    const { loadToolkit } = await import('../src/core/definitions.ts');
    const { makeCtx, makeHome, REPO } = await import('./helpers.ts');
    const names = new Set(loadToolkit(makeCtx(makeHome())).skills.map((s) => s.name));
    const cases = loadActivationCases(REPO);
    assert.ok(cases.length >= names.size);
    for (const c of cases) assert.ok(names.has(c.skill), `skill inexistente en evals/activation.yaml: ${c.skill}`);
    for (const n of names) assert.ok(cases.some((c) => c.skill === n && c.expect), `falta un caso de activación para ${n}`);
  });

  it('interpreta la salida stream-json', async () => {
    const { parseStream } = await import('../src/core/evals.ts');
    const out = [
      JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'aitk-debug' } }] } }),
      'ruido',
      JSON.stringify({ type: 'result', result: 'hecho', total_cost_usd: 0.12 }),
    ].join('\n');
    assert.deepEqual(parseStream(out), { skills: ['aitk-debug'], text: 'hecho', costUsd: 0.12 });
  });
});
