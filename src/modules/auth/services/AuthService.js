const JwtHelper = require('../../../security/jwtHelper');
const Encryption = require('../../../security/encryption');
const prisma = require('../../../database/client');
const EmployeeRepo = require('../../../database/repositories/EmployeeRepository');
const SettingsRepo = require('../../../database/repositories/SettingsRepository');

// ==================== سياسة بيانات الدخول ====================
const POLICY = {
    usernameMin: 3,
    usernameMax: 32,
    passwordMin: 8,
    forbiddenPasswords: ['admin123', '123456', 'password', 'password1', '12345678', 'admin1234']
};

class AuthService {
    // ---------- التحقق من صحة اسم المستخدم وكلمة المرور الجديدة ----------
    static validateNewCredentials(username, newPassword, { takenUsernames = [] } = {}) {
        const errors = [];
        const u = String(username || '').trim();
        const p = String(newPassword || '');

        if (u.length < POLICY.usernameMin || u.length > POLICY.usernameMax) {
            errors.push(`اسم المستخدم يجب أن يكون بين ${POLICY.usernameMin} و ${POLICY.usernameMax} حرفاً`);
        } else if (!/^[\p{L}\p{N}._-]+$/u.test(u)) {
            errors.push('اسم المستخدم يقبل الحروف والأرقام و ( . _ - ) فقط');
        }

        if (p.length < POLICY.passwordMin) {
            errors.push(`كلمة المرور يجب ألا تقل عن ${POLICY.passwordMin} أحرف`);
        } else {
            if (!/[A-Za-z\u0600-\u06FF]/.test(p)) errors.push('كلمة المرور يجب أن تحتوي على حرف');
            if (!/[0-9]/.test(p)) errors.push('كلمة المرور يجب أن تحتوي على رقم');
            if (POLICY.forbiddenPasswords.includes(p.toLowerCase())) {
                errors.push('كلمة المرور ممنوعة — اختر كلمة أقوى');
            }
            if (p.toLowerCase() === u.toLowerCase()) {
                errors.push('كلمة المرور لا يمكن أن تساوي اسم المستخدم');
            }
            if (p === username) errors.push('كلمة المرور لا يمكن أن تساوي اسم المستخدم');
        }

        if (takenUsernames.some((t) => String(t).toLowerCase() === u.toLowerCase())) {
            errors.push('اسم المستخدم مستخدم بالفعل — اختر اسماً آخر');
        }

        return { valid: errors.length === 0, errors, username: u };
    }

    // ==================== تسجيل الدخول ====================
    async login(code, password) {
        try {
            // ---------- 1) حساب المسؤول (مخزّن في الإعدادات — مشفر bcrypt) ----------
            const settings = await SettingsRepo.getAll();
            const adminUsername = settings.adminUsername || 'admin';
            const adminHash = settings.adminPasswordHash || '';

            if (String(code).trim() === adminUsername) {
                let ok = false;
                if (adminHash) {
                    ok = await Encryption.comparePassword(String(password), adminHash);
                } else {
                    // Bootstrap: قاعدة بلا حساب مُعدَّل بعد — الدخول الافتراضي المرهق للتغيير
                    ok = password === 'admin123';
                }
                if (ok) {
                    const mustChange = String(settings.adminMustChange || 'true') !== 'false';
                    const token = JwtHelper.generateToken({
                        id: 0, code: adminUsername, username: adminUsername, role: 'admin'
                    });
                    return {
                        success: true,
                        token,
                        mustChangeCredentials: mustChange,
                        user: { name: 'المسؤول', username: adminUsername, role: 'مدير النظام', isAdmin: true, mustChangeCredentials: mustChange }
                    };
                }
                return { success: false, message: 'اسم المستخدم أو كلمة المرور غير صحيحة' };
            }

            // ---------- 2) الموظفون (username أو code + كلمة مرور مشفرة) ----------
            const identifier = String(code).trim();
            let employee = await EmployeeRepo.getByUsername(identifier);
            if (!employee) employee = await EmployeeRepo.getByCode(identifier);

            if (!employee) {
                return { success: false, message: 'بيانات الدخول غير صحيحة' };
            }

            // كلمة المرور المشفرة أولاً، ثم التوافق القديم '123456' للحسابات بلا تشفير
            let passwordOk = false;
            if (employee.passwordHash) {
                passwordOk = await Encryption.comparePassword(String(password), employee.passwordHash);
            } else if (password === '123456') {
                passwordOk = true;
            }

            if (!passwordOk) {
                return { success: false, message: 'كلمة المرور غير صحيحة' };
            }

            if (employee.status !== 'نشط') {
                return { success: false, message: 'الحساب غير نشط، يرجى مراجعة الموارد البشرية' };
            }

            const mustChange = employee.mustChangeCredentials === true;
            const token = JwtHelper.generateToken({
                id: employee.id, code: employee.code, username: employee.username || employee.code, role: 'employee'
            });
            return {
                success: true,
                token,
                mustChangeCredentials: mustChange,
                user: {
                    name: employee.name, dept: employee.dept, id: employee.id,
                    username: employee.username || employee.code,
                    role: 'employee', mustChangeCredentials: mustChange
                }
            };

        } catch (error) {
            console.error('Login Error:', error);
            return { success: false, message: 'حدث خطأ في خادم المصادقة' };
        }
    }

