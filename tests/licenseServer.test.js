// اختبارات خادم التراخيص عن بُعد + مُتحقق التوثيقات المُوقَّعة (ECDSA)
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const { createServer, signProof, verifyProof, generateLicenseKey } = require('../license-server/server');
const LicenseVerifier = require('../src/modules/subscriptions/services/LicenseVerifier');

// ============================ إعداد خادم اختباري ============================
const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const pubPem = publicKey.export({ type: 'spki', format: 'pem' });

let app, base, tmpDir;\n
class MemoryLicenseStore {
  constructor() { this.licenses = new Map(); this.devices = new Map(); this.events = []; this.nextId = 1; }
  async health() { return true; }
  async close() {}
  async getLicense(key) { return this.licenses.get(key) || null; }
  async createLicense(data) {
    if (this.licenses.has(data.licenseKey)) { const error = new Error('duplicate'); error.code = '23505'; throw error; }
    const row = { ...data, createdAt: new Date(), lastActivity: null };
    this.licenses.set(data.licenseKey, row);
    return row;
  }
  async listLicenses() {
    return [...this.licenses.values()].map((license) => ({
      ...license, devices: [...this.devices.values()].filter((d) => d.licenseKey === license.licenseKey).map((d) => d.pcId),
    }));
  }
  async insertEvent(_client, licenseKey, pcId, action, detail, ip) {
    this.events.unshift({ id: this.nextId++, licenseKey, pcId, action, detail, ip, at: new Date().toISOString() });
  }
  async listEvents(limit) { return this.events.slice(0, limit); }
  async patchLicense(key, patch, resetDevices, detail, ip) {
    const current = this.licenses.get(key);
    if (!current) return null;
    const updated = { ...current, ...patch };
    this.licenses.set(key, updated);
    if (resetDevices) for (const [id, device] of this.devices) if (device.licenseKey === key) this.devices.delete(id);
    await this.insertEvent(null, key, '-', 'patch', detail, ip);
    return updated;
  }
  async activate(key, pcId, appVersion, ip) {
    const license = this.licenses.get(key);
    if (!license) { await this.insertEvent(null,key,pcId,'activate_denied','not_found',ip); return { error:'not_found' }; }
    if (!['active','pending','expiring'].includes(license.status)) return { error:license.status, license };
    if (license.expiresAt && new Date(license.expiresAt).getTime() < Date.now()) return { error:'expired', license };
    const id = key + ':' + pcId;
    const existing = this.devices.has(id);
    const count = [...this.devices.values()].filter((d) => d.licenseKey === key).length;
    if (!existing && count >= license.seats) return { error:'seats_full', license };
    this.devices.set(id, { licenseKey:key, pcId, appVersion, lastSeen:new Date() });
    const updated = { ...license, status:license.status === 'pending' ? 'active' : license.status, lastActivity:new Date() };
    this.licenses.set(key, updated);
    await this.insertEvent(null,key,pcId,'activate',existing ? 're-activate' : 'new-device',ip);
    return { license:updated, already:existing };
  }
  async verify(key, pcId, ip) {
    const license = this.licenses.get(key);
    if (!license) return { error:'not_found' };
    if (!['active','pending','expiring'].includes(license.status)) return { error:license.status, license };
    if (license.expiresAt && new Date(license.expiresAt).getTime() < Date.now()) return { error:'expired', license };
    const id = key + ':' + pcId;
    if (!this.devices.has(id)) return { error:'not_activated', license };
    this.devices.get(id).lastSeen = new Date();
    const updated = { ...license, lastActivity:new Date() };
    this.licenses.set(key, updated);
    await this.insertEvent(null,key,pcId,'verify','ok',ip);
    return { license:updated };
  }
  async deactivate(key, pcId, ip) {
    this.devices.delete(key + ':' + pcId);
    await this.insertEvent(null,key,pcId,'deactivate','',ip);
  }
}


beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hrms-lsrv-'));
    app = createServer({
        dataDir: tmpDir,
        dbFile: path.join(tmpDir, 'licenses.db'),
        privateKeyPem: privPem,
        adminApiKey: 'test-admin-key',
        graceDays: 7,
    });
    await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${app.server.address().port}`;
});

afterAll(async () => {
    await new Promise((resolve) => app.server.close(resolve));
    await app.close();\n    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

async function api(p, body, token) {
    const res = await fetch(base + p, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body || {}),
    });
    return { status: res.status, ...(await res.json().catch(() => ({}))) };
}

async function admin(p, method = 'GET', body, token = 'test-admin-key') {
    const res = await fetch(base + p, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, ...(await res.json().catch(() => ({}))) };
}

// ============================ الخادم ============================
describe('خادم التراخيص — الصحة والإدارة', () => {
    test('GET health يعمل ويعيد المفتاح العام', async () => {
        const res = await fetch(base + '/api/v1/health');
        const json = await res.json();
        expect(json.ok).toBe(true);
        expect(json.service).toBe('hrms-license-server');
        expect(json.publicKey).toContain('BEGIN PUBLIC KEY');
    });

    test('واجهات الإدارة ترفض مفتاحاً خاطئاً', async () => {
        const r = await admin('/api/v1/admin/licenses', 'GET', null, 'wrong-key');
        expect(r.status).toBe(401);
    });

    test('إنشاء ترخيص + رفض التكرار', async () => {
        const r1 = await admin('/api/v1/admin/licenses', 'POST', {
            licenseKey: 'HRMS-TEST-0001-AAAA-BBBB', plan: 'professional', days: 365, seats: 2, email: 'buyer@corp.com',
        });
        expect(r1.status).toBe(201);
        expect(r1.license.licenseKey).toBe('HRMS-TEST-0001-AAAA-BBBB');

        const r2 = await admin('/api/v1/admin/licenses', 'POST', { licenseKey: 'HRMS-TEST-0001-AAAA-BBBB' });
        expect(r2.status).toBe(409);
    });

    test('إنشاء مفتاح تلقائي بصيغة HRMS-XXXX', () => {
        const key = generateLicenseKey();
        expect(key).toMatch(/^HRMS-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    });
});

describe('خادم التراخيص — التفعيل والتحقق', () => {
    beforeAll(async () => {
        await admin('/api/v1/admin/licenses', 'POST', {
            licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', plan: 'professional', days: 365, seats: 2,
        });
    });

    test('التفعيل ينجح ويعيد توثيقاً مُوقَّعاً', async () => {
        const r = await api('/api/v1/activate', { licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', pcId: 'pc-device-alpha', appVersion: '1.0.0' });
        expect(r.status).toBe(200);
        expect(r.proof).toBeTruthy();

        const payload = verifyProof(r.proof, pubPem);
        expect(payload).not.toBeNull();
        expect(payload.k).toBe('HRMS-ACTV-0001-AAAA-BBBB');
        expect(payload.p).toBe('pc-device-alpha');
        expect(payload.s).toBe('active');
        expect(new Date(payload.g).getTime()).toBeGreaterThan(Date.now());
    });

    test('إعادة التفعيل لنفس الجهاز مقبولة (idempotent)', async () => {
        const r = await api('/api/v1/activate', { licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', pcId: 'pc-device-alpha' });
        expect(r.status).toBe(200);
    });

    test('مفتاح غير موجود مرفوض', async () => {
        const r = await api('/api/v1/activate', { licenseKey: 'HRMS-NOPE-XXXX-XXXX-XXXX', pcId: 'pc-device-alpha' });
        expect(r.status).toBe(403);
        expect(r.error).toBe('not_found');
    });

    test('pcId غير صالح مرفوض', async () => {
        const r = await api('/api/v1/activate', { licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', pcId: 'x' });
        expect(r.status).toBe(400);
        expect(r.error).toBe('invalid_pc');
    });

    test('تجاوز الأماكن (seats) مرفوض — ونفاد الأماكن', async () => {
        const r = await api('/api/v1/activate', { licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', pcId: 'pc-device-beta' });
        expect(r.status).toBe(200); // المقعد الثاني

        const r2 = await api('/api/v1/activate', { licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', pcId: 'pc-device-gamma' });
        expect(r2.status).toBe(403);
        expect(r2.error).toBe('seats_full');
    });

    test('التحقق الدوري يجدد التوثيق للجهاز المفعّل', async () => {
        const r = await api('/api/v1/verify', { licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', pcId: 'pc-device-alpha' });
        expect(r.status).toBe(200);
        expect(verifyProof(r.proof, pubPem)).not.toBeNull();
    });

    test('جهاز غير مفعّل مرفوض في التحقق', async () => {
        const r = await api('/api/v1/verify', { licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', pcId: 'pc-stranger' });
        expect(r.status).toBe(403);
        expect(r.error).toBe('not_activated');
    });

    test('إلغاء التفعيل يحرر المكان', async () => {
        const d = await api('/api/v1/deactivate', { licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', pcId: 'pc-device-beta' });
        expect(d.status).toBe(200);

        const r = await api('/api/v1/activate', { licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', pcId: 'pc-device-gamma' });
        expect(r.status).toBe(200);
    });

    test('الإيقاف (suspended) يمنع التفعيل والتحقق', async () => {
        await admin('/api/v1/admin/licenses/HRMS-ACTV-0001-AAAA-BBBB', 'PATCH', { status: 'suspended' });

        const a = await api('/api/v1/activate', { licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', pcId: 'pc-device-alpha' });
        expect(a.status).toBe(403);
        expect(a.error).toBe('suspended');

        const v = await api('/api/v1/verify', { licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', pcId: 'pc-device-alpha' });
        expect(v.status).toBe(403);

        // إعادة التفعيل
        await admin('/api/v1/admin/licenses/HRMS-ACTV-0001-AAAA-BBBB', 'PATCH', { status: 'active' });
        const ok = await api('/api/v1/verify', { licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', pcId: 'pc-device-alpha' });
        expect(ok.status).toBe(200);
    });

    test('الترخيص المنتهي يُرفض + التمديد يعيد الحياة', async () => {
        await admin('/api/v1/admin/licenses', 'POST', {
            licenseKey: 'HRMS-EXPR-0001-AAAA-BBBB', plan: 'basic', days: 1, seats: 1,
        });
        await admin('/api/v1/admin/licenses/HRMS-EXPR-0001-AAAA-BBBB', 'PATCH', { extendDays: -10 }); // إرجاع 9 أيام للخلف

        const a = await api('/api/v1/activate', { licenseKey: 'HRMS-EXPR-0001-AAAA-BBBB', pcId: 'pc-exp-1' });
        expect(a.status).toBe(403);
        expect(a.error).toBe('expired');

        await admin('/api/v1/admin/licenses/HRMS-EXPR-0001-AAAA-BBBB', 'PATCH', { extendDays: 365 });
        const ok = await api('/api/v1/activate', { licenseKey: 'HRMS-EXPR-0001-AAAA-BBBB', pcId: 'pc-exp-1' });
        expect(ok.status).toBe(200);
    });

    test('pending يتحول active عند أول تفعيل', async () => {
        await admin('/api/v1/admin/licenses', 'POST', {
            licenseKey: 'HRMS-PEND-0001-AAAA-BBBB', plan: 'basic', days: 30, seats: 1, status: 'pending',
        });
        const a = await api('/api/v1/activate', { licenseKey: 'HRMS-PEND-0001-AAAA-BBBB', pcId: 'pc-pend-1' });
        expect(a.status).toBe(200);

        const list = await admin('/api/v1/admin/licenses');
        const lic = list.licenses.find((l) => l.licenseKey === 'HRMS-PEND-0001-AAAA-BBBB');
        expect(lic.status).toBe('active');
    });

    test('resetDevices يلغي كل الارتباطات', async () => {
        await admin('/api/v1/admin/licenses/HRMS-ACTV-0001-AAAA-BBBB', 'PATCH', { resetDevices: true });
        const v = await api('/api/v1/verify', { licenseKey: 'HRMS-ACTV-0001-AAAA-BBBB', pcId: 'pc-device-alpha' });
        expect(v.status).toBe(403);
        expect(v.error).toBe('not_activated');
    });

    test('سجل النشاط يسجل عمليات التفعيل', async () => {
        const log = await admin('/api/v1/admin/log?limit=50');
        expect(log.status).toBe(200);
        expect(log.log.some((e) => e.action === 'activate')).toBe(true);
    });
});

// ============================ التوثيقات المُوقَّعة (توقيع/تقييم) ============================
describe('التوقيع والتقييم (العميل)', () => {
    const pcId = 'test-pc-12345';

    const makeProof = (over = {}) => signProof({
        k: 'HRMS-SIGN-0001', p: pcId, s: 'active', pl: 'professional',
        e: new Date(Date.now() + 30 * 86400_000).toISOString(),
        u: new Date().toISOString(),
        g: new Date(Date.now() + 7 * 86400_000).toISOString(),
        ...over,
    }, privPem);

    test('دورة التوقيع الصحيحة تعمل', () => {
        const proof = makeProof();
        const payload = LicenseVerifier.verifyProof(proof, pubPem);
        expect(payload).not.toBeNull();
        expect(payload.k).toBe('HRMS-SIGN-0001');
    });

    test('أي تعديل في الحمولة يُبطل التوقيع', () => {
        const proof = makeProof();
        const [p, s] = proof.split('.');
        const decoded = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
        decoded.pl = 'enterprise'; // تزوير: الترقية لباقة أعلى
        const tampered = Buffer.from(JSON.stringify(decoded)).toString('base64url') + '.' + s;
        expect(LicenseVerifier.verifyProof(tampered, pubPem)).toBeNull();
    });

    test('مفتاح عام مختلف يرفض التوقيع (منع استبدال المفتاح)', () => {
        const other = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
        const proof = makeProof();
        expect(LicenseVerifier.verifyProof(proof, other.publicKey.export({ type: 'spki', format: 'pem' }))).toBeNull();
    });

    test('evaluate: صالح بالكامل', () => {
        const r = LicenseVerifier.evaluate({ proof: makeProof(), publicKeyPem: pubPem, pcId });
        expect(r.valid).toBe(true);
        expect(r.level).toBe('full');
    });

    test('evaluate: ربط بجهاز آخر مرفوض', () => {
        const r = LicenseVerifier.evaluate({ proof: makeProof(), publicKeyPem: pubPem, pcId: 'DIFFERENT-PC' });
        expect(r.valid).toBe(false);
        expect(r.reason).toBe('pc_mismatch');
    });

    test('evaluate: توثيق موقوف مرفوض', () => {
        const r = LicenseVerifier.evaluate({ proof: makeProof({ s: 'suspended' }), publicKeyPem: pubPem, pcId });
        expect(r.valid).toBe(false);
    });

    test('evaluate: نهاية فترة السماح = stale (يلزم الإنترنت)', () => {
        const future = Date.now() + 10 * 86400_000;
        const r = LicenseVerifier.evaluate({
            proof: makeProof({ g: new Date(Date.now() + 7 * 86400_000).toISOString() }),
            publicKeyPem: pubPem, pcId, now: future,
        });
        expect(r.valid).toBe(false);
        expect(r.level).toBe('stale');
    });

    test('evaluate: انتهاء الترخيص = expired (لا سماح)', () => {
        const r = LicenseVerifier.evaluate({
            proof: makeProof({ e: new Date(Date.now() - 86400_000).toISOString() }),
            publicKeyPem: pubPem, pcId,
        });
        expect(r.valid).toBe(false);
        expect(r.level).toBe('expired');
    });

    test('evaluate: النصف الثاني من السماح يظهر كـ grace', () => {
        const r = LicenseVerifier.evaluate({
            proof: makeProof(), publicKeyPem: pubPem, pcId,
            now: Date.now() + 5 * 86400_000, // ضمن 7 أيام لكن بعد منتصف الفترة
        });
        expect(r.valid).toBe(true);
        expect(r.level).toBe('grace');
    });

    test('HRMS_PC_ID يُستخدم كمعرّف جهاز للاختبار/الترخيص', () => {
        const prev = process.env.HRMS_PC_ID;
        process.env.HRMS_PC_ID = 'fixed-test-pc-id';
        expect(LicenseVerifier.getPcId()).toBe('fixed-test-pc-id');
        if (prev === undefined) delete process.env.HRMS_PC_ID; else process.env.HRMS_PC_ID = prev;
    });
});

// ============================ التكامل الكامل (خادم + عميل) ============================
describe('التكامل: تفعيل عن بُعد ثم تحقق دون إنترنت', () => {
    const TEST_PC = 'integration-pc-001';

    beforeAll(async () => {
        process.env.HRMS_PC_ID = TEST_PC;
        await admin('/api/v1/admin/licenses', 'POST', {
            licenseKey: 'HRMS-INTG-0001-AAAA-BBBB', plan: 'enterprise', days: 365, seats: 1,
        });
    });

    afterAll(() => { delete process.env.HRMS_PC_ID; });

    test('التفعيل الكامل عبر LicenseVerifier.activate', async () => {
        const res = await LicenseVerifier.activate({
            serverUrl: base, licenseKey: 'HRMS-INTG-0001-AAAA-BBBB', pcId: TEST_PC,
        });
        expect(res.ok).toBe(true);

        const ev = LicenseVerifier.evaluate({ proof: res.proof, publicKeyPem: pubPem, pcId: TEST_PC });
        expect(ev.valid).toBe(true);
        expect(ev.payload.pl).toBe('enterprise');
    });

    test('refreshGate يجدد التوثيق عبر الإنترنت', async () => {
        // توثيق "قديم" (سماحه منتهٍ) — التحقق عبر الإنترنت يجدده
        const staleProof = signProof({
            k: 'HRMS-INTG-0001-AAAA-BBBB', p: TEST_PC, s: 'active', pl: 'enterprise',
            e: new Date(Date.now() + 365 * 86400_000).toISOString(),
            u: new Date(Date.now() - 30 * 86400_000).toISOString(),
            g: new Date(Date.now() - 23 * 86400_000).toISOString(),
        }, privPem);

        const gate = await LicenseVerifier.refreshGate({
            serverUrl: base, licenseKey: 'HRMS-INTG-0001-AAAA-BBBB',
            proof: staleProof, publicKeyPem: pubPem, pcId: TEST_PC,
        });
        expect(gate.valid).toBe(true);
        expect(gate.online).toBe(true);
        expect(gate.proof).not.toBe(staleProof); // توثيق جديد
    });

    test('refreshGate دون إنترنت: التوثيق القديم يفشل لكن الطازج ينجح', async () => {
        // خادم وهمي على منفذ مغلق = لا إنترنت
        const deadUrl = 'http://127.0.0.1:59999';

        // توثيق طازج (سماح ساري) → يعمل دون إنترنت
        const freshProof = signProof({
            k: 'HRMS-INTG-0001-AAAA-BBBB', p: TEST_PC, s: 'active', pl: 'enterprise',
            e: new Date(Date.now() + 365 * 86400_000).toISOString(),
            u: new Date().toISOString(),
            g: new Date(Date.now() + 7 * 86400_000).toISOString(),
        }, privPem);
        const gateFresh = await LicenseVerifier.refreshGate({
            serverUrl: deadUrl, licenseKey: 'HRMS-INTG-0001-AAAA-BBBB',
            proof: freshProof, publicKeyPem: pubPem, pcId: TEST_PC,
        });
        expect(gateFresh.valid).toBe(true);
        expect(gateFresh.online).toBe(false);

        // توثيق منتهي السماح → يفشل دون إنترنت (الحماية من العمل الدائم دون تحقق)
        const staleProof = signProof({
            k: 'HRMS-INTG-0001-AAAA-BBBB', p: TEST_PC, s: 'active', pl: 'enterprise',
            e: new Date(Date.now() + 365 * 86400_000).toISOString(),
            u: new Date(Date.now() - 30 * 86400_000).toISOString(),
            g: new Date(Date.now() - 23 * 86400_000).toISOString(),
        }, privPem);
        const gateStale = await LicenseVerifier.refreshGate({
            serverUrl: deadUrl, licenseKey: 'HRMS-INTG-0001-AAAA-BBBB',
            proof: staleProof, publicKeyPem: pubPem, pcId: TEST_PC,
        });
        expect(gateStale.valid).toBe(false);
        expect(gateStale.level).toBe('stale');
    });

    test('رفض خادم موقوع (https إجباري عدا localhost)', async () => {
        await expect(LicenseVerifier.callServer('http://evil.example.com', '/api/v1/verify', {}))
            .rejects.toThrow('insecure_url');
    });

    test('إلغاء التفعيل عن بُعد', async () => {
        const r = await LicenseVerifier.deactivate({ serverUrl: base, licenseKey: 'HRMS-INTG-0001-AAAA-BBBB', pcId: TEST_PC });
        expect(r.ok).toBe(true);
    });
});
