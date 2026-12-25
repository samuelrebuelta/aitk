import type { Context } from './context.ts';
import { paths } from './context.ts';
import type { Platform } from './definitions.ts';
import { readText, writeText } from './fsops.ts';
import type { ManagedItem } from './items.ts';

export interface Selection {
  skills?: string[];
}

export interface PlatformState {
  installedAt: string;
  lastSync: string;
  selection: Selection;
}

export interface Manifest {
  schemaVersion: 1;
  repoRoot: string;
  platforms: Partial<Record<Platform, PlatformState>>;
  items: ManagedItem[];
}

export function emptyManifest(ctx: Context): Manifest {
  return { schemaVersion: 1, repoRoot: ctx.repoRoot, platforms: {}, items: [] };
}

export function loadManifest(ctx: Context): Manifest {
  const text = readText(paths(ctx).manifest);
  if (!text) return emptyManifest(ctx);
  const data = JSON.parse(text) as Manifest;
  if (data.schemaVersion !== 1) throw new Error(`manifiesto con versión no soportada: ${String(data.schemaVersion)}`);
  data.items ??= [];
  data.platforms ??= {};
  // Las versiones con agentes guardaban también `selection.agents`: se descarta y sync retira esos agentes.
  for (const state of Object.values(data.platforms)) {
    if (state) state.selection = state.selection?.skills ? { skills: state.selection.skills } : {};
  }
  return data;
}

export function saveManifest(ctx: Context, m: Manifest): void {
  if (ctx.dryRun) return;
  m.repoRoot = ctx.repoRoot;
  m.items.sort((a, b) => a.id.localeCompare(b.id));
  writeText(paths(ctx).manifest, `${JSON.stringify(m, null, 2)}\n`, 0o600);
}

export function findItem(m: Manifest, id: string): ManagedItem | undefined {
  return m.items.find((i) => i.id === id);
}

export function upsertItem(m: Manifest, item: ManagedItem): void {
  const idx = m.items.findIndex((i) => i.id === item.id);
  if (idx === -1) m.items.push(item);
  else m.items[idx] = item;
}

export function dropItem(m: Manifest, id: string): void {
  m.items = m.items.filter((i) => i.id !== id);
}
