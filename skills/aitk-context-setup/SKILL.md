---
name: aitk-context-setup
description: "Cuando pidan «montar el setup IA», «preparar un proyecto para agentes» o auditar uno existente. Prepara, adopta, actualiza o audita el contexto IA de un repositorio para Claude Code, Codex y OpenCode: AGENTS.md común, CLAUDE.md mínimo, conocimiento canónico, mapa de contexto, specs, skills de proyecto y hooks. No construye la aplicación."
---

# Setup de contexto IA de un proyecto

## Propósito

Dejar un repositorio preparado para que cualquier agente de código (Claude Code, Codex, OpenCode) encuentre el
contexto justo, en el orden justo y con un único sitio canónico para cada cosa. El repositorio es dueño de su
conocimiento; las skills y preferencias personales viven fuera de él (p. ej. en aitk).

El objetivo no es «tener muchos ficheros», sino que un agente nuevo pueda, sin conversación previa:
1. saber cómo se construye, prueba y verifica el proyecto;
2. encontrar la regla o decisión que gobierna lo que va a tocar;
3. trabajar dentro de los límites del proyecto sin que nadie se lo repita.

## Cuándo usarla

| Situación | Modo | Resultado |
|---|---|---|
| Proyecto nuevo o casi sin contexto | **Inicializar** | Instrucciones mínimas útiles, mapa de contexto y conocimiento con evidencia |
| Proyecto existente sin setup IA | **Adoptar** | Reutiliza la documentación que hay, cubre huecos con sentido y conecta los puntos de entrada |
| Setup IA existente (incluido el de `project-context-setup`) | **Actualizar** | Reconcilia cambios sin duplicar; migra marcadores antiguos en su sitio |
| Solo evaluar | **Auditar** | Informe de madurez y propuestas; no escribe |

Elige el modo según la petición y el estado del repositorio, y dilo. Respeta las peticiones de solo planificar.

## Cuándo no usarla

- Para implementar funcionalidades, reorganizar carpetas de código, instalar dependencias o crear CI desde cero.
- Para instalar skills personales en el repositorio (eso es aitk, fuera del proyecto).
- Para decisiones de producto o de negocio: se registran como preguntas abiertas, no se inventan.
- Para añadir RAG, bases vectoriales o servidores MCP «por si acaso».

## Metodología

Mandan la estructura de documentación y las convenciones existentes: los nombres y rutas equivalentes valen (`project.md`, `docs/adr/`, `specs/`…) y no se sustituyen por los de esta skill.

### 1. Inspecciona con presupuesto

Busca por nombres y encabezados antes de leer; no ingieras el repositorio entero. Revisa, por este orden:
instrucciones existentes y lo que importan; manifiestos y scripts (`package.json`, `Makefile`, `pyproject.toml`,
`Package.swift`, `build.gradle`…); configuración de tests, lint, build y CI; documentación, ADRs, specs y planes;
skills, hooks y MCP de proyecto (`.agents/skills`, `.claude/`, `.codex/`, `.opencode/`, `opencode.json(c)`,
`.mcp.json`); herramientas de specs ya adoptadas (Spec Kit, OpenSpec, Kiro). Separa hechos confirmados,
observaciones derivadas del código, propuestas y desconocidos, citando rutas.

### 2. Aplica la arquitectura por capas

Introduce cada capa solo cuando aporta; un proyecto pequeño puede quedarse en las tres primeras.
Detalle, plantillas y matriz de compatibilidad en [references/layout.md](references/layout.md).

| # | Capa | Dónde (por defecto) | Cuándo |
|---|---|---|---|
| 0 | **Bucle de verificación** | Comandos reales ya existentes (un comando de check si lo hay) | Siempre: sin feedback el resto vale poco |
| 1 | **Puntos de entrada** | `AGENTS.md` canónico (≈ 50–150 líneas) + `CLAUDE.md` mínimo con `@AGENTS.md` | Siempre |
| 2 | **Mapa de contexto** | `docs/context-map.md` o el índice existente | Cuando hay más de un par de fuentes |
| 3 | **Conocimiento canónico y decisiones** | Fuentes existentes, o `docs/canonical/` y `docs/decisions/` | Cuando hay evidencia real que documentar |
| 4 | **Contexto de tarea** | Specs y planes según la convención existente, o `docs/specs/` y `docs/plans/` | Cambios significativos |
| 5 | **Reglas por área** | `AGENTS.md` anidado (+ shim `CLAUDE.md`) o `.claude/rules/` con `paths` | Áreas materialmente distintas (monorepos) |
| 6 | **Skills de proyecto** | `.agents/skills/<n>/` + enlace por skill en `.claude/skills/<n>` | Procedimiento repetido y específico, solo si se pide |
| 7 | **Control determinista** | Hooks de proyecto, git hooks o CI existentes | Reglas que deben cumplirse siempre y son baratas de comprobar |
| 8 | **Herramientas** | MCP de proyecto sin credenciales | Solo si el proyecto depende de un servidor concreto y compartido |

