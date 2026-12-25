# Puntos de entrada: AGENTS.md y CLAUDE.md

Léela al crear o actualizar las instrucciones raíz o anidadas.

## AGENTS.md raíz: qué contiene

Solo guía duradera que un agente no deduciría bien por sí mismo:

1. **Qué es el proyecto** en 2–4 líneas y sus áreas principales (si está establecido).
2. **Cómo verificar**: comandos reales, desde qué directorio y con qué prerrequisitos. Distingue smoke, tests
   unitarios, e2e y build. Si hay un comando que lo agrupa todo, va primero.
3. **Límites críticos**: lo que no se toca, lo que exige aprobación, convenciones que rompen cosas si se ignoran.
4. **Mapa de contexto**: dónde está y la instrucción de consultar solo las fuentes relevantes.
5. **Cuándo hace falta spec o plan** y dónde viven.
6. **Sincronización del conocimiento**: si cambia una regla o decisión, se actualiza su fuente canónica y sus checks.
7. **Revisión**: el procedimiento del proyecto; opcionalmente, «si tienes `aitk-code-review`, úsala».
8. **Política de eficiencia de contexto** (compacta, abajo).

No incluye: detalle de dominio (va a canónico), historial de conversaciones, progreso de tareas (va a planes),
guías de estilo que ya imponen lint o formateador, ni instrucciones dependientes de una herramienta concreta.

### Esqueleto

Rellena solo con hechos verificados; lo que no exista se omite, no se deja vacío.

```markdown
# <Proyecto>

<Qué es y áreas principales, 2–4 líneas.>

## Verificación
- Todo: `<comando>` (desde la raíz).
- Tests rápidos del área: `<comando>`.

## Límites
- <Regla crítica que el agente no deduciría.>

## Contexto
Consulta [docs/context-map.md](docs/context-map.md) y lee solo las fuentes del área que vas a tocar.
Los cambios significativos (comportamiento público, permisos, datos persistidos, contratos, límites de arquitectura)
empiezan por una spec en `docs/specs/`; si cambias una regla, actualiza su fuente canónica.

## Revisión
<Procedimiento del proyecto.>
```

## CLAUDE.md raíz: shim

```markdown
@AGENTS.md

<!-- Solo lo exclusivo de Claude Code debajo: subagentes, hooks o rules de .claude/, si existen. -->
```

- Añade `@AGENTS.md` solo si falta. Conserva instrucciones, imports y reglas de Claude existentes.
- Si un `CLAUDE.md` existente duplica reglas comunes, muévelas a `AGENTS.md` (una vez) y deja el import.
- Nunca `AGENTS.md` importando `CLAUDE.md`: crea el ciclo `AGENTS.md → CLAUDE.md → AGENTS.md`.
- Prefiere el import al enlace simbólico `CLAUDE.md → AGENTS.md`: el enlace funciona, pero Edit/Write no escriben a
  través de él y en Windows puede clonarse como texto plano.

## Instrucciones anidadas

Solo para áreas materialmente distintas (otro lenguaje, otro despliegue, otras reglas de datos):

- `<área>/AGENTS.md` con lo específico del área, sin repetir la raíz.
- `<área>/CLAUDE.md` con `@AGENTS.md`, para que Claude Code lo cargue al trabajar allí (si no, solo lo cargaría en
  ausencia de cualquier CLAUDE.md por encima).
- Alternativa solo para Claude: `.claude/rules/<área>.md` con `paths:`; úsala si el proyecto ya la usa, porque
  Codex y OpenCode no la leen.
- Comprueba el presupuesto combinado de Codex (raíz + anidados en la ruta) frente a 32 KiB.

## Bloque gestionado

Para añadir una sección a un fichero existente sin tocar lo demás:

```markdown
<!-- aitk-context-setup:start -->
<guía específica del proyecto respaldada por el repositorio>
<!-- aitk-context-setup:end -->
```

- Actualízalo en su sitio en ejecuciones posteriores. No dupliques dentro reglas que ya existen fuera.
- Migración: si existe `<!-- project-context-setup:start -->` … `<!-- project-context-setup:end -->`, cambia los
  dos marcadores por los nuevos en el mismo lugar y reconcilia el contenido; nunca dejes ambos bloques.
- No es obligatorio mover guía útil existente a un bloque gestionado.

## Política de eficiencia de contexto

Una sola versión compacta en `AGENTS.md`, adaptada al idioma del proyecto; si ya hay reglas equivalentes, fusiónalas.

> Reduce contexto y trabajo innecesarios sin perder lo necesario para completar y verificar la tarea.
>
> - Usa este archivo como mapa. Localiza ficheros y símbolos antes de leerlos; abre fuentes canónicas, specs y
>   referencias de skills solo cuando sean relevantes.
> - Pide salidas acotadas; si recortas un log, conserva el completo y di dónde está. No ocultes fallos ni expongas
>   secretos.
> - Empieza por el alcance mínimo adecuado de cambios y verificaciones y amplíalo cuando el riesgo lo exija. No te
>   saltes tests, seguridad ni validaciones de negocio para ahorrar tokens.
> - Reutiliza planes y contexto vigentes; relee cuando cambien o haya dudas.
> - Separa tareas independientes en sesiones distintas y mantén juntas las que comparten mucho contexto.
> - Persiste decisiones duraderas y pendientes en ficheros versionados, no en la conversación.
> - Si es configurable, ajusta modelo y esfuerzo a la tarea respetando la elección del usuario.

Métricas opcionales: usa solo las que la herramienta ya expone; distingue tarea de sesión, medido de estimado y
llamadas de consumo facturado; no inventes valores ausentes ni deduzcas calidad solo de un cambio de coste.
