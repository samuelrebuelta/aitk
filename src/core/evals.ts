import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { Context } from './context.ts';
import { paths } from './context.ts';
import { readText } from './fsops.ts';

/**
 * Evals locales: miden comportamiento, no estructura. Llaman a `claude -p`, así que consumen tu suscripción;
 * por eso no forman parte de `npm run check` ni de CI.
 * Miden la activación: ¿la frase activa la skill esperada (y no la activa cuando no toca)?
 */

export interface ActivationCase {
  skill: string;
  prompt: string;
  expect: boolean;
}
export interface EvalResult {
  suite: 'activation';
  name: string;
  pass: boolean;
  detail: string;
  costUsd?: number;
}
export interface EvalOptions {
  only?: string;
  model?: string;
  dryRun?: boolean;
  log?: (line: string) => void;
}

export function loadActivationCases(repoRoot: string): ActivationCase[] {
  const raw = parseYaml(readText(join(repoRoot, 'evals', 'activation.yaml')) ?? '') as Record<string, { should?: string[]; shouldNot?: string[] }> | null;
  const cases: ActivationCase[] = [];
  for (const [skill, c] of Object.entries(raw ?? {})) {
    for (const prompt of c.should ?? []) cases.push({ skill, prompt, expect: true });
    for (const prompt of c.shouldNot ?? []) cases.push({ skill, prompt, expect: false });
  }
  return cases;
}

/** Skills invocadas en una salida `--output-format stream-json` y coste de la ejecución. */
export function parseStream(out: string): { skills: string[]; text: string; costUsd?: number } {
  const skills: string[] = [];
  let text = '';
  let costUsd: number | undefined;
  for (const line of out.split('\n')) {
    if (!line.startsWith('{')) continue;
    let ev: Record<string, any>;
    try {
      ev = JSON.parse(line);
    } catch {
      continue;
    }
    if (ev.type === 'assistant') {
      for (const block of ev.message?.content ?? []) {
        if (block.type === 'tool_use' && block.name === 'Skill' && typeof block.input?.skill === 'string') skills.push(block.input.skill);
      }
    } else if (ev.type === 'result') {
      text = typeof ev.result === 'string' ? ev.result : '';
      if (typeof ev.total_cost_usd === 'number') costUsd = ev.total_cost_usd;
    }
  }
  return { skills, text, costUsd };
}

function claude(args: string[], cwd: string, timeoutMs: number): { out: string; error?: string } {
  const r = spawnSync('claude', args, { cwd, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 });
  if (r.error) return { out: r.stdout ?? '', error: r.error.message };
  return { out: r.stdout ?? '', error: r.status === 0 ? undefined : `claude terminó con código ${r.status}: ${(r.stderr ?? '').slice(0, 200)}` };
}

export function runEvals(ctx: Context, opts: EvalOptions = {}): EvalResult[] {
  const log = opts.log ?? (() => {});
  const results: EvalResult[] = [];
  const common = ['--strict-mcp-config', '--no-session-persistence', ...(opts.model ? ['--model', opts.model] : [])];
  const wants = (name: string) => !opts.only || name.includes(opts.only);

  for (const c of loadActivationCases(ctx.repoRoot)) {
    const name = `${c.skill} ${c.expect ? '←' : '↚'} «${c.prompt}»`;
    if (!wants(c.skill)) continue;
    if (opts.dryRun) {
      log(`  · ${name}`);
      continue;
    }
    const cwd = mkdtempSync(join(tmpdir(), 'aitk-eval-'));
    try {
      const r = claude(['-p', c.prompt, '--output-format', 'stream-json', '--verbose', '--tools', 'Skill', ...common], cwd, 180_000);
      const { skills, costUsd } = parseStream(r.out);
      const fired = skills.some((s) => s === c.skill || s.endsWith(`:${c.skill}`));
      const pass = !r.error && fired === c.expect;
      results.push({ suite: 'activation', name, pass, costUsd, detail: r.error ?? (skills.length ? `cargó ${skills.join(', ')}` : 'no cargó ninguna skill') });
      log(`  ${pass ? '✔' : '✖'} ${name}: ${results.at(-1)!.detail}`);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }

  if (!opts.dryRun && results.length) {
    const dir = join(paths(ctx).stateDir, 'evals');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    writeFileSync(file, JSON.stringify({ model: opts.model ?? 'predeterminado', results }, null, 2));
    log(`  Resultados guardados en ${file}`);
  }
  return results;
}
