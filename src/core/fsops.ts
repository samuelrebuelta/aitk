import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type { Context } from './context.ts';
import { paths } from './context.ts';

export function sha256(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

export function lstatSafe(p: string) {
  try {
    return lstatSync(p);
  } catch {
    return undefined;
  }
}

export function readText(p: string): string | undefined {
  try {
    return readFileSync(p, 'utf8');
  } catch {
    return undefined;
  }
}

export function readLink(p: string): string | undefined {
  try {
    const raw = readlinkSync(p);
    return isAbsolute(raw) ? raw : resolve(dirname(p), raw);
  } catch {
    return undefined;
  }
}

/** Escritura atómica que conserva los permisos del fichero existente (p. ej. 0600 en configs con secretos). */
export function writeText(p: string, content: string, mode?: number): void {
  mkdirSync(dirname(p), { recursive: true });
  const previousMode = existsSync(p) ? statSync(p).mode & 0o777 : undefined;
  const tmp = `${p}.aitk-tmp-${process.pid}`;
  writeFileSync(tmp, content, 'utf8');
  const finalMode = mode ?? previousMode;
  if (finalMode !== undefined) chmodSync(tmp, finalMode);
  renameSync(tmp, p);
}

export function createSymlink(target: string, linkPath: string): void {
  mkdirSync(dirname(linkPath), { recursive: true });
  symlinkSync(target, linkPath);
}

export function removePath(p: string): void {
  rmSync(p, { recursive: true, force: true });
}

/**
 * Copia (o mueve) una ruta existente al directorio de backups de esta ejecución.
 * Los backups viven fuera del repositorio y conservan permisos restrictivos.
 */
export function backupPath(ctx: Context, p: string, opts: { move?: boolean } = {}): string {
  const rel = relative(ctx.home, p);
  const safeRel = rel.startsWith('..') || isAbsolute(rel) ? join('_abs', p) : rel;
  const dest = join(paths(ctx).backups, ctx.runId, safeRel);
  mkdirSync(dirname(dest), { recursive: true, mode: 0o700 });
  const st = lstatSync(p);
  if (opts.move) {
    renameSync(p, dest);
  } else if (st.isSymbolicLink()) {
    symlinkSync(readlinkSync(p), dest);
  } else if (st.isDirectory()) {
    cpSync(p, dest, { recursive: true, verbatimSymlinks: true });
  } else {
    copyFileSync(p, dest);
    chmodSync(dest, 0o600);
  }
  return dest;
}

/** Restaura un backup a su ruta original (solo si la ruta original está libre). */
export function restoreBackup(backup: string, original: string): boolean {
  if (!lstatSafe(backup) || lstatSafe(original)) return false;
  mkdirSync(dirname(original), { recursive: true });
  renameSync(backup, original);
  return true;
}
