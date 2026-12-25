import assert from 'node:assert/strict';
import { chmodSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { doctor } from '../src/core/doctor.ts';
import { install, sync, uninstall } from '../src/core/operations.ts';
import { run } from '../src/core/detect.ts';
import { loadPlugins, MARKETPLACE } from '../src/core/plugins.ts';
import { load, makeCtx, makeHome, read, REPO, write } from './helpers.ts';

/**
 * `claude` falso: guarda el estado en $HOME/fake-claude.json y anota cada llamada en
 * $HOME/fake-claude.log. Responde a los listados con --json como la CLI real.
 */
function fakeClaude(home: string): void {
  const bin = join(home, '.local', 'bin', 'claude');
  write(
    bin,
    `#!${process.execPath}
const fs = require('node:fs');
const state = process.env.HOME + '/fake-claude.json';
const s = fs.existsSync(state) ? JSON.parse(fs.readFileSync(state, 'utf8')) : { markets: [], plugins: [] };
const a = process.argv.slice(2);
fs.appendFileSync(process.env.HOME + '/fake-claude.log', a.join(' ') + '\\n');
const save = () => fs.writeFileSync(state, JSON.stringify(s));
const k = a.slice(0, 3).join(' ');
if (a[0] === '--version') console.log('9.9.9 (Claude Code)');
else if (k === 'plugin marketplace list') console.log(JSON.stringify(s.markets));
else if (k === 'plugin marketplace add') { s.markets.push({ name: 'aitk', source: 'directory', path: a[3] }); save(); }
else if (k === 'plugin marketplace remove') { s.markets = s.markets.filter((m) => m.name !== a[3]); save(); }
else if (a.slice(0, 2).join(' ') === 'plugin list') console.log(JSON.stringify(s.plugins));
else if (a[1] === 'install') { s.plugins.push({ id: a[2], scope: 'user', enabled: true, version: '0.1.0' }); save(); }
else if (a[1] === 'disable') { s.plugins = s.plugins.map((p) => (p.id === a[2] ? { ...p, enabled: false } : p)); save(); }
else if (a[1] === 'uninstall') { s.plugins = s.plugins.filter((p) => p.id !== a[2]); save(); }
`,
  );
  chmodSync(bin, 0o755);
}

const calls = (home: string) => (existsSync(join(home, 'fake-claude.log')) ? read(join(home, 'fake-claude.log')).trim().split('\n') : []);

describe('plugins de Claude Code', () => {
  it('el marketplace del repositorio declara plugins válidos con prefijo aitk-', () => {
    const { plugins, errors } = loadPlugins(REPO);
    assert.deepEqual(errors, []);
    assert.ok(plugins.some((p) => p.name === 'aitk-context'));
    for (const p of plugins) assert.ok(p.name.startsWith('aitk-'));
  });

  it('install registra el marketplace e instala cada plugin en scope user', () => {
    const home = makeHome();
    fakeClaude(home);
    const ctx = makeCtx(home);
    const report = install(ctx, load(ctx), ['claude'], {});
    const log = calls(home);
    assert.ok(log.includes(`plugin marketplace add ${REPO} --scope user`));
    assert.ok(log.includes(`plugin install aitk-context@${MARKETPLACE} --scope user`));
    assert.equal(report.results.find((r) => r.id === 'claude:plugin:aitk-context')?.action, 'create');
  });

  it('retira el marketplace antiguo «ai-toolkit» y sus plugins antes de instalar los de «aitk»', () => {
    const home = makeHome();
    fakeClaude(home);
    write(
      join(home, 'fake-claude.json'),
      JSON.stringify({
        markets: [{ name: 'ai-toolkit', source: 'directory', path: REPO }],
        plugins: [{ id: 'aitk-context@ai-toolkit', scope: 'user', enabled: true }],
      }),
    );
    const ctx = makeCtx(home);
    install(ctx, load(ctx), ['claude'], {});
    const log = calls(home);
    assert.ok(log.includes('plugin uninstall aitk-context@ai-toolkit --scope user'));
    assert.ok(log.includes('plugin marketplace remove ai-toolkit'));
    assert.ok(log.includes(`plugin install aitk-context@${MARKETPLACE} --scope user`));
    const state = JSON.parse(read(join(home, 'fake-claude.json'))) as { markets: { name: string }[]; plugins: { id: string }[] };
    assert.deepEqual(state.markets.map((m) => m.name), ['aitk']);
    assert.ok(state.plugins.every((p) => p.id.endsWith('@aitk')));
  });

  it('sync es idempotente: no reinstala lo que ya está', () => {
    const home = makeHome();
    fakeClaude(home);
    const ctx = makeCtx(home);
    install(ctx, load(ctx), ['claude'], {});
    const before = calls(home).length;
    const report = sync(ctx, load(ctx));
    const after = calls(home).slice(before);
    assert.ok(!after.some((c) => c.includes(' add ') || c.includes(' install ')));
    assert.equal(report.results.find((r) => r.id === 'claude:plugin:aitk-context')?.action, 'unchanged');
  });

  it('dry-run no ejecuta cambios', () => {
    const home = makeHome();
    fakeClaude(home);
    const ctx = makeCtx(home, { dryRun: true });
    const report = install(ctx, load(ctx), ['claude'], {});
    assert.ok(!calls(home).some((c) => c.includes(' add ') || c.includes(' install ')));
    assert.equal(report.results.find((r) => r.id === 'claude:plugin:aitk-context')?.action, 'create');
  });

  it('uninstall desinstala los plugins y retira el marketplace', () => {
    const home = makeHome();
    fakeClaude(home);
    const ctx = makeCtx(home);
    install(ctx, load(ctx), ['claude'], {});
    uninstall(ctx, load(ctx), ['claude']);
    const log = calls(home);
    assert.ok(log.includes(`plugin uninstall aitk-context@${MARKETPLACE} --scope user`));
    assert.ok(log.includes(`plugin marketplace remove ${MARKETPLACE}`));
  });

  it('sin `claude` en PATH avisa y no falla', () => {
    const home = makeHome();
    const ctx = makeCtx(home);
    const report = install(ctx, load(ctx), ['claude'], {});
    assert.ok(report.warnings.some((w) => w.includes('no se encuentra `claude`')));
  });

  it('defaults claude.plugins: false lo desactiva', () => {
    const home = makeHome();
    fakeClaude(home);
    write(join(home, '.aitk', 'config.local.yaml'), 'defaults:\n  claude:\n    plugins: false\n');
    const ctx = makeCtx(home);
    install(ctx, load(ctx), ['claude'], {});
    assert.ok(!calls(home).some((c) => c.startsWith('plugin')));
  });

  it('doctor informa del marketplace y de cada plugin', () => {
    const home = makeHome();
    fakeClaude(home);
    const ctx = makeCtx(home);
    install(ctx, load(ctx), ['claude'], {});
    const checks = doctor(ctx, load(ctx)).filter((c) => c.group === 'claude');
    assert.equal(checks.find((c) => c.name === `Marketplace ${MARKETPLACE}`)?.level, 'ok');
    const plugin = checks.find((c) => c.name === 'Plugin aitk-context');
    assert.equal(plugin?.level, 'ok');
    assert.match(plugin?.detail ?? '', /activo v0\.1\.0/);
  });

  it('doctor avisa si el plugin falta o está desactivado', () => {
    const home = makeHome();
    fakeClaude(home);
    const ctx = makeCtx(home);
    install(ctx, load(ctx), ['claude'], {});
    const plugin = () => doctor(ctx, load(ctx)).find((c) => c.name === 'Plugin aitk-context');

    run(ctx, join(home, '.local', 'bin', 'claude'), ['plugin', 'disable', `aitk-context@${MARKETPLACE}`]);
    assert.equal(plugin()?.level, 'warn');
    assert.match(plugin()?.detail ?? '', /claude plugin enable/);

    run(ctx, join(home, '.local', 'bin', 'claude'), ['plugin', 'uninstall', `aitk-context@${MARKETPLACE}`]);
    assert.equal(plugin()?.level, 'warn');
    assert.match(plugin()?.detail ?? '', /aitk sync/);
  });

  it('doctor sin `claude` en PATH lo indica como informativo', () => {
    const home = makeHome();
    fakeClaude(home);
    const ctx = makeCtx(home);
    install(ctx, load(ctx), ['claude'], {});
    const noClaude = makeCtx(home, { path: '/nonexistent' });
    const check = doctor(noClaude, load(noClaude)).find((c) => c.group === 'claude' && c.name === 'Plugins');
    assert.equal(check?.level, 'info');
  });
});

