# Patrones de migración

Principio: migrar solo si aporta valor claro (requisito, riesgo, coste) y hacerlo de forma **incremental** y **reversible**.
Antes de diseñar, responde: ¿qué pasa si no migramos? ¿Basta con aislar lo viejo detrás de una interfaz?

## Elegir patrón

| Situación | Patrón recomendado |
| --- | --- |
| Sustituir un sistema o módulo grande poco a poco | Strangler fig |
| Cambiar una implementación interna con muchos usos | Branch by abstraction |
| Cambiar esquema de datos o contrato con consumidores activos | Expand / contract (parallel change) |
| Activar comportamiento nuevo de forma gradual o reversible | Feature flags |
| Validar que lo nuevo da el mismo resultado que lo viejo | Shadow / dual run con comparación |
| Mover datos entre almacenes | Dual write + backfill + verificación + corte |

## Strangler fig

1. Pon una fachada o enrutador delante del sistema viejo (proxy, router, módulo de entrada).
2. Implementa una funcionalidad en el sistema nuevo y enruta solo esa parte.
3. Repite por porciones verticales; mide y compara en cada paso.
4. Retira el sistema viejo cuando no reciba tráfico (verificado con métricas o logs).

## Branch by abstraction

1. Introduce una interfaz sobre la implementación actual sin cambiar comportamiento (commit verificable).
2. Migra los consumidores a la interfaz.
3. Añade la nueva implementación detrás de la interfaz; selecciona con flag o configuración.
4. Cambia la selección, verifica y elimina la implementación vieja y el flag.

## Expand / contract (cambios de esquema y contratos)

1. **Expand**: añade lo nuevo de forma compatible (columna/campo opcional, endpoint o versión nueva, evento v2).
2. **Migrate**: productores escriben ambos formatos; backfill de datos existentes; consumidores pasan a lo nuevo.
3. **Contract**: cuando ningún consumidor usa lo viejo (verificado), elimínalo.

Reglas de contratos:

- Cambios aditivos (campos opcionales nuevos) son compatibles; renombrar, eliminar o cambiar tipo no lo es.
- Consumidores tolerantes: ignoran campos desconocidos.
- Versiona cuando no puedas mantener compatibilidad (URL `/v2`, header, `schemaVersion` en eventos).
- Apps móviles publicadas son consumidores que no puedes actualizar a la fuerza: mantén compatibilidad o fuerza update
  de forma explícita.
- Orden de despliegue: primero quien acepta ambos formatos (consumidor tolerante o productor expandido), después el resto.

## Feature flags

- Flag con propietario, propósito y fecha de retirada; no lo dejes permanente sin decidirlo.
- Valor por defecto seguro (comportamiento viejo) y apagado rápido sin despliegue.
- Prueba ambos caminos mientras el flag exista.
- Elimina el código muerto y el flag tras estabilizar.

## Migraciones de datos

1. Backup o snapshot verificado antes de empezar; plan de restauración probado en un entorno no productivo.
2. Script idempotente y reanudable, por lotes, con límites de velocidad.
3. Ensayo en copia de datos o staging con volumen representativo; mide duración.
4. Verificación: conteos, checksums o muestreo comparando origen y destino.
5. Corte con ventana y rollback definidos; monitoriza errores tras el corte.
6. Nunca ejecutes migraciones contra producción sin autorización explícita.

## Migraciones de tecnología o framework

- Usa los codemods y migraciones oficiales (p. ej. `ng update`, `nx migrate`) antes que cambios manuales masivos.
- Actualiza por pasos de versión soportados, con tests verdes en cada paso.
- Mantén coexistencia temporal si el stack lo permite (micro-frontends, módulos híbridos) solo si reduce riesgo real.

## Señales de migración innecesaria

- La motivación es solo estética o de moda, sin requisito ni coste medible.
- El sistema viejo es estable, tiene poco cambio y el coste de migrar supera el de mantener.
- Se puede aislar el problema con una interfaz o adaptador sin mover nada más.

## Checklist de reversibilidad

- [ ] Cada paso puede desplegarse y revertirse de forma independiente.
- [ ] Existe un punto de no retorno identificado y aprobado (p. ej. borrar datos viejos).
- [ ] Hay métricas para decidir avanzar o volver atrás en cada paso.
