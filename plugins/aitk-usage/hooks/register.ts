import type { Register, SessionRateLimit } from 'claude-code'

/** Umbrales fijos (mismos valores que `aitk usage`): a partir de aquí el agente cede el relevo. */
export const THRESHOLDS: Record<string, number> = { five_hour: 85, seven_day: 95 }

const LABEL: Record<string, string> = { five_hour: 'ventana de 5 h', seven_day: 'ventana semanal' }

const warned = { plugin: 'aitk-usage', key: 'warned' } as const
const pending = { plugin: 'aitk-usage', key: 'pending' } as const

/** Ventanas que han cruzado su umbral y no se han avisado todavía (clave `kind@resetsAt`). */
export const crossed = (limits: readonly SessionRateLimit[], done: readonly string[]) =>
  limits.filter((w) => {
    const max = THRESHOLDS[w.kind]
    return max !== undefined && w.percentUsed >= max && !done.includes(`${w.kind}@${w.resetsAt ?? ''}`)
  })

export const warning = (hits: readonly SessionRateLimit[]) => {
  const parts = hits.map((w) => `${LABEL[w.kind] ?? w.kind} al ${w.percentUsed} %${w.resetsAt ? ` (se reinicia ${w.resetsAt})` : ''}`)
  return (
    `aitk-usage: límite del plan de Claude cerca: ${parts.join('; ')}. ` +
    'Si hay un relevo abierto o la tarea no está terminada, cede ya según la skill aitk-brain: commit wip si no rompe la rama, ' +
    'Siguiente paso concreto, Cómo verificar, la hora de reinicio y Estado Cedido. Después díselo al usuario con el enlace del relevo. ' +
    'Si la tarea es de solo lectura o está a punto de terminar, termínala y avisa del límite.'
  )
}

export const register: Register = (on) => {
  on('session.measure', async ($, e, next) => {
    const out = await next(e)
    if (!e.changed.includes('rateLimits') || !e.rateLimits.length) return out
    const home = await $.env.get('HOME')
    if (home) {
      const snapshot = {
        tool: 'claude',
        updatedAt: new Date(await $.clock.now()).toISOString(),
        windows: e.rateLimits.map((w) => ({ kind: w.kind, percentUsed: w.percentUsed, resetsAt: w.resetsAt ?? null })),
      }
      await $.fs.write(`${home}/.aitk/usage/claude.json`, `${JSON.stringify(snapshot, null, 2)}\n`).catch(() => undefined)
    }
    const { value: done = [] } = await $.state.get(warned)
    const hits = crossed(e.rateLimits, done)
    if (hits.length) {
      await $.state.set(warned, [...done, ...hits.map((w) => `${w.kind}@${w.resetsAt ?? ''}`)])
      await $.state.set(pending, warning(hits))
      $.ui.toast(`aitk: límite del plan cerca (${hits.map((w) => `${LABEL[w.kind] ?? w.kind} ${w.percentUsed} %`).join(', ')}); el agente cederá el relevo.`)
    }
    return out
  })

  // El aviso llega al modelo como contexto tras la siguiente herramienta del hilo principal.
  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId || result.deny !== undefined) return result
    const { value: text } = await $.state.get(pending)
    if (!text) return result
    await $.state.set(pending, null)
    return { ...result, context: [...(result.context ?? []), text] }
  })
}
