import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Context } from '../src/core/context.ts';
import { createContext, defaultRepoRoot, silentLogger } from '../src/core/context.ts';
import { loadToolkit } from '../src/core/definitions.ts';

export const REPO = defaultRepoRoot();

// Un hook de git (p. ej. pre-push desde un worktree) exporta GIT_DIR: los repos temporales de los tests apuntarían al
// repositorio real y `git init --bare` lo dejaría como bare. Se quitan antes de lanzar cualquier git.
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX', 'GIT_COMMON_DIR']) delete process.env[k];

const created: string[] = [];
// Los directorios temporales de los tests se eliminan al terminar el proceso.
process.on('exit', () => {
  for (const dir of created) rmSync(dir, { recursive: true, force: true });
});

export function tempDir(prefix = 'aitk-test-'): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  created.push(dir);
  return dir;
}

/** HOME temporal con PATH vacío: ninguna herramienta real del equipo interviene. */
export function makeHome(): string {
  const home = tempDir('aitk-home-');
  mkdirSync(join(home, '.local', 'bin'), { recursive: true });
  return home;
}

export function makeCtx(home: string, opts: Partial<Context> & { repoRoot?: string; path?: string; env?: Record<string, string> } = {}): Context {
  return createContext({
    home,
    repoRoot: opts.repoRoot ?? REPO,
    env: { HOME: home, PATH: opts.path ?? join(home, '.local', 'bin'), AITK_NO_APP_DETECT: '1', ...(opts.env ?? {}) },
    dryRun: opts.dryRun ?? false,
    force: opts.force ?? false,
    runId: opts.runId ?? `run-${Math.random().toString(36).slice(2)}`,
    log: silentLogger(),
  });
}

/** Copia de las definiciones del repositorio para tests que las modifican. */
export function copyRepo(): string {
  const dest = tempDir('aitk-repo-');
  for (const entry of ['skills', 'config', 'bin', '.gitignore', 'package.json']) {
    cpSync(join(REPO, entry), join(dest, entry), { recursive: true });
  }
  return dest;
}

export function load(ctx: Context) {
  return loadToolkit(ctx);
}

export function write(p: string, content: string): void {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
}

export function read(p: string): string {
  return readFileSync(p, 'utf8');
}

/** Lista recursiva de rutas relativas (sin seguir enlaces) para comparar estados del HOME. */
export function snapshot(root: string, dir = root, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    const rel = full.slice(root.length + 1);
    if (entry.isDirectory()) {
      out.push(`${rel}/`);
      snapshot(root, full, out);
    } else out.push(entry.isSymbolicLink() ? `${rel}@` : `${rel}:${readFileSync(full, 'utf8').length}`);
  }
  return out.sort();
}
