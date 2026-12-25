import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Context } from '../core/context.ts';
import { paths, tildify } from '../core/context.ts';
import type { Platform, Toolkit } from '../core/definitions.ts';
import type { DesiredItem } from '../core/items.ts';
import { renderGeneratedNotice, renderInstructions } from '../core/render.ts';
import type { Adapter, PlanInput } from './types.ts';
import { selectSkills } from './types.ts';

export function opencodeConfigFile(ctx: Context): string {
  const dir = paths(ctx).opencodeDir;
  const jsonc = join(dir, 'opencode.jsonc');
  if (existsSync(jsonc)) return jsonc;
  return join(dir, 'opencode.json');
}

/** OpenCode descubre también ~/.claude/skills y ~/.agents/skills: no se duplica si otra plataforma ya las instala. */
function skillAlreadyDiscoverable(input: PlanInput, skill: string): boolean {
  for (const other of ['claude', 'codex'] as Platform[]) {
    if (!input.activePlatforms.has(other)) continue;
    const sel = input.manifest.platforms[other]?.selection;
    if (!sel?.skills || sel.skills.includes(skill)) return true;
  }
  return false;
}

export const opencodeAdapter: Adapter = {
  id: 'opencode',
  limitations: [
    'Las skills se reutilizan desde ~/.claude/skills o ~/.agents/skills si Claude Code o Codex están instalados; solo se instalan en ~/.config/opencode/skills cuando OpenCode es la única plataforma.',
    'Las instrucciones se añaden mediante el array "instructions" de opencode.json(c). Si el fichero tiene comentarios, el cambio debe hacerse a mano (la CLI lo indica).',
    'Sin ~/.config/opencode/AGENTS.md, OpenCode lee además ~/.claude/CLAUDE.md como fallback.',
    'No hay comando oficial para listar skills; la verificación se limita a comprobar ficheros y formato.',
  ],

  desired(ctx: Context, tk: Toolkit, input: PlanInput): DesiredItem[] {
    const p = paths(ctx);
    const items: DesiredItem[] = [];
    for (const skill of selectSkills(tk, input.selection)) {
      if (tk.defaults.opencode.reuseDiscoveredSkills && skillAlreadyDiscoverable(input, skill.name)) continue;
      items.push({
        id: `opencode:skill:${skill.name}`,
        owner: 'opencode',
        kind: 'symlink',
        path: join(p.opencodeDir, 'skills', skill.name),
        target: skill.dir,
      });
    }
    const instructionsFile = join(p.generated, 'opencode', 'instructions.md');
    items.push({
      id: 'opencode:instructions-file',
      owner: 'opencode',
      kind: 'file',
      path: instructionsFile,
      content: `<!-- ${renderGeneratedNotice('config/instructions.md')} -->\n\n${renderInstructions(tk, 'opencode')}\n`,
    });
    items.push({
      id: 'opencode:instructions-entry',
      owner: 'opencode',
      kind: 'json-array-entry',
      path: opencodeConfigFile(ctx),
      key: 'instructions',
      value: tildify(ctx, instructionsFile),
      createWith: { $schema: 'https://opencode.ai/config.json' },
    });
    return items;
  },

  environmentWarnings(ctx: Context): string[] {
    const w: string[] = [];
    if (ctx.env.OPENCODE_DISABLE_CLAUDE_CODE === '1') {
      w.push('OPENCODE_DISABLE_CLAUDE_CODE está activo: OpenCode no leerá ~/.claude/skills; usa `aitk sync` con opencode.reuseDiscoveredSkills: false si Codex no está instalado.');
    }
    return w;
  },
};
