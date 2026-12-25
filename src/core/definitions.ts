import { existsSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { Context } from './context.ts';
import { paths } from './context.ts';
import { parseFrontmatter } from './frontmatter.ts';
import { readText } from './fsops.ts';

export const PLATFORMS = ['claude', 'codex', 'opencode'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const SKILL_PREFIX = 'aitk-';

export interface SkillDef {
  name: string;
  description: string;
  dir: string;
  file: string;
  body: string;
  extraKeys: string[];
}

export interface Defaults {
  cliLink: boolean;
  claude: { plugins: boolean };
  opencode: { reuseDiscoveredSkills: boolean };
}

export interface LocalConfig {
  defaults?: Partial<Defaults>;
  /** Referencias de Notion del cerebro (vista «Abiertos» y data source de Relevos); evitan buscarlas en cada sesión. */
  brain?: Record<string, string>;
}

export interface Toolkit {
  skills: SkillDef[];
  defaults: Defaults;
  local: LocalConfig;
  instructionsTemplate: string;
  /** Instrucciones personales no versionadas (~/.aitk/instructions.local.md), añadidas en todas las plataformas. */
  localInstructions: string;
  partials: Record<string, string>;
  errors: string[];
  warnings: string[];
}

export const PORTABLE_SKILL_KEYS = new Set(['name', 'description', 'license', 'compatibility', 'metadata']);
const DEFAULTS: Defaults = {
  cliLink: true,
  claude: { plugins: true },
  opencode: { reuseDiscoveredSkills: true },
};

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function readYaml(file: string, errors: string[]): unknown {
  const text = readText(file);
  if (text === undefined) {
    errors.push(`${file}: no existe`);
    return {};
  }
  try {
    return parseYaml(text) ?? {};
  } catch (e) {
    errors.push(`${file}: YAML inválido (${(e as Error).message})`);
    return {};
  }
}

export function parseSkill(dir: string, errors: string[], warnings: string[]): SkillDef | undefined {
  const dirName = basename(dir);
  const file = join(dir, 'SKILL.md');
  const where = `skills/${dirName}/SKILL.md`;
  const text = readText(file);
  if (text === undefined) {
    errors.push(`${where}: no existe`);
    return undefined;
  }
  let fm;
  try {
    fm = parseFrontmatter(text, where);
  } catch (e) {
    errors.push((e as Error).message);
    return undefined;
  }
  const before = errors.length;
  const { name, description } = fm.data;
  if (typeof name !== 'string' || !NAME_RE.test(name) || name.length > 64) {
    errors.push(`${where}: "name" debe cumplir ${NAME_RE} y tener <= 64 caracteres`);
  } else {
    if (name !== dirName) errors.push(`${where}: "name" (${name}) debe coincidir con la carpeta`);
    if (!name.startsWith(SKILL_PREFIX)) errors.push(`${where}: las skills globales deben empezar por "${SKILL_PREFIX}"`);
  }
  if (typeof description !== 'string' || !description.trim() || description.length > 1024) {
    errors.push(`${where}: "description" obligatoria (1-1024 caracteres)`);
  } else if (description.length > 500) warnings.push(`${where}: descripción larga (${description.length}); consume contexto siempre`);
  const extraKeys = Object.keys(fm.data).filter((k) => !PORTABLE_SKILL_KEYS.has(k));
  for (const k of extraKeys) errors.push(`${where}: campo "${k}" no es portable entre Claude, Codex y OpenCode`);
  const lines = fm.body.split('\n').length;
  if (lines > 500) warnings.push(`${where}: ${lines} líneas; mueve detalle a references/`);
  if (errors.length > before) return undefined;
  return { name: name as string, description: (description as string).trim(), dir, file, body: fm.body, extraKeys };
}

export function loadToolkit(ctx: Context): Toolkit {
  const errors: string[] = [];
  const warnings: string[] = [];
  const root = ctx.repoRoot;

  const skillsDir = join(root, 'skills');
  const skills: SkillDef[] = [];
  if (existsSync(skillsDir)) {
    for (const d of readdirSync(skillsDir).sort()) {
      const dir = join(skillsDir, d);
      if (!statSync(dir).isDirectory()) continue;
      const s = parseSkill(dir, errors, warnings);
      if (s) skills.push(s);
    }
  }

  const defaultsRaw = asRecord(readYaml(join(root, 'config', 'defaults.yaml'), errors));
  const local = loadLocalConfig(ctx, errors, warnings);
  const defaults = mergeDefaults(DEFAULTS, defaultsRaw as Partial<Defaults>, local.defaults ?? {});

  const instructionsTemplate = readText(join(root, 'config', 'instructions.md')) ?? '';
  if (!instructionsTemplate) errors.push('config/instructions.md: no existe o está vacío');
  const partials: Record<string, string> = {};
  const partialsDir = join(root, 'config', 'partials');
  if (existsSync(partialsDir)) {
    for (const f of readdirSync(partialsDir).filter((x) => x.endsWith('.md'))) {
      partials[basename(f, '.md')] = (readText(join(partialsDir, f)) ?? '').trim();
    }
  }

  const localInstructions = (readText(paths(ctx).localInstructions) ?? '').trim();

  // Duplicados
  const skillNames = new Set<string>();
  for (const s of skills) {
    if (skillNames.has(s.name)) errors.push(`skill duplicada: ${s.name}`);
    skillNames.add(s.name);
  }

  return { skills, defaults, local, instructionsTemplate, localInstructions, partials, errors, warnings };
}

function mergeDefaults(base: Defaults, ...layers: Partial<Defaults>[]): Defaults {
  const out: Defaults = structuredClone(base);
  for (const layer of layers) {
    if (typeof layer.cliLink === 'boolean') out.cliLink = layer.cliLink;
    if (typeof layer.claude?.plugins === 'boolean') out.claude.plugins = layer.claude.plugins;
    if (typeof layer.opencode?.reuseDiscoveredSkills === 'boolean') {
      out.opencode.reuseDiscoveredSkills = layer.opencode.reuseDiscoveredSkills;
    }
  }
  return out;
}

export function loadLocalConfig(ctx: Context, errors: string[], warnings: string[] = []): LocalConfig {
  const file = paths(ctx).localConfig;
  if (!existsSync(file)) return {};
  const raw = asRecord(readYaml(file, errors));
  if (raw.models !== undefined) warnings.push(`${file}: "models" ya no se usa (aitk no tiene agentes); puedes borrarlo`);
  for (const [k, v] of Object.entries(asRecord(raw.brain))) {
    if (typeof v !== 'string' || !v.trim()) errors.push(`${file}: brain.${k} debe ser una URL o id en texto`);
  }
  return raw as LocalConfig;
}

