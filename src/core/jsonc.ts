/**
 * Soporte mínimo para opencode.json(c). Solo se edita el fichero si NO contiene comentarios ni comas finales,
 * porque reescribirlo eliminaría ese contenido. En ese caso se informa y se pide el cambio manual.
 */

/** Elimina comentarios respetando cadenas. Devuelve también si había comentarios. */
export function stripJsonComments(text: string): { json: string; hadComments: boolean } {
  let out = '';
  let inString = false;
  let hadComments = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    const next = text[i + 1];
    if (inString) {
      out += c;
      if (c === '\\') {
        out += next ?? '';
        i++;
      } else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') {
      inString = true;
      out += c;
    } else if (c === '/' && next === '/') {
      hadComments = true;
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (c === '/' && next === '*') {
      hadComments = true;
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
    } else out += c;
  }
  return { json: out, hadComments };
}

export interface JsoncDoc {
  data: Record<string, unknown>;
  editable: boolean;
  reason?: string;
}

export function parseJsonc(text: string): JsoncDoc {
  const { json, hadComments } = stripJsonComments(text);
  const trailingComma = /,\s*[}\]]/.test(json);
  const tolerant = json.replace(/,(\s*[}\]])/g, '$1');
  const data = JSON.parse(tolerant) as unknown;
  if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new Error('la raíz debe ser un objeto');
  if (hadComments || trailingComma) {
    return {
      data: data as Record<string, unknown>,
      editable: false,
      reason: hadComments ? 'contiene comentarios' : 'contiene comas finales',
    };
  }
  return { data: data as Record<string, unknown>, editable: true };
}

export function serializeJson(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}
