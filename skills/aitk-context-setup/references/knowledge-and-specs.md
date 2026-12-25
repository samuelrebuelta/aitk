# Conocimiento, mapa de contexto, decisiones, specs y planes

Léela al crear o actualizar las capas 2–4. Adapta nombres y rutas al repositorio; lo que importa es la propiedad
(cada cosa tiene un dueño) y que se pueda encontrar.

## Mapa de contexto

Una tabla Markdown basta. Cada fila real responde a «si voy a tocar X, ¿qué leo y cómo compruebo?».

| Campo | Propósito |
|---|---|
| Área o tarea | Cuándo necesita un agente este contexto |
| Fuente canónica | Enlace relativo a la regla o explicación mantenida |
| Relacionado | Spec, decisión, zona de código o test, si aporta |
| Verificación | Comando real con directorio, o el hueco explícito |

```markdown
| Área | Consultar cuando | Fuente | Verificación |
| --- | --- | --- | --- |
| Presupuestos | Cambian importes, descuentos o impuestos | [Reglas](canonical/business-rules.md#totales) | Desde la raíz: `npm test -- totals` |
```

Copia la estructura, no los datos del ejemplo. Las rutas son relativas al propio índice. Nunca enlaces ficheros que
no existen como si existieran: van en una sección aparte «Pendiente».

## Conocimiento canónico

Usa la fuente existente de cada tema. Si no hay, crea en `docs/canonical/` solo los temas con contenido sustancial:
`product.md`, `business-rules.md`, `architecture.md`, `tech-stack.md`, `data-model.md`, `ux-ui.md`. Un proyecto pequeño
puede juntarlos. Documenta un desconocido que afecta al trabajo, no un índice vacío de todo lo imaginable.

Lo observado en el código se marca como «comportamiento observado», no como regla aprobada por producto.

## Decisiones (ADR)

Estado (propuesta, aceptada, sustituida, rechazada), contexto, decisión, motivo, consecuencias y enlace a la que la
sustituye. Una carpeta de ADRs o un `decisions.md` existentes son válidos. Las decisiones sustituidas no se borran:
se marcan y enlazan.

## Specs

Usa la convención existente (incluidas herramientas ya adoptadas como Spec Kit, OpenSpec o Kiro: no impongas otra).
Si no hay ninguna, `docs/specs/<tema>.md` con:

- Objetivo, alcance y fuera de alcance.
- Comportamiento esperado, estados y errores importantes.
- Referencias canónicas afectadas.
- Criterios de aceptación verificables (preferiblemente como escenarios: dado / cuando / entonces).
- Preguntas abiertas.

Necesitan spec los cambios de comportamiento público, permisos, datos persistidos o contratos, límites de
arquitectura o comportamiento de IA con consecuencias. En código existente, escribe la spec como **delta** sobre lo
que ya hay (qué cambia y qué no), no como reescritura completa. Una corrección pequeña y aislada basta con la
descripción de la tarea y una verificación enfocada.

## Planes

Referencian su spec o tarea y contienen pasos ordenados, dependencias, verificación por paso y progreso. Un plan
registra la ejecución; no redefine reglas canónicas. Al terminar, el plan se marca como completado o se archiva, y
lo que deba durar pasa a canónico o a una decisión. Lo archivado debe distinguirse a simple vista de lo vigente.

El progreso de una sesión concreta de un agente (relevos entre herramientas, notas de trabajo) no va en el
conocimiento canónico: va en el plan o en el mecanismo personal del usuario fuera del repositorio.
