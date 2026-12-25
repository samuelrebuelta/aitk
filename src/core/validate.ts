import { existsSync, readdirSync } from 'node:fs';
import { loadPlugins } from './plugins.ts';
import { dirname, join, relative, resolve } from 'node:path';
import type { Context } from './context.ts';
import type { Toolkit } from './definitions.ts';
import { PLATFORMS } from './definitions.ts';
import { lstatSafe, readText } from './fsops.ts';
import { renderInstructions } from './render.ts';

export interface ValidationResult {
  errors: string[];
  warnings: string[];
  checks: string[];
}

const SKIP_DIRS = new Set(['.git', 'node_modules', 'coverage', '.claude']);
/** Marca que deben contener las instrucciones: la política de prioridad de contexto. */
export const PRECEDENCE_MARKER = 'Prioridad de contexto y skills';
const CODEX_DOC_LIMIT = 32 * 1024;

const SECRET_PATTERNS: [string, RegExp][] = [
  ['clave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['token de GitHub', /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ['clave de API (sk-)', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{24,}\b/],
  ['clave de AWS', /\bAKIA[0-9A-Z]{16}\b/],
  ['token de Slack', /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/],
  ['credencial embebida', /(?:api[_-]?key|secret|password|passwd|token|authorization)["']?\s*[:=]\s*["'](?:Bearer |Token )?[A-Za-z0-9+/_=-]{20,}["']/i],
];
const PERSONAL_PATH = /(?:\/Users\/|\/home\/)(?!runner\b|user\b|me\b|<)[A-Za-z0-9._-]+\//;

export function walkFiles(root: string, dir = root, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const st = lstatSafe(full);
    if (!st) continue;
    if (st.isDirectory()) walkFiles(root, full, out);
    else out.push(full);
  }
  return out;
}

function checkLinks(root: string, files: string[], errors: string[]): number {
  let count = 0;
  for (const file of files.filter((f) => f.endsWith('.md'))) {
    const text = (readText(file) ?? '').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
    for (const match of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      const href = match[1]!;
      if (/^(?:[a-z]+:|#|mailto:)/i.test(href)) continue;
      const target = resolve(dirname(file), decodeURI(href.split('#')[0]!));
      count++;
      if (!existsSync(target)) errors.push(`${relative(root, file)}: enlace roto → ${href}`);
    }
  }
  return count;
}

function checkSecrets(root: string, files: string[], errors: string[], warnings: string[]): void {
  for (const file of files) {
    const rel = relative(root, file);
    if (rel.startsWith('tests/fixtures/')) continue;
    if (/\.(png|jpe?g|gif|ico|lock)$/.test(file) || rel === 'package-lock.json') continue;
    const text = readText(file);
    if (text === undefined) continue;
    for (const [label, re] of SECRET_PATTERNS) if (re.test(text)) errors.push(`${rel}: posible ${label} versionado`);
    if (PERSONAL_PATH.test(text)) warnings.push(`${rel}: contiene una ruta absoluta personal; usa ~ o rutas relativas`);
  }
}

function checkGenerated(tk: Toolkit, errors: string[], checks: string[]): void {
  for (const platform of PLATFORMS) {
    let instructions = '';
    try {
      instructions = renderInstructions(tk, platform);
    } catch (e) {
      errors.push(`[${platform}] instrucciones: ${(e as Error).message}`);
    }
    if (instructions && !instructions.includes(PRECEDENCE_MARKER)) {
      errors.push(`[${platform}] las instrucciones globales no incluyen la política de prioridad`);
    }
    if (platform === 'codex' && Buffer.byteLength(instructions) > CODEX_DOC_LIMIT / 2) {
      errors.push(`[codex] instrucciones de ${Buffer.byteLength(instructions)} bytes: demasiado cerca de project_doc_max_bytes`);
    }
    checks.push(`formatos generados para ${platform}`);
  }
}

export function validateRepo(ctx: Context, tk: Toolkit): ValidationResult {
  const errors = [...tk.errors];
  const warnings = [...tk.warnings];
  const checks: string[] = [
    `${tk.skills.length} skills válidas`,
  ];
  const root = ctx.repoRoot;
  const files = walkFiles(root);
  const links = checkLinks(root, files, errors);
  checks.push(`${links} enlaces internos`);
  for (const f of files) {
    const st = lstatSafe(f);
    if (st?.isSymbolicLink() && !existsSync(f)) errors.push(`${relative(root, f)}: enlace simbólico roto`);
  }
  checkSecrets(root, files, errors, warnings);
  checks.push('búsqueda de secretos y rutas personales');
  if (!(readText(join(root, '.gitignore')) ?? '').includes('*.local.yaml')) {
    errors.push('.gitignore debe excluir *.local.yaml (configuración local)');
  }
  const plugins = loadPlugins(root);
  errors.push(...plugins.errors);
  checks.push(`${plugins.plugins.length} plugins de Claude Code`);
  if (tk.errors.length === 0) checkGenerated(tk, errors, checks);
  return { errors, warnings, checks };
}
