import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const measure = (fiveHour: number, weekly = 10) => ({
  context: { windowSize: 200000 },
  rateLimits: [
    { kind: 'five_hour', percentUsed: fiveHour, resetsAt: '2026-12-13T05:00:00.000Z' },
    { kind: 'seven_day', percentUsed: weekly, resetsAt: '2026-12-18T11:00:00.000Z' },
  ],
  changed: ['rateLimits'],
}) as never

/** HOME falso y escrituras capturadas: el test nunca toca el disco real. */
const sandbox = (on: On) => {
  const writes: Record<string, string> = {}
  on('session.measure', (_, e) => ({ changed: e.changed }) as never)
  on('clock.now', () => ({ value: Date.UTC(2026, 11, 13) }) as never)
  on('ui.toast', () => ({ value: undefined }) as never)
  on('env.get', (_, e, next) => (e.name === 'HOME' ? { value: '/fake-home' } : next(e)))
  on('fs.write', (_, e) => {
    writes[e.path] = String((e as { text?: string }).text)
    return { value: undefined } as never
  })
  return writes
}

const bash = { tool: 'Bash', command: 'ls' } as never

test('guarda las cifras en ~/.aitk/usage/claude.json', async ($, on) => {
  const writes = sandbox(on)
  on('tool.call', () => ({ result: 'ok' }) as never)
  await $.session.measure(measure(40))
  const saved = JSON.parse(writes['/fake-home/.aitk/usage/claude.json'] ?? '{}')
  expect(saved.tool).toBe('claude')
  expect(saved.windows[0]).toEqual({ kind: 'five_hour', percentUsed: 40, resetsAt: '2026-12-13T05:00:00.000Z' })
  const r = await $.tool.call(bash)
  expect(r.context).toBeUndefined()
})

test('al cruzar el 85 % avisa una sola vez tras la siguiente herramienta', async ($, on) => {
  sandbox(on)
  on('tool.call', () => ({ result: 'ok' }) as never)
  await $.session.measure(measure(86))
  const first = await $.tool.call(bash)
  expect(first.context?.[0]).toContain('ventana de 5 h al 86 %')
  expect(first.context?.[0]).toContain('aitk-brain')
  await $.session.measure(measure(90))
  const second = await $.tool.call(bash)
  expect(second.context).toBeUndefined()
})

test('la ventana semanal avisa al 95 % y no antes', async ($, on) => {
  sandbox(on)
  on('tool.call', () => ({ result: 'ok' }) as never)
  await $.session.measure(measure(10, 94))
  expect((await $.tool.call(bash)).context).toBeUndefined()
  await $.session.measure(measure(10, 95))
  expect((await $.tool.call(bash)).context?.[0]).toContain('ventana semanal al 95 %')
})

test('no avisa en las herramientas de un subagente', async ($, on) => {
  sandbox(on)
  on('tool.call', () => ({ result: 'ok' }) as never)
  await $.session.measure(measure(88))
  expect((await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' } as never)).context).toBeUndefined()
  expect((await $.tool.call(bash)).context?.[0]).toContain('88 %')
})
