const { ipcMain } = require('electron');
const SettingsService = require('../modules/settings/services/SettingsService');
const { isDevMode } = require('../config/env');

// حقول الاشتراكات والتراخيص — لا تُكتب من نسخ العملاء (المطور فقط)
const DEV_ONLY_SETTINGS = ['subscriptionTier', 'licenseServerUrl', 'licenseKey', 'licenseProof'];

function setupSettingsHandlers() {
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

    // حالة وضع المطور — لعرض/إخفاء اللوحات الحساسة في الواجهة
    const devState = async () => ({ devMode: isDevMode() });

    // قنوات preload الجذري
    ipcMain.handle('getSettings', get);
    ipcMain.handle('saveSettings', save);
    ipcMain.handle('app:devState', devState);

    // قنوات اسماوية
    ipcMain.handle('settings:getSettings', get);
    ipcMain.handle('settings:saveSettings', save);
}
module.exports = { setupSettingsHandlers, DEV_ONLY_SETTINGS };
