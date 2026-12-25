import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { Context } from './context.ts';

/**
 * Sesiones vivas de los agentes en este equipo, para ver de un vistazo cuál trabaja, cuál espera y cuál está libre.
 * - Claude Code: `~/.claude/sessions/<pid>.json` (estado busy/waiting/idle) y el final del transcript en
 *   `~/.claude/projects/<cwd codificado>/<sessionId>.jsonl` (rama y última acción).
 * - OpenCode: su base SQLite (`opencode.db`), tablas `session_v2` y `session_part`. Su servidor local sirve la UI,
 *   no una API usable, así que se lee la base en solo lectura.
 */

export type SessionTool = 'claude' | 'opencode';
export type SessionStatus = 'busy' | 'waiting' | 'idle';

export interface AgentSession {
  tool: SessionTool;
  id: string;
  name: string;
  cwd: string;
  branch?: string;
  status: SessionStatus;
  /** Desde cuándo está en ese estado (ISO 8601). */
  since?: string;
  /** Última acción o mensaje, en una línea. */
  last?: string;
  model?: string;
  /** Id de la sesión en la app de escritorio de Claude (`local_…`), para abrirla con claude://code/continue?session=. */
  hostSessionId?: string;
  /** Solo con `idle`: el agente dio la tarea por terminada. Sin señal clara no se pone. */
  done?: true;
}

export interface SessionsReport {
  sessions: AgentSession[];
  errors: string[];
}

export interface SessionsOptions {
  now?: number;
  /** Comprueba si un proceso sigue vivo; inyectable en tests. */
  isAlive?: (pid: number) => boolean;
  /** Hay un proceso de OpenCode en marcha; sin él, ninguna sesión suya puede estar trabajando. */
  opencodeRunning?: boolean;
  /** Días hacia atrás para las sesiones de OpenCode. */
  days?: number;
}

function processAlive(pid: number): boolean {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function short(s: unknown, n = 120): string {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : `${t.slice(0, n - 1)}…`;
}

function describeTool(name: string, input: Record<string, unknown> | undefined): string {
  for (const k of ['description', 'command', 'file_path', 'path', 'pattern', 'query', 'url', 'prompt', 'skill']) {
    if (input?.[k]) return `${name}: ${short(input[k], 100)}`;
  }
  return name;
}

function tailLines(file: string, bytes = 200 * 1024): string[] {
  if (!existsSync(file)) return [];
  const size = statSync(file).size;
  const len = Math.min(size, bytes);
  const buf = Buffer.alloc(len);
  const fd = openSync(file, 'r');
  try {
    readSync(fd, buf, 0, len, size - len);
  } finally {
    closeSync(fd);
  }
  return buf.toString('utf8').split('\n');
}

const iso = (ms: unknown) => (typeof ms === 'number' && ms > 0 ? new Date(ms).toISOString() : undefined);

interface TranscriptEntry {
  type?: string;
  gitBranch?: string;
  message?: { content?: unknown };
}

/** Rama y última acción del final del transcript de Claude Code. */
function claudeTranscript(file: string): { branch?: string; last?: string } {
  let branch: string | undefined;
  let last: string | undefined;
  for (const line of tailLines(file).reverse()) {
    if (branch && last) break;
    let e: TranscriptEntry;
    try {
      e = JSON.parse(line) as TranscriptEntry;
    } catch {
      continue;
    }
    branch ??= e.gitBranch || undefined;
    if (last) continue;
    const c = e.message?.content;
    if (e.type === 'assistant' && Array.isArray(c)) {
      for (const x of [...c].reverse() as { type?: string; name?: string; input?: Record<string, unknown>; text?: string }[]) {
        if (x.type === 'tool_use') {
          last = describeTool(x.name ?? '', x.input);
          break;
        }
        if (x.type === 'text' && x.text?.trim()) {
          last = short(x.text);
          break;
        }
      }
    } else if (e.type === 'user' && typeof c === 'string' && c.trim()) {
      last = `usuario: ${short(c)}`;
    }
  }
  return { branch, last };
}

/**
 * La app de escritorio resume cada turno en `postTurnSummary`. La tarea está terminada si ese resumen es del último
 * mensaje, dice `completed` y no deja nada pendiente de la persona.
 */
function claudeTaskDone(ctx: Context, host: string): boolean {
  const base = join(ctx.home, 'Library', 'Application Support', 'Claude', 'claude-code-sessions');
  const dirs = (d: string) => readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(d, e.name));
  try {
    const file = dirs(base).flatMap(dirs).map((d) => join(d, `${host}.json`)).find((f) => existsSync(f));
    if (!file) return false;
    const d = JSON.parse(readFileSync(file, 'utf8')) as { lastAssistantUuid?: string; postTurnSummary?: Record<string, unknown> };
    const s = d.postTurnSummary;
    return !!s && s.status_category === 'completed' && !s.needs_action && !s.asks_user && !!s.summarizes_uuid && s.summarizes_uuid === d.lastAssistantUuid;
  } catch {
    return false;
  }
}

