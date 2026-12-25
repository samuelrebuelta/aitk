import assert from 'node:assert/strict';
import { chmodSync, existsSync, lstatSync, readlinkSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { paths } from '../src/core/context.ts';
import { loadToolkit } from '../src/core/definitions.ts';
import { loadManifest } from '../src/core/manifest.ts';
import { install, status, sync, uninstall } from '../src/core/operations.ts';
import { main } from '../src/cli.ts';
import { copyRepo, makeCtx, makeHome, read, REPO, snapshot, write } from './helpers.ts';

const ALL = ['claude', 'codex', 'opencode'] as const;
const actions = (r: { results: { action: string }[] }) => r.results.map((x) => x.action);

function setup(opts: { repoRoot?: string } = {}) {
  const home = makeHome();
  const ctx = makeCtx(home, opts);
  return { home, ctx, tk: loadToolkit(ctx), p: paths(ctx) };
}

describe('install', () => {
  it('instala skills e instrucciones en las tres plataformas, sin agentes', () => {
    const { ctx, tk, p, home } = setup();
    const r = install(ctx, tk, [...ALL], {});
    assert.ok(actions(r).every((a) => a === 'create'), JSON.stringify(r.results.filter((x) => x.action !== 'create')));
    for (const dir of [join(p.claudeDir, 'agents'), join(p.codexHome, 'agents'), join(p.opencodeDir, 'agents')]) assert.ok(!existsSync(dir), dir);
    for (const s of tk.skills) {
      assert.equal(readlinkSync(join(p.claudeDir, 'skills', s.name)), join(REPO, 'skills', s.name));
      assert.equal(readlinkSync(join(p.agentsSkillsDir, s.name)), join(REPO, 'skills', s.name));
      assert.equal(existsSync(join(p.opencodeDir, 'skills', s.name)), false, 'OpenCode reutiliza las skills ya descubribles');
    }
    assert.match(read(join(p.claudeDir, 'CLAUDE.md')), /@~\/\.aitk\/generated\/claude\/instructions\.md/);
    assert.match(read(join(p.codexHome, 'AGENTS.md')), /Prioridad de contexto y skills/);
    assert.deepEqual(JSON.parse(read(join(p.opencodeDir, 'opencode.json'))).instructions, ['~/.aitk/generated/opencode/instructions.md']);
    assert.equal(readlinkSync(join(home, '.local', 'bin', 'aitk')), join(REPO, 'bin', 'aitk'));
  });

  it('es idempotente: la segunda ejecución no cambia nada', () => {
    const { ctx, tk, home } = setup();
    install(ctx, tk, [...ALL], {});
    const before = snapshot(home).filter((x) => !x.startsWith('.aitk/manifest.json'));
    const r = install(ctx, tk, [...ALL], {});
    assert.ok(actions(r).every((a) => a === 'unchanged'));
    assert.deepEqual(snapshot(home).filter((x) => !x.startsWith('.aitk/manifest.json')), before);
    const claudeMd = read(join(home, '.claude', 'CLAUDE.md'));
    assert.equal(claudeMd.match(/aitk:begin/g)?.length, 1);
  });

  it('dry-run no modifica nada', () => {
    const { home, tk } = setup();
    const ctx = makeCtx(home, { dryRun: true });
    const r = install(ctx, tk, [...ALL], {});
    assert.ok(r.results.length > 0);
    assert.deepEqual(snapshot(home), ['.local/', '.local/bin/']);
  });

  it('preserva el contenido previo de CLAUDE.md, AGENTS.md y opencode.jsonc (incluidos sus permisos)', () => {
    const { ctx, tk, p } = setup();
    write(join(p.claudeDir, 'CLAUDE.md'), '# Mis reglas\n\nNo tocar.\n');
    write(join(p.codexHome, 'AGENTS.md'), '# Codex\n');
    const oc = join(p.opencodeDir, 'opencode.jsonc');
    write(oc, '{\n  "share": "disabled",\n  "instructions": ["~/mis-reglas.md"]\n}\n');
    chmodSync(oc, 0o600);
    install(ctx, tk, [...ALL], {});
    assert.ok(read(join(p.claudeDir, 'CLAUDE.md')).startsWith('# Mis reglas\n\nNo tocar.\n\n<!-- aitk:begin'));
    assert.deepEqual(JSON.parse(read(oc)).instructions, ['~/mis-reglas.md', '~/.aitk/generated/opencode/instructions.md']);
    assert.equal(statSync(oc).mode & 0o777, 0o600);
    const m = loadManifest(ctx);
    const backup = m.items.find((i) => i.id === 'claude:instructions-block')!.backup!;
    assert.equal(read(backup), '# Mis reglas\n\nNo tocar.\n');

    uninstall(ctx, tk, [...ALL]);
    assert.equal(read(join(p.claudeDir, 'CLAUDE.md')), '# Mis reglas\n\nNo tocar.\n');
    assert.equal(read(join(p.codexHome, 'AGENTS.md')), '# Codex\n');
    assert.deepEqual(JSON.parse(read(oc)), { share: 'disabled', instructions: ['~/mis-reglas.md'] });
  });

  it('no edita un opencode.jsonc con comentarios: lo bloquea y lo deja intacto', () => {
    const { ctx, tk, p } = setup();
    const oc = join(p.opencodeDir, 'opencode.jsonc');
    const original = '{\n  // comentario del usuario\n  "share": "disabled"\n}\n';
    write(oc, original);
    const r = install(ctx, tk, ['opencode'], {});
    const entry = r.results.find((x) => x.id === 'opencode:instructions-entry')!;
    assert.equal(entry.action, 'blocked');
    assert.match(entry.detail!, /a mano/);
    assert.equal(read(oc), original);
  });

  it('detecta conflictos con ficheros ajenos y no los sobrescribe', () => {
    const { ctx, tk, p } = setup();
    const foreignFile = join(p.generated, 'opencode', 'instructions.md');
    write(foreignFile, 'el mío\n');
    write(join(p.claudeDir, 'skills', 'aitk-performance', 'SKILL.md'), '---\nname: aitk-performance\ndescription: mía\n---\n');
    const r = install(ctx, tk, [...ALL], {});
    const conflicts = r.results.filter((x) => x.action === 'conflict').map((x) => x.id).sort();
    assert.deepEqual(conflicts, ['claude:skill:aitk-performance', 'opencode:instructions-file']);
    assert.match(read(foreignFile), /el mío/);
    assert.equal(lstatSync(join(p.claudeDir, 'skills', 'aitk-performance')).isDirectory(), true);
  });

  it('--force sustituye con backup y uninstall restaura el original', () => {
    const { home, tk, p } = setup();
    const foreignFile = join(p.generated, 'opencode', 'instructions.md');
    write(foreignFile, 'original del usuario\n');
    const forced = makeCtx(home, { force: true });
    const r = install(forced, tk, ['opencode'], {});
    assert.match(r.results.find((x) => x.id === 'opencode:instructions-file')!.detail!, /backup/);
    assert.match(read(foreignFile), /Prioridad de contexto y skills/);
    uninstall(makeCtx(home), tk, ['opencode']);
    assert.equal(read(foreignFile), 'original del usuario\n');
  });

  it('solo instala las skills seleccionadas', () => {
    const { ctx, tk, p } = setup();
    install(ctx, tk, ['claude'], { skills: ['aitk-performance'] });
    assert.ok(existsSync(join(p.claudeDir, 'skills', 'aitk-performance')));
    assert.ok(!existsSync(join(p.claudeDir, 'skills', 'aitk-code-review')));
  });
});

describe('aislamiento respecto a los proyectos', () => {
  it('solo escribe en rutas globales gestionadas: nunca dentro de un proyecto ni de sus skills', () => {
    const { ctx, tk, p, home } = setup();
    const project = join(home, 'Projects', 'app');
    write(join(project, '.claude', 'skills', 'aitk-code-review', 'SKILL.md'), '---\nname: aitk-code-review\ndescription: del proyecto\n---\n');
    write(join(project, 'AGENTS.md'), '# Proyecto\n');
    const before = snapshot(project);
    install(ctx, tk, [...ALL], {});
    assert.deepEqual(snapshot(project), before);
    const roots = [p.claudeDir, p.codexHome, p.agentsSkillsDir, p.opencodeDir, p.stateDir, p.localBin];
    for (const item of loadManifest(ctx).items) assert.ok(roots.some((r) => item.path.startsWith(`${r}/`)), item.path);
  });
});

describe('escenarios con una sola herramienta', () => {
  it('solo OpenCode: instala sus propias skills; al añadir Claude las reutiliza; al quitar Claude las recupera', () => {
    const { ctx, tk, p } = setup();
    install(ctx, tk, ['opencode'], {});
    for (const s of tk.skills) assert.ok(lstatSync(join(p.opencodeDir, 'skills', s.name)).isSymbolicLink());
    install(ctx, tk, ['claude'], {});
    for (const s of tk.skills) assert.ok(!existsSync(join(p.opencodeDir, 'skills', s.name)));
    uninstall(ctx, tk, ['claude']);
    for (const s of tk.skills) assert.ok(existsSync(join(p.opencodeDir, 'skills', s.name)));
    assert.ok(!existsSync(join(p.claudeDir, 'skills', 'aitk-performance')));
  });

  it('install --all usa solo las plataformas detectadas', () => {
    const home = makeHome();
    const bin = join(home, 'fakebin');
    write(join(bin, 'codex'), '#!/bin/sh\necho "codex-cli 9.9.9"\n');
    chmodSync(join(bin, 'codex'), 0o755);
    const prevHome = process.env.HOME;
    const prevPath = process.env.PATH;
    const prevApp = process.env.AITK_NO_APP_DETECT;
    process.env.HOME = home;
    process.env.PATH = `${bin}:${join(home, '.local', 'bin')}`;
    process.env.AITK_NO_APP_DETECT = '1';
    const log = console.log;
    console.log = () => {};
    try {
      assert.equal(main(['install', '--all']), 0);
    } finally {
      console.log = log;
      process.env.HOME = prevHome;
      process.env.PATH = prevPath;
      if (prevApp === undefined) delete process.env.AITK_NO_APP_DETECT;
      else process.env.AITK_NO_APP_DETECT = prevApp;
    }
    const m = loadManifest(makeCtx(home));
    assert.deepEqual(Object.keys(m.platforms), ['codex']);
    assert.ok(!existsSync(join(home, '.claude')));
  });
});

describe('sync y detección de cambios', () => {
  it('detecta modificaciones manuales en ficheros generados y no las pisa sin --force', () => {
    const { home, ctx, tk, p } = setup();
    install(ctx, tk, ['claude'], {});
    const file = join(p.generated, 'claude', 'instructions.md');
    write(file, `${read(file)}\nCambio manual\n`);
    assert.equal(status(ctx, tk).entries.find((e) => e.id === 'claude:instructions-file')!.state, 'modified');
    const r = sync(ctx, tk);
    assert.equal(r.results.find((x) => x.id === 'claude:instructions-file')!.action, 'conflict');
    assert.match(read(file), /Cambio manual/);
    const forced = sync(makeCtx(home, { force: true }), tk);
    assert.equal(forced.results.find((x) => x.id === 'claude:instructions-file')!.action, 'update');
    assert.doesNotMatch(read(file), /Cambio manual/);
  });

  it('incorpora skills nuevas, regenera las instrucciones cambiadas y retira lo eliminado del repositorio', () => {
    const repo = copyRepo();
    const { home, p } = setup({ repoRoot: repo });
    let ctx = makeCtx(home, { repoRoot: repo });
    install(ctx, loadToolkit(ctx), ['claude', 'codex'], {});
    // Cambios en el repositorio
    rmSync(join(repo, 'skills', 'aitk-performance'), { recursive: true });
    write(join(repo, 'skills', 'aitk-nueva', 'SKILL.md'), '---\nname: aitk-nueva\ndescription: Skill de prueba.\n---\nCuerpo.\n');
    const instr = join(repo, 'config', 'instructions.md');
    write(instr, `${read(instr)}\n## Regla nueva (v2)\n`);
    ctx = makeCtx(home, { repoRoot: repo });
    const tk = loadToolkit(ctx);
    assert.equal(status(ctx, tk).entries.find((e) => e.id === 'claude:skill:aitk-nueva')!.state, 'pending');
    assert.equal(status(ctx, tk).entries.find((e) => e.id === 'claude:instructions-file')!.state, 'outdated');
    const r = sync(ctx, tk);
    const by = (id: string) => r.results.find((x) => x.id === id)?.action;
    assert.equal(by('claude:skill:aitk-nueva'), 'create');
    assert.equal(by('claude:instructions-file'), 'update');
    assert.equal(by('claude:skill:aitk-performance'), 'remove');
    assert.equal(by('codex:skill:aitk-performance'), 'remove');
    assert.ok(!existsSync(join(p.claudeDir, 'skills', 'aitk-performance')));
    assert.match(read(join(p.generated, 'claude', 'instructions.md')), /\(v2\)/);
    assert.ok(status(ctx, tk).entries.every((e) => e.state === 'ok'));
  });

  it('retira los agentes que instaló una versión anterior de aitk', () => {
    const { ctx, tk, p } = setup();
    install(ctx, tk, ['claude'], {});
    const manifestFile = join(p.stateDir, 'manifest.json');
    const m = JSON.parse(read(manifestFile));
    const agentFile = join(p.claudeDir, 'agents', 'architect.md');
    write(agentFile, 'agente antiguo\n');
    const sha = createHash('sha256').update('agente antiguo\n').digest('hex');
    m.items.push({ id: 'claude:agent:architect', owner: 'claude', kind: 'file', path: agentFile, sha, updatedAt: new Date().toISOString() });
    m.platforms.claude.selection = { agents: ['architect'] };
    write(manifestFile, JSON.stringify(m));
    const r = sync(ctx, tk);
    assert.equal(r.results.find((x) => x.id === 'claude:agent:architect')?.action, 'remove');
    assert.ok(!existsSync(agentFile));
    assert.deepEqual(loadManifest(ctx).platforms.claude!.selection, {});
  });

  it('status detecta enlaces rotos y elementos ajenos', () => {
    const { ctx, tk, p } = setup();
    install(ctx, tk, ['claude'], {});
    const link = join(p.claudeDir, 'skills', 'aitk-performance');
    rmSync(link);
    symlinkSync('/ruta/inexistente', link);
    const st = status(ctx, tk).entries.find((e) => e.id === 'claude:skill:aitk-performance')!;
    assert.equal(st.state, 'foreign');
    const r = sync(ctx, tk);
    assert.equal(r.results.find((x) => x.id === 'claude:skill:aitk-performance')!.action, 'conflict');
  });

  it('si el repositorio cambia de carpeta, sync actualiza los enlaces propios', () => {
    const repo = copyRepo();
    const { home } = setup();
    const ctxA = makeCtx(home, { repoRoot: repo });
    install(ctxA, loadToolkit(ctxA), ['claude'], {});
    const ctxB = makeCtx(home);
    const r = sync(ctxB, loadToolkit(ctxB));
    assert.equal(r.results.find((x) => x.id === 'claude:skill:aitk-performance')!.action, 'update');
    assert.equal(readlinkSync(join(home, '.claude', 'skills', 'aitk-performance')), join(REPO, 'skills', 'aitk-performance'));
  });
});

describe('uninstall', () => {
  it('deja el HOME como estaba (salvo backups y manifiesto) y no toca nada ajeno', () => {
    const { ctx, tk, p, home } = setup();
    write(join(p.claudeDir, 'agents', 'mio.md'), 'mío\n');
    write(join(p.claudeDir, 'skills', 'mia', 'SKILL.md'), 'mía\n');
    const before = snapshot(home);
    install(ctx, tk, [...ALL], {});
    install(ctx, tk, [...ALL], {});
    const r = uninstall(ctx, tk, [...ALL]);
    assert.ok(actions(r).every((a) => a === 'remove'), JSON.stringify(r.results.filter((x) => x.action !== 'remove')));
    const after = snapshot(home).filter((x) => !x.startsWith('.aitk/'));
    const expectedDirs = ['.aitk/', '.agents/', '.agents/skills/', '.claude/skills/', '.codex/', '.config/', '.config/opencode/'];
    assert.deepEqual(after.filter((x) => !expectedDirs.includes(x)), before.filter((x) => !expectedDirs.includes(x)));
    assert.equal(read(join(p.claudeDir, 'agents', 'mio.md')), 'mío\n');
    assert.equal(loadManifest(ctx).items.length, 0);
  });

  it('no elimina ficheros generados que el usuario modificó', () => {
    const { ctx, tk, p } = setup();
    install(ctx, tk, ['codex'], {});
    install(ctx, tk, ['claude'], {});
    const file = join(p.generated, 'claude', 'instructions.md');
    write(file, `${read(file)}# nota mía\n`);
    const r = uninstall(ctx, tk, ['claude']);
    assert.equal(r.results.find((x) => x.id === 'claude:instructions-file')!.action, 'kept');
    assert.ok(existsSync(file));
  });

  it('avisa si se desinstala algo que no estaba instalado', () => {
    const { ctx, tk } = setup();
    const r = uninstall(ctx, tk, ['codex']);
    assert.match(r.warnings[0]!, /no estaba instalado/);
  });
});

describe('avisos de plataforma', () => {
  it('Codex avisa si AGENTS.override.md anula las instrucciones globales', () => {
    const { ctx, tk, p } = setup();
    write(join(p.codexHome, 'AGENTS.override.md'), 'override\n');
    const r = install(ctx, tk, ['codex'], {});
    assert.ok(r.warnings.some((w) => w.includes('AGENTS.override.md')));
  });
});

describe('cambio de nombre a aitk', () => {
  it('migra ~/.ai-toolkit, el bloque antiguo, el enlace de la CLI y las rutas generadas sin dejar huérfanos', async () => {
    const { migrateStateDir, paths } = await import('../src/core/context.ts');
    const { existsSync, lstatSync, readFileSync, readlinkSync, symlinkSync, mkdirSync, writeFileSync } = await import('node:fs');
    const home = makeHome();
    const ctx = makeCtx(home);
    const tk = loadToolkit(ctx);
    // Instalación «antigua» simulada: estado en ~/.ai-toolkit, bloque con marcadores antiguos y enlace ai-toolkit.
    const old = join(home, '.ai-toolkit');
    const oldGenerated = join(old, 'generated', 'claude', 'instructions.md');
    mkdirSync(join(old, 'generated', 'claude'), { recursive: true });
    writeFileSync(oldGenerated, 'viejo');
    mkdirSync(join(home, '.local', 'bin'), { recursive: true });
    symlinkSync(join(REPO, 'bin', 'aitk'), join(home, '.local', 'bin', 'ai-toolkit'));
    mkdirSync(join(home, '.claude'), { recursive: true });
    writeFileSync(join(home, '.claude', 'CLAUDE.md'), `# Mío\n\n<!-- ai-toolkit:begin · antiguo -->\n@${oldGenerated}\n<!-- ai-toolkit:end -->\n`);
    const manifest = {
      schemaVersion: 1,
      repoRoot: REPO,
      platforms: { claude: { installedAt: 'x', lastSync: 'x', selection: {} } },
      items: [
        { id: 'claude:instructions-file', owner: 'claude', kind: 'file', path: oldGenerated, sha: (await import('../src/core/fsops.ts')).sha256('viejo') },
        { id: 'cli:link', owner: 'cli', kind: 'symlink', path: join(home, '.local', 'bin', 'ai-toolkit'), target: join(REPO, 'bin', 'aitk') },
      ],
    };
    writeFileSync(join(old, 'manifest.json'), JSON.stringify(manifest));

    assert.equal(paths(ctx).stateDir, old, 'antes de migrar se sigue leyendo la carpeta antigua');
    // Un comando de solo lectura no migra.
    const { main } = await import('../src/cli.ts');
    const prevHome = process.env.HOME;
    process.env.HOME = home;
    try {
      main(['validate']);
    } finally {
      process.env.HOME = prevHome;
    }
    assert.ok(existsSync(old) && !existsSync(join(home, '.aitk')), 'validate no debe mover el estado');
    assert.match(migrateStateDir(ctx) ?? '', /movido/);
    assert.equal(paths(ctx).stateDir, join(home, '.aitk'));
    assert.ok(!existsSync(old));
    assert.ok(readFileSync(paths(ctx).manifest, 'utf8').includes(join(home, '.aitk', 'generated')));
    const r = sync(ctx, tk);
    assert.ok(!r.results.some((x) => x.action === 'conflict' || x.action === 'blocked'), JSON.stringify(r.results.filter((x) => x.action !== 'create' && x.action !== 'unchanged' && x.action !== 'update')));

    const claudeMd = readFileSync(join(home, '.claude', 'CLAUDE.md'), 'utf8');
    assert.equal((claudeMd.match(/aitk:begin/g) ?? []).length, 1);
    assert.ok(!claudeMd.includes('ai-toolkit:begin'));
    assert.ok(claudeMd.startsWith('# Mío'));
    assert.ok(claudeMd.includes(join('.aitk', 'generated', 'claude', 'instructions.md')));
    assert.ok(!existsSync(join(home, '.local', 'bin', 'ai-toolkit')), 'el enlace antiguo se retira');
    assert.equal(readlinkSync(join(home, '.local', 'bin', 'aitk')), join(REPO, 'bin', 'aitk'));
    assert.ok(lstatSync(join(home, '.aitk', 'generated', 'claude', 'instructions.md')).isFile());
    assert.equal(migrateStateDir(ctx), undefined, 'la migración solo ocurre una vez');
  });
});
