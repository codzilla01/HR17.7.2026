const { ipcMain } = require('electron');
const DataService = require('../modules/data/services/DataService');

function setupDataHandlers() {
    // حفظ/استعادة بيانات عامة (JSON)
    ipcMain.handle('save-data', async (event, key, data) => await DataService.save(key, data));
    ipcMain.handle('load-data', async (event, key) => await DataService.load(key));

    // النسخ الاحتياطي يدوي
    ipcMain.handle('data:backup', async () => await DataService.backup());

    // المُرسِل (Renderer) يرسل الملف بعد اكتمال التصدير
    ipcMain.on('export-complete', async (event, filePath, data) => {
        try {
            await DataService.save('last-export', { filePath, data, at: new Date().toISOString() });
            console.log('Export completed:', filePath);
        } catch (e) {
            console.error('export-complete error:', e);
        }
    });
}
module.exports = { setupDataHandlers };
