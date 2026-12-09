// اختبارات خدمة المصادقة ( AuthService )
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hrms-auth-'));
process.env.HRMS_DB_PATH = path.join(tmpDir, 'auth.db');

const prisma = require('../src/database/client');
const AuthService = require('../src/modules/auth/services/AuthService');

beforeAll(async () => {
    await prisma.$initialize();
    await prisma.employee.create({
        data: {
            code: 'EMP-001', name: 'أحمد محمد', dept: 'تقنية المعلومات',
            position: 'مدير', joinDate: '2020-03-15', baseSalary: 22000,
            status: 'نشط'
        }
    });
    await prisma.employee.create({
        data: {
            code: 'EMP-INACTIVE', name: 'موظف موقوف', dept: 'المبيعات',
            position: 'مندوب', joinDate: '2022-01-01', baseSalary: 8000,
            status: 'موقوف'
        }
    });
});

afterAll(async () => {
    await prisma.$disconnect();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

describe('AuthService.login', () => {
    test('دخول مدير النظام بنجاح', async () => {
        const result = await AuthService.login('admin', 'admin123');
        expect(result.success).toBe(true);
        expect(result.token).toBeDefined();
        expect(result.user.isAdmin).toBe(true);
    });

    test('دخول الموظف بالكود وكلمة المرور الافتراضية', async () => {
        const result = await AuthService.login('EMP-001', '123456');
        expect(result.success).toBe(true);
        expect(result.user.name).toBe('أحمد محمد');
        expect(result.user.dept).toBe('تقنية المعلومات');
        expect(result.user.role).toBe('employee');
    });

    test('رفض كلمة المرور الخاطئة', async () => {
        const result = await AuthService.login('EMP-001', 'WRONG');
        expect(result.success).toBe(false);
        expect(result.message).toBe('كلمة المرور غير صحيحة');
    });

    test('رفض كود غير موجود', async () => {
        const result = await AuthService.login('EMP-999', '123456');
        expect(result.success).toBe(false);
        expect(result.message).toBe('بيانات الدخول غير صحيحة');
    });

    test('رفض حساب غير نشط', async () => {
        const result = await AuthService.login('EMP-INACTIVE', '123456');
        expect(result.success).toBe(false);
        expect(result.message).toContain('غير نشط');
    });
});

describe('AuthService.getEmployeeData', () => {
    test('إرجاع بيانات الموظف من التوكن دون كشف كلمة المرور', async () => {
        const { token } = await AuthService.login('EMP-001', '123456');
        const data = await AuthService.getEmployeeData(token);
        expect(data).not.toBeNull();
        expect(data.name).toBe('أحمد محمد');
        expect(data).not.toHaveProperty('passwordHash');
    });

    test('إرجاع null لتوكن غير صالح', async () => {
        expect(await AuthService.getEmployeeData('invalid.token')).toBeNull();
    });

    test('إرجاع null لتوكن المدير (ليس موظفاً)', async () => {
        const { token } = await AuthService.login('admin', 'admin123');
        expect(await AuthService.getEmployeeData(token)).toBeNull();
    });
});

describe('AuthService.checkPermission (RBAC)', () => {
    test('المدير يملك كل الصلاحيات', async () => {
        const { token } = await AuthService.login('admin', 'admin123');
        expect((await AuthService.checkPermission(token, 'payroll.manage')).allowed).toBe(true);
        expect((await AuthService.checkPermission(token, 'settings.manage')).allowed).toBe(true);
    });

    test('الموظف يملك صلاحيات ذاتية فقط', async () => {
        const { token } = await AuthService.login('EMP-001', '123456');
        expect((await AuthService.checkPermission(token, 'profile.view')).allowed).toBe(true);
        expect((await AuthService.checkPermission(token, 'leaves.apply')).allowed).toBe(true);
        expect((await AuthService.checkPermission(token, 'payroll.manage')).allowed).toBe(false);
        expect((await AuthService.checkPermission(token, 'settings.manage')).allowed).toBe(false);
    });

    test('بلا توكن = رفض', async () => {
        expect((await AuthService.checkPermission(null, 'profile.view')).allowed).toBe(false);
    });
});

describe('AuthService.logout', () => {
    test('يعيد نجاحاً', async () => {
        const result = await AuthService.logout('any-token');
        expect(result.success).toBe(true);
    });
});
