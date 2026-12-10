const { ipcMain } = require('electron');
const SubscriptionService = require('../modules/subscriptions/services/SubscriptionService');

function setupSubscriptionHandlers() {
    // الحالة الكاملة: باقات + تراخيص + سجل تفعيل + إحصائيات
    ipcMain.handle('subscriptions:getState', async () => await SubscriptionService.getState());

    // الباقات
    ipcMain.handle('subscriptions:savePlans', async (event, plans) => await SubscriptionService.savePlans(plans));

    // التراخيص
    ipcMain.handle('subscriptions:createLicense', async (event, data) => await SubscriptionService.createLicense(data));
    ipcMain.handle('subscriptions:setStatus', async (event, id, status) => await SubscriptionService.setStatus(id, status));
    ipcMain.handle('subscriptions:activate', async (event, key, device, ip) => await SubscriptionService.activate(key, device, ip));
    ipcMain.handle('subscriptions:extend', async (event, id, days) => await SubscriptionService.extend(id, days));
    ipcMain.handle('subscriptions:delete', async (event, id) => await SubscriptionService.deleteLicense(id));

    // سجل الأحداث
    ipcMain.handle('subscriptions:log', async (event, logEvent) => await SubscriptionService.logEvent(logEvent));

    // توليد مفتاح (معاينة قبل الإنشاء)
    ipcMain.handle('subscriptions:generateKey', async () => SubscriptionService.previewKey());

    // ---------- التحقق عن بُعد (خادم التراخيص) ----------
    ipcMain.handle('subscriptions:activateRemote', async (event, licenseKey, serverUrl) =>
        await SubscriptionService.activateRemote(licenseKey, serverUrl));

    ipcMain.handle('subscriptions:verifyRemote', async () =>
        await SubscriptionService.verifyRemoteGate());

    ipcMain.handle('subscriptions:remoteState', async () =>
        await SubscriptionService.getRemoteState());
}
module.exports = { setupSubscriptionHandlers };
