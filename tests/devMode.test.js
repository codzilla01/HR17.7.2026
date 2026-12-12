// اختبارات وضع المطور: لوحة الاشتراكات والتفعيل للمطور فقط (واجهة + خلفية)
jest.mock('electron', () => {
    const channels = new Map();
    const handlers = new Map();
    const register = (channel, fn) => {
        channels.set(channel, (channels.get(channel) || 0) + 1);
        if (typeof fn === 'function') handlers.set(channel, fn);
    };
    return {
        __channels: channels,
        __handlers: handlers,
        ipcMain: { handle: jest.fn(register), on: jest.fn(register) },
        contextBridge: { exposeInMainWorld: jest.fn() },
        ipcRenderer: { invoke: jest.fn(async () => ({})), send: jest.fn(), on: jest.fn() },
        app: {
            getPath: jest.fn(() => require('os').tmpdir()),
            getVersion: jest.fn(() => '7.0.0'),
            whenReady: jest.fn(() => ({ then: jest.fn() })),
            on: jest.fn()
        },
        BrowserWindow: jest.fn(),
        dialog: { showMessageBox: jest.fn() },
        Menu: { buildFromTemplate: jest.fn(), setApplicationMenu: jest.fn() }
    };
});

const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hrms-devmode-'));
process.env.HRMS_DB_PATH = path.join(tmpDir, 'devmode.db');

const H = require('electron').__handlers;
const { setupSubscriptionHandlers, DEV_ONLY_MSG } = require('../src/ipc/subscriptionIpcHandlers');
const { setupSettingsHandlers, DEV_ONLY_SETTINGS } = require('../src/ipc/settingsIpcHandlers');
const { isDevMode } = require('../src/config/env');
const prisma = require('../src/database/client');
const SettingsRepo = require('../src/database/repositories/SettingsRepository');

beforeAll(async () => {
    setupSubscriptionHandlers();
    setupSettingsHandlers();
    await prisma.$initialize();
});

afterEach(() => {
    delete process.env.HRMS_DEV_MODE;
    delete process.env.HRMS_DEV_CODE_HASH;
});