Reglas transversales:
- **Una fuente por regla.** AGENTS.md enruta; el detalle vive en la fuente canónica. Nada de copias entre ficheros de
  distintas herramientas: `CLAUDE.md` importa `AGENTS.md` y solo añade lo exclusivo de Claude Code.
- **Progressive disclosure.** Siempre en contexto solo lo imprescindible; lo demás se enlaza para leerlo cuando toca.
- **Lo personal, fuera.** `CLAUDE.local.md` y `AGENTS.override.md` son locales e ignorados por git; las skills
  personales no se copian al repositorio.
- **Sin dependencias personales.** El setup debe servir a un colaborador que no tiene tus skills: si mencionas una
  skill personal de revisión (p. ej. `aitk-code-review`), deja también el procedimiento del proyecto.

Contenido de los puntos de entrada y bloques gestionados: [references/entrypoints.md](references/entrypoints.md).
Conocimiento, mapa, decisiones, specs y planes: [references/knowledge-and-specs.md](references/knowledge-and-specs.md).
Skills, hooks, MCP y ficheros locales: [references/skills-hooks-tools.md](references/skills-hooks-tools.md).

### 3. Aplica un cambio mínimo y repetible

- Edita el conjunto coherente más pequeño de ficheros. Conserva el texto humano, los enlaces y los cambios ajenos.
- Para secciones nuevas en ficheros existentes usa el bloque `<!-- aitk-context-setup:start -->` …
  `<!-- aitk-context-setup:end -->` y actualízalo en su sitio. Si encuentras el bloque antiguo
  `project-context-setup`, migra sus marcadores en el mismo lugar, sin duplicar contenido.
- Sin cambios cosméticos ni fechas que solo generen ruido: una segunda ejecución sin evidencias nuevas no cambia nada.
- No conviertas un proceso futuro especulativo en regla obligatoria ni presentes specs o planes como política vigente.

### 4. Verifica y entrega

Sigue [references/audit-checklist.md](references/audit-checklist.md): enlaces e imports resuelven, sin ciclos
(`AGENTS.md → CLAUDE.md → AGENTS.md`), tamaños dentro de presupuesto, comandos contrastados con manifiestos,
enlaces de skills válidos y diff final revisado. En modo Auditar, entrega el informe de madurez de esa referencia.

## Criterios de validación

- Un agente nuevo encuentra en `AGENTS.md` cómo verificar y dónde está el mapa de contexto.
- Claude Code, Codex y OpenCode cargan las mismas reglas comunes (vía `@AGENTS.md`, lectura nativa o fallback).
- Cada regla, decisión o comando tiene una única fuente; no hay bloques duplicados ni imports circulares.
- Los comandos documentados existen y se distinguen los ejecutados de los solo inspeccionados.
- Nada personal, secreto ni específico de una máquina queda versionado.
- La entrega, en el idioma del usuario, indica modo y alcance; ficheros creados o cambiados (o hallazgos de auditoría); fuentes reutilizadas; comprobaciones ejecutadas con su resultado; tamaños de los puntos de entrada; decisiones sin resolver; y skills, hooks o MCP propuestos con su motivo concreto.

## Herramientas y alternativas

- Lectura: búsqueda por nombre/encabezado (`rg --files`, `rg -n '^#'`), lectura selectiva.
- Comprobación de descubrimiento (opcional): `claude -p` con una pregunta sobre las reglas, `codex debug prompt-input`
  (lista instrucciones y skills), y en OpenCode, revisión de ficheros (no hay comando oficial).
- Si una herramienta no está instalada, comprueba por ficheros y marca la verificación en tiempo de ejecución como
  `BLOCKED`.

## Limitaciones

- Documentar una regla no la hace cumplir: las reglas críticas necesitan test, lint, hook o CI.
- La comprobación por ficheros no prueba que una aplicación sin abrir descubra el contexto.
- Claude Code solo lee `AGENTS.md` como alternativa si no hay ningún `CLAUDE.md` (incluido `CLAUDE.local.md`) en el
  directorio o por encima; por eso el shim `@AGENTS.md`.
- No configura automatizaciones alojadas (CI, revisión automática de PRs) ni afirma que estén activas sin probarlas.

## Referencias

- [references/layout.md](references/layout.md): estructura objetivo, qué lee cada herramienta, presupuestos.
- [references/entrypoints.md](references/entrypoints.md): AGENTS.md, CLAUDE.md, anidados, bloque gestionado, política de eficiencia.
- [references/knowledge-and-specs.md](references/knowledge-and-specs.md): mapa de contexto, conocimiento canónico, decisiones, specs y planes.
- [references/skills-hooks-tools.md](references/skills-hooks-tools.md): skills de proyecto, hooks, MCP, ficheros locales.
- [references/audit-checklist.md](references/audit-checklist.md): verificación y niveles de madurez.
