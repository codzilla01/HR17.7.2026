const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

// تحميل متغيرات البيئة (.env) قبل أي استخدام للتوكنات
const { loadEnv } = require('../config/env');
loadEnv();

// ---------- قنوات IPC (جميع الوحدات) ----------
const { setupAuthHandlers } = require('../ipc/authIpcHandlers');
const { setupEmployeeHandlers } = require('../ipc/employeeIpcHandlers');
const { setupAttendanceHandlers } = require('../ipc/attendanceIpcHandlers');
const { setupLeaveHandlers } = require('../ipc/leaveIpcHandlers');
const { setupPerformanceHandlers } = require('../ipc/performanceIpcHandlers');
const { setupRequestHandlers } = require('../ipc/requestIpcHandlers');
const { setupNotificationHandlers } = require('../ipc/notificationIpcHandlers');
const { setupSettingsHandlers } = require('../ipc/settingsIpcHandlers');
const { setupTrainingHandlers } = require('../ipc/trainingIpcHandlers');
const { setupAssetHandlers } = require('../ipc/assetIpcHandlers');
const { setupDataHandlers } = require('../ipc/dataIpcHandlers');
const { setupReportHandlers } = require('../ipc/reportIpcHandlers');
const { setupAIHandlers } = require('../ipc/aiIpcHandlers');
// ⚠️ نظام العميل يسجّل قنوات التفعيل عن بُعد فقط — لوحة الاشتراكات
//    والتفعيل (الإدارة) منفصلة تماماً في أداة المطور (dev-console/)
const { setupRemoteLicenseHandlers } = require('../ipc/subscriptionIpcHandlers');
const { buildAppMenu } = require('./menu');

// تهيئة جميع قنوات IPC مرة واحدة
function setupAllIpcHandlers() {
    setupAuthHandlers();
    setupEmployeeHandlers();
    setupAttendanceHandlers();
    setupLeaveHandlers();
    setupPerformanceHandlers();
    setupRequestHandlers();
    setupNotificationHandlers();
    setupSettingsHandlers({ includeDevTools: false }); // بلا أدوات مطور في نظام العميل
    setupTrainingHandlers();
    setupAssetHandlers();
    setupDataHandlers();
    setupReportHandlers();
    setupAIHandlers();
    setupRemoteLicenseHandlers(); // تفعيل المنتج فقط — لا إدارة اشتراكات
}

function createWindow() {
    const win = new BrowserWindow({
        width: 1280,
        height: 800,
        minWidth: 900,
        minHeight: 600,
        backgroundColor: '#0f172a',
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, '../../preload.js') // preload الجذري الشامل
        }
    });

    // نسخة الموظف تبدأ من بوابة الخدمة الذاتية مباشرة
    const { getEntryHtml } = require('../config/edition');
    win.loadFile(path.join(__dirname, '../../', getEntryHtml()));
    win.maximize();
    return win;
}

app.whenReady().then(async () => {
    setupAllIpcHandlers();   // تهيئة قنوات جميع الوحدات عند بدء التطبيق
    buildAppMenu();          // قائمة التطبيق (تصدير/استيراد/نسخ احتياطي)

    // مجلد التصديرات
    const exportDir = path.join(process.cwd(), 'exports');
    if (!fs.existsSync(exportDir)) fs.mkdirSync(exportDir, { recursive: true });

    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
