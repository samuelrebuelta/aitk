import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Context } from './context.ts';
import { paths } from './context.ts';

/**
 * Uso del plan de cada herramienta para decidir cuándo ceder el relevo.
 * - Claude: el plugin aitk-usage guarda en ~/.aitk/usage/claude.json lo que la sesión recibe en `session.measure`.
 * - Codex: cada sesión registra `rate_limits` en los eventos `token_count` de su rollout (~/.codex/sessions, y
 *   ~/.codex/archived_sessions para los hilos que la app de escritorio ya archivó).
 * - OpenCode: no expone el cupo del proveedor.
 * - Copilot (el proveedor de OpenCode): cupo mensual de peticiones premium con `gh api /copilot_internal/user`.
 */

export type UsageTool = 'claude' | 'codex' | 'opencode' | 'copilot';
export type WindowKind = 'five_hour' | 'seven_day' | 'monthly';

/** Umbrales fijos: a partir de aquí el agente cede el relevo. Los mismos que usa plugins/aitk-usage. */
export const THRESHOLDS: Record<WindowKind, number> = { five_hour: 85, seven_day: 95, monthly: 95 };

export interface UsageWindow {
  kind: WindowKind;
  percentUsed: number;
  /** ISO 8601. */
  resetsAt?: string;
  threshold: number;
  overThreshold: boolean;
}

export interface ToolUsage {
  tool: UsageTool;
  available: boolean;
  /** Momento de la lectura (ISO 8601). */
  readAt?: string;
  source?: string;
  windows: UsageWindow[];
  /** Alguna ventana supera su umbral: hay que ceder el relevo. */
  handOff: boolean;
  note?: string;
}

const KIND_BY_MINUTES: Record<number, WindowKind> = { 300: 'five_hour', 10080: 'seven_day' };

function toWindow(kind: WindowKind, percentUsed: number, resetsAt: string | undefined, now: number): UsageWindow | undefined {
  // Una ventana ya reiniciada no dice nada del uso actual: se descarta.
  if (resetsAt && Date.parse(resetsAt) <= now) return undefined;
  const threshold = THRESHOLDS[kind];
  return { kind, percentUsed, resetsAt, threshold, overThreshold: percentUsed >= threshold };
}

function finish(u: Omit<ToolUsage, 'handOff'>): ToolUsage {
  return { ...u, handOff: u.windows.some((w) => w.overThreshold) };
}

export function readClaudeUsage(ctx: Context, now = Date.now()): ToolUsage {
  // Ruta fija: el plugin aitk-usage escribe en $HOME/.aitk sin conocer AITK_HOME.
  const file = join(ctx.home, '.aitk', 'usage', 'claude.json');
  if (!existsSync(file)) {
    return finish({ tool: 'claude', available: false, windows: [], note: 'sin datos: el plugin aitk-usage los guarda tras la primera respuesta de una sesión con suscripción (en Desktop, get_usage los da al momento)' });
  }
  try {
    const data = JSON.parse(readFileSync(file, 'utf8')) as { updatedAt?: string; windows?: { kind: string; percentUsed: number; resetsAt?: string | null }[] };
    const windows = (data.windows ?? [])
      .filter((w) => w.kind === 'five_hour' || w.kind === 'seven_day')
      .map((w) => toWindow(w.kind as WindowKind, w.percentUsed, w.resetsAt ?? undefined, now))
      .filter((w): w is UsageWindow => !!w);
    return finish({ tool: 'claude', available: true, readAt: data.updatedAt, source: file, windows });
  } catch (e) {
    return finish({ tool: 'claude', available: false, windows: [], note: `no se pudo leer ${file}: ${(e as Error).message}` });
  }
}

/** Rollouts de Codex del más reciente al más antiguo (sessions/AAAA/MM/DD/*.jsonl), mirando solo los últimos días. */
function codexRollouts(dir: string, maxDays = 7): string[] {
  const desc = (p: string) => (existsSync(p) ? readdirSync(p).filter((n) => /^\d+$/.test(n)).sort().reverse() : []);
  const days: string[] = [];
  for (const y of desc(dir)) {
    for (const m of desc(join(dir, y))) {
      for (const d of desc(join(dir, y, m))) {
        days.push(join(dir, y, m, d));
        if (days.length >= maxDays) break;
      }
      if (days.length >= maxDays) break;
    }
    if (days.length >= maxDays) break;
  }
  return days
    .flatMap((d) => readdirSync(d).filter((n) => n.endsWith('.jsonl')).map((n) => join(d, n)))
    .map((f) => ({ f, t: statSync(f).mtimeMs }))
    .sort((a, b) => b.t - a.t)
    .map((x) => x.f);
}

/** Últimos bytes del fichero: los rollouts crecen mucho y la lectura más reciente está al final. */
function tail(file: string, bytes = 512 * 1024): string {
  const size = statSync(file).size;
  const fd = openSync(file, 'r');
  try {
    const len = Math.min(size, bytes);
    const buf = Buffer.alloc(len);
    readSync(fd, buf, 0, len, size - len);
    return buf.toString('utf8');
  } finally {
    closeSync(fd);
  }
}

interface CodexWindow {
  used_percent?: number;
  window_minutes?: number;
  resets_at?: number;
}

/** Rollouts que Codex ya archivó (archived_sessions/*.jsonl, sin carpetas por día) tocados en la última semana. */
function codexArchived(dir: string, now: number): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => n.endsWith('.jsonl'))
    .map((n) => join(dir, n))
    .filter((f) => now - statSync(f).mtimeMs < 7 * 86_400_000);
}

