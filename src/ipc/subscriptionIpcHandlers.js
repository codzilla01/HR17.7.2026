// src/ipc/subscriptionIpcHandlers.js
// إدارة الاشتراكات والتراخيص — قنوات الإدارة للمطور فقط (وضع المطور)
// قنوات التحقق عن بُعد (activateRemote/verifyRemote/remoteState) متاحة للعميل — الخادم يتحكم بها
const { ipcMain } = require('electron');
const SubscriptionService = require('../modules/subscriptions/services/SubscriptionService');
const { isDevMode } = require('../config/env');

const DEV_ONLY_MSG = '🔒 لوحة الاشتراكات والتفعيل متاحة للمطور فقط';

/** يغلق القناة بالكامل في نسخ العملاء (يُفحص عند كل استدعاء — لا الاعتماد على التسجيل) */
function devOnly(fn) {
    return async (event, ...args) => {
        if (!isDevMode()) {
            return { success: false, devOnly: true, message: DEV_ONLY_MSG };
        }
        return fn(event, ...args);
    };
}

function setupSubscriptionHandlers() {
    // ---------- إدارة التراخيص (المطور فقط) ----------
    ipcMain.handle('subscriptions:getState', devOnly(async () => await SubscriptionService.getState()));

    ipcMain.handle('subscriptions:savePlans', devOnly(async (event, plans) => await SubscriptionService.savePlans(plans)));

    // إنشاء/تعديل التراخيص (المطور فقط)
    ipcMain.handle('subscriptions:createLicense', devOnly(async (event, data) => await SubscriptionService.createLicense(data)));

    ipcMain.handle('subscriptions:setStatus', devOnly(async (event, id, status) => await SubscriptionService.setStatus(id, status)));

    ipcMain.handle('subscriptions:activate', devOnly(async (event, key, device, ip) => await SubscriptionService.activate(key, device, ip)));

    ipcMain.handle('subscriptions:extend', devOnly(async (event, id, days) => await SubscriptionService.extend(id, days)));

    ipcMain.handle('subscriptions:delete', devOnly(async (event, id) => await SubscriptionService.deleteLicense(id)));

    // سجل التفعيل (المطور فقط)
    ipcMain.handle('subscriptions:log', devOnly(async (event, logEvent) => await SubscriptionService.logEvent(logEvent)));

    // توليد مفتاح (معاينة قبل الإنشاء) — المطور فقط
    ipcMain.handle('subscriptions:generateKey', devOnly(async () => SubscriptionService.previewKey()));

    // ---------- التحقق عن بُعد (خادم التراخيص) — متاح للعميل ----------
    // هذه القنوات لا تملك أي صلاحية إدارة: الخادم يتحقق من كل شيء (توقيع ECDSA + ربط بالجهاز)
    setupRemoteLicenseHandlers();
}

/**
 * قنوات التفعيل عن بُعد فقط — تُسجَّل في نظام العميل.
 * لوحة الاشتراكات والتفعيل (الإدارة) منفصلة في أداة المطور (dev-console/) —
 * نظام العميل لا يسجّل قنوات الإدارة إطلاقاً.
 */
function setupRemoteLicenseHandlers() {
    ipcMain.handle('subscriptions:activateRemote', async (event, licenseKey, serverUrl) =>
        await SubscriptionService.activateRemote(licenseKey, serverUrl));

    ipcMain.handle('subscriptions:verifyRemote', async () =>
        await SubscriptionService.verifyRemoteGate());

    ipcMain.handle('subscriptions:remoteState', async () =>
        await SubscriptionService.getRemoteState());
}

module.exports = { setupSubscriptionHandlers, setupRemoteLicenseHandlers, DEV_ONLY_MSG };
