import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Context } from './context.ts';
import { paths } from './context.ts';
import { which, run } from './detect.ts';
import { readText } from './fsops.ts';
import type { OpResult } from './items.ts';

/**
 * Plugins de Claude Code del repositorio (`plugins/`), publicados en el marketplace
 * local `.claude-plugin/marketplace.json`.
 *
 * No se escriben ficheros de Claude Code a mano: se usa su CLI oficial
 * (`claude plugin marketplace add|remove`, `claude plugin install|uninstall`), que
 * mantiene `settings.json` (`extraKnownMarketplaces`, `enabledPlugins`) y su caché.
 * Un marketplace de tipo directorio lee el plugin del repositorio, así que los cambios
 * en `plugins/` llegan a las sesiones nuevas sin reinstalar.
 */

export const MARKETPLACE = 'aitk';
/** Nombre del marketplace antes del cambio de nombre: se retira al sincronizar si apunta a este repositorio. */
export const LEGACY_MARKETPLACE = 'ai-toolkit';

export interface PluginDef {
  name: string;
  dir: string;
  description: string;
}

interface MarketplaceEntry {
  name: string;
  path?: string;
}

interface InstalledPlugin {
  id: string;
  scope?: string;
  enabled?: boolean;
}

export function marketplaceFile(repoRoot: string): string {
  return join(repoRoot, '.claude-plugin', 'marketplace.json');
}

/** Lee los plugins que declara el marketplace del repositorio. */
export function loadPlugins(repoRoot: string): { plugins: PluginDef[]; errors: string[] } {
  const file = marketplaceFile(repoRoot);
  if (!existsSync(file)) return { plugins: [], errors: [] };
  const errors: string[] = [];
  let data: { name?: unknown; plugins?: unknown };
  try {
    data = JSON.parse(readText(file) ?? '{}') as typeof data;
  } catch (e) {
    return { plugins: [], errors: [`.claude-plugin/marketplace.json no es JSON válido: ${(e as Error).message}`] };
  }
  if (data.name !== MARKETPLACE) errors.push(`.claude-plugin/marketplace.json debe llamarse "${MARKETPLACE}"`);
  const plugins: PluginDef[] = [];
  for (const raw of Array.isArray(data.plugins) ? data.plugins : []) {
    const p = raw as { name?: unknown; source?: unknown; description?: unknown };
    if (typeof p.name !== 'string' || typeof p.source !== 'string') {
      errors.push('marketplace.json: cada plugin necesita "name" y "source" (ruta relativa)');
      continue;
    }
    if (!p.name.startsWith('aitk-')) errors.push(`plugin ${p.name}: el nombre debe empezar por aitk-`);
    const dir = join(repoRoot, p.source);
    const manifest = join(dir, '.claude-plugin', 'plugin.json');
    if (!existsSync(manifest)) {
      errors.push(`plugin ${p.name}: falta ${p.source}/.claude-plugin/plugin.json`);
      continue;
    }
    try {
      const pj = JSON.parse(readText(manifest) ?? '{}') as { name?: unknown };
      if (pj.name !== p.name) errors.push(`plugin ${p.name}: plugin.json se llama "${String(pj.name)}"`);
    } catch (e) {
      errors.push(`plugin ${p.name}: plugin.json no es JSON válido: ${(e as Error).message}`);
    }
    plugins.push({ name: p.name, dir, description: typeof p.description === 'string' ? p.description : '' });
  }
  return { plugins, errors };
}

function claudeBin(ctx: Context): string | undefined {
  return which(ctx, 'claude');
}

function listJson<T>(ctx: Context, bin: string, args: string[]): T[] | undefined {
  const r = run(ctx, bin, [...args, '--json'], 30000);
  if (!r.ok) return undefined;
  try {
    const start = r.out.indexOf('[');
    return start === -1 ? [] : (JSON.parse(r.out.slice(start)) as T[]);
  } catch {
    return undefined;
  }
}

function result(id: string, path: string, action: OpResult['action'], detail?: string): OpResult {
  return detail ? { id, path, action, detail } : { id, path, action };
}

