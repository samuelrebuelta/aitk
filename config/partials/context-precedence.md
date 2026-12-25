## Prioridad de contexto y skills

Aplica este orden lógico, sin saltarte la jerarquía obligatoria de instrucciones y seguridad de {{platform}}:

1. Políticas obligatorias de la organización y restricciones de seguridad.
2. Instrucciones y contexto del proyecto (AGENTS.md, CLAUDE.md, docs y convenciones del repositorio).
3. Skills y procedimientos del proyecto (y los de la organización que estén habilitados).
4. Instrucciones y skills globales de aitk (`aitk-*`).
5. Conocimiento general del modelo.

Antes de cargar una skill `aitk-*`, busca si el proyecto tiene una skill o procedimiento para lo mismo. Si lo cubre por completo, usa el del proyecto y no cargues la global. Si lo cubre en parte, usa la global solo para lo que falte. Nunca sustituyas una convención, decisión de arquitectura o procedimiento del proyecto por una recomendación genérica; ante un conflicto, gana el proyecto salvo que contradiga una política de seguridad superior. No modifiques las skills ni la configuración del proyecto.
