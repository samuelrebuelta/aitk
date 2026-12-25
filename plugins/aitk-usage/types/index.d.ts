declare module 'claude-code' {
  interface PluginState {
    'aitk-usage': {
      /** Ventanas ya avisadas en esta sesión, como `kind@resetsAt`. */
      warned: string[]
      /** Aviso pendiente de entregar al modelo tras la próxima herramienta. */
      pending: string | null
    }
  }
}

