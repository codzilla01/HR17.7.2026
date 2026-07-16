const { ipcMain } = require('electron');
const ReportService = require('../modules/reports/services/ReportService');

function setupReportHandlers() {
    ipcMain.handle('report:exportExcel', async () => {
        return await ReportService.generateEmployeesExcel();
    });
}
module.exports = { setupReportHandlers };