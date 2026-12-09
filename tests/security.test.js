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
