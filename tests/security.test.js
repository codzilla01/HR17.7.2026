// اختبارات الأمان: JWT + تشفير كلمات المرور + الكاش
const JwtHelper = require('../src/security/jwtHelper');
const Encryption = require('../src/security/encryption');
const CacheManager = require('../src/utils/cacheManager');

describe('JwtHelper', () => {
    test('يولد توكن صالح ويتحقق منه', () => {
        const token = JwtHelper.generateToken({ id: 1, code: 'EMP-001', role: 'employee' });
        expect(typeof token).toBe('string');
        const payload = JwtHelper.verifyToken(token);
        expect(payload).not.toBeNull();
        expect(payload.id).toBe(1);
        expect(payload.code).toBe('EMP-001');
        expect(payload.role).toBe('employee');
    });

    test('سر التوكن يُولَّد تلقائياً أول تشغيل ويُحفظ في .env (متغيرات بيئة)', () => {
        const fs = require('fs');
        const { resolveEnvPath } = require('../src/config/env');

        // 1) المتغير موجود في process.env بعد أول استخدام
        expect(process.env.HRMS_JWT_SECRET).toBeTruthy();
        expect(process.env.HRMS_JWT_SECRET.length).toBeGreaterThanOrEqual(32);

        // 2) الملف مكتوب في القرص بصيغة KEY=VALUE
        const envPath = resolveEnvPath();
        expect(fs.existsSync(envPath)).toBe(true);
        const content = fs.readFileSync(envPath, 'utf8');
        expect(content).toMatch(/HRMS_JWT_SECRET=[0-9a-f]{64,}/);

        // 3) الملف غير مُصرَّح للآخرين (600)
        const mode = fs.statSync(envPath).mode & 0o777;
        expect(mode).toBe(0o600);

        // 4) السر المستخدم في التوكنات هو نفسه المحفوظ
        const jwt = require('jsonwebtoken');
        const token = JwtHelper.generateToken({ id: 99 });
        const decoded = jwt.verify(token, process.env.HRMS_JWT_SECRET);
        expect(decoded.id).toBe(99);
    });

    test('يرفض التوكن التالف', () => {
        expect(JwtHelper.verifyToken('token.tampered.value')).toBeNull();
        expect(JwtHelper.verifyToken('')).toBeNull();
        expect(JwtHelper.verifyToken(null)).toBeNull();
    });

    test('يرفض توكن بمفتاح آخر', () => {
        const jwt = require('jsonwebtoken');
        const forged = jwt.sign({ id: 999 }, 'WRONG_KEY');
        expect(JwtHelper.verifyToken(forged)).toBeNull();
    });
});

describe('Encryption (bcrypt)', () => {
    test('تشفير ومطابقة كلمة المرور', async () => {
        const hash = await Encryption.hashPassword('S3cret!Pass');
        expect(hash).not.toBe('S3cret!Pass');
        expect(await Encryption.comparePassword('S3cret!Pass', hash)).toBe(true);
        expect(await Encryption.comparePassword('wrong-pass', hash)).toBe(false);
    });
});

describe('CacheManager', () => {
    beforeEach(() => {
        // مسح الكاش بين الاختبارات
        jest.useFakeTimers();
    });
    afterEach(() => {
        jest.useRealTimers();
    });

    test('حفظ واسترجاع قيمة', () => {
        CacheManager.set('k1', { a: 1 }, 60000);
        expect(CacheManager.get('k1')).toEqual({ a: 1 });
    });

    test('انتهاء الصلاحية (TTL)', () => {
        CacheManager.set('k2', 'value', 1000);
        expect(CacheManager.get('k2')).toBe('value');
        jest.advanceTimersByTime(1500);
        expect(CacheManager.get('k2')).toBeUndefined();
    });
});
