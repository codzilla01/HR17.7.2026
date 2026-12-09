const { ipcMain } = require('electron');
const SettingsService = require('../modules/settings/services/SettingsService');

function setupSettingsHandlers() {
    const get = async () => await SettingsService.getSettings();
    const save = async (event, settings) => await SettingsService.saveSettings(settings);

    // قنوات preload الجذري
    ipcMain.handle('getSettings', get);
    ipcMain.handle('saveSettings', save);

    // قنوات اسماوية
    ipcMain.handle('settings:getSettings', get);
    ipcMain.handle('settings:saveSettings', save);
}
module.exports = { setupSettingsHandlers };
