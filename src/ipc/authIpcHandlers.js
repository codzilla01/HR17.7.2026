const { ipcMain } = require('electron');
const AuthService = require('../modules/auth/services/AuthService');

function setupAuthHandlers() {
    ipcMain.handle('auth:login', async (event, code, password) => {
        return await AuthService.login(code, password);
    });

    ipcMain.handle('auth:logout', async (event, token) => {
        return await AuthService.logout(token);
    });
}

module.exports = { setupAuthHandlers };