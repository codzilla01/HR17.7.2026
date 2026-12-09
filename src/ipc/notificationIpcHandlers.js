const { ipcMain } = require('electron');
const NotificationService = require('../modules/notifications/services/NotificationService');

function setupNotificationHandlers() {
    const get = async () => await NotificationService.getAll();
    const add = async (event, notification) => await NotificationService.addNotification(notification);
    const markRead = async (event, id) => await NotificationService.markRead(id);

    // قنوات preload الجذري
    ipcMain.handle('getNotifications', get);
    ipcMain.handle('addNotification', add);
    ipcMain.handle('markNotificationRead', markRead);

    // قنوات اسماوية
    ipcMain.handle('notifications:getNotifications', get);
    ipcMain.handle('notifications:addNotification', add);
    ipcMain.handle('notifications:markNotificationRead', markRead);

    ipcMain.handle('notifications:markAllRead', async () => await NotificationService.markAllRead());
    ipcMain.handle('notifications:delete', async (event, id) => await NotificationService.delete(id));
}
module.exports = { setupNotificationHandlers };
