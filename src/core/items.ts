import type { Platform } from './definitions.ts';

export type Owner = Platform | 'cli';

interface Base {
  /** Identificador estable, p. ej. `claude:skill:aitk-debug`. */
  id: string;
  owner: Owner;
  path: string;
}

/** Enlace simbólico individual a un elemento del repositorio (skills, CLI). */
export interface SymlinkItem extends Base {
  kind: 'symlink';
  target: string;
}
/** Fichero nativo generado a partir de las definiciones comunes. */
export interface FileItem extends Base {
  kind: 'file';
  content: string;
}
/** Bloque delimitado dentro de un Markdown ajeno (CLAUDE.md, AGENTS.md). */
export interface BlockItem extends Base {
  kind: 'block';
  content: string;
}
/** Valor dentro de un array de un JSON de configuración ajeno (opencode.json `instructions`). */
export interface JsonEntryItem extends Base {
  kind: 'json-array-entry';
  key: string;
  value: string;
  /** Contenido inicial si hay que crear el fichero. */
  createWith?: Record<string, unknown>;
}

export type DesiredItem = SymlinkItem | FileItem | BlockItem | JsonEntryItem;

export interface ManagedItem {
  id: string;
  owner: Owner;
  kind: DesiredItem['kind'];
  path: string;
  target?: string;
  key?: string;
  value?: string;
  /** Hash del contenido gestionado (fichero completo o bloque). */
  sha?: string;
  /** El toolkit creó el fichero contenedor (se borra al desinstalar si queda vacío). */
  createdFile?: boolean;
  /** El toolkit creó la clave JSON (se elimina si queda vacía). */
  createdKey?: boolean;
  /** Backup del elemento ajeno que se sustituyó con --force, o del fichero antes de editarlo. */
  backup?: string;
  /** El backup sustituía al elemento (se restaura al desinstalar). */
  replaced?: boolean;
  updatedAt: string;
}

export type Action = 'create' | 'update' | 'unchanged' | 'conflict' | 'remove' | 'kept' | 'blocked' | 'restore';

export interface OpResult {
  id: string;
  path: string;
  action: Action;
  detail?: string;
}