afterAll(async () => {
    await prisma.$disconnect();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

describe('isDevMode', () => {
    test('معطّل افتراضياً (نسخة العميل)', () => {
        expect(isDevMode()).toBe(false);
    });

    test('يُفعَّل بـ HRMS_DEV_MODE=1 فقط', () => {
        process.env.HRMS_DEV_MODE = '1';
        expect(isDevMode()).toBe(true);
        process.env.HRMS_DEV_MODE = '0';
        expect(isDevMode()).toBe(false);
        process.env.HRMS_DEV_MODE = 'true';
        expect(isDevMode()).toBe(false); // صارم: القيمة '1' حرفياً
    });

    test('قناة app:devState تعكس الحالة', async () => {
        const devState = H.get('app:devState');
        const s1 = await devState();
        expect(s1.devMode).toBe(false);
        process.env.HRMS_DEV_MODE = '1';
        const s2 = await devState();
        expect(s2.devMode).toBe(true);
    });
});

describe('الزر الظاهر: تفعيل وضع المطور بكود المطور', () => {
    let envFile;

    beforeAll(() => {
        envFile = path.join(tmpDir, 'devcode.env');
        process.env.HRMS_ENV_PATH = envFile;
    });

    afterAll(() => {
        delete process.env.HRMS_ENV_PATH;
    });

    afterEach(() => {
        delete process.env.HRMS_DEV_MODE;
        delete process.env.HRMS_DEV_CODE_HASH;
        try { fs.rmSync(envFile, { force: true }); } catch { /* ignore */ }
    });

    test('أول إعداد: يرفض كوداً ضعيفاً ثم ينشئ كوداً قوياً', async () => {
        const enable = H.get('app:enableDevMode');
        expect(typeof enable).toBe('function');

        const weak = await enable(null, '123');
        expect(weak.success).toBe(false);
        expect(weak.message).toContain('6 أحرف');

        const ok = await enable(null, 'DevCode2026');
        expect(ok.success).toBe(true);

        // التفعيل فوري (بلا إعادة تشغيل) + محفوظ في .env مشفراً
        expect((await H.get('app:devState')()).devMode).toBe(true);
        expect((await H.get('app:devState')()).hasCode).toBe(true);
        const envContent = fs.readFileSync(envFile, 'utf8');
        expect(envContent).toContain('HRMS_DEV_CODE_HASH=');
        expect(envContent).not.toContain('DevCode2026'); // لا يُخزَّن كنص صريح
        expect(envContent).toContain('HRMS_DEV_MODE=1');
    });

    test('الكود الخطأ مرفوض والصحيح يفتح', async () => {
        // إعداد الكود مباشرة (سيناريو جهاز العميل: كود موجود ووضع المطور مطفأ)
        const crypto = require('crypto');
        process.env.HRMS_DEV_CODE_HASH = crypto.createHash('sha256').update('DevCode2026').digest('hex');

        const wrong = await H.get('app:enableDevMode')(null, 'wrong-code-99');
        expect(wrong.success).toBe(false);
        expect(wrong.message).toContain('غير صحيح');
        expect((await H.get('app:devState')()).devMode).toBe(false);

        const ok = await H.get('app:enableDevMode')(null, 'DevCode2026');
        expect(ok.success).toBe(true);
        expect((await H.get('app:devState')()).devMode).toBe(true);
    });

    test('بعد التفعيل تعمل قنوات الإدارة فوراً', async () => {
        await H.get('app:enableDevMode')(null, 'DevCode2026');
        const state = await H.get('subscriptions:getState')();
        expect(state.devOnly).toBeUndefined();
        expect(state).toHaveProperty('plans');
    });

    test('أدوات المطور مرفوضة في نسخة المسؤول/الموظف', async () => {
        const prev = process.env.HRMS_EDITION;
        process.env.HRMS_EDITION = 'admin';
        const res = await H.get('app:enableDevMode')(null, 'any-code-123');
        expect(res.success).toBe(false);
        expect(res.message).toContain('غير متاحة');

        // devState يعلن نوع النسخة
        const s = await H.get('app:devState')();
        expect(s.edition).toBe('admin');

        process.env.HRMS_EDITION = prev || 'developer';
    });

    test('نظام النسخ: نقطة الدخول لكل نسخة', () => {
        const { getEntryHtml, isDeveloperEdition } = require('../src/config/edition');
        const prev = process.env.HRMS_EDITION;
        process.env.HRMS_EDITION = 'employee';
        expect(getEntryHtml()).toBe('Portal.html');
        expect(isDeveloperEdition()).toBe(false);
        process.env.HRMS_EDITION = 'admin';
        expect(getEntryHtml()).toBe('index.html');
        expect(isDeveloperEdition()).toBe(false);
        process.env.HRMS_EDITION = 'developer';
        expect(isDeveloperEdition()).toBe(true);
        process.env.HRMS_EDITION = prev || 'developer';
    });
});

describe('قنوات الإدارة مغلقة في نسخ العملاء (حماية الخلفية)', () => {
    const mgmtChannels = [
        'subscriptions:getState', 'subscriptions:savePlans', 'subscriptions:createLicense',
        'subscriptions:setStatus', 'subscriptions:activate', 'subscriptions:extend',
        'subscriptions:delete', 'subscriptions:log', 'subscriptions:generateKey'
    ];

    test('كل قنوات الإدارة تُرجع خطأ وضع المطور دون أي عمل', async () => {
        for (const ch of mgmtChannels) {
            const fn = H.get(ch);
            expect(typeof fn).toBe('function');
            const res = await fn(null, { any: 'payload' });
            expect(res).toEqual({ success: false, devOnly: true, message: DEV_ONLY_MSG });
        }
    });

    test('إنشاء ترخيص من DevTools في نسخة العميل مستحيل عبر القناة', async () => {
        const res = await H.get('subscriptions:createLicense')(null, {
            licenseKey: 'HRMS-HACK-0001-AAAA-BBBB', plan: 'enterprise', days: 9999, seats: 999
        });
        expect(res.devOnly).toBe(true);
        expect(res.key).toBeUndefined();
    });

    test('قنوات التحقق عن بُعد متاحة للعميل (الخادم يتحكم)', async () => {
        const res = await H.get('subscriptions:remoteState')();
        expect(res.devOnly).toBeUndefined();
        expect(res).toHaveProperty('hasProof');

        const activate = await H.get('subscriptions:activateRemote')(null, 'HRMS-XXXX-XXXX-XXXX-XXXX', '');
        expect(activate.devOnly).toBeUndefined();
        expect(activate.success).toBe(false);
        expect(activate.message).toContain('خادم التراخيص'); // رسالة الخدمة وليس رسالة المطور
    });
});

describe('وضع المطور يفتح الإدارة', () => {
    test('بـ HRMS_DEV_MODE=1 تعمل قنوات الإدارة فعلياً', async () => {
        process.env.HRMS_DEV_MODE = '1';

        const created = await H.get('subscriptions:createLicense')(null, {
            plan: 'professional', days: 30, seats: 1, email: 'dev@local'
        });
        expect(created.devOnly).toBeUndefined();
        expect(created.key).toBeTruthy(); // كائن الترخيص مباشرة (الحقل key)

        const state = await H.get('subscriptions:getState')();
        expect(state.devOnly).toBeUndefined();
        expect(state).toHaveProperty('plans');
        expect(state).toHaveProperty('stats');
    });
});

describe('حماية حقول الاشتراكات في الإعدادات', () => {
    test('نسخة العميل لا تستطيع تعديل فئة الاشتراك أو الترخيص عبر saveSettings', async () => {
        // محاولة خبيثة من العميل: رفع الباقة إلى enterprise + حقن ترخيص
        const res = await H.get('settings:saveSettings')(null, {
            companyName: 'شركة العميل',
            subscriptionTier: 'enterprise',
            licenseProof: 'forged.proof.value',
            licenseKey: 'HRMS-FAKE-0001-AAAA-BBBB'
        });
        expect(res).toBeTruthy();

        const saved = await SettingsRepo.getAll();
        expect(saved.companyName).toBe('شركة العميل');   // الحقول العادية تُحفظ
        expect(saved.subscriptionTier).toBe('starter');  // ❌ الباقة لم تتغير
        expect(saved.licenseProof).toBe('');             // ❌ لم يُحقن تزوير
        expect(saved.licenseKey).toBe('');               // ❌ لم يُحقن مفتاح
    });

    test('وضع المطور يستطيع الحفظ الكامل', async () => {
        process.env.HRMS_DEV_MODE = '1';
        await H.get('saveSettings')(null, { subscriptionTier: 'pro' });
        const saved = await SettingsRepo.getAll();
        expect(saved.subscriptionTier).toBe('pro');
    });
});
