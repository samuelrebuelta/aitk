# Plantilla de plan de implementación

Usa el formato de planes o specs del proyecto si existe; esta plantilla es el fallback. El plan debe poder ejecutarlo
otra persona o agente sin contexto adicional.

```markdown
# Plan: <objetivo en una frase>

## Resumen

- Problema y resultado esperado (criterios de aceptación verificables).
- Opción elegida y enlace al ADR si existe.
- Fuera de alcance.

## Contexto técnico

- Módulos/capas afectados y límites que se respetan (p. ej. tags o reglas de lint de límites).
- Patrón existente que se sigue: <ruta de ejemplo análogo>.
- Contratos que cambian (API, eventos, esquemas) y su estrategia de compatibilidad.

## Pasos

| # | Paso | Ficheros / módulos | Verificación | Rollback |
| --- | --- | --- | --- | --- |
| 1 | Añadir interfaz `X` sin cambiar comportamiento | `libs/foo/src/x.ts` | `npm test -- foo` verde | revertir commit |
| 2 | ... | ... | ... | ... |

Reglas para los pasos:
- Orden: contratos y capas base primero, consumidores después; nada queda roto entre pasos.
- Cada paso es pequeño (un commit o PR revisable) y deja el sistema desplegable.
- Cada verificación es un comando, test o comprobación observable, no "revisar que funciona".

## Estrategia de pruebas

| Nivel | Qué cubre | Riesgo que mitiga |
| --- | --- | --- |
| Unidad | | |
| Integración / contrato | | |
| E2E / funcional | | |

## Riesgos y dependencias

| Riesgo o dependencia | Probabilidad | Impacto | Mitigación | Señal temprana |
| --- | --- | --- | --- | --- |

## Despliegue

- Orden de despliegue entre sistemas, flags y valores por defecto.
- Migraciones de datos y su verificación.
- Monitorización tras el despliegue y criterio de rollback.

## Deuda técnica

- Deuda que se crea (y cuándo pagarla) o que se paga con este plan.

## Preguntas abiertas

- Decisiones pendientes y quién las toma.
```

## Comprobaciones antes de entregar el plan

- [ ] Todos los criterios de aceptación tienen al menos un paso y una verificación asociada.
- [ ] Ningún paso deja el build, los tests o los consumidores rotos.
- [ ] Las rutas de ficheros existen o se indica que son nuevas.
- [ ] Las dependencias nuevas están justificadas (revisa su cadena de suministro si aplica).
- [ ] El plan no incluye trabajo que no pide ningún requisito (sobreingeniería).
- [ ] La estimación indica incertidumbre y supuestos.
