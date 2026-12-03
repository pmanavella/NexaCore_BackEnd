require('./config/loadEnv');
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const comprobantesService = require('./finance/services/comprobantesService');
const errorHandler = require('./middleware/errorHandler');
const { crearHealthCheck } = require('./utils/healthCheck');

// Finance module
const movimientosRoutes = require('./finance/routes/movimientos');
const comprobantesRoutes = require('./finance/routes/comprobantes');
const excelRoutes = require('./finance/routes/excel');
const deudasRoutes = require('./finance/routes/deudas');

// Operations module
const tareasRoutes = require('./operations/routes/tareas');
const etapasRoutes = require('./operations/routes/etapas');
const tablerosRoutes = require('./operations/routes/tableros');

// CRM module
const contactosRoutes = require('./crm/routes/contactos');

// Finance — Salarios
const salariosRoutes = require('./finance/routes/salarios');

// Finance — Suscripciones
const suscripcionesRoutes = require('./finance/routes/suscripciones');

// Finance — Migración de datos históricos
const migracionRoutes = require('./finance/routes/migracion');

// RBAC
const rbacRoutes = require('./rbac/routes/rbac');

// Organization
const organizacionRoutes = require('./organization/routes/organizacion');
const organizacionService = require('./organization/services/organizacionService');

// Protocolos
const protocolosRoutes = require('./protocolos/routes/protocolosRoutes');

// Dashboard
const dashboardRoutes = require('./dashboard/routes/dashboard');
const dashboardOperacionesRoutes = require('./dashboard/routes/dashboardOperacionesRoutes');
const dashboardViewsRoutes = require('./dashboard/routes/dashboardViewsRoutes');

// Indicadores (KPI)
const indicadoresRoutes = require('./indicators/routes/indicadores');

// Nexi (asistente, solo lectura)
const nexiRoutes = require('./nexi/routes/nexi');

// Alertas (calculadas en el momento, sin persistencia)
const alertasRoutes = require('./alertas/routes/alertas');

// Notificaciones persistentes por usuario (menciones; complementan a Alertas)
const notificacionesRoutes = require('./notificaciones/routes/notificaciones');

const app = express();
const PORT = process.env.PORT || 3001;

// ── CORS ────────────────────────────────────────────────────
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
  : ['http://localhost:5173', 'http://localhost:3000'];

app.use(cors({
  origin: (origin, callback) => {
    // Permitir requests sin origin (ej: Postman, curl en desarrollo)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error(`CORS: Origen no permitido — ${origin}`));
  },
  credentials: true,
}));

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// ── Finance ──────────────────────────────────────────
app.use('/api/finance/movimientos', movimientosRoutes);
app.use('/api/finance/comprobantes', comprobantesRoutes);
app.use('/api/finance/excel', excelRoutes);
app.use('/api/finance/deudas', deudasRoutes);

// ── Operations ───────────────────────────────────────
app.use('/api/operations/tareas', tareasRoutes);
app.use('/api/operations/etapas', etapasRoutes);
app.use('/api/operations/tableros', tablerosRoutes);

if (process.env.MCP_TAREAS_ENABLED === 'true' && process.env.NODE_ENV === 'development') {
  app.use('/mcp', require('./mcp/tareas'));
}

// ── CRM ──────────────────────────────────────────────
app.use('/api/crm/contactos', contactosRoutes);

// ── Salarios ──────────────────────────────────────────
app.use('/api/finance/salarios', salariosRoutes);

// ── Suscripciones ─────────────────────────────────────
app.use('/api/finance/suscripciones', suscripcionesRoutes);

// ── Migración de datos históricos ─────────────────────
app.use('/api/finance/migracion', migracionRoutes);

// ── RBAC ──────────────────────────────────────────────
app.use('/api/rbac', rbacRoutes);

// ── Organization ───────────────────────────────────────
app.use('/api/organizacion', organizacionRoutes);

// ── Protocolos ─────────────────────────────────────────
app.use('/api/protocolos', protocolosRoutes);

// ── Dashboard ──────────────────────────────────────────
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/dashboard', dashboardOperacionesRoutes);
app.use('/api/dashboard', dashboardViewsRoutes);

// ── Indicadores ────────────────────────────────────────
app.use('/api/indicadores', indicadoresRoutes);

// ── Nexi ───────────────────────────────────────────────
app.use('/api/nexi', nexiRoutes);

// ── Alertas ────────────────────────────────────────────
app.use('/api/alertas', alertasRoutes);

// ── Notificaciones ─────────────────────────────────────
app.use('/api/notificaciones', notificacionesRoutes);

