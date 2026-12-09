const { ipcMain } = require('electron');
const AssetService = require('../modules/assets/services/AssetService');

function setupAssetHandlers() {
    const get = async () => await AssetService.getAll();
    const save = async (event, asset) => await AssetService.saveAsset(asset);
    const remove = async (event, id) => await AssetService.deleteAsset(id);

    // قنوات preload الجذري
    ipcMain.handle('getAssets', get);
    ipcMain.handle('saveAsset', save);
    ipcMain.handle('deleteAsset', remove);

    // قنوات اسماوية
    ipcMain.handle('assets:getAssets', get);
    ipcMain.handle('assets:saveAsset', save);
    ipcMain.handle('assets:deleteAsset', remove);

    ipcMain.handle('assets:assign', async (event, id, empId, empName) =>
        await AssetService.assignAsset(id, empId, empName));
}
module.exports = { setupAssetHandlers };
