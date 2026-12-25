import { existsSync, readdirSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import { adapters } from '../adapters/index.ts';
import type { Context } from './context.ts';
import { paths } from './context.ts';
import type { Platform, Toolkit } from './definitions.ts';
import { PLATFORMS } from './definitions.ts';
import { lstatSafe, readLink, readText, sha256 } from './fsops.ts';
import { findBlock } from './blocks.ts';
import type { DesiredItem, ManagedItem, OpResult, SymlinkItem } from './items.ts';
import { parseJsonc } from './jsonc.ts';
import type { Manifest, Selection } from './manifest.ts';
import { loadManifest, saveManifest } from './manifest.ts';
import { applyItem, removeItem } from './reconcile.ts';
import { removeClaudePlugins, syncClaudePlugins } from './plugins.ts';

export interface OperationReport {
  results: OpResult[];
  warnings: string[];
}

function installedPlatforms(m: Manifest): Platform[] {
  return PLATFORMS.filter((p) => m.platforms[p]);
}

function cliLinkItem(ctx: Context): SymlinkItem {
  return {
    id: 'cli:link',
    owner: 'cli',
    kind: 'symlink',
    path: join(paths(ctx).localBin, 'aitk'),
    target: join(ctx.repoRoot, 'bin', 'aitk'),
  };
}

export function desiredFor(ctx: Context, tk: Toolkit, m: Manifest, platform: Platform): DesiredItem[] {
  const state = m.platforms[platform];
  return adapters[platform].desired(ctx, tk, {
    selection: state?.selection ?? {},
    manifest: m,
    activePlatforms: new Set(installedPlatforms(m)),
  });
}

/** Lleva una plataforma al estado deseado y retira lo que ya no corresponde (elementos borrados del repo). */
function reconcilePlatform(ctx: Context, tk: Toolkit, m: Manifest, platform: Platform, report: OperationReport): void {
  const desired = desiredFor(ctx, tk, m, platform);
  const ids = new Set(desired.map((d) => d.id));
  for (const item of desired) report.results.push(applyItem(ctx, m, item));
  for (const stale of m.items.filter((i) => i.owner === platform && !ids.has(i.id))) {
    report.results.push(removeItem(ctx, m, stale));
  }
  const state = m.platforms[platform];
  if (state) state.lastSync = new Date().toISOString();
  report.warnings.push(...adapters[platform].environmentWarnings(ctx).map((w) => `[${platform}] ${w}`));
  // Los plugins (mods) solo existen en Claude Code y se gestionan con su CLI, no con el manifiesto.
  if (platform === 'claude' && tk.defaults.claude.plugins) syncClaudePlugins(ctx, report.results, report.warnings);
}

function ensureCliLink(ctx: Context, tk: Toolkit, m: Manifest, report: OperationReport): void {
  if (!tk.defaults.cliLink) return;
  const link = cliLinkItem(ctx);
  const r = applyItem(ctx, m, link);
  report.results.push(r);
  const onPath = (ctx.env.PATH ?? '').split(':').includes(paths(ctx).localBin);
  if (!onPath) report.warnings.push(`~/.local/bin no está en PATH: añade \`export PATH="$HOME/.local/bin:$PATH"\` o usa \`npm run aitk --\`.`);
}

export function assertValid(tk: Toolkit): void {
  if (tk.errors.length) {
    throw new Error(`las definiciones no son válidas; ejecuta \`aitk validate\`:\n- ${tk.errors.join('\n- ')}`);
  }
}

/** Selección especial: instalar todas las skills aunque antes hubiera una selección parcial. */
export const RESET_SELECTION: Selection = Object.freeze({}) as Selection;

export function install(ctx: Context, tk: Toolkit, platforms: Platform[], selection: Selection): OperationReport {
  assertValid(tk);
  const m = loadManifest(ctx);
  const report: OperationReport = { results: [], warnings: [] };
  const now = new Date().toISOString();
  for (const p of platforms) {
    const prev = m.platforms[p];
    // Una selección explícita (--skills/--all-items) sustituye a la anterior; sin ella se conserva.
    const explicit = selection.skills !== undefined || selection === RESET_SELECTION;
    const chosen: Selection = explicit ? { skills: selection.skills } : (prev?.selection ?? {});
    m.platforms[p] = { installedAt: prev?.installedAt ?? now, lastSync: now, selection: chosen };
  }
  // Orden fijo: OpenCode depende de las skills que ya instalen Claude Code y Codex.
  const touched = new Set(platforms);
  for (const p of PLATFORMS) {
    if (touched.has(p) || (p === 'opencode' && m.platforms.opencode)) reconcilePlatform(ctx, tk, m, p, report);
  }
  ensureCliLink(ctx, tk, m, report);
  saveManifest(ctx, m);
  return report;
}

export function sync(ctx: Context, tk: Toolkit): OperationReport {
  assertValid(tk);
  const m = loadManifest(ctx);
  const report: OperationReport = { results: [], warnings: [] };
  const installed = installedPlatforms(m);
  if (!installed.length) report.warnings.push('No hay plataformas instaladas: usa `aitk install`.');
  for (const p of installed) reconcilePlatform(ctx, tk, m, p, report);
  if (installed.length) ensureCliLink(ctx, tk, m, report);
  saveManifest(ctx, m);
  return report;
}

export function uninstall(ctx: Context, tk: Toolkit, platforms: Platform[]): OperationReport {
  const m = loadManifest(ctx);
  const report: OperationReport = { results: [], warnings: [] };
  for (const p of platforms) {
    if (!m.platforms[p] && !m.items.some((i) => i.owner === p)) {
      report.warnings.push(`${p}: no estaba instalado por aitk`);
      continue;
    }
    for (const item of m.items.filter((i) => i.owner === p)) report.results.push(removeItem(ctx, m, item));
    if (p === 'claude') removeClaudePlugins(ctx, report.results, report.warnings);
    if (!ctx.dryRun) delete m.platforms[p];
  }
  // Si OpenCode sigue instalado y reutilizaba skills de otra plataforma, ahora debe instalarlas él.
  if (m.platforms.opencode && !platforms.includes('opencode') && tk.errors.length === 0) {
    reconcilePlatform(ctx, tk, m, 'opencode', report);
  }
  if (!installedPlatforms(m).length) {
    for (const item of m.items.filter((i) => i.owner === 'cli')) report.results.push(removeItem(ctx, m, item));
    if (!ctx.dryRun) removeEmptyDirs(paths(ctx).generated);
  }
  saveManifest(ctx, m);
  return report;
}

function removeEmptyDirs(dir: string): void {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    const child = join(dir, entry);
    if (lstatSafe(child)?.isDirectory()) removeEmptyDirs(child);
  }
  if (readdirSync(dir).length === 0) rmdirSync(dir);
}

