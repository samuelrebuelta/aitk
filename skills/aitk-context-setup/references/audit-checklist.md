# Verificación y niveles de madurez

Léela al terminar cualquier modo y para el informe del modo Auditar.

## Verificación del setup

| Comprobación | Cómo | Resultado esperado |
|---|---|---|
| Enlaces e imports | Abre cada enlace relativo e import `@` desde el fichero que lo contiene | Todos resuelven; ninguno a fichero inexistente |
| Sin ciclos | Sigue los imports de `CLAUDE.md` | No aparece `AGENTS.md → CLAUDE.md → AGENTS.md` |
| Shim de Claude | `CLAUDE.md` raíz (y de cada área con `AGENTS.md`) contiene `@AGENTS.md` | Presente una sola vez |
| Presupuesto | `wc -l AGENTS.md CLAUDE.md`, `wc -c` de los AGENTS.md en la ruta más profunda | Dentro de [layout.md](layout.md#presupuestos-orientativos); Codex < 32 KiB combinados |
| Comandos | Contrasta cada comando con manifiestos, scripts y CI; ejecuta los seguros | Existen; ejecutados distinguidos de inspeccionados |
| Tests | Si un descubrimiento de tests no encuentra nada | No se afirma que «pasan» |
| Una fuente por regla | Busca reglas repetidas entre AGENTS.md, CLAUDE.md, docs y skills | Cada regla en un solo sitio |
| Skills | `ls -l .claude/skills`; cada enlace apunta a `.agents/skills/<n>` | Enlaces válidos, `name` igual a la carpeta |
| Personal fuera | Busca rutas absolutas de usuario, secretos y skills personales copiadas | Ninguno |
| Idempotencia | Repite mentalmente la ejecución con las mismas evidencias | No habría cambios; sin bloques duplicados |
| Diff final | `git diff --stat` y revisión del diff | Solo ficheros de contexto; nada de código de la app |

Descubrimiento real (opcional, si las herramientas están instaladas): `claude -p "¿Qué comando verifica este
proyecto?"`, `codex debug prompt-input` (lista instrucciones y skills cargadas). Si no se puede ejecutar, márcalo
`BLOCKED`.

## Niveles de madurez (modo Auditar)

Cada nivel exige el anterior. Informa el nivel alcanzado y los huecos concretos para subir al siguiente.

| Nivel | Nombre | Criterio |
|---|---|---|
| 0 | Sin preparar | No hay instrucciones para agentes o no indican cómo verificar |
| 1 | Operable | `AGENTS.md` con verificación real y límites; `CLAUDE.md` importa `AGENTS.md`; nada personal versionado |
| 2 | Navegable | Mapa de contexto; fuentes canónicas enlazadas para las áreas activas; una fuente por regla |
| 3 | Gobernado | Decisiones registradas con estado; specs y planes para cambios significativos según convención |
| 4 | Reforzado | Reglas críticas comprobadas por test, lint, hook o CI; skills de proyecto solo para procedimientos repetidos |

## Informe

1. Modo y alcance.
2. Nivel de madurez (en Auditar) o ficheros cambiados (en los demás modos).
3. Fuentes reutilizadas.
4. Comprobaciones con resultado (PASS / FAIL / SKIPPED / BLOCKED) y tamaños de los puntos de entrada.
5. Decisiones sin resolver y preguntas para el usuario.
6. Propuestas (skills, hooks, MCP, specs) con su motivo concreto, sin aplicarlas.
