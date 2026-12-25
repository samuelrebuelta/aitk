import { accessSync, constants, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { Context } from './context.ts';
import { paths, tildify } from './context.ts';
import type { Platform, Toolkit } from './definitions.ts';
import { PLATFORMS } from './definitions.ts';
import { detect, run, which } from './detect.ts';
import { readText } from './fsops.ts';
import { parseJsonc } from './jsonc.ts';
import { PRECEDENCE_MARKER } from './validate.ts';
import { loadManifest } from './manifest.ts';
import { status } from './operations.ts';
import { claudePluginStatus, loadPlugins, MARKETPLACE } from './plugins.ts';
import { adapters } from '../adapters/index.ts';
import { opencodeConfigFile } from '../adapters/opencode.ts';

export type Level = 'ok' | 'warn' | 'fail' | 'info';

export interface Check {
  group: string;
  name: string;
  level: Level;
  detail: string;
  /** Obligatorio para que el toolkit funcione (frente a capacidades opcionales). */
  required: boolean;
}

function writable(dir: string): boolean {
  try {
    accessSync(existsSync(dir) ? dir : join(dir, '..'), constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function versionAtLeast(v: string, min: [number, number, number]): boolean {
  const parts = v.replace(/^v/, '').split('.').map((x) => Number.parseInt(x, 10));
  for (let i = 0; i < 3; i++) {
    if ((parts[i] ?? 0) > min[i]!) return true;
    if ((parts[i] ?? 0) < min[i]!) return false;
  }
  return true;
}

/** Nombres de servidores MCP configurados (nunca sus valores ni credenciales). */
function mcpNames(ctx: Context, platform: Platform): string[] {
  const p = paths(ctx);
  try {
    if (platform === 'claude') {
      const data = JSON.parse(readText(join(ctx.home, '.claude.json')) ?? '{}') as { mcpServers?: Record<string, unknown> };
      return Object.keys(data.mcpServers ?? {});
    }
    if (platform === 'codex') {
      const toml = readText(join(p.codexHome, 'config.toml')) ?? '';
      return [...new Set([...toml.matchAll(/^\[mcp_servers\.([A-Za-z0-9_-]+)\]/gm)].map((m) => m[1]!))];
    }
    const cfg = readText(opencodeConfigFile(ctx));
    if (!cfg) return [];
    const mcp = (parseJsonc(cfg).data.mcp ?? {}) as Record<string, { enabled?: boolean }>;
    return Object.entries(mcp).map(([k, v]) => (v?.enabled === false ? `${k} (desactivado)` : k));
  } catch {
    return [];
  }
}

/** Temas de las skills aitk-* y el patrón de nombre de las skills ajenas que harían lo mismo. */
const OVERLAP_TOPICS: [string, RegExp][] = [
  ['aitk-code-review', /code-?review|review-?(?:pr|code)/],
  ['aitk-ui-review', /accessib|a11y|\bseo\b|seo-|ux-?review|design-critique/],
  ['aitk-debug', /debug|diagnos/],
  ['aitk-performance', /performance|perf-/],
  ['aitk-pr', /^pr$|pull-?request/],
  ['aitk-plan', /^plan(?:ning)?$/],
];

function skillDirs(dir: string, depth: number, out: string[] = []): string[] {
  if (depth < 0 || !existsSync(dir)) return out;
  let entries: string[] = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e === 'node_modules' || e.startsWith('.git')) continue;
    const full = join(dir, e);
    if (existsSync(join(full, 'SKILL.md'))) out.push(e);
    else skillDirs(full, depth - 1, out);
  }
  return out;
}

/** Skills instaladas en Claude Code (personales y de plugins) cuyo nombre compite con una aitk-*. */
export function overlappingSkills(claudeDir: string): string[] {
  const names = new Set([...skillDirs(join(claudeDir, 'skills'), 0), ...skillDirs(join(claudeDir, 'plugins', 'cache'), 5)]);
  const out: string[] = [];
  for (const [aitk, re] of OVERLAP_TOPICS) {
    const rivals = [...names].filter((n) => !n.startsWith('aitk-') && re.test(n)).sort();
    if (rivals.length) out.push(`${aitk} ↔ ${rivals.join(', ')}`);
  }
  return out;
}

/** Devuelve las versiones si la instalada supera a la verificada en versión mayor o menor. */
export function versionDrift(installed: string | undefined, verified: unknown): { installed: string; verified: string } | undefined {
  const a = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(installed ?? '');
  const b = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(String(verified ?? ''));
  if (!a || !b) return undefined;
  const ahead = Number(a[1]) > Number(b[1]) || (a[1] === b[1] && Number(a[2]) > Number(b[2]));
  // En versiones 2.1.x de ritmo rápido también cuenta un salto grande de parche.
  const patchJump = a[1] === b[1] && a[2] === b[2] && Number(a[3] ?? 0) - Number(b[3] ?? 0) >= 20;
  return ahead || patchJump ? { installed: a[0], verified: b[0] } : undefined;
}

export function doctor(ctx: Context, tk: Toolkit, opts: { deep?: boolean } = {}): Check[] {
  const checks: Check[] = [];
  const add = (group: string, name: string, level: Level, detail: string, required = false) =>
    checks.push({ group, name, level, detail, required });
  const p = paths(ctx);

  // Obligatorio
  const nodeOk = versionAtLeast(process.versions.node, [22, 18, 0]);
  add('base', 'Node.js', nodeOk ? 'ok' : 'fail', `v${process.versions.node}${nodeOk ? '' : ' (se necesita >= 22.18 para ejecutar TypeScript sin compilar)'}`, true);
  const git = which(ctx, 'git');
  add('base', 'Git', git ? 'ok' : 'fail', git ? run(ctx, git, ['--version']).out : 'no encontrado', true);
  add('base', 'Dependencias', existsSync(join(ctx.repoRoot, 'node_modules', 'yaml')) ? 'ok' : 'fail', existsSync(join(ctx.repoRoot, 'node_modules', 'yaml')) ? 'instaladas' : 'ejecuta `npm ci` en el repositorio', true);
  add('base', 'Definiciones', tk.errors.length ? 'fail' : 'ok', tk.errors.length ? `${tk.errors.length} errores (aitk validate)` : `${tk.skills.length} skills`, true);
  add('base', 'Estado local', writable(p.stateDir) ? 'ok' : 'fail', tildify(ctx, p.stateDir), true);

  const gh = which(ctx, 'gh');
  if (!gh) add('base', 'GitHub CLI', 'warn', 'no encontrado (necesario para revisar PRs y para update)');
  else {
    const auth = run(ctx, gh, ['auth', 'status'], 10000);
    add('base', 'GitHub CLI', auth.ok ? 'ok' : 'warn', `${run(ctx, gh, ['--version']).out.split('\n')[0]}${auth.ok ? ', autenticado' : ', sin autenticar'}`);
  }

  // Plataformas
  const manifest = loadManifest(ctx);
  const verified = (() => {
    try {
      return (parseYaml(readText(join(ctx.repoRoot, 'config', 'verified.yaml')) ?? '') ?? {}) as Record<string, unknown>;
    } catch {
      return {} as Record<string, unknown>;
    }
  })();
  const anyDetected = PLATFORMS.some((pl) => {
    const d = detect(ctx, pl);
    return d.installed || d.configured;
  });
  add('base', 'Plataformas', anyDetected ? 'ok' : 'fail', anyDetected ? 'al menos una detectada' : 'no se detecta Claude Code, Codex ni OpenCode', true);

  for (const pl of PLATFORMS) {
    const d = detect(ctx, pl);
    const installedByToolkit = Boolean(manifest.platforms[pl]);
    const level: Level = d.installed ? 'ok' : d.configured ? 'warn' : 'info';
    add(pl, 'Instalación', level, d.installed ? `${d.version ?? 'versión desconocida'} (${d.source}${d.binary ? `: ${tildify(ctx, d.binary)}` : ''})` : d.configured ? 'sin binario, pero existe su configuración' : 'no instalado');
    add(pl, 'Configuración', d.configured ? (writable(d.configDir) ? 'ok' : 'fail') : 'info', `${tildify(ctx, d.configDir)}${d.configured ? (writable(d.configDir) ? ' (escribible)' : ' (sin permiso de escritura)') : ' (no existe)'}`);
    add(pl, 'Toolkit', installedByToolkit ? 'ok' : 'info', installedByToolkit ? `instalado; última sincronización ${manifest.platforms[pl]!.lastSync}` : 'no instalado por aitk');
    const mcps = mcpNames(ctx, pl);
    add(pl, 'MCP', 'info', mcps.length ? mcps.join(', ') : 'ninguno configurado a nivel global');
    const drift = d.installed ? versionDrift(d.version, verified[pl]) : undefined;
    if (drift) add(pl, 'Compatibilidad', 'warn', `instalada ${drift.installed}, verificada ${drift.verified} (${String(verified.date ?? 'sin fecha')}): repasa docs/compatibility.md y actualiza config/verified.yaml`);
    for (const w of adapters[pl].environmentWarnings(ctx)) add(pl, 'Entorno', 'warn', w);
  }

  // Claude: skills de otras fuentes que compiten con una aitk-* por la misma tarea
  if (manifest.platforms.claude) {
    const overlaps = overlappingSkills(p.claudeDir);
    if (overlaps.length) {
      add('claude', 'Skills solapadas', 'info', `${overlaps.join('; ')}. Las instrucciones globales dan prioridad a la aitk-*; desactiva las que no uses`);
    }
  }

  // Claude: plugins (mods) del repositorio
  if (manifest.platforms.claude && loadPlugins(ctx.repoRoot).plugins.length) {
    if (!tk.defaults.claude.plugins) {
      add('claude', 'Plugins', 'info', 'desactivados (defaults.claude.plugins: false)');
    } else {
      const ps = claudePluginStatus(ctx);
      if (ps.marketplace === 'unknown') {
        add('claude', 'Plugins', 'info', 'no se encuentra `claude` en PATH: no se puede comprobar su estado');
      } else {
        add(
          'claude',
          `Marketplace ${MARKETPLACE}`,
          ps.marketplace === 'ok' ? 'ok' : 'warn',
          ps.marketplace === 'ok'
            ? `registrado en ${tildify(ctx, ctx.repoRoot)}`
            : ps.marketplace === 'missing'
              ? 'no registrado: ejecuta `aitk sync`'
              : `apunta a ${tildify(ctx, ps.marketplacePath ?? '?')}, no a este repositorio: ejecuta \`aitk sync\``,
        );
        for (const plugin of ps.plugins) {
          const detail =
            plugin.state === 'ok'
              ? `activo${plugin.version ? ` v${plugin.version}` : ''}${plugin.folder ? `, lee de ${tildify(ctx, plugin.folder)}` : ''}`
              : plugin.state === 'disabled'
                ? `desactivado: \`claude plugin enable ${plugin.name}@${MARKETPLACE}\``
                : 'no instalado: ejecuta `aitk sync`';
          add('claude', `Plugin ${plugin.name}`, plugin.state === 'ok' ? 'ok' : 'warn', detail);
        }
      }
    }
  }

  // Codex: descubrimiento de skills e instrucciones
  const codex = detect(ctx, 'codex');
  if (codex.binary) {
    if (opts.deep && manifest.platforms.codex) {
      const prompt = run(ctx, codex.binary, ['debug', 'prompt-input', 'ping'], 60000);
      const missing = tk.skills.filter((s) => !prompt.out.includes(`${s.name}/SKILL.md`)).map((s) => s.name);
      add('codex', 'Descubrimiento de skills', prompt.ok && !missing.length ? 'ok' : 'fail', prompt.ok ? (missing.length ? `no aparecen: ${missing.join(', ')}` : 'todas las skills aparecen en el prompt de Codex') : 'no se pudo ejecutar `codex debug prompt-input`');
      if (prompt.ok) {
        const hasInstructions = prompt.out.includes(PRECEDENCE_MARKER);
        add('codex', 'Instrucciones globales', hasInstructions ? 'ok' : 'fail', hasInstructions ? 'presentes en el prompt' : 'no aparecen en el prompt (¿AGENTS.override.md?)');
      }
    }
  }

  // OpenCode: configuración editable
  const ocFile = opencodeConfigFile(ctx);
  const ocText = readText(ocFile);
  if (ocText !== undefined) {
    try {
      const doc = parseJsonc(ocText);
      add('opencode', 'opencode.json(c)', doc.editable ? 'ok' : 'warn', doc.editable ? 'editable por la CLI' : `no editable automáticamente (${doc.reason})`);
    } catch (e) {
      add('opencode', 'opencode.json(c)', 'fail', `JSON no válido: ${(e as Error).message}`);
    }
  }
  if (!existsSync(join(p.opencodeDir, 'AGENTS.md'))) {
    add('opencode', 'Instrucciones globales', 'info', 'sin ~/.config/opencode/AGENTS.md: OpenCode también lee ~/.claude/CLAUDE.md');
  }

  // Estado de lo instalado y descubrimiento
  const st = status(ctx, tk);
  const bad = st.entries.filter((e) => e.state !== 'ok');
  add('instalación', 'Elementos gestionados', bad.length ? 'warn' : 'ok', bad.length ? bad.map((e) => `${e.id}: ${e.state}`).join('; ') : `${st.entries.length} elementos correctos`);
  for (const item of st.manifest.items) {
    if (item.kind === 'symlink' && /:skill:/.test(item.id) && !existsSync(join(item.path, 'SKILL.md'))) {
      add('instalación', item.id, 'fail', 'la skill enlazada no tiene SKILL.md accesible');
    }
  }

  // Capacidades opcionales: navegador y simuladores
  const pw = which(ctx, 'playwright');
  const pwCache = [join(ctx.home, 'Library', 'Caches', 'ms-playwright'), join(ctx.home, '.cache', 'ms-playwright')].find((d) => existsSync(d));
  add('navegador', 'Playwright', pw || pwCache ? 'ok' : 'info', pw ? tildify(ctx, pw) : pwCache ? `navegadores en ${tildify(ctx, pwCache)} (usa npx playwright o el del proyecto)` : 'no instalado globalmente; usa el del proyecto o `npx playwright` con autorización');
  const browsers = ['/Applications/Google Chrome.app', '/Applications/Chromium.app', '/Applications/Firefox.app', '/Applications/Safari.app'].filter((b) => existsSync(b));
  if (process.platform === 'darwin') add('navegador', 'Navegadores', browsers.length ? 'ok' : 'info', browsers.map((b) => b.replace('/Applications/', '').replace('.app', '')).join(', ') || 'ninguno detectado');
  if (process.platform === 'darwin') {
    const xs = run(ctx, 'xcode-select', ['-p'], 5000);
    add('simuladores', 'Xcode', xs.ok ? 'ok' : 'info', xs.ok ? xs.out : 'no instalado');
    if (xs.ok) {
      const sims = run(ctx, 'xcrun', ['simctl', 'list', 'devices', 'available', '-j'], 20000);
      if (sims.ok) {
        try {
          const devices = Object.values((JSON.parse(sims.out) as { devices: Record<string, unknown[]> }).devices).flat().length;
          add('simuladores', 'Simuladores iOS', devices ? 'ok' : 'info', `${devices} disponibles`);
        } catch {
          // salida inesperada: se omite
        }
      }
    }
  }
  const adb = which(ctx, 'adb');
  add('simuladores', 'Android (adb)', adb ? 'ok' : 'info', adb ? tildify(ctx, adb) : 'no encontrado');

  // Configuración local
  if (existsSync(p.localConfig)) {
    try {
      parseYaml(readText(p.localConfig) ?? '');
      add('base', 'Configuración local', 'ok', tildify(ctx, p.localConfig));
    } catch (e) {
      add('base', 'Configuración local', 'fail', (e as Error).message);
    }
  }
  const backups = existsSync(p.backups) ? readdirSync(p.backups).length : 0;
  add('base', 'Backups', 'info', `${backups} ejecuciones con backup en ${tildify(ctx, p.backups)}`);
  // Agrupa por plataforma o área manteniendo el orden de aparición.
  const order = [...new Set(checks.map((c) => c.group))];
  return checks.map((c, i) => ({ c, i })).sort((a, b) => order.indexOf(a.c.group) - order.indexOf(b.c.group) || a.i - b.i).map((x) => x.c);
}

