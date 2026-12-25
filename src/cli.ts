#!/usr/bin/env node
import type { Context } from './core/context.ts';
import { createContext, migrateStateDir, tildify } from './core/context.ts';
import type { Platform, Toolkit } from './core/definitions.ts';
import { loadToolkit, PLATFORMS } from './core/definitions.ts';
import { detect } from './core/detect.ts';
import { doctor } from './core/doctor.ts';
import { runEvals } from './core/evals.ts';
import type { OpResult } from './core/items.ts';
import type { Selection } from './core/manifest.ts';
import type { OperationReport } from './core/operations.ts';
import { install, RESET_SELECTION, status, sync, uninstall } from './core/operations.ts';
import { updateRepo } from './core/update.ts';
import { formatSessions, readSessions } from './core/sessions.ts';
import { formatUsage, readUsage } from './core/usage.ts';
import { validateRepo } from './core/validate.ts';
import { adapters } from './adapters/index.ts';

const HELP = `aitk — skills e instrucciones comunes para Claude Code, Codex y OpenCode

Uso:
  aitk install (--all | --claude | --codex | --opencode)... [--skills x,y] [--all-items]
  aitk sync
  aitk update [--no-sync]
  aitk status [--json]
  aitk usage [--json]
  aitk sessions [--json]
  aitk doctor [--deep] [--json]
  aitk validate
  aitk list skills
  aitk eval [--only texto] [--model alias] [--dry-run]
  aitk uninstall (--all | --claude | --codex | --opencode)...

Opciones comunes:
  --dry-run     muestra lo que se haría sin cambiar nada
  --force       sustituye elementos en conflicto o editados a mano (siempre con backup)
  -v, --verbose salida detallada
  -h, --help    esta ayuda

--all en install usa las plataformas detectadas en este equipo.
--skills limita la instalación a esas skills; --all-items vuelve a instalarlo todo.
usage muestra el uso del plan de Claude, Codex y Copilot y si toca ceder el relevo (umbrales: 5 h ≥85 %, semanal y mensual ≥95 %).
sessions lista las sesiones vivas de Claude Code y OpenCode: trabajando, esperando, libres o finalizadas, con repo, rama y última acción.
eval llama a «claude -p» con las skills instaladas para medir si se activan: consume tu suscripción y no se ejecuta en CI.`;

interface Args {
  command?: string;
  sub?: string;
  flags: Set<string>;
  values: Record<string, string>;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { flags: new Set(), values: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '-v') args.flags.add('verbose');
    else if (a === '-h') args.flags.add('help');
    else if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=', 2) as [string, string | undefined];
      if (k === 'skills' || k === 'only' || k === 'model') {
        const value = v ?? argv[++i];
        if (!value || value.startsWith('--')) throw new Error(`--${k} necesita un valor`);
        args.values[k] = value;
      } else args.flags.add(k);
    } else if (!args.command) args.command = a;
    else if (!args.sub) args.sub = a;
    else throw new Error(`argumento inesperado: ${a}`);
  }
  return args;
}

const KNOWN_FLAGS = new Set(['all', 'claude', 'codex', 'opencode', 'dry-run', 'force', 'verbose', 'help', 'json', 'deep', 'no-sync', 'all-items']);

function platformsFrom(args: Args, ctx: Context, forInstall: boolean): Platform[] {
  const explicit = PLATFORMS.filter((p) => args.flags.has(p));
  if (args.flags.has('all')) {
    if (!forInstall) return [...PLATFORMS];
    const detected = PLATFORMS.filter((p) => {
      const d = detect(ctx, p);
      return d.installed || d.configured;
    });
    if (!detected.length) throw new Error('no se ha detectado ninguna plataforma; indica --claude, --codex u --opencode');
    return [...new Set([...detected, ...explicit])];
  }
  if (!explicit.length) throw new Error('indica --all o al menos una plataforma (--claude, --codex, --opencode)');
  return explicit;
}

const ICON: Record<OpResult['action'], string> = {
  create: '+',
  update: '~',
  unchanged: '=',
  remove: '-',
  restore: '↺',
  kept: '!',
  conflict: '✖',
  blocked: '⛔',
};

