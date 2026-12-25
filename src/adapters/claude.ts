import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Context } from '../core/context.ts';
import { paths, tildify } from '../core/context.ts';
import type { Toolkit } from '../core/definitions.ts';
import { renderBlock } from '../core/blocks.ts';
import type { DesiredItem } from '../core/items.ts';
import { renderGeneratedNotice, renderInstructions } from '../core/render.ts';
import type { Adapter, PlanInput } from './types.ts';
import { selectSkills } from './types.ts';

/** Escapa espacios para la sintaxis `@ruta` de CLAUDE.md. */
function importPath(ctx: Context, file: string): string {
  return tildify(ctx, file).replace(/ /g, '\\ ');
}

export const claudeAdapter: Adapter = {
  id: 'claude',
  limitations: [
    'Las skills personales (~/.claude/skills) tienen prioridad nativa sobre las del proyecto con el mismo nombre; el prefijo aitk- evita colisiones.',
  ],

  desired(ctx: Context, tk: Toolkit, input: PlanInput): DesiredItem[] {
    const p = paths(ctx);
    const items: DesiredItem[] = [];
    for (const skill of selectSkills(tk, input.selection)) {
      items.push({
        id: `claude:skill:${skill.name}`,
        owner: 'claude',
        kind: 'symlink',
        path: join(p.claudeDir, 'skills', skill.name),
        target: skill.dir,
      });
    }
    const instructionsFile = join(p.generated, 'claude', 'instructions.md');
    items.push({
      id: 'claude:instructions-file',
      owner: 'claude',
      kind: 'file',
      path: instructionsFile,
      content: `<!-- ${renderGeneratedNotice('config/instructions.md')} -->\n\n${renderInstructions(tk, 'claude')}\n`,
    });
    items.push({
      id: 'claude:instructions-block',
      owner: 'claude',
      kind: 'block',
      path: join(p.claudeDir, 'CLAUDE.md'),
      content: renderBlock(`@${importPath(ctx, instructionsFile)}`),
    });
    return items;
  },

  environmentWarnings(ctx: Context): string[] {
    const w: string[] = [];
    if (!existsSync(paths(ctx).claudeDir)) w.push(`${tildify(ctx, paths(ctx).claudeDir)} no existe todavía; se creará.`);
    return w;
  },
};
