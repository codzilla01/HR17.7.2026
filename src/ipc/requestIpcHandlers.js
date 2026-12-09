const { ipcMain } = require('electron');
const RequestService = require('../modules/requests/services/RequestService');

function setupRequestHandlers() {
    const get = async () => await RequestService.getAll();
    const add = async (event, request) => await RequestService.addRequest(request);
    const updateStatus = async (event, id, status, processedBy) =>
        await RequestService.updateRequestStatus(id, status, processedBy);
    const remove = async (event, id) => await RequestService.deleteRequest(id);

    // قنوات preload الجذري
    ipcMain.handle('getRequests', get);
    ipcMain.handle('addRequest', add);
    ipcMain.handle('updateRequestStatus', updateStatus);
    ipcMain.handle('deleteRequest', remove);

    // قنوات اسماوية
    ipcMain.handle('requests:getRequests', get);
    ipcMain.handle('requests:addRequest', add);
    ipcMain.handle('requests:updateRequestStatus', updateStatus);
    ipcMain.handle('requests:deleteRequest', remove);

    ipcMain.handle('requests:getEmployeeRequests', async (event, empId) =>
        await RequestService.getEmployeeRequests(empId));
    ipcMain.handle('requests:markRead', async (event, id) =>
        await RequestService.markRead(id));
}
module.exports = { setupRequestHandlers };
