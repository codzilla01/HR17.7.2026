#!/usr/bin/env node
/**
 * 🛡️ خادم التحقق من تراخيص HRMS Pro عن بُعد
 * ---------------------------------------------------------------
 * التفعيل مرتبط بالجهاز (pcId) + توثيق مُوقَّع ECDSA P-256 غير قابل للتزوير.
 * بدون أي إطار عمل خارجي (node:http + sql.js فقط).
 *
 * تشغيل:            node server.js
 * متغيرات البيئة:
 *   PORT               منفذ الخادم (افتراضي 4000)
 *   DATA_DIR           مجلد البيانات (افتراضي ./data)
 *   SIGNING_KEY_FILE   مسار المفتاح الخاص (افتراضي data/private.pem)
 *   ADMIN_API_KEY      مفتاح واجهات الإدارة (يُولَّد تلقائياً ويُحفظ إن لم يوجد)
 *   GRACE_DAYS         فترة السماح دون إنترنت (افتراضي 7 أيام)
 *
 * نقاط النهاية (API v1):
 *   GET  /api/v1/health
 *   POST /api/v1/activate     {licenseKey, pcId, appVersion?}
 *   POST /api/v1/verify       {licenseKey, pcId}
 *   POST /api/v1/deactivate   {licenseKey, pcId}
 *   GET  /api/v1/admin/licenses           (Bearer)
 *   POST /api/v1/admin/licenses           (Bearer) {licenseKey?, plan, days, seats, email, status}
 *   PATCH /api/v1/admin/licenses/:key     (Bearer) {status?, extendDays?, seats?, resetDevices?}
 *   GET  /api/v1/admin/log                (Bearer)
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

// ============================ أدوات ============================
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const nowIso = () => new Date().toISOString();

function generateLicenseKey() {
    // صيغة HRMS-XXXX-XXXX-XXXX-XXXX (أبجدية Crockford Base32 بلا أحرف مشابهة)
    const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    const group = () => Array.from({ length: 4 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
    return `HRMS-${group()}-${group()}-${group()}-${group()}`;
}

const VALID_STATUSES = ['active', 'pending', 'expiring', 'suspended', 'cancelled'];
const ACTIVATABLE = ['active', 'pending', 'expiring'];

function constantTimeEqual(a, b) {
    const ba = Buffer.from(String(a)); const bb = Buffer.from(String(b));
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
}

// ============================ التوقيع ECDSA ============================
function signProof(payload, privateKeyPem) {
    const payloadB64 = b64u(JSON.stringify(payload));
    const sig = crypto.sign('sha256', Buffer.from(payloadB64), { key: privateKeyPem, dsaEncoding: 'der' });
    return payloadB64 + '.' + b64u(sig);
}

function verifyProof(proof, publicKeyPem) {
    try {
        const [payloadB64, sigB64] = String(proof).split('.');
        if (!payloadB64 || !sigB64) return null;
        const ok = crypto.verify('sha256', Buffer.from(payloadB64), { key: publicKeyPem, dsaEncoding: 'der' }, Buffer.from(sigB64, 'base64url'));
        if (!ok) return null;
        return JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    } catch { return null; }
}

// ============================ قاعدة البيانات ============================
async function openDatabase(file) {
    let initSqlJs;
    try { initSqlJs = require('sql.js'); } catch {
        initSqlJs = require(path.join(__dirname, '..', 'node_modules', 'sql.js'));
    }
    const SQL = await initSqlJs();
    const load = fs.existsSync(file) ? fs.readFileSync(file) : null;
    const db = load ? new SQL.Database(load) : new SQL.Database();
    db.run(`
        CREATE TABLE IF NOT EXISTS licenses (
            licenseKey  TEXT PRIMARY KEY,
            plan        TEXT NOT NULL DEFAULT 'professional',
            status      TEXT NOT NULL DEFAULT 'active',
            seats       INTEGER NOT NULL DEFAULT 1,
            email       TEXT DEFAULT '',
            notes       TEXT DEFAULT '',
            expiresAt   TEXT,
            createdAt   TEXT NOT NULL,
            lastActivity TEXT
        );
        CREATE TABLE IF NOT EXISTS devices (
            licenseKey  TEXT NOT NULL,
            pcId        TEXT NOT NULL,
            appVersion  TEXT DEFAULT '',
            activatedAt TEXT NOT NULL,
            lastSeen    TEXT NOT NULL,
            PRIMARY KEY (licenseKey, pcId)
        );
        CREATE TABLE IF NOT EXISTS log (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            licenseKey  TEXT,
            pcId        TEXT,
            action      TEXT NOT NULL,
            detail      TEXT DEFAULT '',
            ip          TEXT DEFAULT '',
            at          TEXT NOT NULL
        );
    `);
    const save = () => fs.writeFileSync(file, Buffer.from(db.export()));
    if (!fs.existsSync(file)) save();
    return { db, save };
}

function q(db, sql, params = []) {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows;
}

// ============================ التحقق من حالة الترخيص ============================
function licenseGate(license) {
    // يعيد {ok, error, message} أو null إذا كان كل شيء سليماً
    if (!license) return { ok: false, error: 'not_found', message: 'الترخيص غير موجود' };
    if (license.status === 'suspended') return { ok: false, error: 'suspended', message: 'الترخيص موقوف — تواصل مع الدعم' };
    if (license.status === 'cancelled') return { ok: false, error: 'cancelled', message: 'الترخيص ملغى' };
    if (!ACTIVATABLE.includes(license.status)) return { ok: false, error: 'inactive', message: 'الترخيص غير نشط' };
    if (license.expiresAt && new Date(license.expiresAt).getTime() < Date.now()) {
        return { ok: false, error: 'expired', message: 'انتهت صلاحية الترخيص — جدد الاشتراك' };
    }
    return null;
}

// ============================ إنشاء الخادم ============================
function createServer(options = {}) {
    const dataDir = options.dataDir || process.env.DATA_DIR || path.join(__dirname, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    const dbFile = options.dbFile || path.join(dataDir, 'licenses.db');
    const keyFile = options.signingKeyFile || process.env.SIGNING_KEY_FILE || path.join(dataDir, 'private.pem');
    const graceDays = Number(options.graceDays ?? process.env.GRACE_DAYS ?? 7);
    const adminApiKey = options.adminApiKey || process.env.ADMIN_API_KEY || '';

    // المفتاح الخاص: من الخيارات (اختبارات) أو من الملف (إنتاج)
    let privateKeyPem = options.privateKeyPem || null;
    if (!privateKeyPem) {
        if (!fs.existsSync(keyFile)) {
            throw new Error(`المفتاح غير موجود: ${keyFile} — شغّل "node genkeys.js" أولاً`);
        }
        privateKeyPem = fs.readFileSync(keyFile, 'utf8');
    }
    const publicKeyPem = options.publicKeyPem || crypto.createPublicKey(privateKeyPem).export({ type: 'spki', format: 'pem' });

    // مفتاح الإدارة: إن لم يُمرَّر، اقرأه أو ولّده واحفظه
    let adminKey = adminApiKey;
    if (!adminKey) {
        const adminFile = path.join(dataDir, 'admin_key.txt');
        if (fs.existsSync(adminFile)) adminKey = fs.readFileSync(adminFile, 'utf8').trim();
        else {
            adminKey = crypto.randomBytes(32).toString('hex');
            fs.writeFileSync(adminFile, adminKey + '\n', { mode: 0o600 });
            console.log(`🔑 [تلقائي] مفتاح الإدارة الجديد (احفظه): ${adminKey}`);
        }
    }

    // حماية معدل الطلبات (بديهي لكل IP)
    const rateBuckets = new Map();
    const rateLimit = (ip, key, max, windowMs) => {
        const k = `${ip}:${key}`;
        const now = Date.now();
        const arr = (rateBuckets.get(k) || []).filter((t) => now - t < windowMs);
        arr.push(now);
        rateBuckets.set(k, arr);
        return arr.length <= max;
    };

    let dbState = null; // {db, save}
    const ready = openDatabase(dbFile).then((s) => { dbState = s; return s; });

    const send = (res, code, obj) => {
        const body = JSON.stringify(obj);
        res.writeHead(code, {
            'Content-Type': 'application/json; charset=utf-8',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
            'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
        });
        res.end(body);
    };

    const readBody = (req) => new Promise((resolve, reject) => {
        let raw = '';
        req.on('data', (c) => {
            raw += c;
            if (raw.length > 65536) { reject(new Error('body_too_large')); req.destroy(); }
        });
        req.on('end', () => {
            if (!raw) return resolve({});
            try { resolve(JSON.parse(raw)); } catch { reject(new Error('invalid_json')); }
        });
        req.on('error', reject);
    });

    const logIt = (state, licenseKey, pcId, action, detail, ip) => {
        state.db.run('INSERT INTO log (licenseKey, pcId, action, detail, ip, at) VALUES (?,?,?,?,?,?)',
            [licenseKey || '-', pcId || '-', action, detail || '', ip || '', nowIso()]);
        state.save();
    };

    const server = http.createServer(async (req, res) => {
        const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
        const route = url.pathname;
        const ip = req.socket.remoteAddress || '?';

        try {
            if (req.method === 'OPTIONS') return send(res, 204, {});

            // ---------- الصحة ----------
            if (route === '/api/v1/health' && req.method === 'GET') {
                return send(res, 200, {
                    ok: true, service: 'hrms-license-server', version: '1.0.0',
                    time: nowIso(), graceDays, publicKey: publicKeyPem.trim()
                });
            }

            // ---------- تفعيل ----------
            if (route === '/api/v1/activate' && req.method === 'POST') {
                if (!rateLimit(ip, 'activate', 30, 60_000)) return send(res, 429, { ok: false, error: 'rate_limited', message: 'عدد كبير من الطلبات — حاول لاحقاً' });
                const body = await readBody(req);
                const { licenseKey, pcId, appVersion } = body;
                if (!licenseKey || !/^[A-Za-z0-9-]{8,64}$/.test(String(licenseKey))) return send(res, 400, { ok: false, error: 'invalid_key', message: 'مفتاح الترخيص غير صالح' });
                if (!pcId || !/^[A-Za-z0-9-]{8,64}$/.test(String(pcId))) return send(res, 400, { ok: false, error: 'invalid_pc', message: 'معرّف الجهاز غير صالح' });

                const state = await ready;
                const rows = q(state.db, 'SELECT * FROM licenses WHERE licenseKey = ?', [licenseKey]);
                const lic = rows[0];
                const gate = licenseGate(lic);
                if (gate) { logIt(state, licenseKey, pcId, 'activate_denied', gate.error, ip); return send(res, 403, gate); }

                const devices = q(state.db, 'SELECT * FROM devices WHERE licenseKey = ?', [licenseKey]);
                const already = devices.find((d) => d.pcId === pcId);
                if (!already && devices.length >= lic.seats) {
                    logIt(state, licenseKey, pcId, 'activate_denied', 'seats_full', ip);
                    return send(res, 403, { ok: false, error: 'seats_full', message: 'كل الأماكن مستخدمة لهذا الترخيص — ألغِ تفعيل جهاز آخر أولاً' });
                }

                const t = nowIso();
                if (already) {
                    state.db.run('UPDATE devices SET lastSeen = ?, appVersion = ? WHERE licenseKey = ? AND pcId = ?', [t, appVersion || '', licenseKey, pcId]);
                } else {
                    state.db.run('INSERT INTO devices (licenseKey, pcId, appVersion, activatedAt, lastSeen) VALUES (?,?,?,?,?)', [licenseKey, pcId, appVersion || '', t, t]);
                }
                // أول تفعيل ينقل pending → active
                state.db.run('UPDATE licenses SET status = ?, lastActivity = ? WHERE licenseKey = ? AND status = ?', ['active', t, licenseKey, 'pending']);
                state.db.run('UPDATE licenses SET lastActivity = ? WHERE licenseKey = ?', [t, licenseKey]);
                logIt(state, licenseKey, pcId, 'activate', already ? 're-activate' : 'new-device', ip);
                state.save();

                const issuedAt = Date.now();
                const proof = signProof({
                    k: licenseKey, p: pcId, s: 'active', pl: lic.plan,
                    e: lic.expiresAt || null, u: new Date(issuedAt).toISOString(),
                    g: new Date(issuedAt + graceDays * 86400_000).toISOString(), seats: lic.seats
                }, privateKeyPem);

                return send(res, 200, {
                    ok: true, proof,
                    license: { licenseKey, plan: lic.plan, status: 'active', seats: lic.seats, expiresAt: lic.expiresAt || null, email: lic.email },
                    graceDays, message: 'تم تفعيل الترخيص على هذا الجهاز'
                });
            }

            // ---------- التحقق الدوري ----------
            if (route === '/api/v1/verify' && req.method === 'POST') {
                if (!rateLimit(ip, 'verify', 120, 60_000)) return send(res, 429, { ok: false, error: 'rate_limited', message: 'عدد كبير من الطلبات' });
                const body = await readBody(req);
                const { licenseKey, pcId } = body;
                if (!licenseKey || !pcId) return send(res, 400, { ok: false, error: 'invalid_request', message: 'بيانات ناقصة' });

                const state = await ready;
                const lic = q(state.db, 'SELECT * FROM licenses WHERE licenseKey = ?', [licenseKey])[0];
                const gate = licenseGate(lic);
                if (gate) { logIt(state, licenseKey, pcId, 'verify_denied', gate.error, ip); return send(res, 403, gate); }

                const device = q(state.db, 'SELECT * FROM devices WHERE licenseKey = ? AND pcId = ?', [licenseKey, pcId])[0];
                if (!device) {
                    logIt(state, licenseKey, pcId, 'verify_denied', 'not_activated', ip);
                    return send(res, 403, { ok: false, error: 'not_activated', message: 'الجهاز غير مفعَّل — أعد التفعيل' });
                }

                const t = nowIso();
                state.db.run('UPDATE devices SET lastSeen = ? WHERE licenseKey = ? AND pcId = ?', [t, licenseKey, pcId]);
                state.db.run('UPDATE licenses SET lastActivity = ? WHERE licenseKey = ?', [t, licenseKey]);
                logIt(state, licenseKey, pcId, 'verify', 'ok', ip);
                state.save();

                const issuedAt = Date.now();
                const proof = signProof({
                    k: licenseKey, p: pcId, s: lic.status, pl: lic.plan,
                    e: lic.expiresAt || null, u: new Date(issuedAt).toISOString(),
                    g: new Date(issuedAt + graceDays * 86400_000).toISOString(), seats: lic.seats
                }, privateKeyPem);

                return send(res, 200, {
                    ok: true, proof,
                    license: { licenseKey, plan: lic.plan, status: lic.status, seats: lic.seats, expiresAt: lic.expiresAt || null },
                    graceDays
                });
            }

            // ---------- إلغاء تفعيل جهاز ----------
            if (route === '/api/v1/deactivate' && req.method === 'POST') {
                if (!rateLimit(ip, 'deactivate', 30, 60_000)) return send(res, 429, { ok: false, error: 'rate_limited', message: 'عدد كبير من الطلبات' });
                const body = await readBody(req);
                const { licenseKey, pcId } = body;
                if (!licenseKey || !pcId) return send(res, 400, { ok: false, error: 'invalid_request', message: 'بيانات ناقصة' });
                const state = await ready;
                state.db.run('DELETE FROM devices WHERE licenseKey = ? AND pcId = ?', [licenseKey, pcId]);
                logIt(state, licenseKey, pcId, 'deactivate', '', ip);
                state.save();
                return send(res, 200, { ok: true, message: 'تم إلغاء تفعيل الجهاز' });
            }

            // ---------- واجهات الإدارة (Bearer) ----------
            if (route.startsWith('/api/v1/admin/')) {
                const auth = req.headers.authorization || '';
                const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
                if (!token || !constantTimeEqual(token, adminKey)) {
                    return send(res, 401, { ok: false, error: 'unauthorized', message: 'مفتاح الإدارة غير صالح' });
                }

                if (route === '/api/v1/admin/licenses' && req.method === 'GET') {
                    const state = await ready;
                    const licenses = q(state.db, 'SELECT * FROM licenses ORDER BY createdAt DESC');
                    const devices = q(state.db, 'SELECT * FROM devices');
                    return send(res, 200, {
                        ok: true,
                        licenses: licenses.map((l) => ({ ...l, devices: devices.filter((d) => d.licenseKey === l.licenseKey).map((d) => d.pcId) }))
                    });
                }

                if (route === '/api/v1/admin/licenses' && req.method === 'POST') {
                    const body = await readBody(req);
                    const licenseKey = (body.licenseKey && String(body.licenseKey).trim()) || generateLicenseKey();
                    if (!/^[A-Za-z0-9-]{8,64}$/.test(licenseKey)) return send(res, 400, { ok: false, error: 'invalid_key', message: 'مفتاح الترخيص غير صالح' });
                    const plan = String(body.plan || 'professional');
                    const days = Number(body.days ?? 365);
                    const seats = Math.max(1, Number(body.seats ?? 1));
                    const status = VALID_STATUSES.includes(body.status) ? body.status : 'active';
                    const expiresAt = days > 0 ? new Date(Date.now() + days * 86400_000).toISOString() : null;

                    const state = await ready;
                    const exists = q(state.db, 'SELECT 1 FROM licenses WHERE licenseKey = ?', [licenseKey])[0];
                    if (exists) return send(res, 409, { ok: false, error: 'exists', message: 'المفتاح موجود بالفعل' });

                    state.db.run('INSERT INTO licenses (licenseKey, plan, status, seats, email, notes, expiresAt, createdAt) VALUES (?,?,?,?,?,?,?,?)',
                        [licenseKey, plan, status, seats, String(body.email || ''), String(body.notes || ''), expiresAt, nowIso()]);
                    logIt(state, licenseKey, '-', 'create', `${plan}/${days}d/${seats}seats`, ip);
                    state.save();
                    return send(res, 201, { ok: true, license: { licenseKey, plan, status, seats, email: body.email || '', expiresAt } });
                }

                const patchMatch = route.match(/^\/api\/v1\/admin\/licenses\/([A-Za-z0-9-]+)$/);
                if (patchMatch && req.method === 'PATCH') {
                    const licenseKey = patchMatch[1];
                    const body = await readBody(req);
                    const state = await ready;
                    const lic = q(state.db, 'SELECT * FROM licenses WHERE licenseKey = ?', [licenseKey])[0];
                    if (!lic) return send(res, 404, { ok: false, error: 'not_found', message: 'الترخيص غير موجود' });

                    const changes = [];
                    if (body.status !== undefined) {
                        if (!VALID_STATUSES.includes(body.status)) return send(res, 400, { ok: false, error: 'invalid_status', message: 'حالة غير صالحة' });
                        state.db.run('UPDATE licenses SET status = ? WHERE licenseKey = ?', [body.status, licenseKey]);
                        changes.push(`status=${body.status}`);
                    }
                    if (body.extendDays !== undefined) {
                        const add = Number(body.extendDays);
                        const base = lic.expiresAt && new Date(lic.expiresAt) > new Date() ? new Date(lic.expiresAt) : new Date();
                        const next = new Date(base.getTime() + add * 86400_000).toISOString();
                        state.db.run('UPDATE licenses SET expiresAt = ? WHERE licenseKey = ?', [next, licenseKey]);
                        changes.push(`extend+${add}d`);
                    }
                    if (body.seats !== undefined) {
                        const seats = Math.max(1, Number(body.seats));
                        state.db.run('UPDATE licenses SET seats = ? WHERE licenseKey = ?', [seats, licenseKey]);
                        changes.push(`seats=${seats}`);
                    }
                    if (body.resetDevices === true) {
                        state.db.run('DELETE FROM devices WHERE licenseKey = ?', [licenseKey]);
                        changes.push('devices-reset');
                    }
                    if (body.email !== undefined) {
                        state.db.run('UPDATE licenses SET email = ? WHERE licenseKey = ?', [String(body.email), licenseKey]);
                        changes.push('email');
                    }
                    logIt(state, licenseKey, '-', 'patch', changes.join(','), ip);
                    state.save();
                    const updated = q(state.db, 'SELECT * FROM licenses WHERE licenseKey = ?', [licenseKey])[0];
                    return send(res, 200, { ok: true, license: updated });
                }

                if (route === '/api/v1/admin/log' && req.method === 'GET') {
                    const state = await ready;
                    const limit = Math.min(500, Number(url.searchParams.get('limit') || 100));
                    return send(res, 200, { ok: true, log: q(state.db, 'SELECT * FROM log ORDER BY id DESC LIMIT ?', [limit]) });
                }
            }

            return send(res, 404, { ok: false, error: 'not_found', message: 'المسار غير موجود' });
        } catch (err) {
            if (String(err.message) === 'body_too_large') return send(res, 413, { ok: false, error: 'too_large', message: 'الطلب كبير جداً' });
            if (String(err.message) === 'invalid_json') return send(res, 400, { ok: false, error: 'invalid_json', message: 'JSON غير صالح' });
            console.error('[license-server]', err);
            return send(res, 500, { ok: false, error: 'server_error', message: 'خطأ داخلي في الخادم' });
        }
    });

    return { server, publicKeyPem, adminKey, dataDir, dbFile, graceDays, ready };
}

// ============================ التشغيل ============================
if (require.main === module) {
    const PORT = Number(process.env.PORT || 4000);
    let app;
    try {
        app = createServer();
    } catch (err) {
        console.error('❌', err.message);
        process.exit(1);
    }
    app.server.listen(PORT, '0.0.0.0', () => {
        console.log('───────────────────────────────────────────────');
        console.log('🛡️  خادم تراخيص HRMS يعمل');
        console.log(`   المنفذ: ${PORT}`);
        console.log(`   البيانات: ${app.dbFile}`);
        console.log(`   فترة السماح: ${app.graceDays} أيام`);
        console.log(`   الصحة: http://localhost:${PORT}/api/v1/health`);
        console.log('───────────────────────────────────────────────');
    });
}

module.exports = { createServer, signProof, verifyProof, generateLicenseKey, VALID_STATUSES };
