const express = require('express');
const { createHash } = require('node:crypto');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { z } = require('zod');
const { authenticate } = require('../middleware/authMiddleware');
const { requireModulePermission } = require('../middleware/rbacMiddleware');
const tableros = require('../operations/services/tablerosService');
const etapas = require('../operations/services/etapasService');
const tareas = require('../operations/services/operationsService');

const router = express.Router();
const lectura = { readOnlyHint: true, openWorldHint: false };

function resultado(datos) {
  return {
    content: [{ type: 'text', text: JSON.stringify(datos) }],
    structuredContent: datos,
  };
}

const escritura = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const exigirEditor = requireModulePermission('operations', 'editor', 'Operativo');

function conPermisoDeEscritura(req, accion) {
  return async (args) => {
    try {
      await new Promise((resolve, reject) => {
        const res = { status: status => ({
          json: ({ error }) => reject(Object.assign(new Error(error), { status })),
        }) };
        exigirEditor(req, res, error => error ? reject(error) : resolve());
      });
      const { id, titulo, tablero_id, etapa_id, operativo_etapas } = await accion(args);
      return resultado({ id, titulo, tablero_id, etapa_id, etapa: operativo_etapas });
    } catch (error) {
      const mensaje = error.status >= 400 && error.status < 500
        ? error.message : 'No se pudo guardar la tarea. Consultá el tablero antes de reintentar.';
      return { isError: true, content: [{ type: 'text', text: mensaje }] };
    }
  };
}

function crearServidor(req) {
  const user = req.user;
  const server = new McpServer({ name: 'nexacore-tareas', version: '0.1.0' });

  server.registerTool('listar_tableros', {
    description: 'Lista los tableros de Operativo accesibles para tu cuenta.',
    inputSchema: z.strictObject({}),
    annotations: lectura,
  }, async () => {
    const { data } = await tableros.listarTableros(user);
    return resultado({ tableros: data.map(({ id, nombre }) => ({ id, nombre })) });
  });

  server.registerTool('listar_etapas', {
    description: 'Lista las etapas de Operativo disponibles para un tablero accesible.',
    inputSchema: z.strictObject({ tablero_id: z.uuid() }),
    annotations: lectura,
  }, async ({ tablero_id }) => {
    await tableros.asegurarAcceso(tablero_id, user);
    const { data } = await etapas.listarEtapas();
    return resultado({ etapas: data.map(({ id, nombre, tipo_base }) => ({ id, nombre, tipo_base })) });
  });

  server.registerTool('buscar_tareas', {
    description: 'Busca tareas dentro de un tablero, por título o etapa. Usa siguiente_offset para continuar.',
    inputSchema: z.strictObject({
      tablero_id: z.uuid(),
      etapa_id: z.uuid().optional(),
      texto: z.string().trim().min(1).max(100).optional(),
      limite: z.number().int().min(1).max(50).default(20),
      offset: z.number().int().min(0).max(10000).default(0),
    }),
    annotations: lectura,
  }, async (filtros) => resultado(await tareas.buscarTareas(filtros, user)));

  server.registerTool('crear_tarea', {
    description: 'Crea una tarea en la etapa inicial. Reutilizá la clave si reintentás la misma alta.',
    inputSchema: z.strictObject({
      tablero_id: z.uuid(),
      titulo: z.string().trim().min(1).max(200),
      descripcion: z.string().trim().max(4000).optional(),
      fecha_limite: z.iso.date().optional(),
      clave_idempotencia: z.uuid(),
    }),
    annotations: escritura,
  }, conPermisoDeEscritura(req, async ({ clave_idempotencia, ...datos }) => {
    const hex = createHash('sha256')
      .update(JSON.stringify([user.id, datos.tablero_id, clave_idempotencia])).digest('hex');
    const id = [hex.slice(0, 8), hex.slice(8, 12), '8' + hex.slice(13, 16),
      'a' + hex.slice(17, 20), hex.slice(20, 32)].join('-');
    try {
      return await tareas.crearTarea(datos, user, { id });
    } catch (error) {
      if (error.code !== '23505') throw error;
      return tareas.recuperarAltaMcp(id, datos, user);
    }
  }));

  server.registerTool('cambiar_etapa_tarea', {
    description: 'Mueve una tarea a otra etapa, verificando la etapa actual que consultaste.',
    inputSchema: z.strictObject({
      tarea_id: z.uuid(),
      etapa_id: z.uuid(),
      etapa_anterior_id: z.uuid().nullable(),
    }),
    annotations: escritura,
  }, conPermisoDeEscritura(req, ({ tarea_id, etapa_id, etapa_anterior_id }) =>
    tareas.actualizarTarea(tarea_id, { etapa_id }, user, { anterior: etapa_anterior_id })));

  return server;
}

// La primera versión se usa con un cliente nativo y un token de prueba.
router.use((req, res, next) => {
  if (req.headers.origin) return res.status(403).json({ error: 'Origen no admitido.' });
  next();
});
router.use(authenticate, requireModulePermission('operations', 'lector', 'Operativo'));

router.post('/', async (req, res, next) => {
  const server = crearServidor(req);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.once('close', () => server.close().catch(next));
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    next(error);
  }
});

router.all('/', (_req, res) => res.set('Allow', 'POST').sendStatus(405));

module.exports = router;