/** Registra el marketplace del repositorio e instala (scope user) cada plugin que declara. */
export function syncClaudePlugins(ctx: Context, results: OpResult[], warnings: string[]): void {
  const { plugins, errors } = loadPlugins(ctx.repoRoot);
  if (errors.length) {
    warnings.push(`[claude] plugins no instalados: ${errors.join('; ')}`);
    return;
  }
  if (!plugins.length) return;
  const settings = join(paths(ctx).claudeDir, 'settings.json');
  const bin = claudeBin(ctx);
  if (!bin) {
    warnings.push(
      `[claude] no se encuentra \`claude\` en PATH: los plugins (${plugins.map((p) => p.name).join(', ')}) se instalan con ` +
        `\`claude plugin marketplace add <repo>\` y \`claude plugin install <plugin>@${MARKETPLACE} --scope user\`.`,
    );
    return;
  }

  const marketId = `claude:marketplace:${MARKETPLACE}`;
  const markets = listJson<MarketplaceEntry>(ctx, bin, ['plugin', 'marketplace', 'list']);
  if (!markets) {
    results.push(result(marketId, settings, 'blocked', 'no se pudo leer `claude plugin marketplace list --json`'));
    return;
  }
  const legacy = markets.find((m) => m.name === LEGACY_MARKETPLACE && (!m.path || m.path === ctx.repoRoot));
  if (legacy) removeMarketplace(ctx, bin, LEGACY_MARKETPLACE, settings, results);
  const current = markets.find((m) => m.name === MARKETPLACE);
  const add = (action: 'create' | 'update'): boolean => {
    if (ctx.dryRun) {
      results.push(result(marketId, settings, action, `marketplace → ${ctx.repoRoot}`));
      return true;
    }
    if (action === 'update') run(ctx, bin, ['plugin', 'marketplace', 'remove', MARKETPLACE], 30000);
    const r = run(ctx, bin, ['plugin', 'marketplace', 'add', ctx.repoRoot, '--scope', 'user'], 60000);
    results.push(result(marketId, settings, r.ok ? action : 'blocked', r.ok ? undefined : r.out));
    return r.ok;
  };
  if (!current) {
    if (!add('create')) return;
  } else if (current.path && current.path !== ctx.repoRoot) {
    if (!add('update')) return;
  } else {
    results.push(result(marketId, settings, 'unchanged'));
  }

  const installed = listJson<InstalledPlugin>(ctx, bin, ['plugin', 'list']) ?? [];
  const wanted = new Set(plugins.map((p) => `${p.name}@${MARKETPLACE}`));
  for (const plugin of plugins) {
    const id = `${plugin.name}@${MARKETPLACE}`;
    const itemId = `claude:plugin:${plugin.name}`;
    const found = installed.find((i) => i.id === id && (i.scope ?? 'user') === 'user');
    if (found) {
      results.push(
        found.enabled === false
          ? result(itemId, settings, 'kept', `desactivado a mano; actívalo con \`claude plugin enable ${id}\``)
          : result(itemId, settings, 'unchanged'),
      );
      continue;
    }
    if (ctx.dryRun) {
      results.push(result(itemId, settings, 'create'));
      continue;
    }
    const r = run(ctx, bin, ['plugin', 'install', id, '--scope', 'user'], 60000);
    results.push(result(itemId, settings, r.ok ? 'create' : 'blocked', r.ok ? undefined : r.out));
  }
  // Plugins del toolkit que ya no están en el marketplace.
  for (const stale of installed.filter((i) => i.id.endsWith(`@${MARKETPLACE}`) && !wanted.has(i.id))) {
    const itemId = `claude:plugin:${stale.id.split('@')[0]}`;
    if (ctx.dryRun) {
      results.push(result(itemId, settings, 'remove'));
      continue;
    }
    const r = run(ctx, bin, ['plugin', 'uninstall', stale.id, '--scope', stale.scope ?? 'user'], 60000);
    results.push(result(itemId, settings, r.ok ? 'remove' : 'blocked', r.ok ? undefined : r.out));
  }
}

