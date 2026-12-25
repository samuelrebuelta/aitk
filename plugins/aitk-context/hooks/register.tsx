import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Snapshot, Turn } from '../types'
import { GROUPS, buildSnapshot, fileLink, formatTokens, report } from './context'
import type { Toolkit } from './context'

const PANE = 'aitk-context'
const TITLE = 'Contexto de la sesión'
const COMMAND = 'aitk-context-panel'
const SKILL = 'aitk-context-check'

const FIXED_COLOR = '#7AA2F7'
const MESSAGES_COLOR = '#D97757'
const usageColor = (percent: number) => (percent >= 80 ? 'error' : percent >= 50 ? 'warning' : 'success')

const snapshot = atom({ plugin: 'aitk-context', key: 'snapshot' } as const, null, { shape: 'snapshot-3' })
const expanded = atom({ plugin: 'aitk-context', key: 'expanded' } as const, [], { shape: 'expanded-2' })
const turn = atom({ plugin: 'aitk-context', key: 'turn' } as const, null, { shape: 'turn-1' })
const failure = atom({ plugin: 'aitk-context', key: 'error' } as const, null as string | null)
const isRefreshing = atom({ plugin: 'aitk-context', key: 'isRefreshing' } as const, false)

async function readToolkit($: EngineInterface, home: string): Promise<Toolkit> {
  try {
    const raw = await $.fs.read(`${home}/.aitk/manifest.json`)
    const ids: string[] = (JSON.parse(raw).items ?? []).map((i: { id?: string }) => i.id ?? '')
    const pick = (prefix: string) => ids.filter(id => id.startsWith(prefix)).map(id => id.slice(prefix.length))
    return { agents: pick('claude:agent:'), skills: pick('claude:skill:') }
  } catch {
    return { agents: [], skills: [] }
  }
}

/** Quita las rutas deducidas que no existen (una skill puede vivir en otra carpeta). */
async function withExistingPaths($: EngineInterface, snap: Snapshot): Promise<Snapshot> {
  const groups = await Promise.all(
    snap.groups.map(async group => ({
      ...group,
      items: await Promise.all(
        group.items.map(async item => {
          if (!item.path || item.kind === 'memoria') return item
          const exists = await $.fs.exists(item.path).catch(() => false)
          return exists ? item : { ...item, path: undefined }
        }),
      ),
    })),
  )
  return { ...snap, groups }
}

/** Mide el contexto con la estimación local de /context: no llama a la API. */
async function measure($: EngineInterface): Promise<Snapshot> {
  const home = (await $.env.get('HOME')) ?? ''
  const [usage, toolkit, cwd] = await Promise.all([
    $.session.usage({ breakdown: 'summary' }),
    readToolkit($, home),
    $.session.cwd().catch(() => ''),
  ])
  const b = usage.context.breakdown
  if (!b) throw new Error('Claude Code no ha devuelto el desglose de contexto.')
  return withExistingPaths($, buildSnapshot(b, home, toolkit, cwd))
}

async function refresh($: EngineInterface): Promise<Snapshot | null> {
  await update($, isRefreshing, () => true)
  try {
    const next = await measure($)
    await update($, snapshot, () => next)
    await update($, failure, () => null)
    return next
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await update($, failure, () => message)
    return null
  } finally {
    await update($, isRefreshing, () => false)
  }
}

