# aitk-usage

Mod de Claude Code para que una tarea larga no se corte a medias por el límite del plan.

| Elemento | Qué hace |
|---|---|
| `session.measure` | Cada vez que se mueve una ventana del plan, guarda las cifras en `~/.aitk/usage/claude.json`, que lee `aitk usage`. |
| Aviso al agente | Cuando la ventana de 5 h llega al 85 % o la semanal al 95 %, añade una vez por ventana un aviso tras la siguiente herramienta del hilo principal: ceder el relevo según `aitk-brain`. También muestra un toast. |

Los umbrales son fijos y coinciden con los de `src/core/usage.ts`. Solo hay cifras con una suscripción (Pro, Max) y tras la primera respuesta de la sesión.

Se instala con `aitk install --claude` desde el marketplace local del repositorio. Tests: `claude plugin test plugins/aitk-usage`. Desactívalo con `claude plugin disable aitk-usage@aitk`.