export function readClaudeSessions(ctx: Context, opts: SessionsOptions = {}): SessionsReport {
  const dir = join(ctx.home, '.claude', 'sessions');
  const isAlive = opts.isAlive ?? processAlive;
  const sessions: AgentSession[] = [];
  const errors: string[] = [];
  if (!existsSync(dir)) return { sessions, errors };
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    let d: Record<string, unknown>;
    try {
      d = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (!isAlive(Number(d.pid))) continue;
    const cwd = String(d.cwd ?? '');
    const id = String(d.sessionId ?? '');
    const encoded = cwd.replace(/[^a-zA-Z0-9]/g, '-');
    const { branch, last } = claudeTranscript(join(ctx.home, '.claude', 'projects', encoded, `${id}.jsonl`));
    const status = d.status === 'busy' || d.status === 'waiting' ? d.status : 'idle';
    const host = typeof d.hostSessionId === 'string' && /^local_[A-Za-z0-9-]{1,64}$/.test(d.hostSessionId) ? d.hostSessionId : undefined;
    sessions.push({ tool: 'claude', id, name: String(d.name ?? ''), cwd, branch, status, since: iso(d.statusUpdatedAt ?? d.updatedAt), last, hostSessionId: host, ...(status === 'idle' && host && claudeTaskDone(ctx, host) ? { done: true } : {}) });
  }
  return { sessions, errors };
}

interface SqliteDb {
  prepare(sql: string): { all(...params: unknown[]): Record<string, unknown>[] };
  close(): void;
}

function openSqlite(file: string): SqliteDb {
  // node:sqlite es experimental: se carga solo cuando hace falta y sin su aviso, que ensucia la salida del comando.
  const emit = process.emitWarning;
  process.emitWarning = ((w: string | Error, ...rest: unknown[]) => {
    if (!String(w).includes('SQLite')) (emit as (...a: unknown[]) => void).call(process, w, ...rest);
  }) as typeof process.emitWarning;
  try {
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as { DatabaseSync: new (p: string, o: { readOnly: boolean }) => SqliteDb };
    return new DatabaseSync(file, { readOnly: true });
  } finally {
    process.emitWarning = emit;
  }
}

export function opencodeDbPath(ctx: Context): string {
  const data = ctx.env.XDG_DATA_HOME || join(ctx.home, '.local', 'share');
  return join(data, 'opencode', 'opencode.db');
}

function opencodeProcessRunning(): boolean {
  return spawnSync('pgrep', ['-f', 'opencode'], { stdio: 'ignore' }).status === 0;
}

