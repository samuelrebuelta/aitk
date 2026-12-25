# aitk · instrucciones para agentes que trabajan en este repositorio

- Fuente única de verdad: `skills/aitk-*/`, `config/`. Nunca edites ficheros generados en `~/.claude`, `~/.codex`, `~/.config/opencode` ni `~/.aitk/generated`.
- TypeScript ejecutado directamente por Node ≥ 22.18 (type stripping): solo sintaxis borrable (sin `enum`, `namespace` ni parameter properties) e imports con extensión `.ts`.
- Dependencias mínimas: la única de ejecución es `yaml`. No añadas otras sin una razón clara.
- No inventes campos de configuración: cada campo nativo que genera un adaptador debe estar documentado oficialmente; registra la verificación en `docs/compatibility.md`.
- Tests con HOME temporales (`tests/helpers.ts`); nunca contra la configuración real.
- Antes de terminar: `npm run check` y `bash scripts/smoke-install.sh`. Si cambias la descripción de una skill, compara con `aitk eval` antes y después (llama a modelos: no va en CI).
- Si el cambio toca skills nuevas o eliminadas o `config/`, recuerda al usuario que ejecute `aitk sync` (o hazlo si te lo pide) y abra una sesión nueva; `aitk status` muestra lo `pending` u `outdated`. El contenido de una skill existente se refleja al instante por el enlace simbólico. Tabla completa en el README («Qué se refleja al instante y qué necesita `sync`»).
- Nada de secretos, rutas personales, historiales, memorias, código de otros proyectos ni informes o capturas corporativas en el repositorio (`validate` busca secretos y rutas personales).
- Documentación y textos en español; código e identificadores en inglés.
