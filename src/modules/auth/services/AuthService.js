const JwtHelper = require('../../../security/jwtHelper');
const Encryption = require('../../../security/encryption');
const prisma = require('../../../database/client');
const EmployeeRepo = require('../../../database/repositories/EmployeeRepository');

class AuthService {
    async login(code, password) {
        try {
            // التوافق المسبق لمدير النظام
            if (code === 'admin' && password === 'admin123') {
                const token = JwtHelper.generateToken({ id: 0, code: 'admin', role: 'admin' });
                return { success: true, token, user: { name: 'المسؤول', role: 'مدير النظام', isAdmin: true } };
            }

            // البحث عن الموظف في قاعدة البيانات
            const employee = await EmployeeRepo.getByCode(code);
            if (!employee) {
                return { success: false, message: 'بيانات الدخول غير صحيحة' };
            }

            // كلمة المرور المشفرة أولاً، ثم التوافق القديم '123456' للبيانات المزروعة
            let passwordOk = false;
            if (employee.passwordHash) {
                passwordOk = await Encryption.comparePassword(password, employee.passwordHash);
            } else if (password === '123456') {
                passwordOk = true;
            }

            if (!passwordOk) {
                return { success: false, message: 'كلمة المرور غير صحيحة' };
            }

            if (employee.status !== 'نشط') {
                return { success: false, message: 'الحساب غير نشط، يرجى مراجعة الموارد البشرية' };
            }

            const token = JwtHelper.generateToken({ id: employee.id, code: employee.code, role: 'employee' });
            return { success: true, token, user: { name: employee.name, dept: employee.dept, id: employee.id, role: 'employee' } };

        } catch (error) {
            console.error('Login Error:', error);
            return { success: false, message: 'حدث خطأ في خادم المصادقة' };
        }
    }

    // بيانات الموظف الكاملة للبوابة (للعرض بعد تسجيل الدخول)
    async getEmployeeData(token) {
        try {
            const payload = JwtHelper.verifyToken(token);
            if (!payload || payload.role === 'admin') return null;
            const employee = await EmployeeRepo.getById(payload.id);
            if (!employee) return null;
            const { passwordHash, ...safe } = employee;
            return { ...safe, image: null };
        } catch {
            return null;
        }
    }

    // صلاحيات المستخدم (RBAC مبسط)
    async checkPermission(token, action) {
        const payload = JwtHelper.verifyToken(token);
        if (!payload) return { allowed: false };

        const adminActions = [
            'employees.manage', 'payroll.manage', 'attendance.manage',
            'leaves.approve', 'performance.manage', 'settings.manage',
            'reports.export', 'trainings.manage', 'assets.manage'
        ];

        if (payload.role === 'admin') return { allowed: true };
        // الموظف العادي: يطّلع على بياناته فقط
        const employeeActions = ['profile.view', 'attendance.view', 'leaves.apply', 'requests.create'];
        return { allowed: employeeActions.includes(action) };
    }

    async logout(token) {
        // التوكن يُترك لينتهي صلاحيته تلقائياً (TTL 12h).
        // للقائمة السوداء الفعلية يمكن تخزينه في CacheManager لاحقاً.
        return { success: true };
    }
}

module.exports = new AuthService();
