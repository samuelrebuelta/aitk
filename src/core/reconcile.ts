import type { Context } from './context.ts';
import { tildify } from './context.ts';
import { findBlock, removeBlock, upsertBlock } from './blocks.ts';
import {
  backupPath,
  createSymlink,
  lstatSafe,
  readLink,
  readText,
  removePath,
  restoreBackup,
  sha256,
  writeText,
} from './fsops.ts';
import type { BlockItem, DesiredItem, FileItem, JsonEntryItem, ManagedItem, OpResult, SymlinkItem } from './items.ts';
import { parseJsonc, serializeJson } from './jsonc.ts';
import type { Manifest } from './manifest.ts';
import { dropItem, findItem, upsertItem } from './manifest.ts';

/** En dry-run el backup aún no existe: se muestra como marcador, no como ruta. */
function showBackup(ctx: Context, backup: string): string {
  return backup.startsWith('(') ? 'se haría al aplicar' : tildify(ctx, backup);
}

function record(m: Manifest, item: DesiredItem, extra: Partial<ManagedItem>, prev?: ManagedItem): void {
  const managed: ManagedItem = {
    id: item.id,
    owner: item.owner,
    kind: item.kind,
    path: item.path,
    updatedAt: new Date().toISOString(),
    backup: prev?.backup,
    replaced: prev?.replaced,
    createdFile: prev?.createdFile,
    createdKey: prev?.createdKey,
  };
  if (item.kind === 'symlink') managed.target = item.target;
  if (item.kind === 'json-array-entry') {
    managed.key = item.key;
    managed.value = item.value;
  }
  upsertItem(m, { ...managed, ...extra });
}

function res(item: { id: string; path: string }, action: OpResult['action'], detail?: string): OpResult {
  return { id: item.id, path: item.path, action, detail };
}

function applySymlink(ctx: Context, m: Manifest, item: SymlinkItem): OpResult {
  const st = lstatSafe(item.path);
  const prev = findItem(m, item.id);
  if (!st) {
    if (!ctx.dryRun) createSymlink(item.target, item.path);
    record(m, item, {}, prev);
    return res(item, 'create');
  }
  if (st.isSymbolicLink() && readLink(item.path) === item.target) {
    record(m, item, {}, prev);
    return res(item, 'unchanged');
  }
  if (prev && st.isSymbolicLink() && prev.target && readLink(item.path) === prev.target) {
    // Enlace propio con destino antiguo (p. ej. el repositorio cambió de carpeta).
    if (!ctx.dryRun) {
      removePath(item.path);
      createSymlink(item.target, item.path);
    }
    record(m, item, {}, prev);
    return res(item, 'update', 'destino actualizado');
  }
  if (!ctx.force) return res(item, 'conflict', prev ? 'modificado manualmente' : 'existe y no lo gestiona aitk');
  const backup = ctx.dryRun ? '(backup)' : backupPath(ctx, item.path, { move: true });
  if (!ctx.dryRun) createSymlink(item.target, item.path);
  record(m, item, prev?.replaced ? {} : { backup, replaced: true }, prev);
  return res(item, 'update', `sustituido con --force (backup: ${showBackup(ctx, backup)})`);
}

function applyFile(ctx: Context, m: Manifest, item: FileItem): OpResult {
  const st = lstatSafe(item.path);
  const prev = findItem(m, item.id);
  const wanted = sha256(item.content);
  if (!st) {
    if (!ctx.dryRun) writeText(item.path, item.content);
    record(m, item, { sha: wanted }, prev);
    return res(item, 'create');
  }
  if (!st.isFile()) {
    return res(item, 'conflict', 'existe pero no es un fichero regular');
  }
  const current = sha256(readText(item.path) ?? '');
  if (current === wanted) {
    record(m, item, { sha: wanted }, prev);
    return res(item, 'unchanged');
  }
  if (prev && current === prev.sha) {
    if (!ctx.dryRun) writeText(item.path, item.content);
    record(m, item, { sha: wanted }, prev);
    return res(item, 'update');
  }
  // El fichero actual no es el que generó el toolkit: ajeno o editado a mano.
  const reason = prev ? 'modificado manualmente desde la última sincronización' : 'existe un fichero ajeno con ese nombre';
  if (!ctx.force) return res(item, 'conflict', `${reason}; usa --force para sustituirlo (se hará backup)`);
  const backup = ctx.dryRun ? '(backup)' : backupPath(ctx, item.path);
  if (!ctx.dryRun) writeText(item.path, item.content);
  record(m, item, prev ? { sha: wanted } : { sha: wanted, backup, replaced: true }, prev);
  return res(item, 'update', `${reason}; sustituido con --force (backup: ${showBackup(ctx, backup)})`);
}

