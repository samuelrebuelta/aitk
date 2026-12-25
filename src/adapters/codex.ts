import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Context } from '../core/context.ts';
import { paths, tildify } from '../core/context.ts';
import type { Toolkit } from '../core/definitions.ts';
import { renderBlock } from '../core/blocks.ts';
import type { DesiredItem } from '../core/items.ts';
import { renderInstructions } from '../core/render.ts';
import type { Adapter, PlanInput } from './types.ts';
import { selectSkills } from './types.ts';

export const codexAdapter: Adapter = {
  id: 'codex',
  limitations: [
    'AGENTS.md no admite imports: las instrucciones se insertan completas en un bloque delimitado de ~/.codex/AGENTS.md (límite project_doc_max_bytes, 32 KiB por defecto).',
    'Si existe ~/.codex/AGENTS.override.md, Codex ignora ~/.codex/AGENTS.md y por tanto las instrucciones del toolkit.',
  ],

  desired(ctx: Context, tk: Toolkit, input: PlanInput): DesiredItem[] {
    const p = paths(ctx);
    const items: DesiredItem[] = [];
    for (const skill of selectSkills(tk, input.selection)) {
      items.push({
        id: `codex:skill:${skill.name}`,
        owner: 'codex',
        kind: 'symlink',
        path: join(p.agentsSkillsDir, skill.name),
        target: skill.dir,
      });
    }
    items.push({
      id: 'codex:instructions-block',
      owner: 'codex',
      kind: 'block',
      path: join(p.codexHome, 'AGENTS.md'),
      content: renderBlock(renderInstructions(tk, 'codex')),
    });
    return items;
  },

  environmentWarnings(ctx: Context): string[] {
    const p = paths(ctx);
    const w: string[] = [];
    if (existsSync(join(p.codexHome, 'AGENTS.override.md'))) {
      w.push(`${tildify(ctx, join(p.codexHome, 'AGENTS.override.md'))} existe: Codex ignorará ~/.codex/AGENTS.md y las instrucciones del toolkit.`);
    }
    return w;
  },
};
