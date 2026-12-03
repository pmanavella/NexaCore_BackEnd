const express = require('express');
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

function crearServidor(user) {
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

  return server;
}

// La primera versión se usa con un cliente nativo y un token de prueba.
router.use((req, res, next) => {
  if (req.headers.origin) return res.status(403).json({ error: 'Origen no admitido.' });
  next();
});
router.use(authenticate, requireModulePermission('operations', 'lector', 'Operativo'));

router.post('/', async (req, res, next) => {
  const server = crearServidor(req.user);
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
