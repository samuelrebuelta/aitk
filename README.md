# aitk

Una sola fuente, versionada, para tus **skills**, **instrucciones globales** y **plugins** para Claude Code, Codex y OpenCode.

### Qué resuelve

Si trabajas con más de una herramienta de agentes (Claude Code, Codex, OpenCode) o con varios repositorios, evita mantener copias duplicadas de tus instrucciones y skills. Defines cada elemento **una sola vez** en este repositorio y la CLI genera los formatos nativos de cada plataforma, los instala de forma segura en tu configuración global y los mantiene sincronizados. Los ficheros generados no son una segunda fuente de verdad: se regeneran con `aitk sync` y la CLI detecta si alguien los edita a mano.

## Principios

- **Agente principal y skills.** El agente principal hace el trabajo cargando skills bajo demanda; aitk no define subagentes propios. Para una revisión independiente se abre una sesión nueva con `aitk-code-review`.
- **El proyecto manda.** Políticas de la organización › instrucciones del proyecto › skills del proyecto › aitk › conocimiento general. Las skills globales usan el prefijo `aitk-` y solo complementan.
- **Evidencias o nada.** Ninguna comprobación se da por buena sin evidencia; lo que no se puede ejecutar se marca como `BLOCKED`.
- **Instalación reversible.** Enlaces y ficheros individuales, bloques delimitados, manifiesto local, backups y desinstalación limpia. Nunca sustituye directorios completos ni toca configuración ajena.
- **Sin coste ni telemetría.** Sin servicios externos, sin llamadas a modelos en CI, una única dependencia de ejecución (`yaml`).

## Arquitectura

```
aitk/
├── skills/aitk-*/        # Skills en formato estándar SKILL.md (+ references/)
├── plugins/aitk-*/       # Plugins (mods) solo de Claude Code: hooks en TypeScript con UI nativa
├── .claude-plugin/          # marketplace.json: publica plugins/ como marketplace local «aitk»
├── config/
│   ├── instructions.md      # Instrucciones globales (plantilla común)
│   ├── partials/            # Fragmentos compartidos (política de prioridad)
│   ├── verified.yaml        # Versiones verificadas de cada herramienta (doctor avisa si te adelantas)
│   └── defaults.yaml        # Comportamiento por defecto de la CLI
├── src/
│   ├── cli.ts               # CLI `aitk`
│   ├── core/                # Esquema, plantillas, reconciliación, manifiesto, doctor…
│   └── adapters/            # claude.ts · codex.ts · opencode.ts
├── evals/                   # Casos de activación de skills
├── bin/aitk           # Lanzador (se enlaza en ~/.local/bin)
├── scripts/smoke-install.sh # Prueba E2E en un HOME temporal
├── tests/                   # node:test con HOME temporales
└── docs/                    # Documentación detallada
```

El código de los adaptadores vive en `src/adapters/` en lugar de `adapters/` en la raíz para tener un único paquete TypeScript que Node ejecuta sin compilar (Node ≥ 22.18 elimina los tipos al vuelo). No hay paso de build ni carpeta `dist/` que pueda quedar desactualizada.

### Qué se instala en cada plataforma

| | Claude Code | Codex | OpenCode |
|---|---|---|---|
| Skills | `~/.claude/skills/aitk-*` → enlace al repo | `~/.agents/skills/aitk-*` → enlace al repo | Reutiliza las anteriores; si OpenCode es la única plataforma, `~/.config/opencode/skills/aitk-*` → enlace |
| Instrucciones | Bloque en `~/.claude/CLAUDE.md` con `@~/.aitk/generated/claude/instructions.md` | Bloque delimitado en `~/.codex/AGENTS.md` | Entrada en `instructions` de `opencode.json(c)` → `~/.aitk/generated/opencode/instructions.md` |
| Plugins (mods) | `claude plugin install aitk-*@aitk --scope user` desde el marketplace local del repo | — | — |
| Estado local | `~/.aitk/manifest.json`, `backups/`, `generated/`, `evals/`, `config.local.yaml`, `instructions.local.md` (nunca se versiona) | | |

Detalle y limitaciones en [docs/compatibility.md](docs/compatibility.md).

## Skills

`aitk-code-review` · `aitk-browser-testing` · `aitk-ui-review` · `aitk-performance` · `aitk-architecture` · `aitk-debug` · `aitk-plan` · `aitk-pr` · `aitk-context-setup` · `aitk-context-check` · `aitk-brain` · `aitk-delegate-task`

Genéricas, agnósticas de tecnología y con *progressive disclosure*: SKILL.md conciso y detalle en `references/`. Ver [docs/skills.md](docs/skills.md).

## Plugins de Claude Code (mods)

