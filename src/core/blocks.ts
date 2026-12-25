/**
 * Bloques delimitados dentro de ficheros Markdown ajenos (CLAUDE.md, AGENTS.md).
 * Permiten añadir y retirar las instrucciones del toolkit sin tocar el resto del fichero.
 */
export const BLOCK_BEGIN = '<!-- aitk:begin';
export const BLOCK_END = '<!-- aitk:end -->';
/** Marcadores anteriores al cambio de nombre: se reconocen para actualizar o retirar bloques ya instalados. */
const LEGACY_MARKERS: [string, string][] = [['<!-- ai-toolkit:begin', '<!-- ai-toolkit:end -->']];

export function renderBlock(inner: string): string {
  return `${BLOCK_BEGIN} · gestionado por aitk: no editar a mano; se retira con \`aitk uninstall\` -->\n${inner.trim()}\n${BLOCK_END}`;
}

export interface BlockLocation {
  start: number;
  end: number;
  text: string;
}

export function findBlock(content: string): BlockLocation | 'duplicated' | undefined {
  const found: BlockLocation[] = [];
  for (const [begin, endMarker] of [[BLOCK_BEGIN, BLOCK_END], ...LEGACY_MARKERS] as [string, string][]) {
    const start = content.indexOf(begin);
    if (start === -1) continue;
    if (content.indexOf(begin, start + 1) !== -1) return 'duplicated';
    const endIdx = content.indexOf(endMarker, start);
    if (endIdx === -1) return 'duplicated';
    const end = endIdx + endMarker.length;
    found.push({ start, end, text: content.slice(start, end) });
  }
  if (found.length > 1) return 'duplicated';
  return found[0];
}

export function upsertBlock(content: string, block: string): string {
  const loc = findBlock(content);
  if (loc === 'duplicated') throw new Error('bloque aitk duplicado o sin cierre');
  if (!loc) {
    const base = content.replace(/\s*$/, '');
    return base.length ? `${base}\n\n${block}\n` : `${block}\n`;
  }
  return content.slice(0, loc.start) + block + content.slice(loc.end);
}

export function removeBlock(content: string): string {
  const loc = findBlock(content);
  if (!loc || loc === 'duplicated') return content;
  const before = content.slice(0, loc.start).replace(/\n*$/, '');
  const after = content.slice(loc.end).replace(/^\n*/, '');
  if (!before) return after;
  if (!after) return `${before}\n`;
  return `${before}\n\n${after}`;
}
