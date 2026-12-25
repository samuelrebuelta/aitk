import type { Platform, Toolkit } from './definitions.ts';

export const PLATFORM_NAMES: Record<Platform, string> = {
  claude: 'Claude Code',
  codex: 'Codex',
  opencode: 'OpenCode',
};

const LOAD_SKILL: Record<Platform, string> = {
  claude: 'con la herramienta Skill',
  codex: 'leyendo su SKILL.md (o mencionándola como `$nombre-de-skill`)',
  opencode: 'con la herramienta skill',
};

export function renderGeneratedNotice(source: string): string {
  return `Generado por aitk desde ${source}. No editar: modifica el original y ejecuta \`aitk sync\`.`;
}

/**
 * Plantillas mínimas:
 *  - {{> parcial}}            incluye config/partials/parcial.md
 *  - {{#only claude codex}}…{{/only}}   bloque solo para esas plataformas
 *  - {{load-skill}}           cómo cargar una skill en la plataforma
 *  - {{platform}}             nombre de la plataforma
 *  - {{var:nombre}}           valor calculado por quien renderiza (vacío si no existe)
 */
export function renderTemplate(
  template: string,
  platform: Platform,
  partials: Record<string, string>,
  depth = 0,
  vars: Record<string, string> = {},
): string {
  if (depth > 5) throw new Error('inclusión de parciales demasiado profunda');
  let out = template.replace(/\{\{>\s*([a-z0-9-]+)\s*\}\}/g, (_m, name: string) => {
    const partial = partials[name];
    if (partial === undefined) throw new Error(`parcial inexistente: ${name}`);
    return renderTemplate(partial, platform, partials, depth + 1, vars);
  });
  out = out.replace(/\{\{#only ([a-z ]+)\}\}\n?([\s\S]*?)\{\{\/only\}\}\n?/g, (_m, list: string, inner: string) =>
    list.split(/\s+/).includes(platform) ? inner : '',
  );
  out = out
    .replace(/\{\{load-skill\}\}/g, LOAD_SKILL[platform])
    .replace(/\{\{platform\}\}/g, PLATFORM_NAMES[platform])
    .replace(/\{\{var:([a-z0-9-]+)\}\}/g, (_m, name: string) => vars[name] ?? '');
  const leftover = /\{\{[^}]*\}\}/.exec(out);
  if (leftover) throw new Error(`marcador de plantilla no resuelto: ${leftover[0]}`);
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

const BRAIN_LABELS: Record<string, string> = {
  abiertos: 'vista «Abiertos» de Relevos',
  relevos: 'data source de Relevos',
};

/** Línea con las referencias de Notion del cerebro (config.local.yaml), para no buscarlas en cada sesión. */
export function renderBrainRefs(tk: Pick<Toolkit, 'local'>): string {
  const refs = Object.entries(tk.local.brain ?? {}).filter(([k, v]) => k in BRAIN_LABELS && typeof v === 'string' && v.trim());
  if (!refs.length) return '';
  return `Referencias de Notion (úsalas directamente, sin buscar ni leer la base): ${refs
    .map(([k, v]) => `${BRAIN_LABELS[k]} \`${v.trim()}\``)
    .join('; ')}.`;
}

export function renderInstructions(tk: Toolkit, platform: Platform): string {
  const vars = { 'brain-refs': renderBrainRefs(tk) };
  const base = renderTemplate(tk.instructionsTemplate, platform, tk.partials, 0, vars);
  if (!tk.localInstructions) return base;
  return `${base}\n\n${renderTemplate(tk.localInstructions, platform, tk.partials, 0, vars)}`;
}
