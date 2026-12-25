import type { Context } from '../core/context.ts';
import type { Platform, SkillDef, Toolkit } from '../core/definitions.ts';
import type { DesiredItem } from '../core/items.ts';
import type { Manifest, Selection } from '../core/manifest.ts';

export interface PlanInput {
  selection: Selection;
  manifest: Manifest;
  /** Plataformas que quedarán instaladas tras la operación en curso. */
  activePlatforms: Set<Platform>;
}

export interface Adapter {
  id: Platform;
  /** Estado deseado de esta plataforma a partir de las definiciones comunes. */
  desired(ctx: Context, tk: Toolkit, input: PlanInput): DesiredItem[];
  /** Avisos sobre el entorno real (p. ej. ficheros que anulan la configuración global). */
  environmentWarnings(ctx: Context): string[];
  /** Limitaciones conocidas de la plataforma (se muestran en status y docs). */
  limitations: string[];
}

export function selectSkills(tk: Toolkit, sel: Selection): SkillDef[] {
  if (!sel.skills) return tk.skills;
  return tk.skills.filter((s) => sel.skills!.includes(s.name));
}
