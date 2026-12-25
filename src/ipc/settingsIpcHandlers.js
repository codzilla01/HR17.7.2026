const { ipcMain } = require('electron');
const SettingsService = require('../modules/settings/services/SettingsService');
const { isDevMode } = require('../config/env');

// حقول الاشتراكات والتراخيص — لا تُكتب من نسخ العملاء (المطور فقط)
const DEV_ONLY_SETTINGS = ['subscriptionTier', 'licenseServerUrl', 'licenseKey', 'licenseProof'];

function setupSettingsHandlers(options = {}) {
    // أدوات المطور (devState/enableDevMode) — تُسجَّل في أداة المطور فقط (dev-console/)
    const includeDevTools = options.includeDevTools !== false;
    const get = async () => await SettingsService.getSettings();

    const save = async (event, settings) => {
        // في نسخ العملاء: تُحذف حقول الاشتراكات من أي حفظ (حماية من تعديل الباقة/الترخيص من الواجهة أو DevTools)
        if (!isDevMode() && settings && typeof settings === 'object') {
            const clean = { ...settings };
            for (const key of DEV_ONLY_SETTINGS) delete clean[key];
            return await SettingsService.saveSettings(clean);
        }
        return await SettingsService.saveSettings(settings);
    };

    // حالة وضع المطور + نوع النسخة — لعرض/إخفاء اللوحات الحساسة في الواجهة
    const devState = async () => ({
        devMode: isDevMode(),
        hasCode: !!process.env.HRMS_DEV_CODE_HASH,
        edition: require('../config/edition').getEdition()
    });

    // تفعيل وضع المطور من الزر الظاهر (بكود المطور — يُنشأ أول مرة ويُحفظ مشفراً)
    const enableDevMode = async (event, code) => {
        // أدوات المطور متاحة في نسخة المطور فقط
        if (!require('../config/edition').isDeveloperEdition()) {
            return { success: false, message: '🚫 أدوات المطور غير متاحة في هذه النسخة' };
        }
        const crypto = require('crypto');
        const { writeEnvKey } = require('../config/env');
        const raw = String(code || '');
        const hash = crypto.createHash('sha256').update(raw).digest('hex');
        const configured = process.env.HRMS_DEV_CODE_HASH || '';

        if (configured) {
            if (!raw || hash !== configured) {
                return { success: false, message: 'كود المطور غير صحيح' };
            }
        } else {
            if (raw.length < 6) {
                return { success: false, message: 'أنشئ كود مطور قوياً (6 أحرف على الأقل) — يُحفظ مشفراً ولا يمكن استرجاعه' };
            }
            process.env.HRMS_DEV_CODE_HASH = hash;
            try { writeEnvKey('HRMS_DEV_CODE_HASH', hash); } catch { /* القرص محمي — يكفي للجلسة */ }
        }

        process.env.HRMS_DEV_MODE = '1';
        try { writeEnvKey('HRMS_DEV_MODE', '1'); } catch { /* يكفي للجلسة */ }
        return { success: true, message: 'تم تفعيل وضع المطور — لوحة الاشتراكات مفتوحة الآن' };
    };

    // قنوات preload الجذري
    ipcMain.handle('getSettings', get);
    ipcMain.handle('saveSettings', save);
    // أدوات المطور (devState/enableDevMode) — لأداة المطور المنفصلة فقط (dev-console/)
    if (includeDevTools) {
        ipcMain.handle('app:devState', devState);
        ipcMain.handle('app:enableDevMode', enableDevMode);
    }

    // قنوات اسماوية
    ipcMain.handle('settings:getSettings', get);
    ipcMain.handle('settings:saveSettings', save);
}
module.exports = { setupSettingsHandlers, DEV_ONLY_SETTINGS };
