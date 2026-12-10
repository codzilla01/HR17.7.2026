const { ipcMain } = require('electron');
const AuthService = require('../modules/auth/services/AuthService');
const EmployeeRepo = require('../database/repositories/EmployeeRepository');

function setupAuthHandlers() {
    // تسجيل دخول (كود الموظف + كلمة المرور)
    ipcMain.handle('auth:login', async (event, code, password) => {
        // دعم التوافق: إذا تم تمرير كائن credentials في النسخة القديمة
        if (typeof code === 'object' && code !== null) {
            password = code.password;
            code = code.code || code.username;
        }
        return await AuthService.login(code, password);
    });

    // تسجيل خروج (fire-and-forget عبر send)
    ipcMain.on('auth:logout', async (event, token) => {
        try {
            await AuthService.logout(token);
        } catch (e) {
            console.error('Logout Error:', e);
        }
    });

    // تسوية مع النسخة السابقة من preload
    ipcMain.handle('authenticateEmployee', async (event, code, password) => {
        return await AuthService.login(code, password);
    });

    ipcMain.handle('authenticateAdmin', async (event, username, password) => {
        return await AuthService.login(username, password);
    });

    // بيانات الموظف الحالي من التوكن
    ipcMain.handle('auth:getEmployeeData', async (event, token) => {
        return await AuthService.getEmployeeData(token);
    });

    // الملف الشخصي (بلا توكن — الجلسة محلية)
    ipcMain.handle('user:get-profile', async (event, token) => {
        if (token) return await AuthService.getEmployeeData(token);
        return { name: 'المسؤول', role: 'مدير النظام', isAdmin: true };
    });

    // فحص الصلاحية (RBAC)
    ipcMain.handle('auth:check-permission', async (event, token, action) => {
        return await AuthService.checkPermission(token, action);
    });

    // تغيير إجباري/طوعي لاسم المستخدم وكلمة المرور (أول تسجيل دخول)
    ipcMain.handle('auth:changeCredentials', async (event, payload) => {
        return await AuthService.changeCredentials(payload || {});
    });
}

module.exports = { setupAuthHandlers };
