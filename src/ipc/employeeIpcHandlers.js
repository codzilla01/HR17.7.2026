const { ipcMain } = require('electron');
const EmployeeService = require('../modules/employees/services/EmployeeService');

function setupEmployeeHandlers() {
    ipcMain.handle('employee:getAll', async () => await EmployeeService.getAllEmployees());
    ipcMain.handle('employee:add', async (event, data) => await EmployeeService.addEmployee(data));
}
module.exports = { setupEmployeeHandlers };