function printReport(ctx: Context, report: OperationReport, title: string): number {
  const counts: Record<string, number> = {};
  for (const r of report.results) counts[r.action] = (counts[r.action] ?? 0) + 1;
  console.log(`${ctx.dryRun ? '[dry-run] ' : ''}${title}`);
  for (const r of report.results) {
    if (r.action === 'unchanged' && !ctx.verbose) continue;
    console.log(`  ${ICON[r.action]} ${r.action.padEnd(9)} ${r.id.padEnd(40)} ${tildify(ctx, r.path)}${r.detail ? `\n      ${r.detail}` : ''}`);
  }
  for (const w of [...new Set(report.warnings)]) console.log(`  ⚠ ${w}`);
  console.log(`  Resumen: ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ') || 'sin cambios'}`);
  const problems = report.results.filter((r) => r.action === 'conflict' || r.action === 'blocked' || r.action === 'kept');
  if (problems.length) {
    console.log(`  ${problems.length} elemento(s) requieren tu atención (conflict/blocked/kept). Nada ajeno se ha sobrescrito.`);
    return 2;
  }
  return 0;
}

function selectionFrom(args: Args, tk: Toolkit): Selection {
  if (args.flags.has('all-items')) return RESET_SELECTION;
  const sel: Selection = {};
  if (args.values.skills) {
    sel.skills = args.values.skills.split(',').map((s) => s.trim()).filter(Boolean);
    const unknown = sel.skills.filter((a) => !tk.skills.some((x) => x.name === a));
    if (unknown.length) throw new Error(`skills desconocidas: ${unknown.join(', ')}`);
  }
  return sel;
}

function runValidate(ctx: Context, tk: Toolkit): number {
  const r = validateRepo(ctx, tk);
  for (const c of r.checks) console.log(`  ✔ ${c}`);
  for (const w of r.warnings) console.log(`  ⚠ ${w}`);
  for (const e of r.errors) console.log(`  ✖ ${e}`);
  console.log(r.errors.length ? `Validación fallida: ${r.errors.length} error(es).` : 'Validación correcta.');
  return r.errors.length ? 1 : 0;
}

