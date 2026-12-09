const { ipcMain } = require('electron');
const LeaveService = require('../modules/leaves/services/LeaveService');

function setupLeaveHandlers() {
    const get = async () => await LeaveService.getAll();
    const add = async (event, leave) => await LeaveService.applyLeave(leave);
    const approve = async (event, id, approver) => await LeaveService.approveLeave(id, approver);
    const reject = async (event, id, approver) => await LeaveService.rejectLeave(id, approver);
    const remove = async (event, id) => await LeaveService.deleteLeave(id);

    // قنوات preload الجذري
    ipcMain.handle('getLeaves', get);
    ipcMain.handle('addLeave', add);
    ipcMain.handle('approveLeave', approve);
    ipcMain.handle('rejectLeave', reject);
    ipcMain.handle('deleteLeave', remove);

    // قنوات اسماوية
    ipcMain.handle('leaves:getLeaves', get);
    ipcMain.handle('leaves:addLeave', add);
    ipcMain.handle('leaves:approveLeave', approve);
    ipcMain.handle('leaves:rejectLeave', reject);
    ipcMain.handle('leaves:deleteLeave', remove);

    ipcMain.handle('leaves:getEmployeeLeaves', async (event, empId) =>
        await LeaveService.getEmployeeLeaves(empId));
}
module.exports = { setupLeaveHandlers };
