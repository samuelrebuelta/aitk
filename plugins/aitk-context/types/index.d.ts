export type Kind = 'memoria' | 'skill' | 'agente' | 'mcp' | 'sistema'

export type Item = {
  kind: Kind
  name: string
  detail?: string
  /** Ruta absoluta del fichero, si lo hay: el panel la muestra como enlace. */
  path?: string
  tokens: number
}

export type GroupId = 'mine' | 'repo' | 'external' | 'claude'

export type Group = { id: GroupId; tokens: number; items: Item[] }

/** Parte de la conversación: lo que ocupan los resultados de una herramienta, los mensajes… */
export type Part = { name: string; tokens: number }

export type Snapshot = {
  model: string
  /** Suma exacta de `fixed` y `messages`. */
  total: number
  max: number
  percent: number
  /** Lo que se envía siempre: instrucciones, skills, agentes, herramientas y system prompt. */
  fixed: number
  messages: number
  groups: Group[]
  conversation: Part[]
  /** Tokens a los que Claude Code compacta solo, si está activado. */
  compactAt?: number
  home: string
}

/** Tokens al cerrar el último turno y cuánto creció respecto al anterior. */
export type Turn = { total: number; growth?: number }

declare module 'claude-code' {
  interface PluginState {
    'aitk-context': {
      snapshot: Shaped<Snapshot | null>
      expanded: Shaped<string[]>
      turn: Shaped<Turn | null>
      error: string | null
      isRefreshing: boolean
    }
  }
}