export function main(argv: string[]): number {
  const args = parseArgs(argv);
  const unknownFlags = [...args.flags].filter((f) => !KNOWN_FLAGS.has(f));
  if (unknownFlags.length) throw new Error(`opción desconocida: --${unknownFlags.join(', --')}`);
  if (!args.command || args.flags.has('help') || args.command === 'help') {
    console.log(HELP);
    return 0;
  }
  const ctx = createContext({
    dryRun: args.flags.has('dry-run'),
    force: args.flags.has('force'),
    verbose: args.flags.has('verbose'),
  });
  // Solo los comandos que escriben migran ~/.ai-toolkit a ~/.aitk; los de lectura (validate, status, doctor, eval…) la leen donde esté.
  if (['install', 'sync', 'update', 'uninstall'].includes(args.command)) {
    const migrated = migrateStateDir(ctx);
    if (migrated) console.log(`· ${migrated}`);
  }
  let tk = loadToolkit(ctx);

  switch (args.command) {
    case 'install': {
      const platforms = platformsFrom(args, ctx, true);
      for (const p of platforms) {
        const d = detect(ctx, p);
        if (!d.installed) console.log(`⚠ ${p}: no se encuentra el binario${d.configured ? ' (sí su configuración)' : ''}; se instala igualmente.`);
      }
      return printReport(ctx, install(ctx, tk, platforms, selectionFrom(args, tk)), `Instalación: ${platforms.join(', ')}`);
    }
    case 'sync':
      return printReport(ctx, sync(ctx, tk), 'Sincronización');
    case 'uninstall': {
      const platforms = platformsFrom(args, ctx, false);
      return printReport(ctx, uninstall(ctx, tk, platforms), `Desinstalación: ${platforms.join(', ')}`);
    }
    case 'update': {
      const r = updateRepo(ctx);
      for (const m of r.messages) console.log(`  ${m}`);
      if (r.log) console.log(`Cambios incorporados:\n${r.log.replace(/^/gm, '  ')}`);
      if (!r.ok) return 1;
      tk = loadToolkit(ctx);
      const code = runValidate(ctx, tk);
      if (code !== 0) {
        console.log('No se sincroniza porque la validación falla.');
        return code;
      }
      if (args.flags.has('no-sync')) return 0;
      return printReport(ctx, sync(ctx, tk), 'Sincronización');
    }
    case 'validate':
      return runValidate(ctx, tk);
    case 'list': {
      if (args.sub !== 'skills') throw new Error('usa `aitk list skills`');
      for (const s of tk.skills) console.log(`${s.name.padEnd(28)} ${s.description}`);
      return 0;
    }
    case 'status': {
      const st = status(ctx, tk);
      if (args.flags.has('json')) {
        console.log(JSON.stringify(st, null, 2));
        return 0;
      }
      console.log(`Repositorio: ${tildify(ctx, ctx.repoRoot)}`);
      for (const p of PLATFORMS) {
        const d = detect(ctx, p);
        const state = st.manifest.platforms[p];
        console.log(`\n${p}: ${d.installed ? (d.version ?? 'instalado') : 'no detectado'} · toolkit ${state ? `instalado (última sync ${state.lastSync})` : 'no instalado'}`);
        if (state?.selection.skills) {
          console.log(`  selección: skills=${state.selection.skills.join(',')}`);
        }
        for (const e of st.entries.filter((x) => x.owner === p)) {
          if (e.state === 'ok' && !ctx.verbose) continue;
          console.log(`  ${e.state.padEnd(12)} ${e.id.padEnd(40)} ${tildify(ctx, e.path)}`);
        }
        const ok = st.entries.filter((x) => x.owner === p && x.state === 'ok').length;
        if (state) console.log(`  ${ok} elemento(s) correctos${ok === st.entries.filter((x) => x.owner === p).length ? '' : '; revisa los listados arriba (sync los corrige)'}`);
        if (state && ctx.verbose) for (const l of adapters[p].limitations) console.log(`  · ${l}`);
      }
      const cli = st.entries.find((e) => e.id === 'cli:link');
      if (cli) console.log(`\nCLI: ${cli.state} ${tildify(ctx, cli.path)}`);
      if (tk.errors.length) console.log(`\n⚠ Las definiciones del repositorio tienen ${tk.errors.length} error(es): aitk validate`);
      return st.entries.some((e) => e.state !== 'ok') ? 2 : 0;
    }
    case 'eval': {
      if (args.sub && args.sub !== 'activation') throw new Error('usa `aitk eval`');
      console.log(`${ctx.dryRun ? '[dry-run] ' : ''}Evals de activación`);
      const results = runEvals(ctx, { only: args.values.only, model: args.values.model, dryRun: ctx.dryRun, log: (l) => console.log(l) });
      if (ctx.dryRun) return 0;
      const passed = results.filter((x) => x.pass).length;
      const cost = results.reduce((n, x) => n + (x.costUsd ?? 0), 0);
      console.log(`  Resumen: ${passed}/${results.length} correctos${cost ? ` · coste equivalente ${cost.toFixed(2)} USD` : ''}`);
      return passed === results.length ? 0 : 2;
    }
    case 'usage': {
      const list = readUsage(ctx);
      console.log(args.flags.has('json') ? JSON.stringify(list, null, 2) : formatUsage(list));
      return 0;
    }
    case 'sessions': {
      const report = readSessions(ctx);
      console.log(args.flags.has('json') ? JSON.stringify(report, null, 2) : formatSessions(report));
      return 0;
    }
    case 'doctor': {
      const checks = doctor(ctx, tk, { deep: args.flags.has('deep') });
      if (args.flags.has('json')) {
        console.log(JSON.stringify(checks, null, 2));
      } else {
        const icon = { ok: '✔', warn: '⚠', fail: '✖', info: '·' } as const;
        let group = '';
        for (const c of checks) {
          if (c.group !== group) {
            group = c.group;
            console.log(`\n[${group}]`);
          }
          console.log(`  ${icon[c.level]} ${c.name}${c.required ? ' (obligatorio)' : ''}: ${c.detail}`);
        }
      }
      const failedRequired = checks.some((c) => c.level === 'fail' && c.required);
      const failed = checks.some((c) => c.level === 'fail');
      return failedRequired ? 1 : failed ? 2 : 0;
    }
    default:
      throw new Error(`comando desconocido: ${args.command}\n\n${HELP}`);
  }
}

if (import.meta.main ?? process.argv[1]?.endsWith('cli.ts')) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    console.error(`✖ ${(e as Error).message}`);
    process.exitCode = 1;
  }
}