Solo existen en Claude Code (terminal, app de escritorio, VS Code y móvil). Un mod es un plugin con un módulo de hooks en TypeScript que se ejecuta dentro de Claude Code y puede dibujar interfaz nativa: paneles, filas sobre el prompt o la línea de estado.

| Plugin | Para qué |
|---|---|
| `aitk-core` | Hooks: avisa al empezar si el toolkit está sin sincronizar, pide limpiar las carpetas de DerivedData que la sesión dejó en disco. Ver [su README](plugins/aitk-core/README.md) |
| `aitk-usage` | Guarda el uso del plan de Claude (5 h y semanal) para `aitk usage` y avisa al agente de que ceda el relevo al 85 % / 95 %. Ver [su README](plugins/aitk-usage/README.md) |
| `aitk-context` | Mide lo que ocupa el contexto de la sesión. Lo enseña en el panel `/aitk-context-panel` y se lo pasa a la skill `aitk-context-check` para que dé el diagnóstico. Ver [su README](plugins/aitk-context/README.md) |

`aitk install --claude` registra el marketplace del repositorio y los instala con la CLI oficial de Claude Code; `uninstall` los retira. Como el marketplace es una carpeta local, Claude Code lee el plugin del propio repositorio: los cambios llegan a las sesiones nuevas sin reinstalar. Desactívalo con `defaults.claude.plugins: false` en `~/.aitk/config.local.yaml`.

## Requisitos