    // ==================== تغيير إجباري/طوعي لاسم المستخدم وكلمة المرور ====================
    async changeCredentials({ token, currentPassword, newUsername, newPassword }) {
        try {
            const payload = JwtHelper.verifyToken(token);
            if (!payload) {
                return { success: false, message: 'الجلسة غير صالحة — سجّل الدخول مجدداً' };
            }

            const isAdmin = payload.role === 'admin';

            // ---------- التحقق من كلمة المرور الحالية ----------
            let currentOk = false;
            if (isAdmin) {
                const settings = await SettingsRepo.getAll();
                const hash = settings.adminPasswordHash || '';
                if (hash) {
                    currentOk = await Encryption.comparePassword(String(currentPassword), hash);
                } else {
                    currentOk = currentPassword === 'admin123'; // Bootstrap
                }
            } else {
                const employee = await EmployeeRepo.getById(payload.id);
                if (!employee) return { success: false, message: 'الحساب غير موجود' };
                if (employee.passwordHash) {
                    currentOk = await Encryption.comparePassword(String(currentPassword), employee.passwordHash);
                } else {
                    currentOk = currentPassword === '123456';
                }
                if (!currentOk) {
                    return { success: false, message: 'كلمة المرور الحالية غير صحيحة' };
                }
            }
            if (!currentOk) {
                return { success: false, message: 'كلمة المرور الحالية غير صحيحة' };
            }

            // ---------- التحقق من السياسة ----------
            const settingsNow = await SettingsRepo.getAll();
            const taken = [];
            if (String(newUsername).trim() === (settingsNow.adminUsername || 'admin')) {
                // اسم المسؤول الحالي محجوز — يُسمح للتغيير فقط لغيره
                if (!isAdmin) taken.push(newUsername);
            }
            if (isAdmin) {
                // عند تغيير الأدمن: الاسم الحالي محجوز للموظفين؟ نسمح ما لم يكن مستخدماً لموظف
                const clash = await EmployeeRepo.getByUsername(String(newUsername).trim());
                if (clash) taken.push(newUsername);
            } else {
                const clash = await EmployeeRepo.getByUsername(String(newUsername).trim());
                if (clash && clash.id !== payload.id) taken.push(newUsername);
                if (String(newUsername).trim() === (settingsNow.adminUsername || 'admin')) taken.push(newUsername);
            }

            const check = AuthService.validateNewCredentials(newUsername, newPassword, { takenUsernames: taken });
            if (!check.valid) {
                return { success: false, message: check.errors.join(' — '), errors: check.errors };
            }

            const newHash = await Encryption.hashPassword(String(newPassword));

            // ---------- الحفظ ----------
            if (isAdmin) {
                await SettingsRepo.save({
                    adminUsername: check.username,
                    adminPasswordHash: newHash,
                    adminMustChange: 'false'
                });
                const token2 = JwtHelper.generateToken({
                    id: 0, code: check.username, username: check.username, role: 'admin'
                });
                return {
                    success: true,
                    token: token2,
                    user: { name: 'المسؤول', username: check.username, role: 'مدير النظام', isAdmin: true, mustChangeCredentials: false }
                };
            }

            const updated = await EmployeeRepo.update(payload.id, {
                username: check.username,
                passwordHash: newHash,
                mustChangeCredentials: false
            });
            const token2 = JwtHelper.generateToken({
                id: updated.id, code: updated.code, username: updated.username, role: 'employee'
            });
            return {
                success: true,
                token: token2,
                user: {
                    name: updated.name, dept: updated.dept, id: updated.id,
                    username: updated.username, role: 'employee', mustChangeCredentials: false
                }
            };

        } catch (error) {
            console.error('changeCredentials Error:', error);
            return { success: false, message: 'حدث خطأ أثناء تغيير بيانات الدخول' };
        }
    }

    // ==================== بيانات الموظف من التوكن ====================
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

    // ==================== الصلاحيات (RBAC) ====================
    async checkPermission(token, action) {
        const payload = JwtHelper.verifyToken(token);
        if (!payload) return { allowed: false };

        const adminActions = [
            'employees.manage', 'payroll.manage', 'attendance.manage',
            'leaves.approve', 'performance.manage', 'settings.manage',
            'reports.export', 'trainings.manage', 'assets.manage', 'subscriptions.manage'
        ];

        if (payload.role === 'admin') return { allowed: true };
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
module.exports.POLICY = POLICY;
module.exports.validateNewCredentials = AuthService.validateNewCredentials;
