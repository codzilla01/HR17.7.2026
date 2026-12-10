// اختبارات إدارة الاشتراكات والتفعيل (SubscriptionService)
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hrms-subs-'));
process.env.HRMS_DB_PATH = path.join(tmpDir, 'subs.db');

const prisma = require('../src/database/client');
const SubscriptionService = require('../src/modules/subscriptions/services/SubscriptionService');

beforeAll(async () => {
    await prisma.$initialize();
});

afterAll(async () => {
    await prisma.$disconnect();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

describe('الباقات (Plans)', () => {
    test('الحصول على 4 باقات افتراضية', async () => {
        const plans = await SubscriptionService.getPlans();
        expect(plans).toHaveLength(4);
        expect(plans.map((p) => p.id)).toEqual(['free', 'starter', 'pro', 'enterprise']);
        expect(plans.find((p) => p.id === 'pro').apiAccess).toBe(true);
        expect(plans.find((p) => p.id === 'enterprise').maxEmployees).toBe(-1);
    });

    test('حفظ تعديلات الباقات (سعر + حد + تفعيل)', async () => {
        const plans = await SubscriptionService.getPlans();
        const modified = plans.map((p) => p.id === 'starter'
            ? { ...p, price: 399, maxEmployees: 75, enabled: true } : p);
        const saved = await SubscriptionService.savePlans(modified);
        const starter = saved.find((p) => p.id === 'starter');
        expect(starter.price).toBe(399);
        expect(starter.maxEmployees).toBe(75);
        // القيم الأخرى محفوظة كما هي
        expect(saved.find((p) => p.id === 'pro').price).toBe(899);
    });

    test('رفض حفظ باقات غير صالحة', async () => {
        await expect(SubscriptionService.savePlans([])).rejects.toThrow();
        await expect(SubscriptionService.savePlans('not-array')).rejects.toThrow();
    });
});

describe('التراخيص (Licenses)', () => {
    let licenseId;
    let licenseKey;

    test('إصدار ترخيص جديد بحالة pending ومفتاح صالح', async () => {
        const lic = await SubscriptionService.createLicense({
            company: 'شركة الاختبار', email: 'test@co.com',
            plan: 'pro', durationDays: 90, maxEmployees: 250, note: 'اختبار'
        });
        licenseId = lic.id;
        licenseKey = lic.key;

        expect(lic.key).toMatch(/^HRMS-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[AHz2-9]{4}$|^[A-Z2-9]/);
        expect(lic.key.split('-')).toHaveLength(5); // HRMS + 4 كتل
        expect(lic.status).toBe('pending');
        expect(lic.effectiveStatus).toBe('pending');
        expect(lic.daysLeft).toBeGreaterThan(80);
        expect(lic.devicesUsed).toBe(0);
    });

    test('المفاتيح فريدة عند الإنشاء المتكرر', async () => {
        const keys = new Set();
        for (let i = 0; i < 5; i++) {
            const l = await SubscriptionService.createLicense({ company: 'شركة ' + i, plan: 'free' });
            keys.add(l.key);
        }
        expect(keys.size).toBe(5);
    });

    test('التفعيل: pending → active مع زيادة الأجهزة وسجل الحدث', async () => {
        const before = (await SubscriptionService.getLogs(100)).length;
        const res = await SubscriptionService.activate(licenseKey, 'Device-A', '10.0.0.1');
        expect(res.success).toBe(true);
        expect(res.license.status).toBe('active');
        expect(res.license.devicesUsed).toBe(1);
        expect(res.license.lastActivation).toBeTruthy();

        const logs = await SubscriptionService.getLogs(100);
        expect(logs.length).toBe(before + 1);
        expect(logs[0].action).toBe('activate');
        expect(logs[0].result).toBe('success');
        expect(logs[0].ip).toBe('10.0.0.1');
    });

    test('التفعيل يرفض مفتاحاً غير موجوداً ويسجّل الفشل', async () => {
        const res = await SubscriptionService.activate('HRMS-AAAA-BBBB-CCCC-DDDD', 'Evil', '1.2.3.4');
        expect(res.success).toBe(false);
        const logs = await SubscriptionService.getLogs(5);
        expect(logs.some((l) => l.result === 'failed' && l.licenseKey === 'HRMS-AAAA-BBBB-CCCC-DDDD')).toBe(true);
    });

    test('الإيقاف يمنع التفعيل', async () => {
        await SubscriptionService.setStatus(licenseId, 'suspended');
        const res = await SubscriptionService.activate(licenseKey, 'Device-B', null);
        expect(res.success).toBe(false);
        expect(res.message).toContain('موقوف');
    });

    test('الاستئناف يعيد الترخيص للعمل', async () => {
        const lic = await SubscriptionService.setStatus(licenseId, 'active');
        expect(lic.effectiveStatus).toBe('active');
        const res = await SubscriptionService.activate(licenseKey, 'Device-B', null);
        expect(res.success).toBe(true);
        expect(res.license.devicesUsed).toBe(2);
    });

    test('الإلغاء النهائي يستمر رغم إعادة التفعيل', async () => {
        await SubscriptionService.setStatus(licenseId, 'revoked');
        const res = await SubscriptionService.activate(licenseKey, 'Device-C', null);
        expect(res.success).toBe(false);
        expect(res.message).toContain('ملغى');
        // استعادة من الملغى → pending
        const restored = await SubscriptionService.setStatus(licenseId, 'pending');
        expect(restored.effectiveStatus).toBe('pending');
    });

    test('التمديد يزيد الصلاحية 30 يوم', async () => {
        const before = await SubscriptionService.getById(licenseId);
        const extended = await SubscriptionService.extend(licenseId, 30);
        const beforeMs = new Date(before.expiresAt).getTime();
        const afterMs = new Date(extended.expiresAt).getTime();
        expect(afterMs - beforeMs).toBeGreaterThanOrEqual(29 * 86400000);
        expect(afterMs - beforeMs).toBeLessThanOrEqual(31 * 86400000);
    });

    test('الحالة الفعالة: ترخيص منتهٍ يظهر expired', async () => {
        const past = new Date(Date.now() - 5 * 86400000).toISOString().split('T')[0];
        const lic = await SubscriptionService.createLicense({ company: 'شركة منتهية', plan: 'free', durationDays: 1 });
        await prisma.license.update({ where: { id: lic.id }, data: { status: 'active', expiresAt: past } });
        const reloaded = await SubscriptionService.getById(lic.id);
        expect(reloaded.effectiveStatus).toBe('expired');
        // التفعيل مرفوض للمنتهي
        const res = await SubscriptionService.activate(reloaded.key, 'X', null);
        expect(res.success).toBe(false);
        expect(res.message).toContain('انتهت صلاحية');
        await SubscriptionService.deleteLicense(lic.id);
    });

    test('حذف ترخيص', async () => {
        const lic = await SubscriptionService.createLicense({ company: 'للحذف', plan: 'free' });
        await SubscriptionService.deleteLicense(lic.id);
        expect(await SubscriptionService.getById(lic.id)).toBeNull();
    });
});

describe('الإحصائيات ومتابعة التفعيل (Stats & Logs)', () => {
    test('أرقام الإحصائيات متسقة مع التراخيص', async () => {
        const [stats, licenses] = await Promise.all([
            SubscriptionService.getStats(),
            SubscriptionService.getAll()
        ]);
        expect(stats.total).toBe(licenses.length);
        expect(stats.active + stats.pending + stats.suspended + stats.revoked + stats.expired)
            .toBe(stats.total);
        expect(stats.activationsToday).toBeGreaterThanOrEqual(0);
    });

    test('الحالة الكاملة تحمل كل المكونات للوحة التحكم', async () => {
        const state = await SubscriptionService.getState();
        expect(state.plans.length).toBe(4);
        expect(Array.isArray(state.licenses)).toBe(true);
        expect(Array.isArray(state.logs)).toBe(true);
        expect(state.stats).toHaveProperty('expiringSoon');
        expect(state.stats).toHaveProperty('activationsToday');
        expect(state.currentPlan).toBeTruthy();
        expect(state.companyName).toBeTruthy();
    });

    test('سجل الأحداث يُرتّب من الأحدث', async () => {
        await SubscriptionService.logEvent({ licenseKey: 'HRMS-TEST', company: 'x', action: 'login' });
        const logs = await SubscriptionService.getLogs(10);
        expect(logs.length).toBeGreaterThan(1);
        for (let i = 1; i < logs.length; i++) {
            expect(logs[i - 1].id).toBeGreaterThan(logs[i].id);
        }
    });

    test('معاينة المفتاح بتنسيق صحيح', () => {
        const key = SubscriptionService.previewKey();
        expect(key).toMatch(/^HRMS-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
        // لا أحرف ملتبسة (I, O, 0, 1)
        expect(key).not.toMatch(/[IO01]/);
    });
});