function applyBlock(ctx: Context, m: Manifest, item: BlockItem): OpResult {
  const prev = findItem(m, item.id);
  const wanted = sha256(item.content);
  const current = readText(item.path);
  if (current === undefined) {
    if (!ctx.dryRun) writeText(item.path, `${item.content}\n`);
    record(m, item, { sha: wanted, createdFile: true }, prev);
    return res(item, 'create', 'fichero creado');
  }
  const loc = findBlock(current);
  if (loc === 'duplicated') return res(item, 'blocked', 'bloque aitk duplicado o sin cierre: corrígelo a mano');
  if (!loc) {
    const backup = prev?.backup ?? (ctx.dryRun ? '(backup)' : backupPath(ctx, item.path));
    if (!ctx.dryRun) writeText(item.path, upsertBlock(current, item.content));
    record(m, item, { sha: wanted, backup, createdFile: prev?.createdFile ?? false }, prev);
    return res(item, 'create', `bloque añadido (backup previo: ${showBackup(ctx, backup)})`);
  }
  if (loc.text === item.content) {
    record(m, item, { sha: wanted }, prev);
    return res(item, 'unchanged');
  }
  if (prev?.sha && sha256(loc.text) !== prev.sha && !ctx.force) {
    return res(item, 'conflict', 'el bloque aitk se editó a mano; usa --force para regenerarlo');
  }
  if (!ctx.dryRun) {
    if (prev?.sha && sha256(loc.text) !== prev.sha) backupPath(ctx, item.path);
    writeText(item.path, upsertBlock(current, item.content));
  }
  record(m, item, { sha: wanted }, prev);
  return res(item, 'update');
}

function applyJsonEntry(ctx: Context, m: Manifest, item: JsonEntryItem): OpResult {
  const prev = findItem(m, item.id);
  const current = readText(item.path);
  if (current === undefined) {
    const data = { ...(item.createWith ?? {}), [item.key]: [item.value] };
    if (!ctx.dryRun) writeText(item.path, serializeJson(data));
    record(m, item, { createdFile: true, createdKey: true }, prev);
    return res(item, 'create', 'fichero creado');
  }
  let doc;
  try {
    doc = parseJsonc(current);
  } catch (e) {
    return res(item, 'blocked', `JSON no válido (${(e as Error).message})`);
  }
  const arr = doc.data[item.key];
  if (arr !== undefined && !Array.isArray(arr)) return res(item, 'blocked', `"${item.key}" no es un array`);
  if (Array.isArray(arr) && arr.includes(item.value)) {
    record(m, item, {}, prev);
    return res(item, 'unchanged');
  }
  if (!doc.editable) {
    return res(item, 'blocked', `no se edita automáticamente porque ${doc.reason}: añade "${item.value}" a "${item.key}" a mano`);
  }
  const backup = prev?.backup ?? (ctx.dryRun ? '(backup)' : backupPath(ctx, item.path));
  doc.data[item.key] = [...((arr as unknown[]) ?? []), item.value];
  if (!ctx.dryRun) writeText(item.path, serializeJson(doc.data));
  record(m, item, { backup, createdKey: prev?.createdKey ?? arr === undefined, createdFile: prev?.createdFile ?? false }, prev);
  return res(item, 'create', `entrada añadida a "${item.key}" (backup previo: ${showBackup(ctx, backup)})`);
}

export function applyItem(ctx: Context, m: Manifest, item: DesiredItem): OpResult {
  // Si el elemento cambió de ruta (o de valor, en una entrada JSON), se retira el anterior antes de crear el nuevo:
  // así un cambio de nombre o de carpeta no deja huérfanos.
  const prev = findItem(m, item.id);
  if (prev && (prev.path !== item.path || (item.kind === 'json-array-entry' && prev.value !== item.value))) {
    const removed = removeItem(ctx, m, prev);
    if (removed.action === 'blocked' || removed.action === 'kept') return removed;
    if (ctx.dryRun) dropItem(m, prev.id);
    const r = applyKind(ctx, m, item);
    const moved = prev.path !== item.path ? `antes en ${tildify(ctx, prev.path)}` : `sustituye "${String(prev.value)}"`;
    return { ...r, detail: r.detail ? `${r.detail}; ${moved}` : moved };
  }
  return applyKind(ctx, m, item);
}

