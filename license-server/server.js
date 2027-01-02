#!/usr/bin/env node
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PostgresLicenseStore } = require('./postgres-store');

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const nowIso = () => new Date().toISOString();
const VALID_STATUSES = ['active', 'pending', 'expiring', 'suspended', 'cancelled'];
const ACTIVATABLE = ['active', 'pending', 'expiring'];

function generateLicenseKey() {
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const group = () => Array.from({ length: 4 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
  return `HRMS-${group()}-${group()}-${group()}-${group()}`;
}
function constantTimeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
function signProof(payload, privateKeyPem) {
  const payloadB64 = b64u(JSON.stringify(payload));
  const sig = crypto.sign('sha256', Buffer.from(payloadB64), { key: privateKeyPem, dsaEncoding: 'der' });
  return payloadB64 + '.' + b64u(sig);
}
function verifyProof(proof, publicKeyPem) {
  try {
    const [payloadB64, sigB64] = String(proof).split('.');
    if (!payloadB64 || !sigB64) return null;
    const valid = crypto.verify('sha256', Buffer.from(payloadB64), { key: publicKeyPem, dsaEncoding: 'der' }, Buffer.from(sigB64, 'base64url'));
    return valid ? JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) : null;
  } catch { return null; }
}
function licenseGate(license) {
  if (!license) return { ok: false, error: 'not_found', message: 'الترخيص غير موجود' };
  if (license.status === 'suspended') return { ok: false, error: 'suspended', message: 'الترخيص موقوف — تواصل مع الدعم' };
  if (license.status === 'cancelled') return { ok: false, error: 'cancelled', message: 'الترخيص ملغى' };
  if (!ACTIVATABLE.includes(license.status)) return { ok: false, error: 'inactive', message: 'الترخيص غير نشط' };
  if (license.expiresAt && new Date(license.expiresAt).getTime() < Date.now()) {
    return { ok: false, error: 'expired', message: 'انتهت صلاحية الترخيص — جدد الاشتراك' };
  }
  return null;
}
function createServer(options = {}) {
  const dataDir = options.dataDir || process.env.DATA_DIR || path.join(__dirname, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const keyFile = options.signingKeyFile || process.env.SIGNING_KEY_FILE || path.join(dataDir, 'private.pem');
  const graceDays = Number(options.graceDays ?? process.env.GRACE_DAYS ?? 7);
  const envPrivateKey = process.env.SIGNING_PRIVATE_KEY ? process.env.SIGNING_PRIVATE_KEY.replace(/\\n/g, '\n') : null;
  const privateKeyPem = options.privateKeyPem || envPrivateKey || (fs.existsSync(keyFile) ? fs.readFileSync(keyFile, 'utf8') : null);
  if (!privateKeyPem) throw new Error(`المفتاح الخاص غير موجود: ${keyFile}`);
  const publicKeyPem = options.publicKeyPem || crypto.createPublicKey(privateKeyPem).export({ type: 'spki', format: 'pem' });

  let adminKey = options.adminApiKey || process.env.ADMIN_API_KEY || '';
  if (!adminKey) {
    if (process.env.NODE_ENV === 'production') throw new Error('ADMIN_API_KEY is required in production');
    const adminFile = path.join(dataDir, 'admin_key.txt');
    if (fs.existsSync(adminFile)) adminKey = fs.readFileSync(adminFile, 'utf8').trim();
    else {
      adminKey = crypto.randomBytes(32).toString('hex');
      fs.writeFileSync(adminFile, adminKey + '\n', { mode: 0o600 });
      console.warn('[license-server] Generated development admin key; configure ADMIN_API_KEY in production.');
    }
  }

  const store = options.store || new PostgresLicenseStore(options.database || {});
  const ready = store.health();
  const allowedOrigins = String(process.env.CORS_ORIGINS || '').split(',').map((v) => v.trim()).filter(Boolean);
  const buckets = new Map();
  const rateLimit = (ip, name, max, windowMs) => {
    const key = ip + ':' + name;
    const now = Date.now();
    const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);
    recent.push(now);
    buckets.set(key, recent);
    return recent.length <= max;
  };
  const send = (res, status, body, req) => {
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
    const origin = req && req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers.Vary = 'Origin';
    }
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PATCH, OPTIONS';
    res.writeHead(status, headers);
    res.end(JSON.stringify(body));
  };
  const readBody = (req) => new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 65536) {
        const error = new Error('body_too_large');
        reject(error);
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new Error('invalid_json')); }
    });
    req.on('error', reject);
  });
  const event = (licenseKey, pcId, action, detail, ip) =>
    store.insertEvent(null, licenseKey || '-', pcId || '-', action, detail || '', ip || null);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
    const route = url.pathname;
    const ip = req.socket.remoteAddress || null;
    try {
      if (req.method === 'OPTIONS') return send(res, 204, {}, req);
      await ready;

      if (route === '/api/v1/health' && req.method === 'GET') {
        return send(res, 200, { ok: true, service: 'hrms-license-server', version: '2.0.0', time: nowIso(), graceDays, publicKey: publicKeyPem.trim(), database: 'connected' }, req);
      }

      if (route === '/api/v1/activate' && req.method === 'POST') {
        if (!rateLimit(ip, 'activate', 30, 60000)) return send(res, 429, { ok: false, error: 'rate_limited', message: 'عدد كبير من الطلبات — حاول لاحقاً' }, req);
        const { licenseKey, pcId, appVersion } = await readBody(req);
        if (!licenseKey || !/^[A-Za-z0-9-]{8,64}$/.test(String(licenseKey))) return send(res, 400, { ok: false, error: 'invalid_key', message: 'مفتاح الترخيص غير صالح' }, req);
        if (!pcId || !/^[A-Za-z0-9-]{8,64}$/.test(String(pcId))) return send(res, 400, { ok: false, error: 'invalid_pc', message: 'معرّف الجهاز غير صالح' }, req);
        const result = await store.activate(String(licenseKey), String(pcId), String(appVersion || ''), ip);
        if (result.error) {
          const gate = result.error === 'seats_full'
            ? { ok: false, error: 'seats_full', message: 'كل الأماكن مستخدمة لهذا الترخيص — ألغِ تفعيل جهاز آخر أولاً' }
            : result.error === 'not_found' ? licenseGate(null)
              : licenseGate(result.license);
          return send(res, 403, gate, req);
        }
        const lic = result.license;
        const issuedAt = Date.now();
        const proof = signProof({ k: licenseKey, p: pcId, s: lic.status, pl: lic.plan, e: lic.expiresAt || null, u: new Date(issuedAt).toISOString(), g: new Date(issuedAt + graceDays * 86400000).toISOString(), seats: lic.seats }, privateKeyPem);
        return send(res, 200, {
          ok: true, proof,
          license: { licenseKey, plan: lic.plan, status: lic.status, seats: lic.seats, expiresAt: lic.expiresAt || null, email: lic.email },
          graceDays, message: 'تم تفعيل الترخيص على هذا الجهاز'
        }, req);
      }

      if (route === '/api/v1/verify' && req.method === 'POST') {
        if (!rateLimit(ip, 'verify', 120, 60000)) return send(res, 429, { ok: false, error: 'rate_limited', message: 'عدد كبير من الطلبات' }, req);
        const { licenseKey, pcId } = await readBody(req);
        if (!licenseKey || !pcId) return send(res, 400, { ok: false, error: 'invalid_request', message: 'بيانات ناقصة' }, req);
        const lic = await store.getLicense(String(licenseKey));
        const gate = licenseGate(lic);
        if (gate) {
          await event(licenseKey, pcId, 'verify_denied', gate.error, ip);
          return send(res, 403, gate, req);
        }
        const result = await store.verify(String(licenseKey), String(pcId), ip);
        if (result.error) {
          const failure = result.error === 'not_activated'
            ? { ok: false, error: 'not_activated', message: 'الجهاز غير مفعَّل — أعد التفعيل' }
            : licenseGate(result.license || null);
          return send(res, 403, failure, req);
        }
        const current = result.license;
        const issuedAt = Date.now();
        const proof = signProof({ k: licenseKey, p: pcId, s: current.status, pl: current.plan, e: current.expiresAt || null, u: new Date(issuedAt).toISOString(), g: new Date(issuedAt + graceDays * 86400000).toISOString(), seats: current.seats }, privateKeyPem);
        return send(res, 200, { ok: true, proof, license: { licenseKey, plan: current.plan, status: current.status, seats: current.seats, expiresAt: current.expiresAt || null }, graceDays }, req);
      }

      if (route === '/api/v1/deactivate' && req.method === 'POST') {
        if (!rateLimit(ip, 'deactivate', 30, 60000)) return send(res, 429, { ok: false, error: 'rate_limited', message: 'عدد كبير من الطلبات' }, req);
        const { licenseKey, pcId } = await readBody(req);
        if (!licenseKey || !pcId) return send(res, 400, { ok: false, error: 'invalid_request', message: 'بيانات ناقصة' }, req);
        await store.deactivate(String(licenseKey), String(pcId), ip);
        return send(res, 200, { ok: true, message: 'تم إلغاء تفعيل الجهاز' }, req);
      }

      if (route.startsWith('/api/v1/admin/')) {
        const auth = req.headers.authorization || '';
        const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
        if (!token || !constantTimeEqual(token, adminKey)) return send(res, 401, { ok: false, error: 'unauthorized', message: 'مفتاح الإدارة غير صالح' }, req);

        if (route === '/api/v1/admin/licenses' && req.method === 'GET') {
          return send(res, 200, { ok: true, licenses: await store.listLicenses() }, req);
        }
        if (route === '/api/v1/admin/licenses' && req.method === 'POST') {
          const body = await readBody(req);
          const licenseKey = (body.licenseKey && String(body.licenseKey).trim()) || generateLicenseKey();
          if (!/^[A-Za-z0-9-]{8,64}$/.test(licenseKey)) return send(res, 400, { ok: false, error: 'invalid_key', message: 'مفتاح الترخيص غير صالح' }, req);
          const days = Number(body.days ?? 365);
          const seats = Number(body.seats ?? 1);
          if (!Number.isFinite(days) || !Number.isFinite(seats) || seats < 1 || !Number.isInteger(seats)) return send(res, 400, { ok: false, error: 'invalid_request', message: 'مدة أو عدد أجهزة غير صالح' }, req);
          const status = VALID_STATUSES.includes(body.status) ? body.status : 'active';
          const expiresAt = days > 0 ? new Date(Date.now() + days * 86400000).toISOString() : null;
          try {
            const license = await store.createLicense({ licenseKey, plan: String(body.plan || 'professional'), status, seats, email: String(body.email || ''), notes: String(body.notes || ''), expiresAt });
            await event(licenseKey, '-', 'create', `${body.plan || 'professional'}/${days}d/${seats}seats`, ip);
            return send(res, 201, { ok: true, license }, req);
          } catch (error) {
            if (error.code === '23505') return send(res, 409, { ok: false, error: 'exists', message: 'المفتاح موجود بالفعل' }, req);
            throw error;
          }
        }
        const match = route.match(/^\/api\/v1\/admin\/licenses\/([A-Za-z0-9-]+)$/);
        if (match && req.method === 'PATCH') {
          const licenseKey = match[1];
          const body = await readBody(req);
          const existing = await store.getLicense(licenseKey);
          if (!existing) return send(res, 404, { ok: false, error: 'not_found', message: 'الترخيص غير موجود' }, req);
          const patch = {};
          const changes = [];
          if (body.status !== undefined) {
            if (!VALID_STATUSES.includes(body.status)) return send(res, 400, { ok: false, error: 'invalid_status', message: 'حالة غير صالحة' }, req);
            patch.status = body.status; changes.push(`status=${body.status}`);
          }
          if (body.extendDays !== undefined) {
            const add = Number(body.extendDays);
            if (!Number.isFinite(add)) return send(res, 400, { ok: false, error: 'invalid_days', message: 'مدة التمديد غير صالحة' }, req);
            const base = existing.expiresAt && new Date(existing.expiresAt) > new Date() ? new Date(existing.expiresAt) : new Date();
            patch.expiresAt = new Date(base.getTime() + add * 86400000).toISOString();
            changes.push(`extend+${add}d`);
          }
          if (body.seats !== undefined) {
            const seats = Number(body.seats);
            if (!Number.isInteger(seats) || seats < 1) return send(res, 400, { ok: false, error: 'invalid_seats', message: 'عدد الأجهزة غير صالح' }, req);
            patch.seats = seats; changes.push(`seats=${seats}`);
          }
          if (body.email !== undefined) { patch.email = String(body.email); changes.push('email'); }
          if (body.resetDevices !== undefined && typeof body.resetDevices !== 'boolean') return send(res, 400, { ok: false, error: 'invalid_reset', message: 'قيمة resetDevices غير صالحة' }, req);
          if (body.resetDevices) changes.push('devices-reset');
          const updated = await store.patchLicense(licenseKey, patch, Boolean(body.resetDevices), changes.join(','), ip);
          if (!updated) return send(res, 404, { ok: false, error: 'not_found', message: 'الترخيص غير موجود' }, req);
          return send(res, 200, { ok: true, license: updated }, req);
        }
        if (route === '/api/v1/admin/log' && req.method === 'GET') {
          const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit') || 100)));
          return send(res, 200, { ok: true, log: await store.listEvents(limit) }, req);
        }
      }

      return send(res, 404, { ok: false, error: 'not_found', message: 'المسار غير موجود' }, req);
    } catch (error) {
      if (error.message === 'body_too_large') return send(res, 413, { ok: false, error: 'too_large', message: 'الطلب كبير جداً' }, req);
      if (error.message === 'invalid_json') return send(res, 400, { ok: false, error: 'invalid_json', message: 'JSON غير صالح' }, req);
      if (error.code === '23505') return send(res, 409, { ok: false, error: 'exists', message: 'السجل موجود بالفعل' }, req);
      console.error('[license-server]', error);
      return send(res, 500, { ok: false, error: 'server_error', message: 'خطأ داخلي في الخادم' }, req);
    }
  });

  return { server, publicKeyPem, adminKey, dataDir, graceDays, ready, store, close: () => store.close?.() };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4000);
  let app;
  try { app = createServer(); }
  catch (error) { console.error('[license-server]', error.message); process.exit(1); }
  app.ready.then(() => {
    app.server.listen(port, '0.0.0.0', () => {
      console.log(`HRMS License Server listening on :${port}; PostgreSQL connected`);
    });
  }).catch((error) => {
    console.error('[license-server] PostgreSQL connection failed:', error.message);
    process.exit(1);
  });
  const shutdown = () => app.close().finally(() => process.exit(0));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

module.exports = { createServer, signProof, verifyProof, generateLicenseKey, VALID_STATUSES, licenseGate };
