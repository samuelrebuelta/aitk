import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { adapters } from '../src/adapters/index.ts';
import { loadToolkit, PLATFORMS } from '../src/core/definitions.ts';
import { renderInstructions, renderTemplate } from '../src/core/render.ts';
import { PRECEDENCE_MARKER } from '../src/core/validate.ts';
import { makeCtx, makeHome } from './helpers.ts';

const ctx = makeCtx(makeHome());
const tk = loadToolkit(ctx);

describe('adaptadores', () => {
  it('cada plataforma enlaza las skills y no genera agentes', () => {
    const input = { selection: {}, manifest: { version: 1, platforms: {}, items: [] }, activePlatforms: new Set(['claude'] as const) } as never;
    for (const p of PLATFORMS) {
      const items = adapters[p].desired(ctx, tk, input);
      assert.ok(!items.some((i) => i.id.includes(':agent:')), p);
      assert.ok(items.some((i) => i.id.includes('instructions')), p);
    }
    const claude = adapters.claude.desired(ctx, tk, input);
    assert.equal(claude.filter((i) => i.kind === 'symlink').length, tk.skills.length);
  });
});

describe('instrucciones y plantillas', () => {
  it('las instrucciones de cada plataforma incluyen la política de prioridad y no dejan marcadores', () => {
    for (const p of PLATFORMS) {
      const text = renderInstructions(tk, p);
      assert.ok(text.includes(PRECEDENCE_MARKER), p);
      assert.ok(!/\{\{/.test(text), p);
    }
  });

  it('las plantillas filtran por plataforma y fallan con marcadores desconocidos', () => {
    const t = 'A{{#only codex}}\nsolo codex\n{{/only}}B {{platform}}';
    assert.equal(renderTemplate(t, 'claude', {}), 'AB Claude Code');
    assert.equal(renderTemplate(t, 'codex', {}), 'Asolo codex\nB Codex');
    assert.throws(() => renderTemplate('{{desconocido}}', 'claude', {}), /no resuelto/);
    assert.throws(() => renderTemplate('{{> nada}}', 'claude', {}), /parcial inexistente/);
  });

  it('cada adaptador documenta sus limitaciones', () => {
    for (const p of PLATFORMS) assert.ok(adapters[p].limitations.length >= 1, p);
    assert.ok(adapters.codex.limitations.some((l) => l.includes('AGENTS.override.md')));
  });
});

describe('instrucciones locales, referencias de relevo y avisos de doctor', () => {
  it('añade las instrucciones personales en todas las plataformas y respeta {{#only}}', async () => {
    const { loadToolkit } = await import('../src/core/definitions.ts');
    const { makeCtx, makeHome, write } = await import('./helpers.ts');
    const { paths } = await import('../src/core/context.ts');
    const c = makeCtx(makeHome());
    write(paths(c).localInstructions, '## Mis reglas\n\nResponde en español.\n{{#only codex}}\nSolo Codex.\n{{/only}}\n');
    write(paths(c).localConfig, 'brain:\n  abiertos: view://abc\n  recientes: view://def\n');
    const t = loadToolkit(c);
    assert.deepEqual(t.errors, []);
    for (const p of PLATFORMS) {
      const text = renderInstructions(t, p);
      assert.ok(text.includes('Responde en español.'), p);
      assert.equal(text.includes('Solo Codex.'), p === 'codex', p);
      assert.ok(text.includes('vista «Abiertos» de Relevos `view://abc`'), p);
    }
    assert.ok(!renderInstructions(tk, 'claude').includes('Referencias de Notion'), 'sin configuración local no hay referencias');
  });

  it('detecta versiones por delante de las verificadas y skills solapadas', async () => {
    const { overlappingSkills, versionDrift } = await import('../src/core/doctor.ts');
    const { makeHome, write } = await import('./helpers.ts');
    assert.deepEqual(versionDrift('2.2.0 (Claude Code)', '2.1.322'), { installed: '2.2.0', verified: '2.1.322' });
    assert.deepEqual(versionDrift('2.1.346 (Claude Code)', '2.1.322'), { installed: '2.1.346', verified: '2.1.322' });
    assert.equal(versionDrift('2.1.325', '2.1.322'), undefined);
    assert.equal(versionDrift(undefined, '2.1.322'), undefined);
    const home = makeHome();
    write(join(home, '.claude', 'skills', 'aitk-code-review', 'SKILL.md'), 'x');
    write(join(home, '.claude', 'plugins', 'cache', 'm', 'p', '1.0.0', 'skills', 'code-review', 'SKILL.md'), 'x');
    write(join(home, '.claude', 'plugins', 'cache', 'm', 'p', '1.0.0', 'skills', 'tdd', 'SKILL.md'), 'x');
    assert.deepEqual(overlappingSkills(join(home, '.claude')), ['aitk-code-review ↔ code-review']);
  });
});
