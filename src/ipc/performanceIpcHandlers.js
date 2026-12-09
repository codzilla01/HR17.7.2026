const { ipcMain } = require('electron');
const PerformanceService = require('../modules/performance/services/PerformanceService');

function setupPerformanceHandlers() {
    const get = async () => await PerformanceService.getAll();
    const add = async (event, perf) => await PerformanceService.addPerformance(perf);
    const remove = async (event, id) => await PerformanceService.deletePerformance(id);

    // قنوات preload الجذري
    ipcMain.handle('getPerformances', get);
    ipcMain.handle('addPerformance', add);
    ipcMain.handle('deletePerformance', remove);

    // قنوات اسماوية
    ipcMain.handle('performances:getPerformances', get);
    ipcMain.handle('performances:addPerformance', add);
    ipcMain.handle('performances:deletePerformance', remove);

    ipcMain.handle('performances:getEmployeePerformances', async (event, empId) =>
        await PerformanceService.getEmployeePerformances(empId));
    ipcMain.handle('performances:getSummary', async () =>
        await PerformanceService.getSummary());
}
module.exports = { setupPerformanceHandlers };
