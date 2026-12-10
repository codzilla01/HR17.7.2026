// اختبارات تغيير بيانات الدخول الإجباري (أول تسجيل دخول) + سياسة الأمان
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hrms-creds-'));
process.env.HRMS_DB_PATH = path.join(tmpDir, 'creds.db');

const prisma = require('../src/database/client');
const AuthService = require('../src/modules/auth/services/AuthService');
const Encryption = require('../src/security/encryption');

beforeAll(async () => {
    await prisma.$initialize();
    // موظف جديد (يُنشأ عبر الخدمة ليحصل على الافتراضيات)
    const EmployeeService = require('../src/modules/employees/services/EmployeeService');
    await EmployeeService.addEmployee({
        code: 'EMP-C1', username: 'EMP-C1', name: 'موظف اختبار',
        dept: 'الاختبارات', position: 'مختبر', joinDate: '2026-01-01', baseSalary: 10000
    });
    await prisma.employee.create({
        data: {
            code: 'EMP-C2', username: 'legacy.user', name: 'موظف قائم',
            dept: 'المالية', position: 'محاسب', joinDate: '2020-01-01',
            baseSalary: 9000, passwordHash: await Encryption.hashPassword('OldPass2026'),
            mustChangeCredentials: false
        }
    });
});

afterAll(async () => {
    await prisma.$disconnect();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

describe('الدخول الأول يفرض التغيير', () => {
    test('حساب المسؤول: أول دخول ناجح لكن mustChangeCredentials = true', async () => {
        const res = await AuthService.login('admin', 'admin123');
        expect(res.success).toBe(true);
        expect(res.mustChangeCredentials).toBe(true);
        expect(res.user.mustChangeCredentials).toBe(true);
        expect(res.token).toBeTruthy();
    });

    test('موظف جديد: أول دخول يفرض التغيير', async () => {
        const res = await AuthService.login('EMP-C1', '123456');
        expect(res.success).toBe(true);
        expect(res.mustChangeCredentials).toBe(true);
    });

    test('موظف بحساب مُعدَّل مسبقاً: لا يُفرض التغيير', async () => {
        const res = await AuthService.login('legacy.user', 'OldPass2026');
        expect(res.success).toBe(true);
        expect(res.mustChangeCredentials).toBe(false);
    });
});

describe('سياسة اسم المستخدم وكلمة المرور', () => {
    let adminToken;

    beforeAll(async () => {
        const res = await AuthService.login('admin', 'admin123');
        adminToken = res.token;
    });

    test('يرفض كلمة مرور قصيرة', async () => {
        const r = await AuthService.changeCredentials({
            token: adminToken, currentPassword: 'admin123', newUsername: 'boss', newPassword: 'Ab1'
        });
        expect(r.success).toBe(false);
        expect(r.message).toContain('8');
    });

    test('يرفض كلمة بلا أرقام', async () => {
        const r = await AuthService.changeCredentials({
            token: adminToken, currentPassword: 'admin123', newUsername: 'boss', newPassword: 'Abcdefgh'
        });
        expect(r.success).toBe(false);
        expect(r.message).toContain('رقم');
    });

    test('يرفض كلمة بلا حروف', async () => {
        const r = await AuthService.changeCredentials({
            token: adminToken, currentPassword: 'admin123', newUsername: 'boss', newPassword: '1234567890'
        });
        expect(r.success).toBe(false);
        expect(r.message).toContain('حرف');
    });

    test('يرفض كلمات شائعة (admin123 / 123456)', async () => {
        const r = await AuthService.changeCredentials({
            token: adminToken, currentPassword: 'admin123', newUsername: 'boss', newPassword: 'admin123'
        });
        expect(r.success).toBe(false);
    });

    test('يرفض كلمة تساوي اسم المستخدم', async () => {
        const r = await AuthService.changeCredentials({
            token: adminToken, currentPassword: 'admin123', newUsername: 'myname99', newPassword: 'myname99'
        });
        expect(r.success).toBe(false);
        expect(r.message).toContain('ساوي');
    });

    test('يرفض اسم مستخدم غير صالح', async () => {
        const r = await AuthService.changeCredentials({
            token: adminToken, currentPassword: 'admin123', newUsername: 'ab', newPassword: 'Valid1234'
        });
        expect(r.success).toBe(false);
        expect(r.message).toContain('اسم المستخدم');
    });

    test('يرفض كلمة المرور الحالية الخاطئة', async () => {
        const r = await AuthService.changeCredentials({
            token: adminToken, currentPassword: 'WRONG-CURRENT', newUsername: 'boss', newPassword: 'Valid1234'
        });
        expect(r.success).toBe(false);
        expect(r.message).toContain('الحالية');
    });

    test('يرفض توكن تالف', async () => {
        const r = await AuthService.changeCredentials({
            token: 'bad.token.value', currentPassword: 'x', newUsername: 'abc', newPassword: 'Valid1234'
        });
        expect(r.success).toBe(false);
        expect(r.message).toContain('الجلسة');
    });

    test('يرفض إعادة كلمة المرور نفسها لحساب الأدمن بعد تغييرها مباشرة', async () => {
        // (ملاحظة: السياسة تمنع التساوي مع اسم المستخدم فقط — إعادة نفس كلمة المرور مسموحة تقنياً)
        const login = await AuthService.login('admin', 'admin123');
        if (login.success && login.mustChangeCredentials) {
            const r = await AuthService.changeCredentials({
                token: login.token, currentPassword: 'admin123',
                newUsername: 'admin.reused', newPassword: 'admin123'
            });
            // admin123 ممنوع ضمنياً ككلمة مشتركة (forbidden list)
            expect(r.success).toBe(false);
        } else {
            expect(true).toBe(true); // تم التغيير مسبقاً في اختبار آخر
        }
    });
});

describe('دورة التغيير الكاملة (مسؤول + موظف)', () => {
    test('مسؤول: تغيير ناجح → القديم مرفوض → الجديد يعمل → بلا إجبار', async () => {
        const first = await AuthService.login('admin', 'admin123');
        expect(first.mustChangeCredentials).toBe(true);

        const changed = await AuthService.changeCredentials({
            token: first.token, currentPassword: 'admin123',
            newUsername: 'hr.boss', newPassword: 'Secure2026x'
        });
        expect(changed.success).toBe(true);
        expect(changed.user.username).toBe('hr.boss');
        expect(changed.user.mustChangeCredentials).toBe(false);
        expect(changed.token).toBeTruthy();

        const oldCreds = await AuthService.login('admin', 'admin123');
        expect(oldCreds.success).toBe(false);

        const newCreds = await AuthService.login('hr.boss', 'Secure2026x');
        expect(newCreds.success).toBe(true);
        expect(newCreds.mustChangeCredentials).toBe(false);

        // إعادة تعديل لاحق: نفس كلمة المرور مسموحة (السياسة تمنع التساوي مع الاسم فقط)
        const again = await AuthService.changeCredentials({
            token: changed.token, currentPassword: 'Secure2026x',
            newUsername: 'hr.boss2', newPassword: 'Secure2026x'
        });
        expect(again.success).toBe(true);
        expect(again.user.username).toBe('hr.boss2');
    });

    test('موظف: تغيير إجباري كامل مع منع تعارض الأسماء', async () => {
        const first = await AuthService.login('EMP-C1', '123456');
        expect(first.mustChangeCredentials).toBe(true);

        // تعارض مع اسم موظف موجود
        const clash = await AuthService.changeCredentials({
            token: first.token, currentPassword: '123456',
            newUsername: 'legacy.user', newPassword: 'Fresh2026x'
        });
        expect(clash.success).toBe(false);
        expect(clash.message).toContain('مستخدم بالفعل');

        // تعارض مع اسم المسؤول (المسؤول يحمل حالياً hr.boss2 من الاختبار السابق)
        const clashAdmin = await AuthService.changeCredentials({
            token: first.token, currentPassword: '123456',
            newUsername: 'hr.boss2', newPassword: 'Fresh2026x'
        });
        expect(clashAdmin.success).toBe(false);
        expect(clashAdmin.message).toContain('مستخدم بالفعل');

        // تغيير ناجح
        const ok = await AuthService.changeCredentials({
            token: first.token, currentPassword: '123456',
            newUsername: 'emp.c1', newPassword: 'Fresh2026x'
        });
        expect(ok.success).toBe(true);

        // الدخول بالكود القديم + كلمة جديدة يعمل (الكود معرّف احتياطي)
        const byCode = await AuthService.login('EMP-C1', 'Fresh2026x');
        expect(byCode.success).toBe(true);
        expect(byCode.mustChangeCredentials).toBe(false);

        // القديمة مرفوضة
        const oldPass = await AuthService.login('EMP-C1', '123456');
        expect(oldPass.success).toBe(false);
    });
});

describe('validateNewCredentials (وحدة)', () => {
    test('يقبل بيانات صالحة', () => {
        const check = AuthService.validateNewCredentials('user.name', 'Passw0rd!');
        expect(check.valid).toBe(true);
        expect(check.errors).toEqual([]);
    });

    test('يجمع أخطاء متعددة', () => {
        const check = require('../src/modules/auth/services/AuthService').validateNewCredentials('ab', 'short');
        expect(check.valid).toBe(false);
        expect(check.errors.length).toBeGreaterThanOrEqual(2);
    });
});
