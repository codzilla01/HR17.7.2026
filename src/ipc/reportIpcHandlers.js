const { ipcMain } = require('electron');
const ReportService = require('../modules/reports/services/ReportService');

function setupReportHandlers() {
    ipcMain.handle('report:exportExcel', async () => {
        return await ReportService.generateEmployeesExcel();
    });

    ipcMain.handle('report:exportPayrollExcel', async (event, monthLabel) => {
        return await ReportService.generatePayrollExcel(monthLabel);
    });

    ipcMain.handle('report:exportPDF', async () => {
        return await ReportService.generateEmployeesPDF();
    });
}
module.exports = { setupReportHandlers };
