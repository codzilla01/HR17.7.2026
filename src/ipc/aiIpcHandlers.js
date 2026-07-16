const { ipcMain } = require('electron');
const MrHREngine = require('../modules/ai/services/MrHREngine');

function setupAIHandlers() {
    ipcMain.handle('ai:ask', async (event, query) => {
        return await MrHREngine.processCommand(query);
    });
}
module.exports = { setupAIHandlers };