import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { loadToolkit, parseSkill, SKILL_PREFIX } from '../src/core/definitions.ts';
import { copyRepo, makeCtx, makeHome, REPO, write } from './helpers.ts';

describe('definiciones comunes', () => {
  it('el repositorio carga sin errores, con todas las skills de su carpeta', () => {
    const tk = loadToolkit(makeCtx(makeHome()));
    assert.deepEqual(tk.errors, []);
    assert.deepEqual(
      tk.skills.map((s) => s.name),
      readdirSync(join(REPO, 'skills')).filter((d) => d.startsWith(SKILL_PREFIX)).sort(),
    );
    assert.ok(tk.skills.length >= 5);
  });

  it('todas las skills globales usan el prefijo aitk- y nombres únicos', () => {
    const tk = loadToolkit(makeCtx(makeHome()));
    const names = tk.skills.map((s) => s.name);
    assert.equal(new Set(names).size, names.length);
    for (const n of names) assert.ok(n.startsWith(SKILL_PREFIX), n);
  });

  it('valida el frontmatter de las skills (prefijo, carpeta y portabilidad)', () => {
    const repo = copyRepo();
    write(join(repo, 'skills', 'mala', 'SKILL.md'), '---\nname: otra\ndescription: x\nallowed-tools: Bash\n---\ncuerpo\n');
    const errors: string[] = [];
    parseSkill(join(repo, 'skills', 'mala'), errors, []);
    assert.ok(errors.some((e) => e.includes('coincidir con la carpeta')));
    assert.ok(errors.some((e) => e.includes('aitk-')));
    assert.ok(errors.some((e) => e.includes('allowed-tools')));
  });
});

describe('configuración local', () => {
  it('avisa de que models ya no se usa, sin fallar', () => {
    const home = makeHome();
    write(join(home, '.aitk', 'config.local.yaml'), 'models:\n  profiles: {}\n');
    const tk = loadToolkit(makeCtx(home));
    assert.deepEqual(tk.errors, []);
    assert.ok(tk.warnings.some((w) => w.includes('"models" ya no se usa')));
  });
});