function applyKind(ctx: Context, m: Manifest, item: DesiredItem): OpResult {
  switch (item.kind) {
    case 'symlink':
      return applySymlink(ctx, m, item);
    case 'file':
      return applyFile(ctx, m, item);
    case 'block':
      return applyBlock(ctx, m, item);
    case 'json-array-entry':
      return applyJsonEntry(ctx, m, item);
  }
}

function restoreIfReplaced(ctx: Context, item: ManagedItem): string {
  if (!item.replaced || !item.backup || ctx.dryRun) return '';
  return restoreBackup(item.backup, item.path) ? `; restaurado el original desde ${tildify(ctx, item.backup)}` : '';
}

/** Elimina un elemento gestionado sin tocar nada que no haya creado el toolkit. */
export function removeItem(ctx: Context, m: Manifest, item: ManagedItem): OpResult {
  const st = lstatSafe(item.path);
  if (!st) {
    if (!ctx.dryRun) dropItem(m, item.id);
    return res(item, 'remove', 'ya no existía');
  }
  if (item.kind === 'symlink') {
    if (st.isSymbolicLink() && readLink(item.path) === item.target) {
      if (!ctx.dryRun) {
        removePath(item.path);
        dropItem(m, item.id);
      }
      return res(item, 'remove', restoreIfReplaced(ctx, item).replace(/^; /, '') || undefined);
    }
    if (!ctx.dryRun) dropItem(m, item.id);
    return res(item, 'kept', 'ya no es el enlace del toolkit; no se toca');
  }
  if (item.kind === 'file') {
    const current = sha256(readText(item.path) ?? '');
    if (current !== item.sha && !ctx.force) {
      if (!ctx.dryRun) dropItem(m, item.id);
      return res(item, 'kept', 'modificado manualmente; no se elimina (usa --force para eliminarlo con backup)');
    }
    if (!ctx.dryRun) {
      if (current !== item.sha) backupPath(ctx, item.path);
      removePath(item.path);
      dropItem(m, item.id);
    }
    return res(item, 'remove', restoreIfReplaced(ctx, item).replace(/^; /, '') || undefined);
  }
  if (item.kind === 'block') {
    const current = readText(item.path) ?? '';
    const loc = findBlock(current);
    if (!loc) {
      if (!ctx.dryRun) dropItem(m, item.id);
      return res(item, 'remove', 'el bloque ya no estaba');
    }
    if (loc === 'duplicated') return res(item, 'blocked', 'bloque duplicado o sin cierre: retíralo a mano');
    const next = removeBlock(current);
    if (!ctx.dryRun) {
      if (item.createdFile && !next.trim()) removePath(item.path);
      else writeText(item.path, next);
      dropItem(m, item.id);
    }
    return res(item, 'remove', item.createdFile && !next.trim() ? 'fichero creado por el toolkit eliminado' : 'bloque retirado; resto del fichero intacto');
  }
  // json-array-entry
  let doc;
  try {
    doc = parseJsonc(readText(item.path) ?? '');
  } catch (e) {
    return res(item, 'blocked', `JSON no válido (${(e as Error).message})`);
  }
  const arr = doc.data[item.key!];
  if (!Array.isArray(arr) || !arr.includes(item.value)) {
    if (!ctx.dryRun) dropItem(m, item.id);
    return res(item, 'remove', 'la entrada ya no estaba');
  }
  if (!doc.editable) return res(item, 'blocked', `quita "${item.value}" de "${item.key}" a mano (${doc.reason})`);
  const rest = arr.filter((v) => v !== item.value);
  if (rest.length === 0 && item.createdKey) delete doc.data[item.key!];
  else doc.data[item.key!] = rest;
  const onlySchema = Object.keys(doc.data).every((k) => k === '$schema');
  if (!ctx.dryRun) {
    if (item.createdFile && onlySchema) removePath(item.path);
    else writeText(item.path, serializeJson(doc.data));
    dropItem(m, item.id);
  }
  return res(item, 'remove', 'entrada retirada');
}