/** Tras un turno: refresca y anota cuánto ha crecido. Solo si el panel ya se ha usado. */
async function closeTurn($: EngineInterface): Promise<void> {
  if (!(await read($, snapshot))) return
  const next = await refresh($)
  if (!next) return
  await update($, turn, (prev): Turn => ({ total: next.total, growth: prev ? next.total - prev.total : undefined }))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await $.command.register({
      name: COMMAND,
      description: 'aitk: abre el panel con lo que ocupa el contexto de esta sesión',
    })
    return started
  })

  // El panel solo se abre con el comando; hasta entonces no se mide nada.
  on('command.run', { command: COMMAND }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })
    void refresh($).then(async next => {
      if (next) await update($, turn, (prev): Turn => prev ?? { total: next.total })
    })
    return { text: `Panel «${TITLE}» abierto. Para un diagnóstico con consejos: /${SKILL}` }
  })

  // La skill no puede leer el uso del contexto: se lo añade el plugin al cargarla.
  on('skill.prompt', { skill: SKILL }, async ($, e, next) => {
    const out = await next(e)
    try {
      const snap = await measure($)
      return { text: `${out.text}\n\n${report(snap, (await read($, turn))?.growth)}\n` }
    } catch {
      return out
    }
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId === undefined) void closeTurn($)
    return done
  })

  // Tras compactar, el crecimiento se cuenta desde cero.
  on('session.compact', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId === undefined) {
      await update($, turn, () => null)
      if (await read($, snapshot)) void refresh($)
    }
    return done
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Markdown } = $.ui.resolve(e)
    const snap = await read($, snapshot)
    const open = await read($, expanded)
    const busy = await read($, isRefreshing)
    const error = await read($, failure)
    const growth = (await read($, turn))?.growth

    const refreshButton = (
      <Button key="refresh" label={busy ? 'Actualizando…' : 'Actualizar'} onPress={() => refresh($)} />
    )
    if (!snap) {
      return (
        <Box flexDirection="column" gap={1}>
          {error ? <Text color="error">{error}</Text> : <Text dimColor>Midiendo el contexto…</Text>}
          <Box flexDirection="row">{refreshButton}</Box>
        </Box>
      )
    }

    const usage = (
      <Text>
        <Text bold color={usageColor(snap.percent)}>
          {snap.percent} %
        </Text>
        <Text dimColor>
          {' '}
          · {formatTokens(snap.total)} de {formatTokens(snap.max)}
        </Text>
      </Text>
    )
    if (e.props.placement === 'widget') return usage

    const share = (tokens: number) => (snap.max > 0 ? Math.min(100, Math.round((tokens / snap.max) * 100)) : 0)
    const fixedShare = share(snap.fixed)
    const messagesShare = Math.min(100 - fixedShare, share(snap.messages))
    const isTerminal = e.surface === 'terminal'
    const toggle = (id: string) =>
      update($, expanded, list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]))
    const heading = (id: string, title: string, tokens: number, color: string) => (
      <Button key={`group-${id}`} plain onPress={() => toggle(id)}>
        <Text color={color}>{open.includes(id) ? '▾' : '▸'}</Text> <Text bold>{title}</Text>{' '}
        <Text dimColor>{formatTokens(tokens)}</Text>
      </Button>
    )

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="column">
          {usage}
          <Box
            key="bar"
            flexDirection="row"
            width="100%"
            height={isTerminal ? 1 : 0.3}
            backgroundColor={isTerminal ? 'userMessageBackground' : 'promptBorder'}
          >
            {fixedShare > 0 && <Box width={`${fixedShare}%`} height="100%" backgroundColor={FIXED_COLOR} />}
            {messagesShare > 0 && <Box width={`${messagesShare}%`} height="100%" backgroundColor={MESSAGES_COLOR} />}
          </Box>
          <Text>
            <Text color={FIXED_COLOR}>■</Text> fijo {formatTokens(snap.fixed)}
            {'   '}
            <Text color={MESSAGES_COLOR}>■</Text> conversación {formatTokens(snap.messages)}
          </Text>
          {growth !== undefined && (
            <Text dimColor>
              último turno {growth >= 0 ? '+' : '−'}
              {formatTokens(Math.abs(growth))}
            </Text>
          )}
          {snap.compactAt !== undefined && <Text dimColor>se compacta solo a los {formatTokens(snap.compactAt)}</Text>}
          {error && <Text color="error">{error}</Text>}
        </Box>

        <Box flexDirection="row" flexWrap="wrap" gap={1}>
          <Button
            key="diagnose"
            label="¿Cómo lo mejoro?"
            variant="primary"
            onPress={async () => {
              const { isFilled } = await $.prompt.fill({ text: `/${SKILL}`, mode: 'replace' })
              if (!isFilled) $.ui.toast(`Escribe /${SKILL} para pedir el diagnóstico.`)
            }}
          />
          {refreshButton}
        </Box>

        <Box flexDirection="column">
          {heading('messages', 'Conversación', snap.messages, MESSAGES_COLOR)}
          {open.includes('messages') && (
            <Box flexDirection="column" paddingLeft={2}>
              {snap.conversation.length === 0 && <Text dimColor>Sin detalle disponible.</Text>}
              {snap.conversation.map(part => (
                <Text>
                  {part.name} <Text dimColor>{formatTokens(part.tokens)}</Text>
                </Text>
              ))}
            </Box>
          )}
          {snap.groups.map(group => (
            <Box flexDirection="column" key={group.id}>
              {heading(group.id, GROUPS[group.id].title, group.tokens, FIXED_COLOR)}
              {open.includes(group.id) && (
                <Box flexDirection="column" paddingLeft={2}>
                  <Text dimColor>{GROUPS[group.id].hint}</Text>
                  {group.items.map(item => (
                    <Box flexDirection="column">
                      <Text>
                        <Text dimColor>{item.kind}</Text> {item.name} <Text dimColor>{formatTokens(item.tokens)}</Text>
                      </Text>
                      {item.detail && (
                        <Box paddingLeft={2}>
                          <Text dimColor>{item.detail}</Text>
                        </Box>
                      )}
                      {item.path && (
                        <Box paddingLeft={2}>
                          <Markdown dimColor text={fileLink(item.path, snap.home)} />
                        </Box>
                      )}
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          ))}
        </Box>
      </Box>
    )
  })
}
