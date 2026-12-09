const { ipcMain } = require('electron');
const EmployeeService = require('../modules/employees/services/EmployeeService');

function setupEmployeeHandlers() {
    // القنوات الاسمية (Namespaced)
    ipcMain.handle('employee:getAll', async () => await EmployeeService.getAllEmployees());
    ipcMain.handle('employee:add', async (event, data) => await EmployeeService.addEmployee(data));

    // القنوات المتوافقة مع preload.js الجذري
    ipcMain.handle('getEmployees', async () => await EmployeeService.getAllEmployees());

    ipcMain.handle('saveEmployee', async (event, data) => {
        if (data && data.id) {
            return await EmployeeService.updateEmployee(data.id, data);
        }
        return await EmployeeService.addEmployee(data);
    });

    ipcMain.handle('deleteEmployee', async (event, id) => {
        return await EmployeeService.deleteEmployee(id);
    });
}
module.exports = { setupEmployeeHandlers };
