import type { Context } from './context.ts';
import { run, which } from './detect.ts';

export interface UpdateResult {
  ok: boolean;
  changed: boolean;
  messages: string[];
  log: string;
}

/** Actualiza el repositorio desde su upstream solo con fast-forward y sin tocar cambios locales. */
export function updateRepo(ctx: Context): UpdateResult {
  const git = which(ctx, 'git') ?? 'git';
  const g = (...args: string[]) => run(ctx, git, ['-C', ctx.repoRoot, ...args], 120000);
  const messages: string[] = [];
  if (!g('rev-parse', '--is-inside-work-tree').ok) {
    return { ok: false, changed: false, messages: ['el toolkit no está en un repositorio git'], log: '' };
  }
  const dirty = g('status', '--porcelain');
  if (dirty.out) {
    return {
      ok: false,
      changed: false,
      messages: ['hay cambios locales sin commitear en el repositorio del toolkit; no se actualiza para no perderlos', dirty.out],
      log: '',
    };
  }
  const upstream = g('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}');
  if (!upstream.ok) return { ok: false, changed: false, messages: ['la rama actual no tiene upstream configurado'], log: '' };
  if (ctx.dryRun) return { ok: true, changed: false, messages: [`(dry-run) se haría fetch y fast-forward desde ${upstream.out}`], log: '' };
  const fetch = g('fetch', '--quiet');
  if (!fetch.ok) return { ok: false, changed: false, messages: [`git fetch falló: ${fetch.out}`], log: '' };
  const counts = g('rev-list', '--left-right', '--count', 'HEAD...@{u}').out.split(/\s+/).map(Number);
  const [ahead = 0, behind = 0] = counts;
  if (behind === 0) {
    if (ahead > 0) messages.push(`tienes ${ahead} commit(s) locales sin subir`);
    return { ok: true, changed: false, messages: [...messages, 'el repositorio ya está actualizado'], log: '' };
  }
  if (ahead > 0) {
    return { ok: false, changed: false, messages: [`la rama local y ${upstream.out} han divergido (${ahead} locales, ${behind} remotos); resuélvelo a mano`], log: '' };
  }
  const before = g('rev-parse', 'HEAD').out;
  const merge = g('merge', '--ff-only', '@{u}');
  if (!merge.ok) return { ok: false, changed: false, messages: [`fast-forward imposible: ${merge.out}`], log: '' };
  const changedFiles = g('diff', '--name-only', before, 'HEAD').out.split('\n');
  if (changedFiles.includes('package-lock.json') || changedFiles.includes('package.json')) {
    const npm = which(ctx, 'npm') ?? 'npm';
    const ci = run(ctx, npm, ['ci', '--no-audit', '--no-fund', '--prefix', ctx.repoRoot], 300000);
    messages.push(ci.ok ? 'dependencias reinstaladas (npm ci)' : `npm ci falló: ${ci.out.slice(-500)}`);
    if (!ci.ok) return { ok: false, changed: true, messages, log: '' };
  }
  const log = g('log', '--oneline', `${before}..HEAD`).out;
  return { ok: true, changed: true, messages: [...messages, `actualizado ${before.slice(0, 7)} → ${g('rev-parse', '--short', 'HEAD').out}`], log };
}