/** Desinstala los plugins del toolkit y retira su marketplace. */
export function removeClaudePlugins(ctx: Context, results: OpResult[], warnings: string[]): void {
  const settings = join(paths(ctx).claudeDir, 'settings.json');
  const bin = claudeBin(ctx);
  if (!bin) {
    const { plugins } = loadPlugins(ctx.repoRoot);
    if (plugins.length) {
      warnings.push(
        `[claude] no se encuentra \`claude\` en PATH: desinstala los plugins con \`claude plugin uninstall <plugin>@${MARKETPLACE}\` ` +
          `y \`claude plugin marketplace remove ${MARKETPLACE}\`.`,
      );
    }
    return;
  }
  const markets = listJson<MarketplaceEntry>(ctx, bin, ['plugin', 'marketplace', 'list']) ?? [];
  for (const name of [MARKETPLACE, LEGACY_MARKETPLACE]) {
    const mine = markets.find((m) => m.name === name);
    // Solo se retira el marketplace si apunta a este repositorio.
    if (mine && (!mine.path || mine.path === ctx.repoRoot)) removeMarketplace(ctx, bin, name, settings, results);
  }
}

/** Desinstala los plugins de un marketplace del toolkit y lo retira. */
function removeMarketplace(ctx: Context, bin: string, name: string, settings: string, results: OpResult[]): void {
  const installed = listJson<InstalledPlugin>(ctx, bin, ['plugin', 'list']) ?? [];
  for (const plugin of installed.filter((i) => i.id.endsWith(`@${name}`))) {
    const itemId = `claude:plugin:${plugin.id}`;
    if (ctx.dryRun) {
      results.push(result(itemId, settings, 'remove'));
      continue;
    }
    const r = run(ctx, bin, ['plugin', 'uninstall', plugin.id, '--scope', plugin.scope ?? 'user'], 60000);
    results.push(result(itemId, settings, r.ok ? 'remove' : 'blocked', r.ok ? undefined : r.out));
  }
  const marketId = `claude:marketplace:${name}`;
  if (ctx.dryRun) {
    results.push(result(marketId, settings, 'remove'));
    return;
  }
  const r = run(ctx, bin, ['plugin', 'marketplace', 'remove', name], 30000);
  results.push(result(marketId, settings, r.ok ? 'remove' : 'blocked', r.ok ? undefined : r.out));
}

export type PluginState = 'ok' | 'missing' | 'disabled' | 'unknown';

export interface PluginsStatus {
  /** `ok`: registrado y apunta a este repositorio; `other-path`: a otra carpeta; `unknown`: sin `claude`. */
  marketplace: 'ok' | 'missing' | 'other-path' | 'unknown';
  marketplacePath?: string;
  plugins: { name: string; state: PluginState; version?: string; folder?: string }[];
}

/** Estado de los plugins del toolkit para `doctor`, leído con la CLI de Claude Code. */
export function claudePluginStatus(ctx: Context): PluginsStatus {
  const { plugins } = loadPlugins(ctx.repoRoot);
  const bin = claudeBin(ctx);
  const markets = bin ? listJson<MarketplaceEntry>(ctx, bin, ['plugin', 'marketplace', 'list']) : undefined;
  const installed = bin ? listJson<InstalledPlugin & { version?: string; readFromFolder?: string }>(ctx, bin, ['plugin', 'list']) : undefined;
  const mine = markets?.find((m) => m.name === MARKETPLACE);
  return {
    marketplace: !markets ? 'unknown' : !mine ? 'missing' : mine.path && mine.path !== ctx.repoRoot ? 'other-path' : 'ok',
    marketplacePath: mine?.path,
    plugins: plugins.map((p) => {
      if (!installed) return { name: p.name, state: 'unknown' as const };
      const found = installed.find((i) => i.id === `${p.name}@${MARKETPLACE}`);
      if (!found) return { name: p.name, state: 'missing' as const };
      return {
        name: p.name,
        state: found.enabled === false ? ('disabled' as const) : ('ok' as const),
        version: found.version,
        folder: found.readFromFolder,
      };
    }),
  };
}
