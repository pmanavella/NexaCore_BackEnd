# MCP de NexaCore — primera etapa: tareas

El objetivo es crear y mover tareas del módulo Operativo desde ChatGPT y Codex con la cuenta de NexaCore de cada persona. Esta guía describe el diseño inicial y los pasos para implementarlo en un entorno de desarrollo.

## Probar el prototipo

Para una prueba controlada, iniciá el backend con `MCP_TAREAS_ENABLED=true`. El servidor queda en `/mcp` y admite un cliente nativo Streamable HTTP con un token de acceso de Supabase de un usuario con permiso de lectura en Operativo. Configurá el token fuera del repositorio. Las consultas requieren permiso de lector y las escrituras requieren editor. La conexión por OAuth queda pendiente. Para reintentar un alta, reutilizá el UUID de idempotencia; si cambiaron los campos originales, la herramienta devuelve un conflicto.

Ejecutá `node --test test/mcpTareas.test.js` para probar el intercambio MCP y los permisos con datos de prueba.


## Alcance inicial

| Herramienta | Entrada principal | Resultado |
| --- | --- | --- |
| `listar_tableros` | Filtro opcional por nombre | ID y nombre de los tableros accesibles |
| `listar_etapas` | Tablero de destino | IDs, nombres y tipos base de las etapas disponibles |
| `buscar_tareas` | ID de tablero, texto y filtros opcionales | Coincidencias paginadas con ID, título y etapa |
| `crear_tarea` | ID de tablero, título, descripción opcional y clave de idempotencia | ID, título, tablero y etapa inicial |
| `cambiar_etapa_tarea` | ID de tarea, ID de etapa de destino e ID de etapa anterior esperada | ID de tarea y etapas anterior y actual |

Si hay varias coincidencias, el cliente pide elegir una antes de escribir. Si la etapa solicitada ya está aplicada, devuelve el estado actual. La opción «En espera» se ofrece cuando exista una etapa configurada con ese significado. Si falta, el equipo decide cómo configurarla y cómo debe contar en las métricas. «Terminada» se resuelve a una etapa de tipo `completada`, distinguiéndola de una revisión cerrada.

## Implementación en el backend

1. Montar un endpoint `/mcp` con Streamable HTTP en [Express](../index.js). Registrar las cinco herramientas con esquemas de entrada cerrados, límites de longitud y resultados estructurados. Añadir búsqueda y paginación en la consulta autorizada para que el filtro y el límite se apliquen en el servidor.
2. Resolver un usuario activo a partir del token validado y pasarlo a los servicios de Operativo. Revisar OAuth 2.1 con PKCE, descubrimiento y compatibilidad de registro de clientes en pruebas. Comprobar audiencia, expiración y permisos concedidos a la integración en cada llamada. Mantener las comprobaciones de acceso al tablero y los permisos efectivos de cada acción. Usar como referencia la [autenticación existente](../middleware/authMiddleware.js).
3. Reutilizar los [servicios de tareas](../operations/services/operationsService.js), [tableros](../operations/services/tablerosService.js) y [etapas](../operations/services/etapasService.js). El traslado envía `etapa_id`; el servicio deriva `estado` y fechas, y registra el historial con el usuario real. Limitar la herramienta de traslado a ese cambio y mantener el flujo de propuestas separado.
4. Hacer atómica la comprobación de etapa anterior y el cambio para evitar pisar una edición concurrente del Kanban. Aplicar idempotencia persistente por usuario, tablero y clave en el alta, con detección de una misma clave usada para datos distintos. Verificar el historial junto con las escrituras; hoy el servicio lo registra por separado y tolera fallos de ese registro.
5. Publicar en un entorno de prueba. En ChatGPT, añadir el servidor MCP personalizado al espacio de pruebas. En Codex, añadir la misma URL como servidor Streamable HTTP y autorizar con la cuenta de NexaCore. La disponibilidad de conexiones personalizadas y de escritura depende de la configuración del espacio. El Kanban puede consumir las tareas por sus rutas actuales.

Referencias de conexión: [ChatGPT](https://learn.chatgpt.com/training/data-agent/connect-your-data), [Codex](https://learn.chatgpt.com/docs/extend/mcp?surface=cli) y [Supabase OAuth 2.1](https://supabase.com/docs/guides/auth/oauth-server).

## Criterios de aceptación

- [ ] Crear una tarea desde ChatGPT y desde Codex y comprobar que aparece en el tablero correcto.
- [ ] Moverla a En curso y Completada, y también a En espera si está configurada. Comprobar etapa, fechas e historial con el autor correcto en el Kanban.
- [ ] Probar con un usuario sin acceso al tablero, un token vencido y una cuenta desactivada. Verificar que no se filtran datos ni se aplican escrituras.
- [ ] Probar títulos duplicados, reintentos de alta y un traslado concurrente desde el Kanban.
- [ ] Comprobar permisos con una cuenta de lectura y una de edición según la política efectiva de Operativo.

## Lista para etapas futuras

- [ ] Operativo: asignar responsables, comentar y agregar enlaces directos a tareas.
- [ ] CRM: consultar contactos y habilitar altas y actualizaciones acotadas.
- [ ] Protocolos: consultar ejecuciones, registrar resultados y vincular tareas.
- [ ] Indicadores, Dashboard y Organización: incorporar consultas con alcance por usuario.
- [ ] Reportes: listar y generar reportes autorizados.
- [ ] Finanzas: incorporar consultas y definir la confirmación antes de habilitar escrituras.
- [ ] Alertas y notificaciones: consultar las propias y marcarlas como leídas.
