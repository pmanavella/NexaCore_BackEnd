process.env.SUPABASE_URL = 'http://localhost:54321';
process.env.SUPABASE_SERVICE_KEY = 'test';
const assert = require('node:assert/strict');
const test = require('node:test');
const express = require('express');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const supabase = require('../config/supabase');
const organizacion = require('../organization/services/organizacionService');
const tableros = require('../operations/services/tablerosService');
const router = require('../mcp/tareas');

test('MCP de tareas autentica cada llamada y expone solo herramientas de lectura', async (t) => {
  t.mock.method(supabase.auth, 'getUser', async () => ({ data: { user: { email: 'prueba@example.com' } } }));
  t.mock.method(supabase, 'from', () => ({
    select() { return this; },
    eq() { return this; },
    single: async () => ({ data: { id: 'usuario-prueba', nombre: 'Prueba' } }),
  }));
  t.mock.method(organizacion, 'obtenerPermisosUsuario', async () => [
    { modulos: { nombre: 'operations' }, permiso: 'lector' },
  ]);
  t.mock.method(tableros, 'listarTableros', async (user) => {
    assert.equal(user.id, 'usuario-prueba');
    return { data: [{ id: 'tablero', nombre: 'Pruebas', miembros: ['dato privado'] }] };
  });

  const app = express();
  app.use(express.json());
  app.use('/mcp', router);
  const listener = await new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });
  const url = new URL('http://127.0.0.1:' + listener.address().port + '/mcp');
  const client = new Client({ name: 'test', version: '1.0.0' });
  try {
    const sinToken = await fetch(url, { method: 'POST' });
    assert.equal(sinToken.status, 401);
    await client.connect(new StreamableHTTPClientTransport(url, {
      requestInit: { headers: { Authorization: 'Bearer token-prueba' } },
    }));

    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(tool => tool.name).sort(), [
      'buscar_tareas', 'listar_etapas', 'listar_tableros',
    ]);
    assert.ok(tools.every(tool => tool.annotations.readOnlyHint));

    const resultado = await client.callTool({ name: 'listar_tableros', arguments: {} });
    assert.deepEqual(resultado.structuredContent, {
      tableros: [{ id: 'tablero', nombre: 'Pruebas' }],
    });

    organizacion.obtenerPermisosUsuario.mock.mockImplementation(async () => []);
    await assert.rejects(client.listTools(), /permisos insuficientes|No tiene permisos suficientes/);
  } finally {
    await client.close();
    await new Promise(resolve => listener.close(resolve));
  }
});