- macOS o Linux, sin `sudo`.
- Node.js ≥ 22.18 y npm (incluido con Node), Git.
- Opcional:
  - GitHub CLI (`gh`) para revisar PRs y para `update`.
  - Claude Code, Codex y/o OpenCode (se instala solo en las plataformas presentes).
  - Playwright, Xcode o Android SDK para validaciones en navegador o simulador ([docs/browser-testing.md](docs/browser-testing.md)).
  - MCP de Notion para el AI Brain y el relevo entre sesiones ([docs/workflows.md](docs/workflows.md#ai-brain-relevo-entre-sesiones-y-agentes-notion)).

## Instalación inicial

```bash
git clone https://github.com/samuelrebuelta/aitk.git ~/aitk
cd ~/aitk
npm ci
node src/cli.ts doctor
node src/cli.ts install --all --dry-run   # revisa el plan
node src/cli.ts install --all
```

`install --all` instala en las plataformas detectadas (binario o directorio de configuración). También crea `~/.local/bin/aitk` (si `~/.local/bin` no está en tu `PATH`, añádelo o usa `npm run aitk -- <comando>`).

Si hay conflictos (por ejemplo, una skill tuya con el mismo nombre), la CLI no sobrescribe nada y lo indica como `conflict`. Revísalo y, si quieres sustituirlo, repite con `--force` (siempre crea backup y `uninstall` restaura el original).

### En otro equipo

Repite los mismos pasos. Todo lo específico del equipo (manifiesto, backups, configuración local) vive en `~/.aitk/` y no se versiona. Copia tu `config.local.yaml` si quieres las mismas referencias de Notion.

## Uso diario

Pídeselo a tu herramienta en lenguaje natural; las instrucciones globales indican cuándo delegar:

| Petición | Qué ocurre |
|---|---|
| «Revisa esta PR» / «Revisa los cambios de mi rama actual» | `aitk-code-review`; para una revisión independiente de tu propio cambio, en una sesión nueva con solo el alcance y los requisitos |
| «Revisa esta pantalla mediante navegador» | `aitk-browser-testing` |
| «Revisa la UX y la accesibilidad de esta pantalla» / «Comprueba el impacto SEO» | `aitk-ui-review`: UX frente al design system, WCAG 2.2 AA y, solo en páginas públicas indexables, SEO |
| «Este test falla a veces» / «Desde ayer esto lanza un error» | `aitk-debug`: reproduce, acota y corrige la causa con test de regresión |
| «Hazme un plan antes de tocar nada» | `aitk-plan` |
| «Prepara la PR» | `aitk-pr` junta los commits `wip:` y redacta la descripción, sin publicar |
| «Diseña la arquitectura de esta funcionalidad» | `aitk-architecture` |
| «Investiga este problema de rendimiento» | `aitk-performance` |
| «Monta el setup IA de este repo» / «Audita el contexto IA» | `aitk-context-setup` (inicializa, adopta, actualiza o audita `AGENTS.md`, `CLAUDE.md`, docs y skills de proyecto) |
| «Monta el cerebro» / «Deja el relevo» / «Retoma» / «¿Qué tengo pendiente?» | `aitk-brain` monta la base «Relevos» de Notion y guarda o recupera el estado de una tarea para continuar en otra sesión u otro agente |
| «Que opencode revise esta rama» / «Delega este paso en Copilot» | `aitk-delegate-task` lanza otro agente CLI (hoy opencode; Codex más adelante) en un worktree con modo, modelo y prompt, recoge su informe y lo valida antes de devolverlo |
| «¿Cómo voy de contexto?» / «¿Sigo aquí o abro otra sesión?» | `aitk-context-check` explica qué llena el contexto de la sesión y qué hacer; mide solo en Claude Code |
| `/aitk-context-panel` *(solo Claude Code)* | Abre el panel con lo que ocupa el contexto, sin gastar tokens |

Más flujos y requisitos de cada uno en [docs/workflows.md](docs/workflows.md).

## Comandos

```bash
aitk install --all | --claude | --codex | --opencode  [--skills x,y] [--all-items]
aitk sync                  # regenera desde el repositorio, añade/actualiza/retira elementos
aitk update [--no-sync]    # git fetch + fast-forward seguro, npm ci si cambia el lock, validate y sync
aitk status [--json]       # herramientas, versiones, elementos y su estado
aitk usage [--json]        # uso del plan de Claude, Codex y Copilot y si toca ceder el relevo
aitk sessions [--json]     # sesiones vivas de Claude Code y OpenCode: trabajando, esperando, libres o finalizadas
aitk doctor [--deep]       # dependencias, rutas, MCP, plugins, navegador, simuladores, descubrimiento
aitk validate              # esquemas, frontmatter, referencias, formatos generados y secretos
aitk list skills
aitk eval [--only texto] [--model alias]   # evals de activación de skills con claude -p (no en CI)
aitk uninstall --all | --claude | --codex | --opencode
```

Opciones: `--dry-run`, `--force` (con backup), `-v/--verbose`. Códigos de salida: `0` correcto, `1` error, `2` requiere atención (conflictos, bloqueos o elementos desactualizados).

### Qué se refleja al instante y qué necesita `sync`

| Cambio en el repositorio | Efecto |
|---|---|
| Contenido de una skill existente | Inmediato (enlace simbólico). Reinicia la sesión de la herramienta si ya la había cargado |
| Skill nueva o eliminada | `aitk sync` |
| `config/instructions.md`, `config/partials/` | `aitk sync` |
| `~/.aitk/config.local.yaml` o `~/.aitk/instructions.local.md` | `aitk sync` |
| Código de un plugin existente (`plugins/`) | Sesiones nuevas de Claude Code (lo leen del repo) |
| Plugin nuevo o eliminado en `.claude-plugin/marketplace.json` | `aitk sync` |

Las herramientas suelen leer skills e instrucciones al arrancar: tras `sync`, abre una sesión nueva.

Si no sabes si hace falta, ejecuta `aitk status`: los elementos `pending` u `outdated` indican que toca `sync` (ver [docs/troubleshooting.md](docs/troubleshooting.md)). `aitk update` ya ejecuta `sync` al final.

**Cambios en tus proyectos.** El contexto propio de cada proyecto (`AGENTS.md`, `CLAUDE.md`, `.claude/skills/`, `.claude/agents/`, `.agents/skills/`, `.opencode/`…) no pasa por aitk: cada herramienta lo lee directamente del repositorio al abrir una sesión en él. Editarlo **no requiere `sync`**, solo abrir una sesión nueva. `sync` únicamente es necesario cuando cambia este repositorio o `~/.aitk/config.local.yaml`.

## Actualización, sincronización y desinstalación

```bash
aitk update          # nunca descarta cambios locales ni hace merge no fast-forward
aitk sync
aitk uninstall --all # quita solo lo gestionado; restaura lo sustituido; conserva backups y repo
```

## Extender

- Añadir skills: [docs/skills.md](docs/skills.md).
- Navegador, MCP y simuladores: [docs/browser-testing.md](docs/browser-testing.md).
- Nuevo adaptador: [docs/compatibility.md](docs/compatibility.md#añadir-un-adaptador).
- Conflictos, backups y otros problemas: [docs/troubleshooting.md](docs/troubleshooting.md).

## Hazlo tuyo

`aitk` está pensado para adaptarlo: haz un fork, cambia `config/instructions.md` y añade tus skills. Lo que solo valga para tu equipo va en `~/.aitk/instructions.local.md`, que no se versiona.

## Desarrollo

```bash
npm run check                  # typecheck + tests + validate
bash scripts/smoke-install.sh  # E2E en HOME temporal
```

La CI ([.github/workflows/validate.yml](.github/workflows/validate.yml)) ejecuta lo mismo en Ubuntu con Node 22 y 24, sin credenciales ni llamadas a modelos. Como CI puede no estar disponible, `npm install` activa un gancho `pre-push` (`.githooks/pre-push`) que ejecuta `npm run check` antes de subir.

Las evals (`aitk eval`) miden comportamiento con llamadas reales a `claude -p`; se ejecutan a mano. Ver [docs/skills.md](docs/skills.md#evals).

## Licencia

[MIT](LICENSE)
