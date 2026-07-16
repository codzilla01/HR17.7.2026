const JwtHelper = require('../../../security/jwtHelper');
const prisma = require('../../../database/client');

class AuthService {
    async login(code, password) {
        try {
            // التوافق المسبق لمدير النظام
            if (code === 'admin' && password === 'admin123') {
                const token = JwtHelper.generateToken({ id: 0, code: 'admin', role: 'admin' });
                return { success: true, token, user: { name: 'المسؤول', role: 'مدير النظام' } };
            }

            // البحث عن الموظف في قاعدة البيانات
            const employee = await prisma.employee.findUnique({ where: { code } });
            
            if (!employee) {
                return { success: false, message: 'بيانات الدخول غير صحيحة' };
            }

            // ملاحظة: مؤقتاً للمرحلة الحالية نستخدم "123456"، وفي المرحلة الرابعة سيتم ربطها بكلمة المرور المشفرة
            if (password !== '123456') {
                return { success: false, message: 'كلمة المرور غير صحيحة' };
            }

            if (employee.status !== 'نشط') {
                return { success: false, message: 'الحساب غير نشط، يرجى مراجعة الموارد البشرية' };
            }

            const token = JwtHelper.generateToken({ id: employee.id, code: employee.code, role: 'employee' });
            return { success: true, token, user: { name: employee.name, dept: employee.dept, id: employee.id } };

        } catch (error) {
            console.error('Login Error:', error);
            return { success: false, message: 'حدث خطأ في خادم المصادقة' };
        }
    }

    async logout(token) {
        // سيتم توسيع هذه الدالة مستقبلاً لإدراج التوكن في القائمة السوداء (Blacklist)
        return { success: true };
    }
}

module.exports = new AuthService();