export function readOpencodeSessions(ctx: Context, opts: SessionsOptions = {}): SessionsReport {
  const file = opencodeDbPath(ctx);
  const sessions: AgentSession[] = [];
  const errors: string[] = [];
  if (!existsSync(file)) return { sessions, errors };
  const now = opts.now ?? Date.now();
  const running = opts.opencodeRunning ?? opencodeProcessRunning();
  let db: SqliteDb | undefined;
  try {
    db = openSqlite(file);
    // Las versiones antiguas de OpenCode no tienen `idle_outcome`.
    const outcome = db.prepare('pragma table_info(session_v2)').all().some((c) => c.name === 'idle_outcome') ? 'idle_outcome' : 'null as idle_outcome';
    const rows = db
      .prepare(`select id, title, directory, model, time_updated, time_busy, time_idle, ${outcome} from session_v2
        where parent_id is null and time_archived is null and time_updated > ? order by time_updated desc limit 30`)
      .all(now - (opts.days ?? 7) * 86_400_000);
    const parts = db.prepare('select type, data from session_part where session_id = ? order by time_updated desc limit 6');
    for (const r of rows) {
      const busyAt = Number(r.time_busy ?? 0);
      const idleAt = Number(r.time_idle ?? 0);
      const busy = busyAt > 0 && busyAt > idleAt;
      let last: string | undefined;
      let waiting = false;
      for (const p of parts.all(r.id)) {
        let x: { name?: string; text?: string; state?: { status?: string; input?: Record<string, unknown> } };
        try {
          x = JSON.parse(String(p.data));
        } catch {
          continue;
        }
        if (p.type === 'tool') {
          if (busy && (x.state?.status === 'pending' || x.name === 'question')) waiting = true;
          last ??= describeTool(x.name ?? '', x.state?.input);
        } else if (p.type === 'text' && x.text?.trim()) {
          last ??= short(x.text);
        }
      }
      let model: string | undefined;
      try {
        model = (JSON.parse(String(r.model ?? '{}')) as { id?: string }).id;
      } catch {
        model = undefined;
      }
      const status: SessionStatus = waiting ? 'waiting' : busy && running ? 'busy' : 'idle';
      sessions.push({
        tool: 'opencode',
        id: String(r.id),
        name: String(r.title ?? ''),
        cwd: String(r.directory ?? ''),
        status,
        since: iso(status === 'busy' ? busyAt : idleAt || Number(r.time_updated)),
        last,
        model,
        ...(status === 'idle' && !busy && r.idle_outcome === 'succeeded' ? { done: true } : {}),
      });
    }
  } catch (e) {
    errors.push(`opencode: ${(e as Error).message}`);
  } finally {
    db?.close();
  }
  return { sessions, errors };
}

export function readSessions(ctx: Context, opts: SessionsOptions = {}): SessionsReport {
  const parts = [readClaudeSessions(ctx, opts), readOpencodeSessions(ctx, opts)];
  return { sessions: parts.flatMap((p) => p.sessions), errors: parts.flatMap((p) => p.errors) };
}

const STATUS_LABEL: Record<SessionStatus, string> = { busy: 'trabajando', waiting: 'esperando', idle: 'libre' };
const ORDER: Record<SessionStatus, number> = { waiting: 0, busy: 1, idle: 2 };

/** Nombre corto del repositorio: sin worktree de Claude y sin carpetas genéricas como repo o code. */
export function repoLabel(cwd: string): string {
  const base = cwd.split('/.claude/worktrees/')[0]!.replace(/\/+$/, '');
  const parts = base.split('/');
  const lastPart = parts.at(-1) ?? '';
  return ['repo', 'code', 'app'].includes(lastPart) && parts.length > 1 ? parts.at(-2)! : lastPart;
}

export function formatSessions(report: SessionsReport, now = Date.now()): string {
  const out: string[] = [];
  const list = [...report.sessions].sort((a, b) => ORDER[a.status] - ORDER[b.status] || (b.since ?? '').localeCompare(a.since ?? ''));
  if (!list.length) out.push('Sin sesiones vivas de Claude Code ni de OpenCode.');
  for (const s of list) {
    const mins = s.since ? Math.round((now - Date.parse(s.since)) / 60000) : undefined;
    const age = mins === undefined ? '' : mins < 60 ? ` ${mins} min` : ` ${Math.round(mins / 60)} h`;
    const where = [repoLabel(s.cwd), s.branch].filter(Boolean).join(' @ ');
    out.push(`${s.tool.padEnd(9)} ${`${s.done ? 'finalizada' : STATUS_LABEL[s.status]}${age}`.padEnd(17)} ${where}${s.name ? ` · ${short(s.name, 50)}` : ''}`);
    if (s.last) out.push(`${' '.repeat(28)}↳ ${s.last}`);
  }
  for (const e of report.errors) out.push(`⚠ ${e}`);
  return out.join('\n');
}