export function readCodexUsage(ctx: Context, now = Date.now()): ToolUsage {
  const dir = join(paths(ctx).codexHome, 'sessions');
  // La app de escritorio archiva sus hilos: su lectura más reciente puede estar en archived_sessions.
  const files = [...codexRollouts(dir), ...codexArchived(join(paths(ctx).codexHome, 'archived_sessions'), now)]
    .map((f) => ({ f, t: statSync(f).mtimeMs }))
    .sort((x, y) => y.t - x.t)
    .map((x) => x.f);
  for (const file of files.slice(0, 20)) {
    const lines = tail(file).split('\n').reverse();
    for (const line of lines) {
      if (!line.includes('"rate_limits"')) continue;
      try {
        const ev = JSON.parse(line) as { timestamp?: string; payload?: { rate_limits?: { primary?: CodexWindow; secondary?: CodexWindow } } };
        const rl = ev.payload?.rate_limits;
        if (!rl) continue;
        const windows = [rl.primary, rl.secondary]
          .map((w) => {
            const kind = w?.window_minutes !== undefined ? KIND_BY_MINUTES[w.window_minutes] : undefined;
            if (!w || !kind || typeof w.used_percent !== 'number') return undefined;
            return toWindow(kind, w.used_percent, w.resets_at ? new Date(w.resets_at * 1000).toISOString() : undefined, now);
          })
          .filter((w): w is UsageWindow => !!w);
        return finish({ tool: 'codex', available: true, readAt: ev.timestamp, source: file, windows });
      } catch {
        // Línea cortada al leer solo el final: se prueba la anterior.
      }
    }
  }
  return finish({ tool: 'codex', available: false, windows: [], note: `sin lecturas de rate_limits en ${dir}` });
}

export function readOpencodeUsage(): ToolUsage {
  return finish({ tool: 'opencode', available: false, windows: [], note: 'OpenCode no expone el cupo del proveedor; vigila solo el contexto' });
}

interface CopilotUser {
  copilot_plan?: string;
  quota_reset_date?: string;
  quota_snapshots?: { premium_interactions?: { percent_remaining?: number; unlimited?: boolean; timestamp_utc?: string } };
}

/** Cupo mensual de Copilot. Usa el `gh` del PATH con la cuenta que tenga activa; sin `gh` o sin Copilot, no hay datos. */
export function readCopilotUsage(ctx: Context, now = Date.now()): ToolUsage {
  const r = spawnSync('gh', ['api', '/copilot_internal/user'], { env: { ...process.env, ...ctx.env }, encoding: 'utf8', timeout: 15_000 });
  if (r.error || r.status !== 0) {
    return finish({ tool: 'copilot', available: false, windows: [], note: r.error ? 'sin `gh` en el PATH' : 'gh no devuelve el cupo de Copilot (¿cuenta sin Copilot o sin sesión?)' });
  }
  try {
    const d = JSON.parse(r.stdout) as CopilotUser;
    const q = d.quota_snapshots?.premium_interactions;
    if (!q || q.unlimited || typeof q.percent_remaining !== 'number') {
      return finish({ tool: 'copilot', available: true, source: 'gh api /copilot_internal/user', windows: [], note: q?.unlimited ? 'peticiones premium ilimitadas' : undefined });
    }
    const used = Math.round((100 - q.percent_remaining) * 10) / 10;
    const resetsAt = d.quota_reset_date ? new Date(`${d.quota_reset_date}T00:00:00Z`).toISOString() : undefined;
    const w = toWindow('monthly', used, resetsAt, now);
    const readAt = q.timestamp_utc ? new Date(q.timestamp_utc).toISOString() : undefined;
    return finish({ tool: 'copilot', available: true, readAt, source: 'gh api /copilot_internal/user', windows: w ? [w] : [] });
  } catch (e) {
    return finish({ tool: 'copilot', available: false, windows: [], note: `respuesta de gh no válida: ${(e as Error).message}` });
  }
}

export function readUsage(ctx: Context, now = Date.now()): ToolUsage[] {
  return [readClaudeUsage(ctx, now), readCodexUsage(ctx, now), readOpencodeUsage(), readCopilotUsage(ctx, now)];
}

const LABEL: Record<WindowKind, string> = { five_hour: '5 h', seven_day: 'semanal', monthly: 'mensual' };

function hhmm(iso: string, now: number): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date(now).toDateString();
  const time = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return sameDay ? time : `${d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' })} ${time}`;
}

export function formatUsage(list: ToolUsage[], now = Date.now()): string {
  const out: string[] = [];
  for (const u of list) {
    if (!u.available) {
      out.push(`${u.tool.padEnd(9)} — ${u.note ?? 'sin datos'}`);
      continue;
    }
    if (!u.windows.length && u.note) {
      out.push(`${u.tool.padEnd(9)} ${u.note}`);
      continue;
    }
    const parts = u.windows.map((w) => `${LABEL[w.kind]} ${w.percentUsed} %${w.overThreshold ? ` ⚠ ≥${w.threshold}` : ''}${w.resetsAt ? ` (reinicia ${hhmm(w.resetsAt, now)})` : ''}`);
    const age = u.readAt ? Math.round((now - Date.parse(u.readAt)) / 60000) : undefined;
    out.push(`${u.tool.padEnd(9)} ${parts.join(' · ') || 'ventanas reiniciadas'}${age !== undefined && age >= 1 ? `  [lectura de hace ${age} min]` : ''}${u.handOff ? '  → cede el relevo' : ''}`);
  }
  return out.join('\n');
}