// Health check (público, sin auth): consulta Supabase e informa la versión desplegada.
app.get('/api/health', crearHealthCheck({ supabase: require('./config/supabase') }));

app.use(errorHandler);

// Cron: inactivar usuarios externos vencidos — todos los días a las 00:05
cron.schedule('5 0 * * *', async () => {
  try {
    const result = await organizacionService.inactivarExpirados();
    if (result.desactivados > 0) {
      console.log(`[NexaCore Cron] Externos vencidos: ${result.desactivados} usuarios desactivados.`);
    }
  } catch (err) {
    console.error('[NexaCore Cron] Error al inactivar externos vencidos:', err.message);
  }
});

// Cron: limpieza de comprobantes vencidos — todos los días a las 02:00
cron.schedule('0 2 * * *', async () => {
  try {
    const result = await comprobantesService.limpiarVencidos();
    console.log(`[NexaCore Cron] Limpieza comprobantes: ${result.eliminados} archivos eliminados.`);
  } catch (err) {
    console.error('[NexaCore Cron] Error en limpieza de comprobantes:', err.message);
  }
});

app.listen(PORT, () => {
  console.log(`✅ NexaCore Backend corriendo en http://localhost:${PORT}`);
});


// require('dotenv').config();
// const express = require('express');
// const cors = require('cors');
// const cron = require('node-cron');
// const comprobantesService = require('./finance/services/comprobantesService');
// const errorHandler = require('./middleware/errorHandler');

// // Finance module
// const movimientosRoutes = require('./finance/routes/movimientos');
// const comprobantesRoutes = require('./finance/routes/comprobantes');
// const excelRoutes = require('./finance/routes/excel');
// const deudasRoutes = require('./finance/routes/deudas');

// // Operations module
// const tareasRoutes = require('./operations/routes/tareas');

// // CRM module
// const contactosRoutes = require('./crm/routes/contactos');

// // Finance — Salarios
// const salariosRoutes = require('./finance/routes/salarios');

// // Finance — Suscripciones
// const suscripcionesRoutes = require('./finance/routes/suscripciones');

// // RBAC
// const rbacRoutes = require('./rbac/routes/rbac');

// const app = express();
// const PORT = process.env.PORT || 3001;

// // ── CORS ────────────────────────────────────────────────────
// const allowedOrigins = process.env.ALLOWED_ORIGINS
//   ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
//   : ['http://localhost:5173', 'http://localhost:3000'];

// app.use(cors({
//   origin: (origin, callback) => {
//     // Permitir requests sin origin (ej: Postman, curl en desarrollo)
//     if (!origin) return callback(null, true);
//     if (allowedOrigins.includes(origin)) return callback(null, true);
//     callback(new Error(`CORS: Origen no permitido — ${origin}`));
//   },
//   credentials: true,
// }));

// app.use(express.json({ limit: '5mb' }));
// app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// // ── Finance ──────────────────────────────────────────
// app.use('/api/finance/movimientos', movimientosRoutes);
// app.use('/api/finance/comprobantes', comprobantesRoutes);
// app.use('/api/finance/excel', excelRoutes);
// app.use('/api/finance/deudas', deudasRoutes);

// // ── Operations ───────────────────────────────────────
// app.use('/api/operations/tareas', tareasRoutes);

// // ── CRM ──────────────────────────────────────────────
// app.use('/api/crm/contactos', contactosRoutes);

// // ── Salarios ──────────────────────────────────────────
// app.use('/api/finance/salarios', salariosRoutes);

// // ── Suscripciones ─────────────────────────────────────
// app.use('/api/finance/suscripciones', suscripcionesRoutes);

// // ── RBAC ──────────────────────────────────────────────
// app.use('/api/rbac', rbacRoutes);

// // Health check (público — sin auth)
// app.get('/api/health', (req, res) => {
//   res.json({ status: 'ok', app: 'NexaCore', timestamp: new Date().toISOString() });
// });

// app.use(errorHandler);

// // Cron: limpieza de comprobantes vencidos — todos los días a las 02:00
// cron.schedule('0 2 * * *', async () => {
//   try {
//     const result = await comprobantesService.limpiarVencidos();
//     console.log(`[NexaCore Cron] Limpieza comprobantes: ${result.eliminados} archivos eliminados.`);
//   } catch (err) {
//     console.error('[NexaCore Cron] Error en limpieza de comprobantes:', err.message);
//   }
// });

// app.listen(PORT, () => {
//   console.log(`✅ NexaCore Backend corriendo en http://localhost:${PORT}`);
// });
