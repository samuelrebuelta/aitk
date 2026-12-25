import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import type { Context } from './context.ts';
import { paths } from './context.ts';
import type { Platform } from './definitions.ts';

export interface Detection {
  platform: Platform;
  /** Hay binario o app instalada. */
  installed: boolean;
  /** Existe su directorio de configuración global. */
  configured: boolean;
  binary?: string;
  version?: string;
  source?: 'PATH' | 'app';
  configDir: string;
}

export function which(ctx: Context, bin: string): string | undefined {
  for (const dir of (ctx.env.PATH ?? '').split(delimiter)) {
    if (!dir) continue;
    const candidate = join(dir, bin);
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      // siguiente
    }
  }
  return undefined;
}

export function run(ctx: Context, cmd: string, args: string[], timeoutMs = 15000): { ok: boolean; out: string } {
  const r = spawnSync(cmd, args, {
    encoding: 'utf8',
    timeout: timeoutMs,
    env: ctx.env as NodeJS.ProcessEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() };
}

/** Rutas de apps de escritorio que empaquetan la CLI (solo macOS). Se desactiva en tests. */
function appCandidates(ctx: Context, platform: Platform): string[] {
  if (ctx.env.AITK_NO_APP_DETECT === '1' || process.platform !== 'darwin') return [];
  if (platform === 'codex') {
    return [
      '/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex',
      '/Applications/Codex.app/Contents/Resources/codex',
    ];
  }
  if (platform === 'opencode') return ['/Applications/OpenCode.app'];
  if (platform === 'claude') return [];
  return [];
}

function appVersion(ctx: Context, appPath: string): string | undefined {
  const r = run(ctx, 'defaults', ['read', join(appPath, 'Contents', 'Info.plist'), 'CFBundleShortVersionString'], 5000);
  return r.ok ? `app ${r.out}` : undefined;
}

export function detect(ctx: Context, platform: Platform): Detection {
  const p = paths(ctx);
  const configDir = platform === 'claude' ? p.claudeDir : platform === 'codex' ? p.codexHome : p.opencodeDir;
  const det: Detection = { platform, installed: false, configured: existsSync(configDir), configDir };
  const fromPath = which(ctx, platform);
  if (fromPath) {
    det.installed = true;
    det.binary = fromPath;
    det.source = 'PATH';
    const v = run(ctx, fromPath, ['--version'], 10000);
    det.version = v.ok ? v.out.split('\n')[0] : undefined;
    return det;
  }
  for (const candidate of appCandidates(ctx, platform)) {
    if (!existsSync(candidate)) continue;
    det.installed = true;
    det.source = 'app';
    if (candidate.endsWith('.app')) {
      det.version = appVersion(ctx, candidate);
    } else {
      det.binary = candidate;
      const v = run(ctx, candidate, ['--version'], 10000);
      det.version = v.ok ? v.out.split('\n')[0] : undefined;
    }
    return det;
  }
  return det;
}
