'use strict';

// Vercel Serverless Function adapter. Keep one warm instance and its PG pool
// per function runtime; the database remains the external Supabase PostgreSQL.
const { createServer } = require('../server');

let appPromise;
function getApp() {
  if (!appPromise) {
    appPromise = Promise.resolve().then(() => createServer({ dataDir: '/tmp/hrms-license-server' }));
    appPromise.catch(() => { appPromise = null; });
  }
  return appPromise;
}

module.exports = async function handler(req, res) {
  try {
    const app = await getApp();
    await app.ready;
    app.server.emit('request', req, res);
  } catch (error) {
    console.error('[license-server] serverless initialization failed:', error.message);
    if (!res.headersSent) {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
    }
    if (!res.writableEnded) res.end(JSON.stringify({ ok: false, error: 'service_unavailable', message: 'خدمة الترخيص غير متاحة حالياً' }));
  }
};
