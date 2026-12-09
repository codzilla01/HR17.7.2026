const { ipcMain } = require('electron');
const AttendanceService = require('../modules/attendance/services/AttendanceService');

function setupAttendanceHandlers() {
    const get = async () => await AttendanceService.getAll();
    const add = async (event, record) => await AttendanceService.recordCheckIn(record);
    const update = async (event, id, updates) => await AttendanceService.updateAttendance(id, updates);
    const remove = async (event, id) => await AttendanceService.deleteAttendance(id);

    // قنوات preload الجذري
    ipcMain.handle('getAttendance', get);
    ipcMain.handle('addAttendance', add);
    ipcMain.handle('updateAttendance', update);
    ipcMain.handle('deleteAttendance', remove);

    // قنوات اسماوية
    ipcMain.handle('attendance:getAttendance', get);
    ipcMain.handle('attendance:addAttendance', add);
    ipcMain.handle('attendance:updateAttendance', update);
    ipcMain.handle('attendance:deleteAttendance', remove);

    // حضور موظف محدد + خبز سريع
    ipcMain.handle('attendance:getEmployeeAttendance', async (event, empId) =>
        await AttendanceService.getEmployeeAttendance(empId));
    ipcMain.handle('attendance:punch', async (event, empId, method, location) =>
        await AttendanceService.quickPunch(empId, method, location));
}
module.exports = { setupAttendanceHandlers };
