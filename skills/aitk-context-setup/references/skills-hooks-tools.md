# Skills de proyecto, hooks, MCP y ficheros locales

Léela antes de proponer o crear cualquiera de estas piezas. Por defecto no se crea ninguna: se proponen con un motivo
concreto y se crean solo si el usuario lo pide.

## Skills de proyecto

Proponlas solo para procedimientos **repetidos y específicos del proyecto** con pasos concretos: preparar fixtures,
una suite de validación de dominio, evaluar comportamiento de IA con ejemplos o rúbricas existentes, un procedimiento
de release. Diseño, planificación y revisión genéricos son skills personales (aitk), no del proyecto.

Ubicación portable:

```text
.agents/skills/<nombre>/SKILL.md        # canónica: Codex y OpenCode
.claude/skills/<nombre> -> ../../.agents/skills/<nombre>   # enlace para Claude Code
```

```bash
mkdir -p .claude/skills && ln -s ../../.agents/skills/<nombre> .claude/skills/<nombre>
```

- Frontmatter portable: `name` (igual a la carpeta), `description` (qué hace y cuándo usarla). Campos propios de una
  herramienta (`allowed-tools`, `context`, `agents/openai.yaml`…) solo si el proyecto los necesita y aceptando que
  cambian el comportamiento en una sola herramienta.
- `SKILL.md` breve y detalle en `references/`.
- No uses un nombre `aitk-*` ni el de una skill personal: en Claude Code la personal gana a la del proyecto.
- En Windows los enlaces simbólicos pueden no clonarse bien; si el equipo lo usa, documenta la alternativa (copia
  generada por script) en lugar del enlace.

## Hooks y control determinista

Una regla que debe cumplirse siempre no se confía a Markdown. Por orden de preferencia:

1. Lo que ya existe: lint, formateador, tests, git hooks (husky, lefthook, pre-commit) y CI.
2. Hooks de agente de proyecto, si aportan algo que lo anterior no cubre (p. ej. bloquear la edición de ficheros
   generados, formatear tras editar):
   - Claude Code: `.claude/settings.json` (compartido) o `.claude/settings.local.json` (local).
   - Codex: `.codex/hooks.json`, solo se carga si el proyecto es de confianza (sin comprobar en la documentación oficial).
   - OpenCode: plugins (sin comprobar).
3. Mantén los hooks rápidos, deterministas y sin red; documenta en `AGENTS.md` qué hacen para que no sorprendan.

No dupliques en un hook lo que ya hace CI, salvo que el feedback temprano ahorre ciclos claros.

## MCP de proyecto

Solo si el proyecto depende de un servidor concreto que todo el equipo debe usar (p. ej. el de su gestor de
incidencias o su base de datos de desarrollo). Nunca credenciales en el repositorio: variables de entorno o OAuth.

- Claude Code: `.mcp.json` en la raíz.
- Codex: `.codex/config.toml` (proyecto de confianza; sin comprobar en la documentación oficial).
- OpenCode: clave `mcp` en `opencode.json(c)` del proyecto.

Las preferencias personales de MCP (Notion, memoria, utilidades propias) se quedan en la configuración de usuario.

## Ficheros locales y personales

Añade al `.gitignore` del proyecto, si no están: `CLAUDE.local.md`, `AGENTS.override.md`,
`.claude/settings.local.json`. Ahí van los ajustes personales; nunca en los ficheros compartidos.
