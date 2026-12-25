import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

export type Env = Record<string, string | undefined>;

export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
  verbose(message: string): void;
}

export interface Context {
  /** Raíz del repositorio de aitk (fuente de verdad). */
  repoRoot: string;
  /** HOME efectivo. Los tests usan un HOME temporal. */
  home: string;
  env: Env;
  dryRun: boolean;
  verbose: boolean;
  force: boolean;
  /** Identificador de la ejecución; agrupa los backups de una misma ejecución. */
  runId: string;
  log: Logger;
}

export function defaultRepoRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
}

export function consoleLogger(verbose: boolean): Logger {
  return {
    info: (m) => console.log(m),
    warn: (m) => console.warn(`⚠ ${m}`),
    error: (m) => console.error(`✖ ${m}`),
    verbose: (m) => {
      if (verbose) console.log(`  · ${m}`);
    },
  };
}

export function silentLogger(): Logger & { lines: string[] } {
  const lines: string[] = [];
  return {
    lines,
    info: (m) => lines.push(m),
    warn: (m) => lines.push(`WARN ${m}`),
    error: (m) => lines.push(`ERROR ${m}`),
    verbose: (m) => lines.push(`VERBOSE ${m}`),
  };
}

export function createContext(partial: Partial<Context> = {}): Context {
  const env = partial.env ?? (process.env as Env);
  const home = partial.home ?? env.HOME ?? homedir();
  const verbose = partial.verbose ?? false;
  return {
    repoRoot: partial.repoRoot ?? defaultRepoRoot(),
    home,
    env,
    dryRun: partial.dryRun ?? false,
    verbose,
    force: partial.force ?? false,
    runId: partial.runId ?? new Date().toISOString().replace(/[:.]/g, '-'),
    log: partial.log ?? consoleLogger(verbose),
  };
}

export interface Paths {
  stateDir: string;
  manifest: string;
  backups: string;
  generated: string;
  localConfig: string;
  localInstructions: string;
  claudeDir: string;
  codexHome: string;
  agentsSkillsDir: string;
  opencodeDir: string;
  localBin: string;
}

/** Rutas globales de cada herramienta. Respetan las variables oficiales de cada plataforma. */
export function paths(ctx: Context): Paths {
  // Hasta que un comando que escribe (install, sync, update, uninstall) migre ~/.ai-toolkit, se sigue leyendo de ahí.
  const legacyDir = join(ctx.home, LEGACY_STATE_DIR);
  const newDir = join(ctx.home, '.aitk');
  const stateDir = ctx.env.AITK_HOME ?? ctx.env.AI_TOOLKIT_HOME ?? (!existsSync(newDir) && existsSync(legacyDir) ? legacyDir : newDir);
  const xdg = ctx.env.XDG_CONFIG_HOME ?? join(ctx.home, '.config');
  return {
    stateDir,
    manifest: join(stateDir, 'manifest.json'),
    backups: join(stateDir, 'backups'),
    generated: join(stateDir, 'generated'),
    localConfig: join(stateDir, 'config.local.yaml'),
    localInstructions: join(stateDir, 'instructions.local.md'),
    claudeDir: ctx.env.CLAUDE_CONFIG_DIR ?? join(ctx.home, '.claude'),
    codexHome: ctx.env.CODEX_HOME ?? join(ctx.home, '.codex'),
    agentsSkillsDir: join(ctx.home, '.agents', 'skills'),
    opencodeDir: join(xdg, 'opencode'),
    localBin: join(ctx.home, '.local', 'bin'),
  };
}

/** Devuelve la ruta con `~/` si está dentro del HOME (para mostrar y para imports portables). */
export function tildify(ctx: Context, p: string): string {
  const rel = relative(ctx.home, p);
  if (rel === '') return '~';
  if (!rel.startsWith('..') && !isAbsolute(rel)) return `~/${rel}`;
  return p;
}

/** Carpeta de estado anterior al cambio de nombre a aitk. */
export const LEGACY_STATE_DIR = '.ai-toolkit';

/**
 * Mueve ~/.aitk a ~/.aitk (una sola vez) y reescribe las rutas del manifiesto. Devuelve un aviso o undefined.
 * En dry-run no mueve nada: sigue usando la carpeta anterior para que el plan sea correcto.
 */
export function migrateStateDir(ctx: Context): string | undefined {
  if (ctx.env.AITK_HOME || ctx.env.AI_TOOLKIT_HOME) return undefined;
  const oldDir = join(ctx.home, LEGACY_STATE_DIR);
  const newDir = join(ctx.home, '.aitk');
  if (!existsSync(oldDir) || existsSync(newDir)) return undefined;
  if (ctx.dryRun) {
    ctx.env = { ...ctx.env, AITK_HOME: oldDir };
    return `[dry-run] ~/${LEGACY_STATE_DIR} se moverá a ~/.aitk al ejecutar el comando de verdad`;
  }
  renameSync(oldDir, newDir);
  const manifest = join(newDir, 'manifest.json');
  if (existsSync(manifest)) {
    const text = readFileSync(manifest, 'utf8');
    writeFileSync(manifest, text.split(`${oldDir}/`).join(`${newDir}/`), { mode: 0o600 });
  }
  return `estado movido de ~/${LEGACY_STATE_DIR} a ~/.aitk`;
}