export type ItemState = 'ok' | 'missing' | 'broken-link' | 'foreign' | 'modified' | 'outdated' | 'pending' | 'not-editable';

export interface StatusEntry {
  id: string;
  owner: string;
  path: string;
  state: ItemState;
}

/** Estado real de cada elemento gestionado frente al manifiesto y al repositorio. */
export function itemStatus(_ctx: Context, item: ManagedItem, desired?: DesiredItem): ItemState {
  const st = lstatSafe(item.path);
  if (!st) return 'missing';
  switch (item.kind) {
    case 'symlink': {
      if (!st.isSymbolicLink()) return 'foreign';
      const target = readLink(item.path);
      if (target !== item.target) return 'foreign';
      if (!existsSync(item.path)) return 'broken-link';
      if (desired?.kind === 'symlink' && desired.target !== target) return 'outdated';
      return 'ok';
    }
    case 'file': {
      const sha = sha256(readText(item.path) ?? '');
      if (sha !== item.sha) return 'modified';
      if (desired?.kind === 'file' && sha256(desired.content) !== sha) return 'outdated';
      return 'ok';
    }
    case 'block': {
      const loc = findBlock(readText(item.path) ?? '');
      if (!loc || loc === 'duplicated') return 'missing';
      if (sha256(loc.text) !== item.sha) return 'modified';
      if (desired?.kind === 'block' && desired.content !== loc.text) return 'outdated';
      return 'ok';
    }
    case 'json-array-entry': {
      try {
        const doc = parseJsonc(readText(item.path) ?? '');
        const arr = doc.data[item.key!];
        return Array.isArray(arr) && arr.includes(item.value) ? 'ok' : 'missing';
      } catch {
        return 'not-editable';
      }
    }
  }
}

export function status(ctx: Context, tk: Toolkit): { manifest: Manifest; entries: StatusEntry[] } {
  const m = loadManifest(ctx);
  const entries: StatusEntry[] = [];
  const desiredById = new Map<string, DesiredItem>();
  if (tk.errors.length === 0) {
    for (const p of installedPlatforms(m)) for (const d of desiredFor(ctx, tk, m, p)) desiredById.set(d.id, d);
    if (tk.defaults.cliLink && installedPlatforms(m).length) desiredById.set('cli:link', cliLinkItem(ctx));
  }
  for (const item of m.items) {
    entries.push({ id: item.id, owner: item.owner, path: item.path, state: itemStatus(ctx, item, desiredById.get(item.id)) });
  }
  for (const [id, d] of desiredById) {
    if (!m.items.some((i) => i.id === id)) entries.push({ id, owner: d.owner, path: d.path, state: 'pending' });
  }
  for (const item of m.items) {
    if (item.owner !== 'cli' && !desiredById.has(item.id) && tk.errors.length === 0) {
      const e = entries.find((x) => x.id === item.id);
      if (e && e.state === 'ok') e.state = 'outdated';
    }
  }
  return { manifest: m, entries };
}
