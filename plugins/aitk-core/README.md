# aitk-core

Hooks de aitk para Claude Code. Convierte en comprobaciones lo que antes dependía de que el modelo leyera una regla.

| Elemento | Qué hace |
|---|---|
| Hook `SessionStart` | Si `aitk status` tiene elementos pendientes o desactualizados, lo dice al empezar. En silencio si todo está bien. |
| Hook `Stop` | Si la sesión creó carpetas con `-derivedDataPath` que siguen en disco, pide una vez que se limpien antes de terminar. Solo mira rutas de la transcripción de esa sesión. |

Se instala con `aitk install --claude` desde el marketplace local del repositorio. Desactívalo con `claude plugin disable aitk-core@aitk`.
