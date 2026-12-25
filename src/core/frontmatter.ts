import { parse as parseYaml } from 'yaml';

export interface Frontmattered<T = Record<string, unknown>> {
  data: T;
  body: string;
}

const FM = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

export function parseFrontmatter(text: string, source = 'documento'): Frontmattered {
  const match = FM.exec(text);
  if (!match) throw new Error(`${source}: falta el bloque frontmatter YAML (--- ... ---) al inicio`);
  const data = parseYaml(match[1] ?? '') as unknown;
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`${source}: el frontmatter debe ser un objeto YAML`);
  }
  return { data: data as Record<string, unknown>, body: (match[2] ?? '').replace(/^\s*\n/, '') };
}
