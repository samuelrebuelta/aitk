# Plantilla ADR-lite

Usa el formato y la ubicación de ADRs del proyecto si existen (p. ej. `docs/adr/NNNN-titulo.md`); esta plantilla
es el fallback. Breve: una decisión por documento, 1-2 páginas como máximo.

```markdown
# NNNN. <Decisión en forma de frase corta>

- Estado: propuesto | aceptado | sustituido por NNNN | descartado
- Fecha: AAAA-MM-DD
- Decisores: <personas o equipo>
- Ámbito: <módulos, servicios o contratos afectados>

## Contexto

Problema y por qué hay que decidir ahora. Requisitos obligatorios (con cifras si son no funcionales),
restricciones (compatibilidad, coste, equipo, plazos) y supuestos.

## Opciones consideradas

1. **Opción mínima**: <descripción breve>
2. **Opción B**: <descripción breve>
3. **No cambiar**: <coste de no actuar> (si aplica)

## Comparativa

| Criterio | Mínima | B | No cambiar |
| --- | --- | --- | --- |
| Cubre requisitos | Sí/Parcial/No | | |
| Complejidad | Baja/Media/Alta | | |
| Riesgo | | | |
| Reversibilidad | | | |
| Coste de operación | | | |
| Escalabilidad / rendimiento | | | |
| Deuda técnica (crea/paga) | | | |
| Encaje con convenciones | | | |
| Esfuerzo estimado | | | |

## Decisión

Opción elegida y por qué supera a la mínima (o por qué la mínima basta).

## Consecuencias

- Positivas:
- Negativas / costes aceptados:
- Deuda técnica creada y cuándo revisarla:
- Cambios en contratos y en el orden de despliegue:

## Verificación

Cómo sabremos que la decisión funciona (métricas, tests, criterio de revisión) y qué señal haría reconsiderarla.
```

## Reglas de uso

- Escribe un ADR cuando la decisión sea costosa de revertir, afecte a varios equipos o módulos, o fije un contrato.
- No escribas ADR para elecciones locales y reversibles; basta una nota en la PR.
- Un ADR aceptado no se edita en su sustancia: se sustituye por otro nuevo que lo referencia.
- Las celdas de la comparativa deben apoyarse en evidencias o supuestos explícitos, no en preferencias.
